import { createClient, type Session } from '@supabase/supabase-js';
import { readable } from 'svelte/store';

// Public values (project URL + publishable key), set as Vercel env vars at build time.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
if (!url || !key) console.error('VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY are not set');

export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'missing', {
	auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

// undefined while loading, null when signed out.
export const session = readable<Session | null | undefined>(undefined, (set) => {
	supabase.auth.getSession().then(({ data }) => set(data.session));
	const { data } = supabase.auth.onAuthStateChange((_event, s) => set(s));
	return () => data.subscription.unsubscribe();
});

// fetch() for our own API: adds the current access token as a bearer token.
export async function api(path: string, init: RequestInit = {}) {
	const { data } = await supabase.auth.getSession();
	const headers = new Headers(init.headers);
	if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
	return fetch(path, { ...init, headers });
}
