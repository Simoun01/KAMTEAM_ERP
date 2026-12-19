import { LogOut, Menu } from 'lucide-react';
import { logout, type Me } from '../services/api';
import { HelpButton } from './HelpPanel';

// The dark bar across the top, same as the other ERP systems (erp/shared/ui/core.js renderShell).

const SYSTEM_LABELS: Record<string, string> = {
  ceo: 'CEO DASHBOARD',
  cgo: 'CGO · GROWTH',
  coo: 'COO · DELIVERY',
  cfo: 'CFO · FINANCE',
  chro: 'CHRO · PEOPLE',
  cto: 'CTO · SYSTEMS',
  portal: 'CLIENT PORTAL',
};

interface TopBarProps {
  me: Me | null;
  isLive: boolean;
  periods: string[];
  selectedPeriod: string;
  onChangePeriod: (period: string) => void;
  onToggleMobileMenu: () => void;
}

const SELECT =
  'h-[34px] min-w-0 rounded-md border border-[#625E57] bg-[#1A1917] px-2 text-[13px] text-[#F7F2E9] focus-visible:outline-3 focus-visible:outline-[#F2651F]';

export function TopBar({ me, isLive, periods, selectedPeriod, onChangePeriod, onToggleMobileMenu }: TopBarProps) {
  const systems = (me?.systems ?? []).filter((s) => SYSTEM_LABELS[s]);

  return (
    <header className="sticky top-0 z-30 h-14 shrink-0 bg-[#1A1917] text-[#F7F2E9] px-3 sm:px-4 flex items-center gap-2.5 sm:gap-4 tracking-[0.03em]">
      <button
        type="button"
        onClick={onToggleMobileMenu}
        aria-label="Menu"
        className="lg:hidden p-1.5 -ml-1 rounded-md hover:bg-[#35332f] focus-visible:outline-3 focus-visible:outline-[#F2651F]"
      >
        <Menu className="h-5 w-5" />
      </button>
      <img src="kam-team-lockup-reversed.png" alt="KAM TEAM" className="h-[26px] w-auto" />
      <span className="hidden md:inline text-[13px] whitespace-nowrap">CEO · DASHBOARD</span>
      {!isLive && (
        <span className="hidden sm:inline text-[11px] px-2 py-0.5 rounded bg-[#F2651F] text-[#1A1917]">SAMPLE DATA</span>
      )}
      <span className="flex-1" />

      {systems.length > 1 && (
        <select
          aria-label="Switch system"
          value="ceo"
          onChange={(e) => {
            location.href = `../${e.target.value}/`;
          }}
          className={`hidden sm:block ${SELECT}`}
        >
          {systems.map((s) => (
            <option key={s} value={s}>
              {SYSTEM_LABELS[s]}
            </option>
          ))}
        </select>
      )}
      {/* no month published yet: an empty box would only confuse */}
      {periods.length > 0 && (
      <select
        id="period-selector"
        aria-label="Period"
        title="Period"
        value={selectedPeriod}
        onChange={(e) => onChangePeriod(e.target.value)}
        className={`${SELECT} tabular-nums`}
      >
        {periods.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      )}
      <HelpButton />
      {me && (
        <span className="hidden xl:inline max-w-[240px] truncate text-[11px] uppercase text-[#EFE8DB]" title="Signed in">
          {me.Unamefull1}
          {me.title ? ` · ${me.title}` : ''}
        </span>
      )}
      {me && (
        <button
          type="button"
          onClick={() => logout(me.csrf)}
          aria-label="Log out"
          className="inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-md border border-[#625E57] text-xs font-medium whitespace-nowrap cursor-pointer hover:bg-[#35332f] focus-visible:outline-3 focus-visible:outline-[#F2651F]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">LOG OUT</span>
        </button>
      )}
    </header>
  );
}
