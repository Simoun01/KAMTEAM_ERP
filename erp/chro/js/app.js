// CHRO People Desk - entry point. Modules 00-12 (KAM-ERP-04 Part B) plus MY HR for every staff user,
// hash routing, A9 offline preview.
import { createApp } from '../../shared/ui/core.js';
import { kpiModule } from '../../shared/ui/kpi.js';
import { overview, KPI_COLS } from './m_overview.js';
import { me } from './m_me.js';
import { employees } from './m_employees.js';
import { attendance } from './m_attendance.js';
import { leave } from './m_leave.js';
import { hiring } from './m_hiring.js';
import { onboarding } from './m_onboarding.js';
import { workforce } from './m_workforce.js';
import { performance } from './m_performance.js';
import { cases } from './m_cases.js';
import { separation } from './m_separation.js';
import { payroll } from './m_payroll.js';
import { plan } from './m_plan.js';
import { OFFLINE } from './offline.js';

createApp({
  system: 'chro',
  label: 'CHRO // PEOPLE AND ADMINISTRATION',
  modules: [
    { id: 'overview', code: '00', label: 'OVERVIEW', perm: ['chro.employees.view', 'chro.attendance.view', 'chro.onboarding.view', 'chro.kpi.view', 'chro.leave.approve'], render: overview },
    { id: 'me', code: 'MY', label: 'MY HR', perm: ['chro.attendance.clock', 'chro.leave.request'], render: me },
    { id: 'employees', code: '01', label: 'EMPLOYEES', perm: 'chro.employees.view', render: employees },
    { id: 'attendance', code: '02', label: 'ATTENDANCE', perm: ['chro.attendance.view', 'chro.attendance.manage'], render: attendance },
    { id: 'leave', code: '03', label: 'LEAVE', perm: 'chro.leave.approve', render: leave },
    { id: 'hiring', code: '04', label: 'RECRUITMENT', perm: ['chro.hiring.view', 'chro.hiring.manage', 'chro.hiring.approve'], render: hiring },
    { id: 'onboarding', code: '05', label: 'ONBOARDING & TRAINING', perm: ['chro.onboarding.view', 'chro.onboarding.manage'], render: onboarding },
    { id: 'workforce', code: '06', label: 'WORKFORCE', perm: ['chro.workforce.propose', 'chro.workforce.approve'], render: workforce },
    { id: 'performance', code: '07', label: 'PERFORMANCE', perm: ['chro.performance.view', 'chro.performance.manage'], render: performance },
    { id: 'cases', code: '08', label: 'CASES', perm: ['chro.cases.view', 'chro.cases.manage'], render: cases },
    { id: 'separation', code: '09', label: 'SEPARATION', perm: 'chro.employees.manage', render: separation },
    { id: 'payroll', code: '10', label: 'PAYROLL INPUTS', perm: 'chro.payroll.send', render: payroll },
    { id: 'plan', code: '11', label: 'HEADCOUNT PLAN', perm: ['chro.plan.manage', 'chro.kpi.view', 'chro.employees.manage'], render: plan },
    { id: 'kpi', code: '12', label: 'KPI CLOSE', perm: 'chro.kpi.view', render: (el) => kpiModule(el, { cols: KPI_COLS, pillar: 'chro' }) },
  ],
  offline: OFFLINE,
});
