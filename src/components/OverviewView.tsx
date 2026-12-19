import { Eye } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PILLARS } from '../config/pillars';
import { formatTargetLabel, type PillarHealthSummary } from '../lib/exceptions';
import { computeDelta, formatValue } from '../lib/format';
import { extractNumericMetricValue, getStatus } from '../lib/rag';
import type {
  BasePillarRow,
  ExceptionItem,
  MetricConfig,
  PillarId,
  TargetsMap,
} from '../types/dashboard';
import { RagBadge } from './RagBadge';

interface OverviewViewProps {
  selectedPeriod: string;
  historiesByPillar: Record<PillarId, BasePillarRow[]>;
  targets: TargetsMap;
  summaries: Record<PillarId, PillarHealthSummary>;
  exceptions: ExceptionItem[];
  totals: { green: number; amber: number; red: number; totalRated: number };
  onSelectPillar: (pillar: PillarId) => void;
  onInspectMetric: (metric: MetricConfig) => void;
}

interface HeadlineSpec {
  metricKey: string;
  label: string;
  caption?: (row: BasePillarRow | null, targets: TargetsMap) => string;
}

const HEADLINES_BY_PILLAR: Record<PillarId, [HeadlineSpec, HeadlineSpec]> = {
  cgo: [
    {
      metricKey: 'NetNewRev1',
      label: 'Net New Revenue',
      caption: (_row, targets) => `Target ${formatTargetLabel('NetNewRev1', targets)}`,
    },
    {
      metricKey: 'PipelineRatio1',
      label: 'Pipeline Coverage',
      caption: () => 'Target 3.0–4.0×',
    },
  ],
  coo: [
    {
      metricKey: 'OTDPct1',
      label: 'On-Time Delivery',
      caption: () => 'Target ≥ 95%',
    },
    {
      metricKey: 'UtilizationPct1',
      label: 'Team Utilization',
      caption: () => 'Band 70–85%',
    },
  ],
  cfo: [
    {
      metricKey: 'RunwayMonths1',
      label: 'Cash Runway',
      caption: (row) =>
        row ? `Cash ${formatValue(Number(row.CashOnHand1), 'money')}` : 'Liquidity',
    },
    {
      metricKey: 'GrossMarginPct1',
      label: 'Gross Margin',
      caption: () => 'Target ≥ 50%',
    },
  ],
  chro: [
    {
      metricKey: 'HeadcountPlanPct',
      label: 'Headcount vs Plan',
      caption: (row) =>
        row
          ? `${row.ActualHeadcount1} / ${row.PlannedHeadcount1} plan`
          : 'Target ≥ 95%',
    },
    {
      metricKey: 'RegretTurnoverPct1',
      label: 'Regret Turnover',
      caption: () => 'Target ≤ 5%',
    },
  ],
  cto: [
    {
      metricKey: 'AvailabilityPct1',
      label: 'Availability SLA',
      caption: () => 'Target ≥ 99.9%',
    },
    {
      metricKey: 'OpenCritVulns1',
      label: 'Open Crit Vulns',
      caption: () => 'Target 0 open',
    },
  ],
};

function findMetricConfig(pillarId: PillarId, metricKey: string): MetricConfig {
  const pillar = PILLARS.find((p) => p.id === pillarId)!;
  for (const sec of pillar.sections) {
    const found = sec.metrics.find((m) => m.key === metricKey);
    if (found) return found;
  }
  return pillar.sections[0].metrics[0];
}

export function OverviewView({
  selectedPeriod,
  historiesByPillar,
  targets,
  summaries,
  exceptions,
  totals,
  onSelectPillar,
  onInspectMetric,
}: OverviewViewProps) {
  const [exceptionFilter, setExceptionFilter] = useState<'red' | 'all'>('red');

  const redExceptions = useMemo(
    () => exceptions.filter((e) => e.status === 'R'),
    [exceptions]
  );

  const visibleExceptions =
    exceptionFilter === 'red' ? redExceptions : exceptions;

  return (
    <div className="space-y-8">
      {/* Executive Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#B8B3A9]">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#625E57] uppercase tracking-[0.03em]">
            CEO · OVERVIEW · {selectedPeriod}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.05] text-[#1A1917]">
            Five pillars.{' '}
            <span className="font-serif italic font-normal text-[#B8420F]">
              One view.
            </span>
          </h1>
          <p className="text-base text-[#625E57] leading-relaxed">
            How every department is doing, and what needs you. Click a card to open it.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-x-4 gap-y-2 text-xs uppercase tracking-[0.03em] text-[#625E57] bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg px-4 py-2.5 shrink-0">
          <span className="font-medium text-[#1A1917] tabular-nums">
            {totals.totalRated} RATED
          </span>
          <span className="hidden sm:inline text-[#B8B3A9]" aria-hidden="true">·</span>
          <span className="tabular-nums text-[#3F6B4A] font-medium">
            {totals.green} ON TRACK
          </span>
          <span className="hidden sm:inline text-[#B8B3A9]" aria-hidden="true">·</span>
          <span className="tabular-nums text-[#1A1917] font-medium">
            {totals.amber} WATCH
          </span>
          <span className="hidden sm:inline text-[#B8B3A9]" aria-hidden="true">·</span>
          <span className="tabular-nums text-[#B8420F] font-medium">
            {totals.red} OFF TRACK
          </span>
          {totals.red > 0 && (
            <button
              type="button"
              onClick={() => document.getElementById('exceptions-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md bg-[#F2651F] text-[#1A1917] text-[13px] font-medium uppercase whitespace-nowrap cursor-pointer hover:bg-[#e3591a] focus-visible:outline-3 focus-visible:outline-[#1A1917]"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              REVIEW ALERTS ({totals.red})
            </button>
          )}
        </div>
      </section>

      {/* Five Pillar Cards */}
      <section aria-label="Department Health Pillars">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-5">
          {PILLARS.map((pillar, pillarIdx) => {
            const history = historiesByPillar[pillar.id] ?? [];
            const idx = history.findIndex((r) => r.Period1 === selectedPeriod);
            const currentRow = idx >= 0 ? history[idx] : null;
            const prevRow = idx > 0 ? history[idx - 1] : null;
            const summary = summaries[pillar.id];
            const headlines = HEADLINES_BY_PILLAR[pillar.id];

            const total = Math.max(summary?.totalRated ?? 1, 1);
            const gPct = ((summary?.green ?? 0) / total) * 100;
            const aPct = ((summary?.amber ?? 0) / total) * 100;
            const rPct = ((summary?.red ?? 0) / total) * 100;

            const spanClass =
              pillarIdx < 3
                ? 'xl:col-span-2'
                : pillarIdx === 4
                  ? 'md:col-span-2 xl:col-span-3'
                  : 'xl:col-span-3';

            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => onSelectPillar(pillar.id)}
                aria-label={`Open ${pillar.shortName} ${pillar.roleTitle} report`}
                className={`group flex flex-col justify-between text-left bg-[#EFE8DB] border border-[#B8B3A9] hover:border-[#1A1917] rounded-lg p-5 transition-colors focus-visible:outline-2 focus-visible:outline-[#1A1917] ${spanClass}`}
              >
                <div className="w-full">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[#625E57] uppercase tracking-[0.03em]">
                        {pillar.shortName}
                      </div>
                      <h3 className="text-lg font-bold tracking-tight text-[#1A1917] mt-0.5">
                        {pillar.roleTitle}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium uppercase tracking-[0.03em] text-[#B8420F] group-hover:text-[#1A1917] transition-colors whitespace-nowrap shrink-0 mt-0.5">
                      <span>OPEN</span>
                    </span>
                  </div>
                  <p className="text-xs text-[#625E57] mt-1.5 line-clamp-2">
                    {pillar.focus}
                  </p>

                  {/* 2 Headline Metrics */}
                  <div className="grid grid-cols-2 gap-4 mt-4 pt-4 pb-4 border-t border-b border-[#B8B3A9]/70">
                    {headlines.map((spec) => {
                      const metricCfg = findMetricConfig(pillar.id, spec.metricKey);
                      const val = extractNumericMetricValue(spec.metricKey, currentRow);
                      const prevVal = extractNumericMetricValue(spec.metricKey, prevRow);
                      const status = getStatus(spec.metricKey, val, {
                        row: currentRow,
                        history,
                        targets,
                        period: selectedPeriod,
                      });
                      const delta = computeDelta(
                        val,
                        prevVal,
                        metricCfg.format,
                        metricCfg.polarity,
                        spec.metricKey === 'UtilizationPct1' ? [70, 85] : undefined
                      );

                      return (
                        <div key={spec.metricKey} className="min-w-0 space-y-1.5">
                          <div className="text-xs font-medium uppercase tracking-[0.03em] text-[#625E57] truncate">
                            {spec.label}
                          </div>
                          <div className="text-2xl sm:text-[28px] font-bold tracking-[-0.02em] text-[#1A1917] tabular-nums truncate">
                            {formatValue(val, metricCfg.format, currentRow)}
                          </div>
                          <div className="flex items-center justify-between gap-2 min-h-[22px]">
                            <RagBadge status={status} compact />
                            {delta && (
                              <span
                                className={`text-xs tabular-nums whitespace-nowrap shrink-0 font-medium ${
                                  delta.tone === 'good'
                                    ? 'text-[#3F6B4A]'
                                    : delta.tone === 'bad'
                                      ? 'text-[#B8420F]'
                                      : 'text-[#625E57]'
                                }`}
                              >
                                {delta.label}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#625E57] truncate pt-0.5">
                            {spec.caption ? spec.caption(currentRow, targets) : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Health Distribution Bar */}
                <div className="w-full pt-3.5 space-y-2">
                  <div
                    className="h-1.5 w-full bg-[#F7F2E9] border border-[#B8B3A9]/50 rounded overflow-hidden flex"
                    aria-hidden="true"
                  >
                    <div
                      className="bg-[#3F6B4A] h-full"
                      style={{ width: `${gPct}%` }}
                    />
                    <div
                      className="bg-[#F2651F] h-full"
                      style={{ width: `${aPct}%` }}
                    />
                    <div
                      className="bg-[#B8420F] h-full"
                      style={{ width: `${rPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs uppercase tracking-[0.03em] text-[#625E57] tabular-nums">
                    <span>
                      {summary?.green ?? 0} on track · {summary?.amber ?? 0} watch · {summary?.red ?? 0} off track
                    </span>
                    <span>{summary?.totalRated ?? 0} RATED</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Cross-Pillar Exceptions Table */}
      <section id="exceptions-section" className="space-y-4 scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold tracking-tight text-[#1A1917] mt-0.5">
              Threshold Exceptions
            </h3>
            <p className="text-xs text-[#625E57] mt-0.5">
              Numbers that missed their target in {selectedPeriod}. Click one to see its past months.
            </p>
          </div>

          <div
            className="inline-flex items-center p-1 bg-[#EFE8DB] rounded-lg border border-[#B8B3A9] self-start sm:self-auto"
            role="group"
            aria-label="Filter exceptions"
          >
            <button
              type="button"
              onClick={() => setExceptionFilter('red')}
              className={`px-3 py-1.5 rounded text-xs uppercase tracking-[0.03em] font-medium transition-colors whitespace-nowrap ${
                exceptionFilter === 'red'
                  ? 'bg-[#1A1917] text-[#F7F2E9]'
                  : 'text-[#625E57] hover:text-[#1A1917]'
              }`}
            >
              OFF TRACK ({redExceptions.length})
            </button>
            <button
              type="button"
              onClick={() => setExceptionFilter('all')}
              className={`px-3 py-1.5 rounded text-xs uppercase tracking-[0.03em] font-medium transition-colors whitespace-nowrap ${
                exceptionFilter === 'all'
                  ? 'bg-[#1A1917] text-[#F7F2E9]'
                  : 'text-[#625E57] hover:text-[#1A1917]'
              }`}
            >
              ALL EXCEPTIONS ({exceptions.length})
            </button>
          </div>
        </div>

        <div className="bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg overflow-hidden">
          {visibleExceptions.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-xs font-medium text-[#3F6B4A] uppercase tracking-[0.03em]">
                NOTHING OFF TRACK · {selectedPeriod}
              </p>
              <p className="text-sm text-[#625E57] mt-1">
                All rated executive metrics are within acceptable thresholds for this period.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#B8B3A9] bg-[#F7F2E9] text-xs font-medium text-[#625E57] uppercase tracking-[0.03em]">
                    <th className="py-3 px-4 whitespace-nowrap">Pillar</th>
                    <th className="py-3 px-4">Metric</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Current</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Target</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">MoM Change</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B8B3A9]/50 text-sm">
                  {visibleExceptions.map((item) => (
                    <tr
                      key={`${item.pillar}-${item.metric.key}`}
                      className="hover:bg-[#F7F2E9]/70 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectPillar(item.pillar)}
                          className="text-xs font-semibold uppercase tracking-[0.03em] text-[#B8420F] hover:text-[#1A1917] hover:underline"
                        >
                          {item.pillarShort}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#1A1917]">
                          {item.metric.label}
                        </div>
                        <div className="text-xs text-[#625E57]">
                          {item.sectionTitle}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#1A1917] tabular-nums whitespace-nowrap">
                        {item.formattedValue}
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-[#625E57] tabular-nums whitespace-nowrap">
                        {item.targetLabel}
                      </td>
                      <td className="py-3 px-4 text-right text-xs tabular-nums whitespace-nowrap">
                        {item.deltaText ? (
                          <span
                            className={
                              item.deltaTone === 'good'
                                ? 'text-[#3F6B4A] font-medium'
                                : item.deltaTone === 'bad'
                                  ? 'text-[#B8420F] font-medium'
                                  : 'text-[#625E57]'
                            }
                          >
                            {item.deltaText}
                          </span>
                        ) : (
                          <span className="text-[#625E57]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <RagBadge status={item.status} compact />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectMetric(item.metric)}
                          className="inline-flex items-center gap-1 text-xs font-medium uppercase tracking-[0.03em] text-[#B8420F] hover:text-[#1A1917] focus-visible:outline-2 focus-visible:outline-[#1A1917] rounded px-1.5 py-1"
                        >
                          <span>VIEW DETAIL</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
