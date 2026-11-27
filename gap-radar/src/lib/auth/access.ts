import type { User } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export function isAdministrator(user: User): boolean {
  return !user.is_anonymous && user.app_metadata.role === 'admin';
}

export async function requireApiUser(role?: 'admin') {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const headers = { 'Cache-Control': 'private, no-store' };

  if (error || !user || user.is_anonymous) {
    return { response: NextResponse.json({ error: 'Sign in required' }, { status: 401, headers }) };
  }

  if (role === 'admin' && !isAdministrator(user)) {
    return { response: NextResponse.json({ error: 'Administrator access required' }, { status: 403, headers }) };
  }

  return { supabase };
}
