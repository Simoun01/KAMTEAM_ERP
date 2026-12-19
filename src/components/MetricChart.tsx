import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { ChartConfiguration, Plugin } from 'chart.js';
import { formatValue } from '../lib/format';
import type {
  BasePillarRow,
  ChartConfig,
  MetricFormatType,
  TargetsMap,
} from '../types/dashboard';
import { FALLBACK_TARGETS } from '../config/thresholds';

interface MetricChartProps {
  chart: ChartConfig;
  history: BasePillarRow[];
  selectedPeriod: string;
  targetsByPeriod?: Record<string, TargetsMap>;
  currentTargets?: TargetsMap;
  heightClass?: string;
  testId?: string;
}

function formatAxisTick(value: number, format: MetricFormatType): string {
  switch (format) {
    case 'money':
    case 'burn': {
      const abs = Math.abs(value);
      const sign = value < 0 ? '-' : '';
      if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
      if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`;
      return `${sign}$${Math.round(abs)}`;
    }
    case 'money4':
      return `$${value.toFixed(3)}`;
    case 'pct':
      return `${value.toFixed(0)}%`;
    case 'pct2':
      return `${value.toFixed(2)}%`;
    case 'days':
    case 'days1':
      return `${value.toFixed(0)}d`;
    case 'ratio':
      return `${value.toFixed(1)}×`;
    default:
      return String(Math.round(value * 10) / 10);
  }
}

export function MetricChart({
  chart,
  history,
  selectedPeriod,
  targetsByPeriod,
  currentTargets,
  heightClass = 'h-56',
  testId,
}: MetricChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const instanceRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (instanceRef.current) {
      instanceRef.current.destroy();
      instanceRef.current = null;
    }

    if (history.length === 0) return;

    const labels = history.map((r) => r.Period1);
    const activeIdx = labels.indexOf(selectedPeriod);

    const commonPlugins: Plugin[] = [];
    if (chart.type === 'bandLine' && chart.bandMin !== undefined && chart.bandMax !== undefined) {
      const bandMin = chart.bandMin;
      const bandMax = chart.bandMax;
      commonPlugins.push({
        id: 'utilizationBand',
        beforeDatasetsDraw(c) {
          const { ctx, chartArea, scales } = c;
          const yScale = scales.y;
          if (!chartArea || !yScale) return;
          const yTop = yScale.getPixelForValue(bandMax);
          const yBottom = yScale.getPixelForValue(bandMin);
          ctx.save();
          ctx.fillStyle = 'rgba(184, 179, 169, 0.24)';
          ctx.fillRect(
            chartArea.left,
            yTop,
            chartArea.right - chartArea.left,
            yBottom - yTop
          );
          ctx.strokeStyle = '#B8B3A9';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(chartArea.left, yTop);
          ctx.lineTo(chartArea.right, yTop);
          ctx.moveTo(chartArea.left, yBottom);
          ctx.lineTo(chartArea.right, yBottom);
          ctx.stroke();
          ctx.restore();
        },
      });
    }

    let config: ChartConfiguration<'line'> | ChartConfiguration<'bar'>;

    if (chart.type === 'stacked100') {
      const inbound = history.map((r) => Number(r[chart.metricKeys[0]] ?? 0));
      const outbound = history.map((r) => Number(r[chart.metricKeys[1]] ?? 0));
      config = {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: chart.seriesLabels?.[0] ?? 'Inbound %',
              data: inbound,
              backgroundColor: labels.map((_, i) =>
                i === activeIdx ? '#F2651F' : '#1A1917'
              ),
              borderRadius: { topLeft: 0, topRight: 0, bottomLeft: 4, bottomRight: 4 },
            },
            {
              label: chart.seriesLabels?.[1] ?? 'Outbound %',
              data: outbound,
              backgroundColor: labels.map((_, i) =>
                i === activeIdx ? '#625E57' : '#B8B3A9'
              ),
              borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 },
            },
          ],
        },
        options: {
          animation: { duration: 150 },
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: {
              stacked: true,
              grid: { display: false },
              ticks: { font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 }, color: '#625E57' },
            },
            y: {
              stacked: true,
              min: 0,
              max: 100,
              grid: { color: 'rgba(184, 179, 169, 0.35)' },
              ticks: {
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
                callback: (v) => `${v}%`,
              },
            },
          },
          plugins: {
            legend: {
              display: true,
              position: 'bottom',
              labels: {
                boxWidth: 10,
                boxHeight: 10,
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
              },
            },
            tooltip: {
              backgroundColor: '#1A1917',
              titleColor: '#F7F2E9',
              bodyColor: '#EFE8DB',
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(1)}%`,
              },
            },
          },
        },
      };
    } else if (chart.type === 'bar') {
      const key = chart.metricKeys[0];
      const values = history.map((r) => Number(r[key] ?? 0));
      config = {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: chart.title,
              data: values,
              backgroundColor: values.map((v, i) => {
                if (v >= 3) return '#B8420F';
                if (v >= 1) return '#F2651F';
                return i === activeIdx ? '#1A1917' : '#B8B3A9';
              }),
              borderRadius: 4,
              maxBarThickness: 28,
            },
          ],
        },
        options: {
          animation: { duration: 150 },
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              grid: { display: false },
              ticks: { font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 }, color: '#625E57' },
            },
            y: {
              beginAtZero: true,
              suggestedMax: 3,
              grid: { color: 'rgba(184, 179, 169, 0.35)' },
              ticks: {
                stepSize: 1,
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
              },
            },
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#1A1917',
              titleColor: '#F7F2E9',
              bodyColor: '#EFE8DB',
              callbacks: {
                label: (ctx) => formatValue(ctx.parsed.y, chart.yFormat),
              },
            },
          },
        },
      };
    } else if (chart.type === 'forecast') {
      const [baseKey, bestKey, worstKey] = chart.metricKeys;
      config = {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: chart.seriesLabels?.[1] ?? 'Best Case',
              data: history.map((r) => Number(r[bestKey] ?? 0)),
              borderColor: '#625E57',
              borderWidth: 1.75,
              borderDash: [5, 4],
              tension: 0.2,
              pointRadius: 2.5,
              pointBackgroundColor: '#625E57',
            },
            {
              label: chart.seriesLabels?.[0] ?? 'Base Case',
              data: history.map((r) => Number(r[baseKey] ?? 0)),
              borderColor: '#1A1917',
              borderWidth: 2.25,
              tension: 0.2,
              pointRadius: labels.map((_, i) => (i === activeIdx ? 6 : 3)),
              pointBorderWidth: labels.map((_, i) => (i === activeIdx ? 2 : 1)),
              pointBorderColor: '#F7F2E9',
              pointBackgroundColor: labels.map((_, i) =>
                i === activeIdx ? '#F2651F' : '#1A1917'
              ),
            },
            {
              label: chart.seriesLabels?.[2] ?? 'Worst Case',
              data: history.map((r) => Number(r[worstKey] ?? 0)),
              borderColor: '#B8420F',
              borderWidth: 1.75,
              borderDash: [5, 4],
              tension: 0.2,
              pointRadius: 2.5,
              pointBackgroundColor: '#B8420F',
            },
          ],
        },
        options: {
          animation: { duration: 150 },
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: {
              grid: { display: false },
              ticks: { font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 }, color: '#625E57' },
            },
            y: {
              grid: { color: 'rgba(184, 179, 169, 0.35)' },
              ticks: {
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
                callback: (v) => formatAxisTick(Number(v), chart.yFormat),
              },
            },
          },
          plugins: {
            legend: {
              display: true,
              position: 'bottom',
              labels: {
                boxWidth: 12,
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
              },
            },
            tooltip: {
              backgroundColor: '#1A1917',
              titleColor: '#F7F2E9',
              bodyColor: '#EFE8DB',
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${formatValue(ctx.parsed.y, chart.yFormat)}`,
              },
            },
          },
        },
      };
    } else if (chart.type === 'multiLine') {
      const [key1, key2] = chart.metricKeys;
      config = {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: chart.seriesLabels?.[0] ?? key1,
              data: history.map((r) => Number(r[key1] ?? 0)),
              borderColor: '#1A1917',
              backgroundColor: 'rgba(26, 25, 23, 0.04)',
              fill: false,
              borderWidth: 2.25,
              tension: 0.2,
              pointRadius: labels.map((_, i) => (i === activeIdx ? 6 : 3)),
              pointBorderWidth: labels.map((_, i) => (i === activeIdx ? 2 : 1)),
              pointBorderColor: '#F7F2E9',
              pointBackgroundColor: labels.map((_, i) =>
                i === activeIdx ? '#F2651F' : '#1A1917'
              ),
            },
            {
              label: chart.seriesLabels?.[1] ?? key2,
              data: history.map((r) => Number(r[key2] ?? 0)),
              borderColor: '#625E57',
              borderDash: [5, 4],
              borderWidth: 1.75,
              tension: 0.2,
              pointRadius: labels.map((_, i) => (i === activeIdx ? 4.5 : 2)),
              pointBackgroundColor: '#625E57',
            },
          ],
        },
        options: {
          animation: { duration: 150 },
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: {
              grid: { display: false },
              ticks: { font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 }, color: '#625E57' },
            },
            y: {
              grid: { color: 'rgba(184, 179, 169, 0.35)' },
              ticks: {
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
                callback: (v) => formatAxisTick(Number(v), chart.yFormat),
              },
            },
          },
          plugins: {
            legend: {
              display: true,
              position: 'bottom',
              labels: {
                boxWidth: 12,
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
              },
            },
            tooltip: {
              backgroundColor: '#1A1917',
              titleColor: '#F7F2E9',
              bodyColor: '#EFE8DB',
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${formatValue(ctx.parsed.y, chart.yFormat)}`,
              },
            },
          },
        },
      };
    } else {
      const key = chart.metricKeys[0];
      const values = history.map((r) => Number(r[key] ?? 0));

      let targetSeries: number[] | null = null;
      if (chart.targetKey) {
        targetSeries = history.map((r) => {
          const periodTarget = targetsByPeriod?.[r.Period1]?.[chart.targetKey!];
          return (
            periodTarget ??
            currentTargets?.[chart.targetKey!] ??
            FALLBACK_TARGETS[chart.targetKey!] ??
            0
          );
        });
      } else if (chart.staticTarget !== undefined) {
        targetSeries = history.map(() => chart.staticTarget!);
      }

      const datasets: ChartConfiguration<'line'>['data']['datasets'] = [
        {
          label: chart.title,
          data: values,
          borderColor: '#1A1917',
          fill: false,
          borderWidth: 2,
          tension: 0.2,
          pointRadius: labels.map((_, i) => (i === activeIdx ? 6 : 3)),
          pointBorderWidth: labels.map((_, i) => (i === activeIdx ? 2 : 1)),
          pointBorderColor: '#F7F2E9',
          pointBackgroundColor: labels.map((_, i) =>
            i === activeIdx ? '#F2651F' : '#1A1917'
          ),
        },
      ];

      if (targetSeries) {
        datasets.push({
          label: 'Target',
          data: targetSeries,
          borderColor: '#625E57',
          borderWidth: 1.5,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
        });
      }

      config = {
        type: 'line',
        data: { labels, datasets },
        plugins: commonPlugins,
        options: {
          animation: { duration: 150 },
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: {
              grid: { display: false },
              ticks: { font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 }, color: '#625E57' },
            },
            y: {
              suggestedMin:
                chart.type === 'bandLine' ? 50 : key === 'AvailabilityPct1' ? 99.8 : undefined,
              suggestedMax:
                chart.type === 'bandLine' ? 100 : key === 'AvailabilityPct1' ? 100 : undefined,
              grid: { color: 'rgba(184, 179, 169, 0.35)' },
              ticks: {
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
                callback: (v) => formatAxisTick(Number(v), chart.yFormat),
              },
            },
          },
          plugins: {
            legend: {
              display: Boolean(targetSeries),
              position: 'bottom',
              labels: {
                boxWidth: 12,
                font: { family: 'Space Grotesk, Arial, sans-serif', size: 11 },
                color: '#625E57',
              },
            },
            tooltip: {
              backgroundColor: '#1A1917',
              titleColor: '#F7F2E9',
              bodyColor: '#EFE8DB',
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${formatValue(ctx.parsed.y, chart.yFormat)}`,
              },
            },
          },
        },
      };
    }

    instanceRef.current = new Chart(canvas, config as ChartConfiguration);

    return () => {
      if (instanceRef.current) {
        instanceRef.current.destroy();
        instanceRef.current = null;
      }
    };
  }, [chart, history, selectedPeriod, targetsByPeriod, currentTargets]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-medium uppercase tracking-[0.03em] text-[#1A1917] truncate">
          {chart.title}
        </span>
        <span className="text-xs text-[#625E57] uppercase tracking-[0.03em] tabular-nums shrink-0">
          {history.length} PERIODS
        </span>
      </div>
      <div className={`relative w-full ${heightClass}`} data-testid={testId}>
        <canvas ref={canvasRef} aria-label={chart.title} role="img" />
      </div>
    </div>
  );
}
