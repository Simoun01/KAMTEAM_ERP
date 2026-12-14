// Partner Portal - offline preview handlers: one invented partner from data/mock.json (_samples). Nothing is saved.
// Same shapes as partner/api/*.php.
const S = (key) => (db) => db._samples?.[key] ?? {};

export const OFFLINE = {
  'overview.get': S('overview.get'),
  'referrals.list': S('referrals.list'),
  'referrals.tree': () => {
    const n = (id, code, name, tier, children = [], state = 'active', status = 'Active') => ({ id, code, name, type: 'Co-Growth Partner', status, tier, state, main: false, level: 0, below: children.reduce((a, c) => a + 1 + c.below, 0), children });
    const tree = n(901, 'KAM-PTR-901', 'Sample Partner', 'Basic', [
      n(902, 'KAM-PTR-902', 'Sample Co-Partner A', 'Basic', [n(904, 'KAM-PTR-904', 'Sample Co-Partner C', 'Basic')]),
      n(903, 'KAM-PTR-903', 'Sample Co-Partner B', 'Pro', [], 'grace')]);
    tree.type = 'Growth Partner';
    return { tree, sponsor: { code: 'KAM-PTR-000', name: 'KAM TEAM (main account)' }, invite: 'apply.html?ref=KAM-PTR-901' };
  },
  'earnings.get': S('earnings.get'),
  'plan.get': S('plan.get'),
  'kyc.get': S('kyc.get'),
};
