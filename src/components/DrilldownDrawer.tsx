import { useEffect, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import { PILLAR_MAP } from '../config/pillars';
import { THRESHOLDS } from '../config/thresholds';
import { formatTargetLabel } from '../lib/exceptions';
import { computeDelta, formatValue } from '../lib/format';
import { extractNumericMetricValue, getRuleSummary, getStatus } from '../lib/rag';
import type {
  BasePillarRow,
  ChartConfig,
  MetricConfig,
  TargetsMap,
} from '../types/dashboard';
import { MetricChart } from './MetricChart';
import { RagBadge } from './RagBadge';

interface DrilldownDrawerProps {
  metric: MetricConfig | null;
  history: BasePillarRow[];
  selectedPeriod: string;
  targets: TargetsMap;
  targetsByPeriod: Record<string, TargetsMap>;
  onClose: () => void;
  onSelectMetric: (metric: MetricConfig) => void;
}

export function DrilldownDrawer({
  metric,
  history,
  selectedPeriod,
  targets,
  targetsByPeriod,
  onClose,
  onSelectMetric,
}: DrilldownDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!metric) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [metric, onClose]);

  const contextInfo = useMemo(() => {
    if (!metric) return null;
    const pillar = PILLAR_MAP[metric.pillar];
    const section = pillar.sections.find((s) => s.id === metric.sectionId);
    const siblings = section ? section.metrics.filter((m) => m.key !== metric.key) : [];
    const idx = history.findIndex((r) => r.Period1 === selectedPeriod);
    const currentRow = idx >= 0 ? history[idx] : null;
    return { pillar, section, siblings, currentRow };
  }, [metric, history, selectedPeriod]);

  if (!metric || !contextInfo) return null;

  const { pillar, section, siblings, currentRow } = contextInfo;
  const currentVal = extractNumericMetricValue(metric.key, currentRow);
  const currentStatus = getStatus(metric.key, currentVal, {
    row: currentRow,
    history,
    targets,
    period: selectedPeriod,
  });

  const rule = THRESHOLDS[metric.key];
  const drillChart: ChartConfig =
    metric.key === 'ChannelMix'
      ? {
          type: 'stacked100',
          title: 'Inbound vs Outbound Share (%)',
          metricKeys: ['InboundPct1', 'OutboundPct1'],
          seriesLabels: ['Inbound %', 'Outbound %'],
          yFormat: 'pct',
        }
      : metric.key === 'HeadcountPlanPct'
        ? {
            type: 'multiLine',
            title: 'Actual vs Planned Headcount',
            metricKeys: ['ActualHeadcount1', 'PlannedHeadcount1'],
            seriesLabels: ['Actual', 'Planned'],
            yFormat: 'count',
          }
        : metric.key === 'UtilizationPct1'
          ? {
              type: 'bandLine',
              title: `${metric.label} (70–85% Band)`,
              metricKeys: ['UtilizationPct1'],
              bandMin: 70,
              bandMax: 85,
              yFormat: 'pct',
            }
          : metric.format === 'text'
            ? section?.chart ?? {
                type: 'line',
                title: metric.label,
                metricKeys: [metric.key],
                yFormat: 'count',
              }
            : {
                type: 'line',
                title: `${metric.label} — Full Period Trend`,
                metricKeys: [metric.key],
                targetKey: rule?.targetKey,
                staticTarget: rule?.staticTarget,
                yFormat: metric.format,
              };

  const rowsNewestFirst = [...history].reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drilldown-title"
    >
      <div
        className="fixed inset-0 bg-[#1A1917]/50"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl bg-[#F7F2E9] h-full border-l border-[#B8B3A9] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#B8B3A9] bg-[#EFE8DB] shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="font-mono text-xs font-medium text-[#B8420F] uppercase tracking-[0.12em]">
              {pillar.shortName} // {section?.code} {section?.title.toUpperCase()}
            </div>
            <h2
              id="drilldown-title"
              className="text-2xl font-bold tracking-tight text-[#1A1917] truncate"
            >
              {metric.label}
            </h2>
            <div className="font-mono text-xs text-[#625E57]">
              {metric.table}.{metric.column}
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close drill-down panel"
            className="p-2 rounded-lg text-[#1A1917] hover:bg-[#F7F2E9] border border-transparent hover:border-[#B8B3A9] focus-visible:outline-2 focus-visible:outline-[#1A1917] shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {/* Current Value + Threshold Rule */}
          <div className="bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#625E57]">
                  SELECTED PERIOD ({selectedPeriod})
                </div>
                <div className="text-4xl font-bold tracking-[-0.02em] text-[#1A1917] tabular-nums mt-0.5">
                  {formatValue(currentVal, metric.format, currentRow)}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <RagBadge status={currentStatus} />
                <span className="font-mono text-xs text-[#625E57] tabular-nums">
                  TARGET: {formatTargetLabel(metric.key, targets)}
                </span>
              </div>
            </div>

            <div className="pt-2.5 border-t border-[#B8B3A9]/70 text-xs text-[#625E57]">
              <span className="font-semibold text-[#1A1917]">Threshold rule: </span>
              {getRuleSummary(metric.key)}
            </div>
          </div>

          {/* Enlarged Trend Chart */}
          {metric.format !== 'text' && (
            <div className="bg-[#F7F2E9] border border-[#B8B3A9] rounded-lg p-4">
              <MetricChart
                chart={drillChart}
                history={history}
                selectedPeriod={selectedPeriod}
                targetsByPeriod={targetsByPeriod}
                currentTargets={targets}
                heightClass="h-64"
                testId="drilldown-chart"
              />
            </div>
          )}

          {/* Period History Table */}
          <div className="space-y-2.5">
            <h3 className="font-mono text-xs font-medium uppercase tracking-[0.12em] text-[#1A1917]">
              PERIOD HISTORY ({history.length} PERIODS)
            </h3>
            <div className="bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F2E9] border-b border-[#B8B3A9] font-mono text-[11px] font-medium text-[#625E57] uppercase tracking-[0.12em]">
                    <th className="py-2.5 px-3.5">Period</th>
                    <th className="py-2.5 px-3.5 text-right">Value</th>
                    <th className="py-2.5 px-3.5 text-right">Target</th>
                    <th className="py-2.5 px-3.5 text-right">MoM</th>
                    <th className="py-2.5 px-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B8B3A9]/50 text-xs">
                  {rowsNewestFirst.map((row) => {
                    const rowIdx = history.findIndex((r) => r.Period1 === row.Period1);
                    const prevRow = rowIdx > 0 ? history[rowIdx - 1] : null;
                    const rowVal = extractNumericMetricValue(metric.key, row);
                    const prevVal = extractNumericMetricValue(metric.key, prevRow);
                    const rowTargets = targetsByPeriod[row.Period1] ?? targets;
                    const status = getStatus(metric.key, rowVal, {
                      row,
                      history,
                      targets: rowTargets,
                      period: row.Period1,
                    });
                    const delta = computeDelta(
                      rowVal,
                      prevVal,
                      metric.format,
                      metric.polarity,
                      metric.key === 'UtilizationPct1' ? [70, 85] : undefined
                    );
                    const isSelected = row.Period1 === selectedPeriod;

                    return (
                      <tr
                        key={row.Period1}
                        className={isSelected ? 'bg-[#F2651F]/15 font-medium' : ''}
                      >
                        <td className="py-2.5 px-3.5 font-mono text-[#1A1917] tabular-nums">
                          {row.Period1}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-[#1A1917] tabular-nums">
                          {formatValue(rowVal, metric.format, row)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono text-[#625E57] tabular-nums">
                          {formatTargetLabel(metric.key, rowTargets)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {delta ? (
                            <span
                              className={
                                delta.tone === 'good'
                                  ? 'text-[#3F6B4A] font-medium'
                                  : delta.tone === 'bad'
                                    ? 'text-[#B8420F] font-medium'
                                    : 'text-[#625E57]'
                              }
                            >
                              {delta.label}
                            </span>
                          ) : (
                            <span className="text-[#625E57]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-right">
                          <RagBadge status={status} compact />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Sibling Metrics in Same Report Section */}
          {siblings.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="font-mono text-xs font-medium uppercase tracking-[0.12em] text-[#1A1917]">
                RELATED IN {section?.title.toUpperCase()}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {siblings.map((sib) => {
                  const sibVal = extractNumericMetricValue(sib.key, currentRow);
                  const sibStatus = getStatus(sib.key, sibVal, {
                    row: currentRow,
                    history,
                    targets,
                    period: selectedPeriod,
                  });
                  return (
                    <button
                      key={sib.key}
                      type="button"
                      onClick={() => onSelectMetric(sib)}
                      className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#EFE8DB] border border-[#B8B3A9] hover:border-[#1A1917] text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1A1917]"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#625E57] truncate">
                          {sib.label}
                        </div>
                        <div className="font-mono text-sm font-semibold text-[#1A1917] tabular-nums mt-0.5">
                          {formatValue(sibVal, sib.format, currentRow)}
                        </div>
                      </div>
                      <RagBadge status={sibStatus} compact />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
