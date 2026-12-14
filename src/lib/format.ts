import type { BasePillarRow, MetricFormatType, PillarId } from '../types/dashboard';

export const CURRENCY_SYMBOL = '$';

export function formatMoney(value: number, decimals?: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (decimals === 4) {
    return `${sign}${CURRENCY_SYMBOL}${abs.toFixed(4)}`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${CURRENCY_SYMBOL}${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    const formatted = Number.isInteger(k) || k >= 100 ? k.toFixed(0) : k.toFixed(1);
    return `${sign}${CURRENCY_SYMBOL}${formatted}K`;
  }
  return `${sign}${CURRENCY_SYMBOL}${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatValue(
  value: number | string | null | undefined,
  format: MetricFormatType,
  row?: BasePillarRow | null
): string {
  if (value === null || value === undefined || value === '') return '—';

  if (format === 'text') {
    return String(value);
  }

  if (format === 'channelMix' && row) {
    const inbound = Number(row.InboundPct1);
    const outbound = Number(row.OutboundPct1);
    if (!Number.isFinite(inbound) || !Number.isFinite(outbound)) return '—';
    return `${inbound.toFixed(0)}% / ${outbound.toFixed(0)}%`;
  }

  if (format === 'headcount' && row) {
    const actual = Number(row.ActualHeadcount1);
    const planned = Number(row.PlannedHeadcount1);
    if (!Number.isFinite(actual) || !Number.isFinite(planned) || planned <= 0) return '—';
    const pct = (actual / planned) * 100;
    return `${pct.toFixed(1)}%`;
  }

  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '—';

  switch (format) {
    case 'money':
      return formatMoney(num);
    case 'money4':
      return formatMoney(num, 4);
    case 'burn':
      if (num < 0) {
        return `Cash Generating (${formatMoney(Math.abs(num))})`;
      }
      return formatMoney(num);
    case 'pct':
      return `${num.toFixed(1)}%`;
    case 'pct2':
      return `${num.toFixed(2)}%`;
    case 'days':
      return `${Math.round(num)}d`;
    case 'days1':
      return `${num.toFixed(1)}d`;
    case 'months':
      return `${Math.round(num)} mo`;
    case 'months1':
      return `${num.toFixed(1)} mo`;
    case 'minutes':
      return `${Math.round(num)} min`;
    case 'ratio':
      return `${num.toFixed(2)}×`;
    case 'count':
      return Math.round(num).toLocaleString('en-US');
    case 'score':
      return num % 1 === 0 ? String(Math.round(num)) : num.toFixed(1);
    default:
      return String(num);
  }
}

export interface DeltaResult {
  arrow: '▲' | '▼' | '•';
  label: string;
  tone: 'good' | 'bad' | 'neutral';
}

export function computeDelta(
  current: number | string | null | undefined,
  previous: number | string | null | undefined,
  format: MetricFormatType,
  polarity: 'higher' | 'lower' | 'band' | 'neutral',
  bandRange?: [number, number]
): DeltaResult | null {
  if (
    current === null ||
    current === undefined ||
    previous === null ||
    previous === undefined ||
    typeof current === 'string' ||
    typeof previous === 'string' ||
    format === 'text' ||
    format === 'channelMix'
  ) {
    return null;
  }

  const diff = current - previous;
  if (!Number.isFinite(diff)) return null;

  if (Math.abs(diff) < 1e-6) {
    return { arrow: '•', label: '0 vs prev', tone: 'neutral' };
  }

  const arrow: '▲' | '▼' = diff > 0 ? '▲' : '▼';
  let formattedDiff: string;

  switch (format) {
    case 'money':
    case 'burn':
      formattedDiff = formatMoney(Math.abs(diff));
      break;
    case 'money4':
      formattedDiff = formatMoney(Math.abs(diff), 4);
      break;
    case 'pct':
    case 'headcount':
      formattedDiff = `${Math.abs(diff).toFixed(1)} pts`;
      break;
    case 'pct2':
      formattedDiff = `${Math.abs(diff).toFixed(2)} pts`;
      break;
    case 'days':
      formattedDiff = `${Math.round(Math.abs(diff))}d`;
      break;
    case 'days1':
      formattedDiff = `${Math.abs(diff).toFixed(1)}d`;
      break;
    case 'months':
      formattedDiff = `${Math.round(Math.abs(diff))} mo`;
      break;
    case 'months1':
      formattedDiff = `${Math.abs(diff).toFixed(1)} mo`;
      break;
    case 'minutes':
      formattedDiff = `${Math.round(Math.abs(diff))} min`;
      break;
    case 'ratio':
      formattedDiff = `${Math.abs(diff).toFixed(2)}×`;
      break;
    case 'count':
      formattedDiff = `${Math.round(Math.abs(diff))}`;
      break;
    case 'score':
      formattedDiff = Math.abs(diff) % 1 === 0 ? `${Math.round(Math.abs(diff))}` : Math.abs(diff).toFixed(1);
      break;
    default:
      formattedDiff = Math.abs(diff).toFixed(1);
  }

  let tone: 'good' | 'bad' | 'neutral' = 'neutral';
  if (polarity === 'higher') {
    tone = diff > 0 ? 'good' : 'bad';
  } else if (polarity === 'lower') {
    tone = diff < 0 ? 'good' : 'bad';
  } else if (polarity === 'band' && bandRange) {
    const mid = (bandRange[0] + bandRange[1]) / 2;
    const prevDist = Math.abs(previous - mid);
    const curDist = Math.abs(current - mid);
    tone = curDist < prevDist ? 'good' : curDist > prevDist ? 'bad' : 'neutral';
  }

  return {
    arrow,
    label: `${arrow} ${formattedDiff}`,
    tone,
  };
}

export function formatTimestamp(ts: string | null | undefined): string {
  if (!ts) return 'Unknown';
  const normalized = ts.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isStaleTimestamp(
  ts: string | null | undefined,
  referenceDate: Date = new Date('2026-12-08T00:00:00Z')
): boolean {
  if (!ts) return false;
  const normalized = ts.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return false;
  const diffDays = (referenceDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays > 35;
}

export function pickLatestRowPerPeriod<T extends BasePillarRow>(
  rows: T[],
  dateCol: string
): T[] {
  const byPeriod = new Map<string, T>();
  for (const row of rows) {
    const existing = byPeriod.get(row.Period1);
    if (!existing) {
      byPeriod.set(row.Period1, row);
      continue;
    }
    const existingTs = String(existing[dateCol] ?? '');
    const currentTs = String(row[dateCol] ?? '');
    if (currentTs > existingTs) {
      byPeriod.set(row.Period1, row);
    }
  }
  return Array.from(byPeriod.values()).sort((a, b) =>
    a.Period1.localeCompare(b.Period1)
  );
}

export const PILLAR_LABELS: Record<PillarId, string> = {
  cgo: 'CGO',
  coo: 'COO',
  cfo: 'CFO',
  chro: 'CHRO',
  cto: 'CTO',
};
