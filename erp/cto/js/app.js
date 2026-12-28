// CTO System Control - entry point. Modules 00-11 (KAM-ERP-05 Part B4), hash routing, A9 offline preview.
import { createApp } from '../../shared/ui/core.js';
import { kpiModule } from '../../shared/ui/kpi.js';
import { overview, KPI_COLS } from './m_overview.js';
import { users } from './m_users.js';
import { access } from './m_access.js';
import { systems } from './m_systems.js';
import { ghl } from './m_ghl.js';
import { assets } from './m_assets.js';
import { incidents } from './m_incidents.js';
import { controls } from './m_controls.js';
import { privacy } from './m_privacy.js';
import { exceptions } from './m_exceptions.js';
import { scope } from './m_scope.js';
import { logs } from './m_logs.js';
import { OFFLINE } from './offline.js';

createApp({
  system: 'cto',
  label: 'CTO // TECHNOLOGY AND SYSTEMS',
  modules: [
    { id: 'overview', code: '00', label: 'OVERVIEW', perm: ['cto.security.view', 'cto.users.manage', 'cto.kpi.view'], render: overview },
    { id: 'users', code: '01', label: 'USERS & ACCESS', perm: 'cto.users.view', render: users },
    { id: 'access', code: '02', label: 'ACCESS REGISTER', perm: ['cto.access.view', 'cto.review.respond'], render: access },
    { id: 'systems', code: '03', label: 'SYSTEMS REGISTER', perm: ['cto.systems.view', 'cto.systems.request'], render: systems },
    { id: 'ghl', code: '04', label: 'GHL', perm: 'cto.ghl.view', render: ghl },
    { id: 'assets', code: '05', label: 'ASSETS & DEVICES', perm: 'cto.assets.view', render: assets },
    { id: 'incidents', code: '06', label: 'INCIDENTS', perm: 'cto.security.view', render: incidents },
    { id: 'controls', code: '07', label: 'VULNS, CONTROLS & MAINT.', perm: ['cto.security.view', 'cto.maintenance.manage'], render: controls },
    { id: 'privacy', code: '08', label: 'PRIVACY (DPO)', perm: ['cto.privacy.manage', 'cto.security.view'], render: privacy },
    { id: 'exceptions', code: '09', label: 'POLICY EXCEPTIONS', perm: ['cto.exceptions.request', 'cto.exceptions.approve', 'cto.security.view'], render: exceptions },
    { id: 'scope', code: '10', label: 'TECH SCOPE & QA EXC.', perm: 'cto.scope.review', render: scope },
    { id: 'kpi', code: '11', label: 'KPI CLOSE', perm: 'cto.kpi.view', render: (el) => kpiModule(el, { cols: KPI_COLS, pillar: 'cto' }) },
    { id: 'logs', code: '12', label: 'SYSTEM LOGS', perm: 'cto.audit.view', render: logs },
  ],
  offline: OFFLINE,
});
