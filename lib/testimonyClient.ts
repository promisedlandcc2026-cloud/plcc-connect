/**
 * Prayer testimonies (Dec 2026) — via /api/testimonies → PLCC Canaan resource=prayer-testimony.
 * Members mark their own prayer answered and may share a testimony; a Pastor approves it first.
 */
import { isSupabaseConfigured, supabase } from './supabase';

export type MyPrayer = {
  id: string;
  content: string;
  category: string | null;
  created_at: string;
  status: string | null;
  answered_at: string | null;
  testimony: string | null;
  testimony_share: boolean;
  testimony_status: 'pending' | 'approved' | 'hidden' | null;
};
export type PublicTestimony = { id: string; name: string; category: string | null; testimony: string; at: string };
export type ReviewTestimony = { id: string; name: string; anonymous: boolean; request: string; testimony: string; at: string };

async function token(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const t = data.session?.access_token;
    return t && t.split('.').length === 3 ? t : null;
  } catch {
    return null;
  }
}

async function call<T>(qs: string, body?: unknown): Promise<T> {
  const t = await token();
  if (!t) throw new Error('Please sign in to see testimonies.');
  const res = await fetch(`/api/testimonies?${qs}`, {
    method: body ? 'POST' : 'GET',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) throw Object.assign(new Error(data?.error || 'Testimonies are not available right now.'), { status: res.status });
  return data as T;
}

export const fetchMyPrayers = () => call<{ requests: MyPrayer[]; canReview: boolean }>('view=mine');
export const fetchTestimonies = () => call<{ testimonies: PublicTestimony[]; canReview: boolean }>('view=public');
export const fetchTestimoniesToReview = () => call<{ testimonies: ReviewTestimony[] }>('view=review');
export const markAnswered = (id: string, testimony: string, share: boolean) =>
  call<{ testimonyStatus: string | null }>('action=answer', { id, testimony, share });
export const reviewTestimony = (id: string, decision: 'approve' | 'hide') =>
  call<{ testimonyStatus: string }>('action=review', { id, decision });

export const TESTIMONY_MAX = 1000;

/** What the member sees about their own testimony. */
export function testimonyStatusLabel(p: Pick<MyPrayer, 'testimony' | 'testimony_share' | 'testimony_status'>): string {
  if (!p.testimony) return '';
  if (!p.testimony_share) return 'Kept private';
  if (p.testimony_status === 'approved') return 'Shared with the church';
  if (p.testimony_status === 'hidden') return 'Not shared by the Pastor';
  return 'Waiting for the Pastor to approve';
}
