import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { Dashboard } from './pages/Dashboard';
import { Auth } from './pages/Auth';
import { isSupabaseConfigured, supabase } from './lib/supabase';

const titles: Record<string,string> = { Dashboard:'Dashboard', Projects:'Projects', Tasks:'Tasks', Calendar:'Calendar', Files:'Files', CRM:'CRM', Finance:'Finance', Analytics:'Analytics', AI:'AI', Automations:'Automations', Settings:'Settings' };

function Placeholder({ name }: {name:string}) { return <div className="page"><div className="page-heading"><div><span className="eyebrow">MODULE</span><h1>{name}</h1><p>This module is scaffolded and ready to become a full Nietzsche OS subsystem.</p></div><button className="primary-btn">Open workspace</button></div><div className="module-placeholder"><div className="placeholder-grid"><div/><div/><div/><div/></div><div className="placeholder-center"><div className="brand-mark large">N</div><h2>{name} is ready for build-out</h2><p>The navigation, layout system, and design tokens are shared across the OS.</p></div></div></div> }

export default function App() {
  const [active, setActive] = useState('Dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (!demo && !session) return <Auth onDemo={() => setDemo(true)} />;

  return <div className="app-shell"><Sidebar active={active} setActive={setActive} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen}/><main className="main"><Topbar onMenu={()=>setMobileOpen(true)} session={session} onSignOut={async()=>{await supabase?.auth.signOut(); setDemo(false)}}/><div className="content">{active === 'Dashboard' ? <Dashboard/> : <Placeholder name={titles[active]}/>}</div></main>{mobileOpen && <div className="sidebar-backdrop" onClick={()=>setMobileOpen(false)}/>}</div>;
}
