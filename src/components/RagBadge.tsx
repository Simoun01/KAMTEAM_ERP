import type { RagStatus } from '../types/dashboard';

interface RagBadgeProps {
  status: RagStatus;
  compact?: boolean;
}

export function RagBadge({ status, compact = false }: RagBadgeProps) {
  const pad = compact ? 'px-1.5 py-0.5' : 'px-2 py-0.5';

  if (!status) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded border border-[#B8B3A9] bg-[#F7F2E9] text-[#625E57] font-mono text-[11px] font-medium tracking-[0.12em] uppercase whitespace-nowrap shrink-0 ${pad}`}
      >
        <span>—</span>
        <span>TREND</span>
      </span>
    );
  }

  if (status === 'G') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded border border-[#3F6B4A]/35 bg-[#F7F2E9] text-[#3F6B4A] font-mono text-[11px] font-medium tracking-[0.12em] uppercase whitespace-nowrap shrink-0 ${pad}`}
      >
        <span aria-hidden="true" className="text-[9px] leading-none">
          ●
        </span>
        <span>ON TRACK</span>
      </span>
    );
  }

  if (status === 'A') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded bg-[#F2651F] text-[#1A1917] font-mono text-[11px] font-medium tracking-[0.12em] uppercase whitespace-nowrap shrink-0 ${pad}`}
      >
        <span aria-hidden="true" className="text-[9px] leading-none">
          ▲
        </span>
        <span>WATCH</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded bg-[#B8420F] text-[#F7F2E9] font-mono text-[11px] font-medium tracking-[0.12em] uppercase whitespace-nowrap shrink-0 ${pad}`}
    >
      <span aria-hidden="true" className="text-[9px] leading-none">
        ■
      </span>
      <span>OFF TRACK</span>
    </span>
  );
}
