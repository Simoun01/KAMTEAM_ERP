import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDelta, formatMoney, formatValue, pickLatestRowPerPeriod } from './format';
import type { BasePillarRow } from '../types/dashboard';

test('compact USD money formatting', () => {
  assert.equal(formatMoney(1240000), '$1.24M');
  assert.equal(formatMoney(186000), '$186K');
  assert.equal(formatMoney(17850), '$17.9K');
  assert.equal(formatMoney(0.3845, 4), '$0.3845');
});

test('formatValue handles burn negative as Cash Generating and SLA pct2', () => {
  assert.equal(formatValue(-120000, 'burn'), 'Cash Generating ($120K)');
  assert.equal(formatValue(45000, 'burn'), '$45K');
  assert.equal(formatValue(99.955, 'pct2'), '99.95%');
  assert.equal(formatValue(22.4, 'days1'), '22.4d');
  assert.equal(formatValue(28, 'days'), '28d');
});

test('computeDelta respects metric polarity (good vs bad direction)', () => {
  // Higher is better: increase is good, decrease is bad
  const revUp = computeDelta(436000, 398000, 'money', 'higher');
  assert.equal(revUp?.arrow, '▲');
  assert.equal(revUp?.tone, 'good');

  // Lower is better: increase in CAC is bad, decrease is good
  const cacUp = computeDelta(17850, 15600, 'money', 'lower');
  assert.equal(cacUp?.arrow, '▲');
  assert.equal(cacUp?.tone, 'bad');

  const dsoDown = computeDelta(38, 45, 'days', 'lower');
  assert.equal(dsoDown?.arrow, '▼');
  assert.equal(dsoDown?.tone, 'good');
});

test('pickLatestRowPerPeriod deduplicates multiple Uid1 submissions per period', () => {
  const rows: BasePillarRow[] = [
    { Uid1: 2, Period1: '2026-12', NetNewRev1: 410000, CGOdate1: '2026-12-05 10:00:00' },
    { Uid1: 7, Period1: '2026-12', NetNewRev1: 436000, CGOdate1: '2026-12-07 16:40:00' },
    { Uid1: 2, Period1: '2026-11', NetNewRev1: 398000, CGOdate1: '2026-12-01 09:05:00' },
  ];
  const deduped = pickLatestRowPerPeriod(rows, 'CGOdate1');
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].Period1, '2026-11');
  assert.equal(deduped[1].NetNewRev1, 436000);
});
