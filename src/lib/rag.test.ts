import test from 'node:test';
import assert from 'node:assert/strict';
import { getStatus, extractNumericMetricValue } from './rag';
import type { BasePillarRow } from '../types/dashboard';

const makeHistory = (vals: Array<{ Period1: string; [k: string]: number | string }>): BasePillarRow[] =>
  vals.map((v, i) => ({ Uid1: 1, ...v, _idx: i }));

test('target-relative higher is better (NetNewRev1)', () => {
  const row: BasePillarRow = { Uid1: 2, Period1: '2026-12', NetNewRev1: 420000 };
  const targets = { NetNewRev1: 420000 };
  assert.equal(getStatus('NetNewRev1', 420000, { row, history: [row], targets }), 'G');
  assert.equal(getStatus('NetNewRev1', 390000, { row, history: [row], targets }), 'A');
  assert.equal(getStatus('NetNewRev1', 350000, { row, history: [row], targets }), 'R');
});

test('target-relative lower is better (CAC1)', () => {
  const row: BasePillarRow = { Uid1: 2, Period1: '2026-12', CAC1: 14500 };
  const targets = { CAC1: 14500 };
  assert.equal(getStatus('CAC1', 14500, { row, history: [row], targets }), 'G');
  assert.equal(getStatus('CAC1', 16000, { row, history: [row], targets }), 'A');
  assert.equal(getStatus('CAC1', 17850, { row, history: [row], targets }), 'R');
});

test('band threshold (UtilizationPct1 & CapacityVsDemand1)', () => {
  const row: BasePillarRow = { Uid1: 3, Period1: '2026-12' };
  assert.equal(getStatus('UtilizationPct1', 78.5, { row, history: [row] }), 'G');
  assert.equal(getStatus('UtilizationPct1', 65.0, { row, history: [row] }), 'A');
  assert.equal(getStatus('UtilizationPct1', 88.0, { row, history: [row] }), 'A');
  assert.equal(getStatus('UtilizationPct1', 93.2, { row, history: [row] }), 'R');
  assert.equal(getStatus('UtilizationPct1', 55.0, { row, history: [row] }), 'R');

  assert.equal(getStatus('CapacityVsDemand1', 1.05, { row, history: [row] }), 'G');
  assert.equal(getStatus('CapacityVsDemand1', 0.94, { row, history: [row] }), 'A');
  assert.equal(getStatus('CapacityVsDemand1', 1.30, { row, history: [row] }), 'A');
  assert.equal(getStatus('CapacityVsDemand1', 0.85, { row, history: [row] }), 'R');
});

test('FreeCashFlow1 consecutive negative periods rule', () => {
  const history = makeHistory([
    { Period1: '2026-07', FreeCashFlow1: 50000 },
    { Period1: '2026-08', FreeCashFlow1: -15000 },
    { Period1: '2026-09', FreeCashFlow1: -22000 },
    { Period1: '2026-10', FreeCashFlow1: 10000 },
  ]);
  assert.equal(
    getStatus('FreeCashFlow1', 50000, { row: history[0], history, period: '2026-07' }),
    'G'
  );
  assert.equal(
    getStatus('FreeCashFlow1', -15000, { row: history[1], history, period: '2026-08' }),
    'A'
  );
  assert.equal(
    getStatus('FreeCashFlow1', -22000, { row: history[2], history, period: '2026-09' }),
    'R'
  );
  assert.equal(
    getStatus('FreeCashFlow1', 10000, { row: history[3], history, period: '2026-10' }),
    'G'
  );
});

test('MoM spike thresholds (TicketVolume1 +20%, AIComputeSpend1 +25%)', () => {
  const history = makeHistory([
    { Period1: '2026-11', TicketVolume1: 150, AIComputeSpend1: 6000 },
    { Period1: '2026-12', TicketVolume1: 185, AIComputeSpend1: 8100 },
  ]);
  assert.equal(
    getStatus('TicketVolume1', 185, { row: history[1], history, period: '2026-12' }),
    'A'
  );
  assert.equal(
    getStatus('TicketVolume1', 165, { row: history[1], history, period: '2026-12' }),
    'G'
  );
  assert.equal(
    getStatus('AIComputeSpend1', 8100, { row: history[1], history, period: '2026-12' }),
    'A'
  );
  assert.equal(
    getStatus('AIComputeSpend1', 7000, { row: history[1], history, period: '2026-12' }),
    'G'
  );
});

test('Channel dominance, forecast worst-case, compliance, and headcount plan', () => {
  const cgoBalanced: BasePillarRow = { Uid1: 2, Period1: '2026-10', InboundPct1: 64, OutboundPct1: 36 };
  const cgoSkewed: BasePillarRow = { Uid1: 2, Period1: '2026-12', InboundPct1: 73, OutboundPct1: 27 };
  assert.equal(getStatus('ChannelMix', 64, { row: cgoBalanced, history: [cgoBalanced] }), 'G');
  assert.equal(getStatus('ChannelMix', 73, { row: cgoSkewed, history: [cgoSkewed] }), 'A');

  const cfoOk: BasePillarRow = { Uid1: 4, Period1: '2026-12', ForecastWorst1: 100000 };
  const cfoNeg: BasePillarRow = { Uid1: 4, Period1: '2026-12', ForecastWorst1: -5000 };
  assert.equal(getStatus('ForecastWorst1', 100000, { row: cfoOk, history: [cfoOk] }), 'G');
  assert.equal(getStatus('ForecastWorst1', -5000, { row: cfoNeg, history: [cfoNeg] }), 'R');

  const ctoRow: BasePillarRow = { Uid1: 6, Period1: '2026-12' };
  assert.equal(getStatus('ComplianceStats1', 'Compliant', { row: ctoRow, history: [ctoRow] }), 'G');
  assert.equal(getStatus('ComplianceStats1', 'In Progress', { row: ctoRow, history: [ctoRow] }), 'A');
  assert.equal(getStatus('ComplianceStats1', 'Lapsed', { row: ctoRow, history: [ctoRow] }), 'R');

  const chroRow: BasePillarRow = { Uid1: 5, Period1: '2026-12', ActualHeadcount1: 51, PlannedHeadcount1: 55 };
  const hcPct = extractNumericMetricValue('HeadcountPlanPct', chroRow);
  assert.ok(typeof hcPct === 'number' && Math.abs(hcPct - 92.727) < 0.01);
  assert.equal(getStatus('HeadcountPlanPct', hcPct, { row: chroRow, history: [chroRow] }), 'A');
});
