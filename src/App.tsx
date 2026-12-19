import { useEffect, useMemo, useState } from 'react';
import { PILLAR_MAP } from './config/pillars';
import { DrilldownDrawer } from './components/DrilldownDrawer';
import { helpForTab, startHelp } from './components/HelpPanel';
import { OverviewView } from './components/OverviewView';
import { PillarView } from './components/PillarView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { computePillarSummariesAndExceptions } from './lib/exceptions';
import {
  getCommentary,
  getHistory,
  getPeriods,
  getTargets,
} from './services/api';
import type {
  BasePillarRow,
  CommentaryRow,
  MetricConfig,
  PillarId,
  TabId,
  TargetsMap,
} from './types/dashboard';

const EMPTY_HISTORIES: Record<PillarId, BasePillarRow[]> = {
  cgo: [],
  coo: [],
  cfo: [],
  chro: [],
  cto: [],
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [periods, setPeriods] = useState<string[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('');
  const [isLive, setIsLive] = useState<boolean>(false);
  const [historiesByPillar, setHistoriesByPillar] =
    useState<Record<PillarId, BasePillarRow[]>>(EMPTY_HISTORIES);
  const [targetsByPeriod, setTargetsByPeriod] = useState<Record<string, TargetsMap>>({});
  const [commentary, setCommentary] = useState<CommentaryRow | null>(null);
  const [drilldownMetric, setDrilldownMetric] = useState<MetricConfig | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [helpReady, setHelpReady] = useState<boolean>(false);

  // Guided help opens by itself the first time a page is visited (after data has loaded).
  useEffect(() => {
    if (!loading && helpReady) helpForTab(activeTab);
  }, [loading, helpReady, activeTab]);

  useEffect(() => {
    startHelp((tab) => {
      setActiveTab(tab);
      window.scrollTo({ top: 0 });
    }).then(() => setHelpReady(true));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        setLoading(true);
        const { periods: loadedPeriods, live } = await getPeriods();
        if (cancelled) return;
        setIsLive(live);
        setPeriods(loadedPeriods);
        const initialPeriod = loadedPeriods[0] ?? '2026-12';
        setSelectedPeriod(initialPeriod);

        const [cgo, coo, cfo, chro, cto] = await Promise.all([
          getHistory('cgo'),
          getHistory('coo'),
          getHistory('cfo'),
          getHistory('chro'),
          getHistory('cto'),
        ]);
        if (cancelled) return;
        setHistoriesByPillar({ cgo, coo, cfo, chro, cto });

        const targetEntries = await Promise.all(
          loadedPeriods.map(async (p) => [p, await getTargets(p)] as const)
        );
        if (cancelled) return;
        setTargetsByPeriod(Object.fromEntries(targetEntries));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load executive data');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'overview' || !selectedPeriod) {
      setCommentary(null);
      return;
    }
    let cancelled = false;
    getCommentary(activeTab, selectedPeriod).then((row) => {
      if (!cancelled) setCommentary(row);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedPeriod]);

  const currentTargets = useMemo(
    () => targetsByPeriod[selectedPeriod] ?? {},
    [targetsByPeriod, selectedPeriod]
  );

  const { summaries, exceptions, totals } = useMemo(
    () =>
      computePillarSummariesAndExceptions(
        historiesByPillar,
        selectedPeriod,
        currentTargets
      ),
    [historiesByPillar, selectedPeriod, currentTargets]
  );

  const handleSelectTab = (tab: TabId) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex kam-dot-grid text-[#1A1917]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        summaries={summaries}
        totalRedCount={totals.red}
        isLive={isLive}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          periods={periods}
          selectedPeriod={selectedPeriod}
          onChangePeriod={setSelectedPeriod}
          onSelectTab={handleSelectTab}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          totalRedCount={totals.red}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7">
          {loading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
              <div className="h-20 bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className={`h-60 bg-[#EFE8DB] border border-[#B8B3A9] rounded-lg animate-pulse ${
                      n <= 3 ? 'xl:col-span-2' : 'xl:col-span-3'
                    }`}
                  />
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="bg-[#EFE8DB] border border-[#B8420F] rounded-lg p-8 text-center">
              <p className="font-mono text-xs font-semibold text-[#B8420F] uppercase tracking-[0.12em]">
                DATA LOAD ERROR
              </p>
              <p className="text-sm text-[#625E57] mt-1">{error}</p>
            </div>
          ) : activeTab === 'overview' ? (
            <OverviewView
              selectedPeriod={selectedPeriod}
              historiesByPillar={historiesByPillar}
              targets={currentTargets}
              summaries={summaries}
              exceptions={exceptions}
              totals={totals}
              onSelectPillar={(p) => handleSelectTab(p)}
              onInspectMetric={(m) => setDrilldownMetric(m)}
            />
          ) : (
            <PillarView
              pillar={PILLAR_MAP[activeTab]}
              selectedPeriod={selectedPeriod}
              history={historiesByPillar[activeTab] ?? []}
              commentary={commentary}
              targets={currentTargets}
              targetsByPeriod={targetsByPeriod}
              onSelectMetric={(m) => setDrilldownMetric(m)}
            />
          )}
        </main>

        <footer className="border-t border-[#B8B3A9] bg-[#EFE8DB] px-4 sm:px-6 lg:px-8 py-4 font-mono text-[11px] uppercase tracking-[0.12em] text-[#625E57]">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>KAM TEAM // CEO DASHBOARD V1.0</span>
            <span>
              SOLVING BUSINESS PROBLEMS WITH THE POWER OF PEOPLE + AI.
            </span>
          </div>
        </footer>
      </div>

      <DrilldownDrawer
        metric={drilldownMetric}
        history={drilldownMetric ? historiesByPillar[drilldownMetric.pillar] ?? [] : []}
        selectedPeriod={selectedPeriod}
        targets={currentTargets}
        targetsByPeriod={targetsByPeriod}
        onClose={() => setDrilldownMetric(null)}
        onSelectMetric={(m) => setDrilldownMetric(m)}
      />
    </div>
  );
}
