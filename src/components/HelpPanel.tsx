import { useEffect, useState } from 'react';
import { PILLAR_MAP } from '../config/pillars';
import type { TabId } from '../types/dashboard';

// Guided Help for the CEO dashboard (same idea as erp/shared/ui/help.js in the other systems).
// Steps can point at a page element by CSS selector; it is outlined and scrolled into view.
// Only UI preferences are kept in localStorage (shared key with the ERP: erp.help.auto).

interface Step { t: string; d: string; sel?: string }
interface Guide { title: string; purpose: string; who: string; steps: Step[]; rules: string[] }

const PREF = 'erp.help.auto';

function guideFor(tab: TabId): Guide {
  if (tab === 'overview') {
    return {
      title: 'Overview',
      purpose: 'One page for the health of the whole company: every department\'s KPIs against your targets, and the exceptions that need you.',
      who: 'The CEO and the other chiefs (read-only).',
      steps: [
        { t: 'Pick the period', d: 'The PERIOD selector changes the month for every card and chart. Numbers are compared with the previous period.', sel: '#period-selector' },
        { t: 'Scan the department pillars', d: 'Each card is one department (CGO, COO, CFO, CHRO, CTO) with its green / amber / red counts. Click a card, or a name in the left menu, to open that department.', sel: 'section[aria-label="Department Health Pillars"]' },
        { t: 'Work the exceptions', d: 'Threshold Exceptions lists every metric that is off target. Use the filter to focus, then open the department to read why.', sel: '#exceptions-section' },
        { t: 'Jump straight to alerts', d: 'REVIEW ALERTS → in the top bar scrolls to the red items when there are any.' },
      ],
      rules: [
        'This dashboard is read-only. Numbers come from each chief\'s monthly KPI CLOSE in their own system.',
        'Targets are set by the CEO in each system\'s KPI CLOSE → TARGETS (CEO) tab.',
        'A missing number means that department has not published the period yet.',
      ],
    };
  }
  const p = PILLAR_MAP[tab];
  return {
    title: `${p.shortName} · ${p.roleTitle}`,
    purpose: `${p.focus} Every number here was published by the ${p.shortName} from their KPI CLOSE.`,
    who: 'The CEO and the other chiefs (read-only).',
    steps: [
      { t: 'Check the period', d: 'Make sure the PERIOD selector shows the month you want to discuss.', sel: '#period-selector' },
      { t: 'Read the commentary first', d: 'Executive Commentary is the chief\'s own explanation: WHY NUMBERS MOVED and the ACTION PLAN.', sel: 'section[aria-label="Executive Commentary"]' },
      { t: 'Go section by section', d: 'Each section groups related metrics and says why it matters. The badge on each metric is green / amber / red against your target.' },
      { t: 'Drill down', d: 'Click a metric to open its history chart against target. Close the panel with ✕ or Esc.' },
      { t: 'Back to the big picture', d: 'BACK TO OVERVIEW → returns to the company view.' },
    ],
    rules: [
      'Questions about a number go to the chief who published it; fixes happen in their system, not here.',
      'If a target looks wrong, change it in that system\'s KPI CLOSE → TARGETS (CEO).',
    ],
  };
}

export function HelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Guided help for this page"
      aria-haspopup="dialog"
      className="inline-flex items-center h-9 px-3 rounded-lg bg-[#1A1917] text-[#F7F2E9] font-mono text-xs font-medium uppercase tracking-[0.12em] hover:bg-[#33312d] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#F2651F]"
    >
      ? HELP
    </button>
  );
}

/** Decides whether the guide should open by itself on a first visit to this tab. */
export function shouldAutoOpen(tab: TabId): boolean {
  try {
    return localStorage.getItem(PREF) !== 'off' && !localStorage.getItem(`erp.help.seen.ceo.${tab}`);
  } catch {
    return false;
  }
}

export function HelpPanel({ tab, onClose }: { tab: TabId; onClose: () => void }) {
  const g = guideFor(tab);
  const [ix, setIx] = useState(0);
  const [auto, setAuto] = useState(() => {
    try { return localStorage.getItem(PREF) !== 'off'; } catch { return true; }
  });
  const step = g.steps[Math.min(ix, g.steps.length - 1)];
  const [found, setFound] = useState<boolean | null>(null);

  useEffect(() => { setIx(0); try { localStorage.setItem(`erp.help.seen.ceo.${tab}`, '1'); } catch { /* private mode */ } }, [tab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!step.sel) { setFound(null); return; }
    const el = document.querySelector<HTMLElement>(step.sel);
    setFound(!!el);
    if (!el) return;
    el.style.outline = '3px solid #F2651F';
    el.style.outlineOffset = '4px';
    el.style.borderRadius = '8px';
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return () => { el.style.outline = ''; el.style.outlineOffset = ''; el.style.borderRadius = ''; };
  }, [step]);

  const toggleAuto = (v: boolean) => { setAuto(v); try { localStorage.setItem(PREF, v ? 'on' : 'off'); } catch { /* ignore */ } };

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="Guided help"
      className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-[380px] bg-[#F7F2E9] border-l-[3px] border-[#F2651F] shadow-[-8px_0_24px_rgba(26,25,23,0.18)] flex flex-col text-[#1A1917]"
    >
      <div className="flex items-start justify-between gap-2 px-5 pt-4 pb-3 border-b border-[#B8B3A9]">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8420F]">GUIDED HELP // CEO DASHBOARD</div>
          <h2 className="text-lg font-bold mt-0.5">{g.title}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close help" autoFocus className="h-8 w-8 rounded-lg border border-[#B8B3A9] font-mono text-xs hover:bg-[#EFE8DB]">✕</button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        <p className="text-[15px] leading-snug">{g.purpose}</p>
        <p className="text-[13px] text-[#625E57]"><span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#1A1917]">WHO USES IT </span>{g.who}</p>

        <div className="bg-white border border-[#B8B3A9] rounded-lg p-3.5" aria-live="polite">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#625E57]">STEP {ix + 1} OF {g.steps.length}</div>
          <div className="flex gap-1 mt-1.5" aria-hidden="true">
            {g.steps.map((_, i) => (
              <span key={i} className={`w-[18px] h-1 rounded-sm ${i === ix ? 'bg-[#F2651F]' : i < ix ? 'bg-[#1A1917]' : 'bg-[#B8B3A9]'}`} />
            ))}
          </div>
          <h3 className="font-bold mt-2 mb-1">{step.t}</h3>
          <p className="text-sm">{step.d}</p>
          {found === true && <div className="mt-2.5 font-mono text-[11px] text-[#3F6B4A]">▸ OUTLINED ON THE PAGE</div>}
          {found === false && <div className="mt-2.5 font-mono text-[11px] text-[#625E57]">▸ NOT ON SCREEN RIGHT NOW (STILL LOADING, OR NOTHING TO SHOW THIS PERIOD)</div>}
        </div>

        <div className="flex justify-between">
          <button type="button" disabled={ix === 0} onClick={() => setIx(ix - 1)} className="h-8 px-3 rounded-lg border border-[#B8B3A9] font-mono text-[11px] uppercase tracking-[0.12em] disabled:opacity-40">← BACK</button>
          {ix < g.steps.length - 1 ? (
            <button type="button" onClick={() => setIx(ix + 1)} className="h-8 px-3 rounded-lg bg-[#1A1917] text-[#F7F2E9] font-mono text-[11px] uppercase tracking-[0.12em]">NEXT →</button>
          ) : (
            <button type="button" onClick={onClose} className="h-8 px-3 rounded-lg bg-[#1A1917] text-[#F7F2E9] font-mono text-[11px] uppercase tracking-[0.12em]">DONE ✓</button>
          )}
        </div>

        <div className="border-t border-[#B8B3A9] pt-2.5">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8420F]">RULES TO REMEMBER</div>
          <ul className="list-disc pl-5 mt-1.5 text-[13px] space-y-1">
            {g.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      </div>

      <label className="border-t border-[#B8B3A9] px-5 py-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
        <input type="checkbox" checked={auto} onChange={(e) => toggleAuto(e.target.checked)} />
        OPEN THE GUIDE ON PAGES I HAVEN'T SEEN
      </label>
    </aside>
  );
}
