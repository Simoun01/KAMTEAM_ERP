import { Banknote, Filter, Folder, House, Settings, Users } from 'lucide-react';
import type { PillarId, TabId } from '../types/dashboard';

// The left menu, same look as the other ERP systems (erp/shared/ui/erp.css .nav): a picture and the words, no numbers.

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ITEMS: { id: 'overview' | PillarId; label: string; Icon: typeof House }[] = [
  { id: 'overview', label: 'OVERVIEW', Icon: House },
  { id: 'cgo', label: 'CGO · GROWTH', Icon: Filter },
  { id: 'coo', label: 'COO · DELIVERY', Icon: Folder },
  { id: 'cfo', label: 'CFO · FINANCE', Icon: Banknote },
  { id: 'chro', label: 'CHRO · PEOPLE', Icon: Users },
  { id: 'cto', label: 'CTO · SYSTEMS', Icon: Settings },
];

export function Sidebar({ activeTab, onSelectTab, mobileOpen, onCloseMobile }: SidebarProps) {
  const nav = (
    <nav aria-label="Pages" className="h-full overflow-y-auto bg-[#1A1917] border-t border-[#3a3835] px-2 py-3">
      {ITEMS.map(({ id, label, Icon }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              onSelectTab(id);
              onCloseMobile();
            }}
            aria-current={active ? 'page' : undefined}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 mb-0.5 rounded-md text-left text-[13px] leading-tight tracking-[0.03em] cursor-pointer focus-visible:outline-3 focus-visible:outline-[#F2651F] ${
              active ? 'bg-[#F2651F] text-[#1A1917]' : 'text-[#F7F2E9] hover:bg-[#35332f]'
            }`}
          >
            <Icon className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-14 h-[calc(100vh-3.5rem)]">{nav}</aside>
      {mobileOpen && (
        <div className="fixed inset-x-0 top-14 bottom-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-[#1A1917]/60" onClick={onCloseMobile} aria-hidden="true" />
          <div className="relative w-[248px] max-w-[80vw] h-full">{nav}</div>
        </div>
      )}
    </>
  );
}
