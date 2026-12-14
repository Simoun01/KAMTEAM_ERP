import { Menu } from 'lucide-react';
import { PILLAR_MAP } from '../config/pillars';
import type { TabId } from '../types/dashboard';
import { HelpButton } from './HelpPanel';

interface TopBarProps {
  activeTab: TabId;
  periods: string[];
  selectedPeriod: string;
  onChangePeriod: (period: string) => void;
  onSelectTab: (tab: TabId) => void;
  onOpenMobileMenu: () => void;
  totalRedCount: number;
  onOpenHelp: () => void;
}

export function TopBar({
  activeTab,
  periods,
  selectedPeriod,
  onChangePeriod,
  onSelectTab,
  onOpenMobileMenu,
  totalRedCount,
  onOpenHelp,
}: TopBarProps) {
  const breadcrumb =
    activeTab === 'overview'
      ? '00 // OVERVIEW'
      : `${PILLAR_MAP[activeTab].code} // ${PILLAR_MAP[activeTab].shortName} · ${PILLAR_MAP[activeTab].roleTitle}`;

  const scrollToExceptions = () => {
    const el = document.getElementById('exceptions-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#F7F2E9]/95 backdrop-blur-xs border-b border-[#B8B3A9] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-[#1A1917] hover:bg-[#EFE8DB] focus-visible:outline-2 focus-visible:outline-[#1A1917]"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="hidden sm:inline font-mono text-xs uppercase tracking-[0.12em] text-[#625E57] whitespace-nowrap">
            CEO DASHBOARD
          </span>
          <span className="hidden sm:inline text-[#B8B3A9]" aria-hidden="true">
            /
          </span>
          <h1 className="font-mono text-xs sm:text-[13px] font-medium uppercase tracking-[0.12em] text-[#1A1917] truncate">
            {breadcrumb}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <label
            htmlFor="period-selector"
            className="hidden sm:inline font-mono text-[11px] uppercase tracking-[0.12em] text-[#625E57] whitespace-nowrap"
          >
            Period
          </label>
          <select
            id="period-selector"
            value={selectedPeriod}
            onChange={(e) => onChangePeriod(e.target.value)}
            aria-label="Select reporting period"
            className="h-9 rounded-lg border border-[#B8B3A9] bg-[#EFE8DB] px-2.5 pr-7 font-mono text-xs font-medium text-[#1A1917] tabular-nums focus:border-[#1A1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1917]/20"
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <span className="hidden xl:inline font-mono text-[11px] uppercase tracking-[0.12em] text-[#625E57] whitespace-nowrap">
            VS PREVIOUS PERIOD
          </span>
        </div>

        {activeTab === 'overview' ? (
          totalRedCount > 0 ? (
            <button
              type="button"
              onClick={scrollToExceptions}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#F2651F] text-[#1A1917] font-mono text-xs font-medium uppercase tracking-[0.12em] hover:bg-[#e15916] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1A1917]"
            >
              <span>REVIEW ALERTS ({totalRedCount})</span>
              <span aria-hidden="true">→</span>
            </button>
          ) : null
        ) : (
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#B8B3A9] bg-[#EFE8DB] text-[#1A1917] font-mono text-xs font-medium uppercase tracking-[0.12em] hover:bg-[#E7DEC9] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1A1917]"
          >
            <span>BACK TO OVERVIEW →</span>
          </button>
        )}
        <HelpButton onClick={onOpenHelp} />
      </div>
    </header>
  );
}
