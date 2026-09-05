import { useState } from 'react';
import { Activity, BarChart3, Bot, CalendarDays, ChevronLeft, ChevronRight, FolderKanban, Gauge, LayoutDashboard, Settings, Users, Wallet, Workflow, X } from 'lucide-react';

const primary = [
  ['Dashboard', LayoutDashboard], ['Projects', FolderKanban], ['Tasks', Gauge], ['Calendar', CalendarDays],
  ['Files', Activity], ['CRM', Users], ['Finance', Wallet], ['Analytics', BarChart3],
];
const secondary = [['AI', Bot], ['Automations', Workflow], ['Settings', Settings]];

export function Sidebar({ active, setActive, mobileOpen, setMobileOpen }: any) {
  const [collapsed, setCollapsed] = useState(false);
  const renderGroup = (items: any[]) => items.map(([label, Icon]) => (
    <button key={label} className={`nav-item ${active === label ? 'active' : ''}`} onClick={() => { setActive(label); setMobileOpen(false); }}>
      <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
    </button>
  ));

  return <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
    <div className="brand-row">
      <div className="brand-mark">N</div><div className="brand-text"><strong>NIETZSCHE</strong><span>OS / CORE</span></div>
      <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close"><X size={18}/></button>
    </div>
    <div className="workspace-select"><div><span className="eyebrow">WORKSPACE</span><strong>NietzscheProductions</strong></div><span className="status-dot" /></div>
    <div className="nav-scroll">
      <div className="nav-section"><span className="nav-label">OPERATIONS</span>{renderGroup(primary)}</div>
      <div className="nav-section"><span className="nav-label">SYSTEM</span>{renderGroup(secondary)}</div>
    </div>
    <button className="collapse-btn" onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}<span>{collapsed ? '' : 'Collapse sidebar'}</span></button>
  </aside>;
}
