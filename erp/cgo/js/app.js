// CGO Growth Desk - entry point. Modules 00-06 (KAM-ERP-01 Part B), hash routing, A9 offline preview.
import { createApp } from '../../shared/ui/core.js';
import { kpiModule } from '../../shared/ui/kpi.js';
import { overview, KPI_COLS } from './m_overview.js';
import { clients } from './m_clients.js';
import { pipeline } from './m_pipeline.js';
import { proposals } from './m_proposals.js';
import { contracts } from './m_contracts.js';
import { partners } from './m_partners.js';
import { chat } from './m_chat.js';
import { OFFLINE } from './offline.js';

createApp({
  system: 'cgo',
  label: 'CGO // BUSINESS GROWTH',
  modules: [
    { id: 'overview', code: '00', label: 'OVERVIEW', perm: ['cgo.clients.view', 'cgo.pipeline.view', 'cgo.proposals.view', 'cgo.contracts.view', 'cgo.partners.view', 'cgo.kpi.view'], render: overview },
    { id: 'clients', code: '01', label: 'CLIENTS', perm: 'cgo.clients.view', render: clients },
    { id: 'pipeline', code: '02', label: 'PIPELINE', perm: 'cgo.pipeline.view', render: pipeline },
    { id: 'proposals', code: '03', label: 'PROPOSALS', perm: ['cgo.proposals.view', 'cgo.services.manage'], render: proposals },
    { id: 'contracts', code: '04', label: 'CONTRACTS', perm: 'cgo.contracts.view', render: contracts },
    { id: 'partners', code: '05', label: 'GROWTH PARTNERSHIP', perm: 'cgo.partners.view', render: partners },
    { id: 'kpi', code: '06', label: 'KPI CLOSE', perm: 'cgo.kpi.view', render: (el) => kpiModule(el, { cols: KPI_COLS, pillar: 'cgo' }) },
    { id: 'chat', code: '07', label: 'CHAT ROOMS', perm: 'cgo.chat.view', render: chat },
  ],
  offline: OFFLINE,
});
