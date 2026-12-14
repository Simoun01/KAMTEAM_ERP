// KAM TEAM Client Portal (COO 10 // CLIENT PORTAL). CLIENT accounts only; every API call is filtered server-side by the
// client linked to the signed-in contact. Mobile-friendly; A9 offline preview with one invented client.
import { createApp } from '../../shared/ui/core.js';
import { overview, projects, reviews, reports, invoices, assets, support, services, proposals } from './m_portal.js';
import { OFFLINE } from './offline.js';
import { startUpdates } from './updates.js';

createApp({
  system: 'portal',
  label: 'KAM TEAM // CLIENT PORTAL',
  hidePeriod: true,
  modules: [
    { id: 'overview', code: '00', label: 'OVERVIEW', perm: 'portal.access', render: overview },
    { id: 'projects', code: '01', label: 'PROJECTS', perm: 'portal.access', render: projects },
    { id: 'reviews', code: '02', label: 'REVIEWS', perm: 'portal.access', render: reviews },
    { id: 'reports', code: '03', label: 'REPORTS', perm: 'portal.access', render: reports },
    { id: 'invoices', code: '04', label: 'INVOICES', perm: 'portal.access', render: invoices },
    { id: 'assets', code: '05', label: 'ASSETS', perm: 'portal.access', render: assets },
    { id: 'support', code: '06', label: 'HEALTH CENTER', perm: 'portal.access', render: support },
    { id: 'services', code: '07', label: 'SERVICES', perm: 'portal.access', render: services },
    { id: 'proposals', code: '08', label: 'PROPOSAL & CONTRACT', perm: 'portal.access', render: proposals },
  ],
  offline: OFFLINE,
  afterStart: startUpdates,
});
