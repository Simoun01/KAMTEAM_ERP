import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  DollarSign,
  LayoutGrid,
  Users,
  X,
} from 'lucide-react';
import { PILLARS } from '../config/pillars';
import type { PillarHealthSummary } from '../lib/exceptions';
import type { PillarId, TabId } from '../types/dashboard';

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  summaries: Record<PillarId, PillarHealthSummary>;
  totalRedCount: number;
  isLive: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PILLAR_ICONS: Record<PillarId, typeof BarChart3> = {
  cgo: BarChart3,
  coo: Activity,
  cfo: DollarSign,
  chro: Users,
  cto: Cpu,
};

export function Sidebar({
  activeTab,
  onSelectTab,
  summaries,
  totalRedCount,
  isLive,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [logoError, setLogoError] = useState(false);

  const handleSelect = (tab: TabId) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-[#1A1917] text-[#EFE8DB] border-r border-[#33302B]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-[#2D2A26] shrink-0">
        {!logoError ? (
          <img
            src="kam-team-lockup-reversed.png"
            alt="KAM Team"
            className="h-8 w-auto"
            referrerPolicy="no-referrer"
            onError={() => setLogoError(true)}
          />
        ) : (
          <div
            className="h-8 w-[120px] border border-[#B8B3A9] rounded flex items-center justify-center font-mono text-xs text-[#EFE8DB]"
            aria-label="KAM Team Logo"
          >
            KAM TEAM
          </div>
        )}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-[#B8B3A9] hover:text-[#F7F2E9] hover:bg-[#2A2824]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav
        aria-label="Executive Pillars"
        className="flex-1 overflow-y-auto px-3 py-5 space-y-1"
      >
        <div className="px-3 pb-2 font-mono text-[11px] font-medium text-[#B8B3A9] uppercase tracking-[0.12em]">
          Control
        </div>

        <button
          type="button"
          onClick={() => handleSelect('overview')}
          aria-current={activeTab === 'overview' ? 'page' : undefined}
          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg font-mono text-xs uppercase tracking-[0.12em] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#F2651F] ${
            activeTab === 'overview'
              ? 'bg-[#F2651F] text-[#1A1917] font-semibold'
              : 'text-[#EFE8DB] hover:bg-[#272521] font-medium'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <LayoutGrid className="h-4 w-4 shrink-0" />
            <span>00 // OVERVIEW</span>
          </span>
          {totalRedCount > 0 && (
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                activeTab === 'overview' ? 'text-[#1A1917]' : 'text-[#F2651F]'
              }`}
            >
              {totalRedCount}
            </span>
          )}
        </button>

        <div className="px-3 pt-5 pb-2 font-mono text-[11px] font-medium text-[#B8B3A9] uppercase tracking-[0.12em]">
          Pillars
        </div>

        {PILLARS.map((pillar) => {
          const Icon = PILLAR_ICONS[pillar.id];
          const summary = summaries[pillar.id];
          const isActive = activeTab === pillar.id;
          return (
            <button
              key={pillar.id}
              type="button"
              onClick={() => handleSelect(pillar.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg font-mono text-xs uppercase tracking-[0.12em] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#F2651F] ${
                isActive
                  ? 'bg-[#F2651F] text-[#1A1917] font-semibold'
                  : 'text-[#EFE8DB] hover:bg-[#272521] font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {pillar.code} // {pillar.shortName}
                </span>
              </span>
              {summary && summary.red > 0 && (
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isActive ? 'text-[#1A1917]' : 'text-[#F2651F]'
                  }`}
                  title={`${summary.red} off-track`}
                >
                  {summary.red}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-[#2D2A26] text-xs space-y-1.5 shrink-0">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.12em]">
          <span className="text-[#B8B3A9]">Status</span>
          <span className={isLive ? 'text-[#EFE8DB]' : 'text-[#F2651F]'}>
            {isLive ? '● LIVE' : '● OFFLINE'}
          </span>
        </div>
        {!isLive && (
          <div className="inline-block font-mono text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 rounded bg-[#F2651F] text-[#1A1917] font-medium">
            SAMPLE DATA
          </div>
        )}
        {isLive && (
          <a
            href="../auth/?choose=1"
            className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[#EFE8DB] hover:text-[#F2651F] pt-1"
          >
            ERP SYSTEMS · LOG OUT →
          </a>
        )}
        <div className="font-mono text-[10px] text-[#B8B3A9] tracking-[0.1em] uppercase pt-0.5">
          KAM TEAM // BRAND PACK V1.0
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1A1917]/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 w-64 max-w-[80vw] h-full">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
