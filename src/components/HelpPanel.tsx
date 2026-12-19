import { CircleHelp } from 'lucide-react';
import { PILLAR_MAP } from '../config/pillars';
import type { Me } from '../services/api';
import type { TabId } from '../types/dashboard';
import { helpAfterRoute, initHelp, openHelp } from '../../erp/shared/ui/help.js';

// Guided Help for the CEO dashboard: the same window as every other ERP system (erp/shared/ui/help.js, help.css).
// Its texts are in erp/shared/ui/help-content.js: INTRO.ceo, 'ceo.overview' and 'ceo.<department>'.

const MODULES = [
  { id: 'overview', label: 'OVERVIEW' },
  ...Object.entries(PILLAR_MAP).map(([id, p]) => ({ id, label: `${p.shortName} · ${p.roleTitle}` })),
];

const helpApp: Record<string, unknown> = { system: 'ceo', me: null, modules: MODULES, current: null, canAny: () => true };

/** me = who is signed in: the choice "open by itself" is kept per person (per browser in the preview). */
export function startHelp(me: Me | null, openPage: (tab: TabId) => void): void {
  helpApp.openPage = openPage;
  helpApp.me = me ?? { previewRole: 'CEO' };
  initHelp(helpApp);
}

/** Call after a page is on screen: opens the welcome or the page guide on a first visit. */
export function helpForTab(tab: TabId): void {
  helpApp.current = MODULES.find((m) => m.id === tab);
  helpAfterRoute();
}

export function HelpButton() {
  return (
    <button
      type="button"
      onClick={() => openHelp()}
      title="How this page works (?)"
      aria-haspopup="dialog"
      className="help-btn inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-md bg-[#F2651F] text-[#1A1917] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#e3591a] focus-visible:outline-3 focus-visible:outline-[#F7F2E9]"
    >
      <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
      HELP
    </button>
  );
}
