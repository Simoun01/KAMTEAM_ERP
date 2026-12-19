import { pickLatestRowPerPeriod } from '../lib/format';
import type {
  BasePillarRow,
  CommentaryRow,
  MockDatabase,
  OverviewRow,
  PillarId,
  TargetsMap,
} from '../types/dashboard';

const DATE_COLUMN_BY_PILLAR: Record<PillarId, string> = {
  cgo: 'CGOdate1',
  coo: 'COOdate1',
  cfo: 'CFOdate1',
  chro: 'CHROdate1',
  cto: 'CTOdate1',
};

let apiMode: 'unknown' | 'live' | 'mock' = 'unknown';
let cachedMockDb: MockDatabase | null = null;
let mockLoadPromise: Promise<MockDatabase> | null = null;

export function isLiveMode(): boolean {
  return apiMode === 'live';
}

async function tryPhpEndpoint<T>(url: string): Promise<{ ok: true; data: T } | null> {
  if (apiMode === 'mock') {
    return null;
  }
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    // The dashboard lives in /erp/ceo/ and uses the ERP login: never fall back to sample data
    // for a signed-out or unauthorised user; send them to the login page instead.
    if (res.status === 401) {
      location.href = `../auth/?next=${encodeURIComponent(location.pathname + location.hash)}`;
      return new Promise<never>(() => {});
    }
    if (res.status === 403) {
      location.href = '../auth/';
      return new Promise<never>(() => {});
    }
    if (!res.ok) {
      return null;
    }
    const contentType = res.headers.get('content-type') ?? '';
    const text = await res.text();
    const trimmed = text.trim();
    if (trimmed.startsWith('<?php') || trimmed.startsWith('<!') || !trimmed.startsWith('{')) {
      return null;
    }
    if (!contentType.includes('application/json') && !trimmed.startsWith('{')) {
      return null;
    }
    const parsed = JSON.parse(trimmed) as { ok?: boolean; data?: T };
    if (parsed && parsed.ok === true && 'data' in parsed) {
      apiMode = 'live';
      return { ok: true, data: parsed.data as T };
    }
    return null;
  } catch {
    return null;
  }
}

async function loadMockDb(): Promise<MockDatabase> {
  if (cachedMockDb) return cachedMockDb;
  if (!mockLoadPromise) {
    mockLoadPromise = fetch('data/mock.json')
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load mock data (${res.status})`);
        }
        return res.json() as Promise<MockDatabase>;
      })
      .then((db) => {
        cachedMockDb = db;
        return db;
      });
  }
  return mockLoadPromise;
}

export async function getPeriods(): Promise<{ periods: string[]; live: boolean }> {
  const liveRes = await tryPhpEndpoint<string[]>('api/periods.php');
  if (liveRes) {
    return { periods: liveRes.data, live: true };
  }
  apiMode = 'mock';
  const db = await loadMockDb();
  const periodSet = new Set<string>(db.periods ?? []);
  for (const pillar of ['cgo', 'coo', 'cfo', 'chro', 'cto'] as PillarId[]) {
    for (const row of db[pillar] ?? []) {
      if (row.Period1) periodSet.add(row.Period1);
    }
  }
  const periods = Array.from(periodSet).sort((a, b) => b.localeCompare(a));
  return { periods, live: false };
}

export async function getHistory<T extends BasePillarRow = BasePillarRow>(
  pillar: PillarId
): Promise<T[]> {
  const liveRes = await tryPhpEndpoint<T[]>(
    `api/history.php?pillar=${encodeURIComponent(pillar)}`
  );
  if (liveRes) {
    return liveRes.data;
  }
  apiMode = 'mock';
  const db = await loadMockDb();
  const rows = (db[pillar] ?? []) as unknown as T[];
  return pickLatestRowPerPeriod(rows, DATE_COLUMN_BY_PILLAR[pillar]);
}

export async function getPillar<T extends BasePillarRow = BasePillarRow>(
  pillar: PillarId,
  period: string
): Promise<T | null> {
  const liveRes = await tryPhpEndpoint<T | null>(
    `api/pillar.php?pillar=${encodeURIComponent(pillar)}&period=${encodeURIComponent(period)}`
  );
  if (liveRes) {
    return liveRes.data;
  }
  apiMode = 'mock';
  const history = await getHistory<T>(pillar);
  return history.find((r) => r.Period1 === period) ?? null;
}

export async function getOverview(period: string): Promise<OverviewRow | null> {
  const liveRes = await tryPhpEndpoint<OverviewRow | null>(
    `api/overview.php?period=${encodeURIComponent(period)}`
  );
  if (liveRes) {
    return liveRes.data;
  }
  apiMode = 'mock';
  const [cgo, coo, cfo, chro, cto] = await Promise.all([
    getPillar('cgo', period),
    getPillar('coo', period),
    getPillar('cfo', period),
    getPillar('chro', period),
    getPillar('cto', period),
  ]);
  if (!cgo && !coo && !cfo && !chro && !cto) return null;

  return {
    Period1: period,
    NetNewRev1: Number(cgo?.NetNewRev1 ?? 0),
    PipelineRatio1: Number(cgo?.PipelineRatio1 ?? 0),
    WinRatePct1: Number(cgo?.WinRatePct1 ?? 0),
    LtvCacRatio1: Number(cgo?.LtvCacRatio1 ?? 0),
    NRRPct1: Number(cgo?.NRRPct1 ?? 0),
    OTDPct1: Number(coo?.OTDPct1 ?? 0),
    UtilizationPct1: Number(coo?.UtilizationPct1 ?? 0),
    CSATScore1: Number(coo?.CSATScore1 ?? 0),
    VendorRiskAlerts1: Number(coo?.VendorRiskAlerts1 ?? 0),
    CashOnHand1: Number(cfo?.CashOnHand1 ?? 0),
    RunwayMonths1: Number(cfo?.RunwayMonths1 ?? 0),
    GrossMarginPct1: Number(cfo?.GrossMarginPct1 ?? 0),
    EBITDA1: Number(cfo?.EBITDA1 ?? 0),
    ForecastBase1: Number(cfo?.ForecastBase1 ?? 0),
    ActualHeadcount1: Number(chro?.ActualHeadcount1 ?? 0),
    PlannedHeadcount1: Number(chro?.PlannedHeadcount1 ?? 0),
    RegretTurnoverPct1: Number(chro?.RegretTurnoverPct1 ?? 0),
    RevPerEmployee1: Number(chro?.RevPerEmployee1 ?? 0),
    ENPSScore1: Number(chro?.ENPSScore1 ?? 0),
    AvailabilityPct1: Number(cto?.AvailabilityPct1 ?? 0),
    CriticalIncidents1: Number(cto?.CriticalIncidents1 ?? 0),
    OnTimeFeaturePct1: Number(cto?.OnTimeFeaturePct1 ?? 0),
    OpenCritVulns1: Number(cto?.OpenCritVulns1 ?? 0),
    CloudSpend1: Number(cto?.CloudSpend1 ?? 0),
  };
}

export async function getCommentary(
  pillar: PillarId,
  period: string
): Promise<CommentaryRow | null> {
  const liveRes = await tryPhpEndpoint<CommentaryRow | null>(
    `api/commentary.php?pillar=${encodeURIComponent(pillar)}&period=${encodeURIComponent(period)}`
  );
  if (liveRes) {
    return liveRes.data;
  }
  apiMode = 'mock';
  const db = await loadMockDb();
  const matches = (db.commentary ?? []).filter(
    (c) => c.Pillar1 === pillar && c.Period1 === period
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => String(b.CMTdate1).localeCompare(String(a.CMTdate1)));
  return matches[0];
}

export async function getTargets(period: string): Promise<TargetsMap> {
  const liveRes = await tryPhpEndpoint<TargetsMap>(
    `api/targets.php?period=${encodeURIComponent(period)}`
  );
  if (liveRes) {
    return liveRes.data;
  }
  apiMode = 'mock';
  const db = await loadMockDb();
  return db.targets?.[period] ?? {};
}

/** The signed-in person (name, systems, CSRF token), or null in the sample-data preview. */
export interface Me {
  Uid1: number;
  Unamefull1: string;
  title: string | null;
  systems: string[];
  csrf: string;
}

export async function getMe(): Promise<Me | null> {
  try {
    const res = await fetch('../auth/api/me.php', { credentials: 'same-origin' });
    const j = (await res.json()) as { ok?: boolean; data?: Me };
    return j.ok && j.data ? j.data : null;
  } catch {
    return null;
  }
}

/** Ends the session, like LOG OUT in the other systems, then shows the sign-in page. */
export async function logout(csrf: string): Promise<void> {
  try {
    await fetch('../auth/api/logout.php?action=logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ action: 'logout' }),
    });
  } catch {
    /* the sign-in page opens anyway */
  }
  location.href = '../auth/';
}
