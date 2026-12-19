import { PILLAR_MAP } from '../config/pillars';
import type { TabId } from '../types/dashboard';
import { helpAfterRoute, initHelp, openHelp } from '../../erp/shared/ui/help.js';

// Guided Help for the CEO dashboard: the same window as every other ERP system (erp/shared/ui/help.js, help.css).
// Its texts are in erp/shared/ui/help-content.js: INTRO.ceo, 'ceo.overview' and 'ceo.<department>'.

const MODULES = [
  { id: 'overview', label: 'OVERVIEW' },
  ...Object.entries(PILLAR_MAP).map(([id, p]) => ({ id, label: `${p.shortName} · ${p.roleTitle}` })),
];

const helpApp: Record<string, unknown> = { system: 'ceo', me: null, modules: MODULES, current: null, canAny: () => true };

/** Who is signed in: the choice "open by itself" is kept per person. Without PHP (preview) it is kept per browser. */
export async function startHelp(openPage: (tab: TabId) => void): Promise<void> {
  helpApp.openPage = openPage;
  try {
    const res = await fetch('../auth/api/me.php', { credentials: 'same-origin' });
    const j = await res.json();
    helpApp.me = j.ok ? j.data : null;
  } catch {
    helpApp.me = null;
  }
  helpApp.me ??= { previewRole: 'CEO' };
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
      className="help-btn inline-flex items-center h-9 px-3 rounded-lg bg-[#F2651F] text-[#1A1917] text-xs font-semibold uppercase whitespace-nowrap shrink-0 hover:bg-[#e3591a] focus-visible:outline-2 focus-visible:outline-[#1A1917]"
    >
      HELP
    </button>
  );
}
