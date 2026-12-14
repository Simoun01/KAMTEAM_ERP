import { AlertTriangle, Clock, MessageSquareQuote } from 'lucide-react';
import { formatTargetLabel } from '../lib/exceptions';
import {
  computeDelta,
  formatTimestamp,
  formatValue,
  isStaleTimestamp,
} from '../lib/format';
import { extractNumericMetricValue, getStatus } from '../lib/rag';
import type {
  BasePillarRow,
  CommentaryRow,
  MetricConfig,
  PillarConfig,
  TargetsMap,
} from '../types/dashboard';
import { MetricChart } from './MetricChart';
import { RagBadge } from './RagBadge';

interface PillarViewProps {
  pillar: PillarConfig;
  selectedPeriod: string;
  history: BasePillarRow[];
  commentary: CommentaryRow | null;
  targets: TargetsMap;
  targetsByPeriod: Record<string, TargetsMap>;
  onSelectMetric: (metric: MetricConfig) => void;
}

export function PillarView({
  pillar,
  selectedPeriod,
  history,
  commentary,
  targets,
  targetsByPeriod,
  onSelectMetric,
}: PillarViewProps) {
  const idx = history.findIndex((r) => r.Period1 === selectedPeriod);
  const currentRow = idx >= 0 ? history[idx] : null;
  const prevRow = idx > 0 ? history[idx - 1] : null;
  const latestRow = history.length > 0 ? history[history.length - 1] : null;

  const updatedRaw = currentRow
    ? String(currentRow[pillar.dateColumn] ?? '')
    : latestRow
      ? String(latestRow[pillar.dateColumn] ?? '')
      : null;

  const latestRaw = latestRow ? String(latestRow[pillar.dateColumn] ?? '') : null;
  const isStale = isStaleTimestamp(latestRaw);

  return (
    <div className="space-y-6">
      {/* Department Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#B8B3A9]">
        <div className="space-y-1.5">
          <div className="font-mono text-xs font-medium text-[#625E57] uppercase tracking-[0.13em]">
            {pillar.code} // {pillar.shortName} · {pillar.roleTitle.toUpperCase()}
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#1A1917]">
            {pillar.roleTitle}{' '}
            <span className="font-serif italic font-normal text-[#B8420F]">
              report.
            </span>
          </h2>
          <p className="text-base text-[#625E57] max-w-2xl">{pillar.focus}</p>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#625E57] bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg px-3.5 py-2 shrink-0 self-start md:self-auto">
          <Clock className="h-3.5 w-3.5 text-[#625E57]" />
          <span>LAST UPDATED {formatTimestamp(updatedRaw)}</span>
          {isStale && (
            <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold bg-[#F2651F] text-[#1A1917]">
              <AlertTriangle className="h-3 w-3" />
              STALE
            </span>
          )}
        </div>
      </section>

      {/* Executive Commentary Box */}
      <section
        aria-label="Executive Commentary"
        className="bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg p-5"
      >
        {commentary ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#B8B3A9]/70">
              <div className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.12em] text-[#1A1917]">
                <MessageSquareQuote className="h-4 w-4 text-[#B8420F]" />
                <span>EXECUTIVE COMMENTARY</span>
                <span className="text-[#B8B3A9]" aria-hidden="true">·</span>
                <span className="text-[#625E57]">
                  {(commentary.Author1 ?? commentary.Role1).toUpperCase()} ({commentary.Role1})
                </span>
              </div>
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#625E57]">
                {formatTimestamp(commentary.CMTdate1)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
              <div className="space-y-1">
                <div className="font-mono text-[11px] font-medium text-[#625E57] uppercase tracking-[0.12em]">
                  WHY NUMBERS MOVED
                </div>
                <p className="text-[#1A1917] leading-relaxed">{commentary.Why1}</p>
              </div>
              <div className="space-y-1">
                <div className="font-mono text-[11px] font-medium text-[#B8420F] uppercase tracking-[0.12em]">
                  ACTION PLAN
                </div>
                <p className="text-[#1A1917] leading-relaxed">{commentary.Action1}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between font-mono text-xs uppercase tracking-[0.12em] text-[#625E57]">
            <span>
              NO COMMENTARY // AWAITING {pillar.shortName} UPDATE
            </span>
          </div>
        )}
      </section>

      {/* Empty State if current period has no row */}
      {!currentRow ? (
        <div className="bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg p-10 text-center">
          <p className="font-mono text-xs font-medium text-[#1A1917] uppercase tracking-[0.12em]">
            NO DATA // PERIOD {selectedPeriod} — AWAITING {pillar.shortName} SUBMISSION
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {pillar.sections.map((section) => (
            <section
              key={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg p-5 sm:p-6 space-y-5"
            >
              {/* Section Header */}
              <div className="flex flex-col lg:flex-row lg:items-baseline justify-between gap-2 pb-4 border-b border-[#B8B3A9]/70">
                <div>
                  <div className="font-mono text-[11px] font-medium text-[#625E57] uppercase tracking-[0.13em]">
                    {section.code} // {section.title.toUpperCase()}
                  </div>
                  <h3
                    id={`heading-${section.id}`}
                    className="text-xl font-bold tracking-tight text-[#1A1917] mt-0.5"
                  >
                    {section.title}
                  </h3>
                </div>
                <p className="text-xs text-[#625E57] max-w-xl">
                  <span className="font-medium text-[#1A1917]">Why the CEO cares: </span>
                  {section.whyCares}
                </p>
              </div>

              {/* KPI Tiles + Trend Chart */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {section.metrics.map((metric) => {
                    const val = extractNumericMetricValue(metric.key, currentRow);
                    const prevVal = extractNumericMetricValue(metric.key, prevRow);
                    const status = getStatus(metric.key, val, {
                      row: currentRow,
                      history,
                      targets,
                      period: selectedPeriod,
                    });
                    const bandRange: [number, number] | undefined =
                      metric.key === 'UtilizationPct1'
                        ? [70, 85]
                        : metric.key === 'CapacityVsDemand1'
                          ? [1.0, 1.2]
                          : undefined;

                    const delta = computeDelta(
                      val,
                      prevVal,
                      metric.format,
                      metric.polarity,
                      bandRange
                    );
                    const targetLabel = formatTargetLabel(metric.key, targets);

                    return (
                      <button
                        key={metric.key}
                        type="button"
                        onClick={() => onSelectMetric(metric)}
                        className="group flex flex-col justify-between text-left bg-[#F7F2E9] hover:border-[#1A1917] border border-[#B8B3A9] rounded-lg p-4 transition-colors focus-visible:outline-2 focus-visible:outline-[#1A1917]"
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#625E57] group-hover:text-[#1A1917]">
                            {metric.label}
                          </span>
                          <RagBadge status={status} compact />
                        </div>

                        <div className="my-3">
                          <div className="text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[#1A1917] tabular-nums leading-tight">
                            {formatValue(val, metric.format, currentRow)}
                          </div>
                          {metric.key === 'HeadcountPlanPct' && (
                            <div className="font-mono text-[11px] text-[#625E57] mt-1 tabular-nums">
                              {currentRow.ActualHeadcount1} actual / {currentRow.PlannedHeadcount1} planned
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 w-full pt-2.5 border-t border-[#B8B3A9]/60 font-mono text-[11px] text-[#625E57]">
                          <span className="tabular-nums truncate">
                            TARGET: {targetLabel}
                          </span>
                          {delta ? (
                            <span
                              className={`font-medium tabular-nums whitespace-nowrap shrink-0 ${
                                delta.tone === 'good'
                                  ? 'text-[#3F6B4A]'
                                  : delta.tone === 'bad'
                                    ? 'text-[#B8420F]'
                                    : 'text-[#625E57]'
                              }`}
                            >
                              {delta.label}
                            </span>
                          ) : (
                            <span className="text-[#B8420F] group-hover:text-[#1A1917]">
                              DETAIL →
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="xl:col-span-5 bg-[#F7F2E9] border border-[#B8B3A9] rounded-lg p-4 flex flex-col justify-between min-h-[240px]">
                  <MetricChart
                    chart={section.chart}
                    history={history}
                    selectedPeriod={selectedPeriod}
                    targetsByPeriod={targetsByPeriod}
                    currentTargets={targets}
                    heightClass="h-52"
                    testId={`chart-${section.id}`}
                  />
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
