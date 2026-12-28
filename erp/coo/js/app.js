// COO Delivery Ops - entry point. Modules 00-11 (KAM-ERP-02 Part B), hash routing, A9 offline preview.
// The client portal (10) is its own app at /erp/portal/.
import { createApp } from '../../shared/ui/core.js';
import { kpiModule } from '../../shared/ui/kpi.js';
import { overview, KPI_COLS } from './m_overview.js';
import { onboarding } from './m_onboarding.js';
import { projects } from './m_projects.js';
import { qa } from './m_qa.js';
import { acceptance } from './m_acceptance.js';
import { timesheets } from './m_timesheets.js';
import { capacity } from './m_capacity.js';
import { reports } from './m_reports.js';
import { support } from './m_support.js';
import { success } from './m_success.js';
import { continuity } from './m_continuity.js';
import { OFFLINE } from './offline.js';

createApp({
  system: 'coo',
  label: 'COO // SERVICE AND OPERATIONS',
  modules: [
    { id: 'overview', code: '00', label: 'OVERVIEW', perm: ['coo.projects.view', 'coo.tasks.submit', 'coo.timesheets.log'], render: overview },
    { id: 'onboarding', code: '01', label: 'ONBOARDING & ACTIVATION', perm: ['coo.onboarding.manage', 'coo.projects.activate'], render: onboarding },
    { id: 'projects', code: '02', label: 'PROJECTS & TASKS', perm: ['coo.projects.view', 'coo.tasks.submit'], render: projects },
    { id: 'qa', code: '03', label: 'QA', perm: ['coo.qa.review', 'coo.qa.assign', 'coo.qa.verify', 'coo.qa.exception.decide'], render: qa },
    { id: 'acceptance', code: '04', label: 'CLIENT ACCEPTANCE & HANDOVER', perm: ['coo.clientreview.send', 'coo.handover.manage'], render: acceptance },
    { id: 'timesheets', code: '05', label: 'TIMESHEETS', perm: ['coo.timesheets.log', 'coo.timesheets.approve'], render: timesheets },
    { id: 'capacity', code: '06', label: 'CAPACITY & WORKFORCE', perm: ['coo.capacity.view', 'coo.capacity.manage'], render: capacity },
    { id: 'reports', code: '07', label: 'CLIENT REPORTS', perm: ['coo.reports.prepare', 'coo.reports.qa', 'coo.reports.approve', 'coo.reports.send'], render: reports },
    { id: 'support', code: '08', label: 'SUPPORT, COMPLAINTS & CHANGES', perm: ['coo.support.view', 'coo.support.manage'], render: support },
    { id: 'success', code: '09', label: 'CLIENT SUCCESS', perm: ['coo.success.manage'], render: success },
    { id: 'continuity', code: '09B', label: 'INCIDENT NOTICES & CONTINUITY', perm: ['coo.notices.send', 'coo.continuity.manage', 'coo.continuity.checkin'], render: continuity },
    { id: 'kpi', code: '11', label: 'KPI CLOSE', perm: 'coo.kpi.view', render: (el) => kpiModule(el, { cols: KPI_COLS, pillar: 'coo' }) },
  ],
  offline: OFFLINE,
});
