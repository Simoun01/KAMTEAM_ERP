// KAM TEAM Partner Portal (Growth Partnership Program, Manual v1.7). PARTNER accounts only; every API call is filtered
// server-side by the partner linked to the signed-in login (cgo_partners_tb1.PortalUid1). Staff manage partners in CGO 05.
// Mobile-friendly; offline preview with one invented partner.
import { createApp } from '../../shared/ui/core.js';
import { overview, referrals, earnings, plan, verify, learn } from './m_partner.js';
import { OFFLINE } from './offline.js';

createApp({
  system: 'partner',
  label: 'KAM TEAM // PARTNER PORTAL',
  hidePeriod: true,
  modules: [
    { id: 'overview', code: '01', label: 'OVERVIEW', perm: 'partner.access', render: overview },
    { id: 'referrals', code: '02', label: 'REFERRALS', perm: 'partner.access', render: referrals },
    { id: 'earnings', code: '03', label: 'EARNINGS & PAYOUTS', perm: 'partner.access', render: earnings },
    { id: 'plan', code: '04', label: 'PLAN', perm: 'partner.access', render: plan },
    { id: 'verify', code: '05', label: 'VERIFY ID', perm: 'partner.access', render: verify },
    { id: 'learn', code: '06', label: 'EDUCATIONAL', perm: 'partner.access', render: learn },
  ],
  offline: OFFLINE,
});
