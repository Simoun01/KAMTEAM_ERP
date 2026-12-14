import { FALLBACK_TARGETS, THRESHOLDS } from '../config/thresholds';
import type { BasePillarRow, RagStatus, TargetsMap } from '../types/dashboard';

export interface RagContext {
  row: BasePillarRow | null;
  history: BasePillarRow[];
  targets?: TargetsMap;
  period?: string;
}

export function extractNumericMetricValue(
  metricKey: string,
  row: BasePillarRow | null | undefined
): number | string | null {
  if (!row) return null;

  if (metricKey === 'HeadcountPlanPct') {
    const actual = Number(row.ActualHeadcount1);
    const planned = Number(row.PlannedHeadcount1);
    if (!Number.isFinite(actual) || !Number.isFinite(planned) || planned <= 0) {
      return null;
    }
    return (actual / planned) * 100;
  }

  if (metricKey === 'ChannelMix') {
    const inbound = Number(row.InboundPct1);
    return Number.isFinite(inbound) ? inbound : null;
  }

  const raw = row[metricKey];
  if (raw === undefined || raw === null) return null;
  return raw;
}

export function getTargetNumber(metricKey: string, targets?: TargetsMap): number | null {
  const rule = THRESHOLDS[metricKey];
  if (!rule) return null;
  if (rule.targetKey) {
    const val = targets?.[rule.targetKey] ?? FALLBACK_TARGETS[rule.targetKey];
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  }
  if (typeof rule.staticTarget === 'number') {
    return rule.staticTarget;
  }
  return null;
}

export function getStatus(
  metricKey: string,
  value: number | string | null | undefined,
  ctx: RagContext
): RagStatus {
  const rule = THRESHOLDS[metricKey];
  if (!rule || rule.kind === 'none') return null;

  const { row, history, targets } = ctx;
  const period = ctx.period ?? row?.Period1;

  if (rule.kind === 'complianceText') {
    if (typeof value !== 'string') return 'R';
    const normalized = value.trim().toLowerCase();
    if (normalized === 'compliant') return 'G';
    if (normalized === 'in progress') return 'A';
    return 'R';
  }

  if (rule.kind === 'channelDominance') {
    if (!row) return null;
    const inbound = Number(row.InboundPct1);
    const outbound = Number(row.OutboundPct1);
    if (!Number.isFinite(inbound) || !Number.isFinite(outbound)) return null;
    const limit = rule.amber ?? 70;
    return inbound > limit || outbound > limit ? 'A' : 'G';
  }

  if (rule.kind === 'forecastFloor') {
    if (!row) return null;
    const worst = Number(row.ForecastWorst1);
    if (!Number.isFinite(worst)) return null;
    return worst < 0 ? 'R' : 'G';
  }

  const num = typeof value === 'number' ? value : Number(value);
  if (value === null || value === undefined || !Number.isFinite(num)) {
    return null;
  }

  switch (rule.kind) {
    case 'headcountPlanPct': {
      const green = rule.green ?? 95;
      const amber = rule.amber ?? 85;
      if (num >= green) return 'G';
      if (num >= amber) return 'A';
      return 'R';
    }

    case 'targetPctHigher': {
      const target = getTargetNumber(metricKey, targets);
      if (!target || target <= 0) return null;
      const pct = (num / target) * 100;
      if (pct >= (rule.green ?? 100)) return 'G';
      if (pct >= (rule.amber ?? 90)) return 'A';
      return 'R';
    }

    case 'targetPctLower': {
      const target = getTargetNumber(metricKey, targets);
      if (!target || target <= 0) return null;
      const pct = (num / target) * 100;
      if (pct <= (rule.green ?? 100)) return 'G';
      if (pct <= (rule.amber ?? 120)) return 'A';
      return 'R';
    }

    case 'minThresholds': {
      if (num >= (rule.green ?? 0)) return 'G';
      if (num >= (rule.amber ?? 0)) return 'A';
      return 'R';
    }

    case 'maxThresholds': {
      if (num <= (rule.green ?? 0)) return 'G';
      if (num <= (rule.amber ?? 0)) return 'A';
      return 'R';
    }

    case 'absMax': {
      const absVal = Math.abs(num);
      if (absVal <= (rule.green ?? 5)) return 'G';
      if (absVal <= (rule.amber ?? 10)) return 'A';
      return 'R';
    }

    case 'band': {
      const gMin = rule.bandGreenMin ?? 0;
      const gMax = rule.bandGreenMax ?? 0;
      const aMin = rule.bandAmberMin ?? 0;
      const aMax = rule.bandAmberMax ?? 0;
      if (num >= gMin && num <= gMax) return 'G';
      if (num >= aMin && num <= aMax) return 'A';
      return 'R';
    }

    case 'momSpikeMax': {
      const idx = history.findIndex((r) => r.Period1 === period);
      if (idx <= 0) return 'G';
      const prevRaw = history[idx - 1]?.[metricKey];
      const prev = Number(prevRaw);
      if (!Number.isFinite(prev) || prev <= 0) return 'G';
      const pctChange = ((num - prev) / prev) * 100;
      return pctChange >= (rule.spikePct ?? 20) ? 'A' : 'G';
    }

    case 'consecutiveNeg': {
      if (num >= 0) return 'G';
      const idx = history.findIndex((r) => r.Period1 === period);
      if (idx > 0) {
        const prev = Number(history[idx - 1]?.[metricKey]);
        if (Number.isFinite(prev) && prev < 0) {
          return 'R';
        }
      }
      return 'A';
    }

    default:
      return null;
  }
}

export function getRuleSummary(metricKey: string): string {
  return THRESHOLDS[metricKey]?.ruleSummary ?? 'No threshold configured';
}
