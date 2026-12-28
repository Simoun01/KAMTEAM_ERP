// CFO Finance Desk - entry point. Modules 00-07 (KAM-ERP-03 Part B), hash routing, A9 offline preview.
import { createApp } from '../../shared/ui/core.js';
import { kpiModule } from '../../shared/ui/kpi.js';
import { overview, KPI_COLS } from './m_overview.js';
import { approvals } from './m_approvals.js';
import { billing } from './m_billing.js';
import { payments } from './m_payments.js';
import { commissions } from './m_commissions.js';
import { expenses } from './m_expenses.js';
import { cash } from './m_cash.js';
import { OFFLINE } from './offline.js';

createApp({
  system: 'cfo',
  label: 'CFO // FINANCE AND COMPLIANCE',
  modules: [
    { id: 'overview', code: '00', label: 'OVERVIEW', perm: ['cfo.billing.view', 'cfo.collections.view', 'cfo.approvals.view', 'cfo.commissions.view', 'cfo.expenses.view', 'cfo.kpi.view'], render: overview },
    { id: 'approvals', code: '01', label: 'APPROVALS', perm: 'cfo.approvals.view', render: approvals },
    { id: 'billing', code: '02', label: 'BILLING', perm: 'cfo.billing.view', render: billing },
    { id: 'payments', code: '03', label: 'PAYMENTS & COLLECTIONS', perm: 'cfo.collections.view', render: payments },
    { id: 'commissions', code: '04', label: 'COMMISSIONS & SDT', perm: 'cfo.commissions.view', render: commissions },
    { id: 'expenses', code: '05', label: 'EXPENSES, PAYROLL & PAYABLES', perm: ['cfo.expenses.view', 'cfo.payroll.prepare', 'cfo.payroll.approve'], render: expenses },
    { id: 'cash', code: '06', label: 'CASH, BUDGET & MARGIN', perm: ['cfo.expenses.view', 'cfo.bank.manage', 'cfo.budget.manage', 'cfo.margin.view', 'cfo.forecast.view'], render: cash },
    { id: 'kpi', code: '07', label: 'KPI CLOSE', perm: 'cfo.kpi.view', render: (el) => kpiModule(el, { cols: KPI_COLS, pillar: 'cfo' }) },
  ],
  offline: OFFLINE,
});
