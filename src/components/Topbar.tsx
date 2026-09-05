import { Bell, Command, LogOut, Menu, Search } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';

export function Topbar({ onMenu, session, onSignOut }: { onMenu: () => void; session: Session | null; onSignOut: () => void }) {
  const initials = (session?.user.user_metadata?.display_name || session?.user.email || 'JP').slice(0,2).toUpperCase();
  return <header className="topbar">
    <button className="mobile-menu" onClick={onMenu}><Menu size={20}/></button>
    <div className="search"><Search size={17}/><input placeholder="Search Nietzsche OS"/><kbd>⌘ K</kbd></div>
    <div className="top-actions"><button className="icon-btn" title="Command palette"><Command size={18}/></button><button className="icon-btn notification"><Bell size={18}/><i/></button><div className="profile-wrap"><div className="avatar">{initials}</div>{session && <button className="icon-btn signout" onClick={onSignOut} title="Sign out"><LogOut size={16}/></button>}</div></div>
  </header>;
}
