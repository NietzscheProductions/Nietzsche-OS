import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

export async function ensureWorkspace(user: User) {
  if (!supabase) return null;
  const { data: membership } = await supabase.from('workspace_members').select('workspace_id').eq('user_id', user.id).limit(1).maybeSingle();
  if (membership?.workspace_id) return membership.workspace_id;
  const { data, error } = await supabase.rpc('create_personal_workspace', { workspace_name: `${user.user_metadata?.display_name || 'My'} Workspace` });
  if (error) throw error;
  return data as string;
}
