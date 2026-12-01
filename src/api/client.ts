import { supabaseClient } from '../auth/supabase';

const API_URL = process.env.EXPO_PUBLIC_SCOUT_API_URL?.replace(/\/$/, '');

export type ApiError = Error & { status?: number };

export async function scoutApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_URL) throw new Error('Scout API is not configured');
  if (!supabaseClient) throw new Error('Supabase authentication is not configured');
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in to continue');
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({})) as { error?: string } & T;
  if (!response.ok) {
    const apiError = new Error(payload.error || `Scout API request failed (${response.status})`) as ApiError;
    apiError.status = response.status;
    throw apiError;
  }
  return payload;
}

export const scoutBackend = {
  me: () => scoutApi<{ user: { id: string; email: string }; profile: null | { username: string; display_name: string } }>('/v1/me'),
  saveProfile: (username: string, displayName: string) => scoutApi<{ ok: true }>('/v1/profile', { method: 'PUT', body: JSON.stringify({ username, displayName }) }),
  getAutoSharing: () => scoutApi<{ autoShareConfirmedPurchases: boolean }>('/v1/settings/sharing'),
  setAutoSharing: (enabled: boolean) => scoutApi<{ ok: true; autoShareConfirmedPurchases: boolean }>('/v1/settings/sharing', { method: 'PUT', body: JSON.stringify({ enabled }) }),
  createAccount: (account: { id: string; name: string; type: 'cash' | 'bank' | 'wallet' | 'manual'; currency: string; openingBalanceMinor: number }) =>
    scoutApi<{ id: string }>('/v1/accounts', { method: 'POST', body: JSON.stringify(account) }),
  syncTransaction: (transaction: { id: string; accountId: string; type: 'expense' | 'income' | 'transfer'; status: 'pending' | 'confirmed' | 'ignored'; amountMinor: number; currency: string; category?: string; merchant?: string; description?: string; source: 'manual' | 'sms' | 'notification' | 'import'; occurredAt: string; shareEligible?: boolean }) =>
    scoutApi<{ ok: true; id: string }>('/v1/transactions', { method: 'POST', body: JSON.stringify(transaction) }),
  getFeed: () => scoutApi<{ posts: Array<{ id: string; owner_id: string; username: string; display_name: string; merchant: string; amount_minor: number; currency: string; category: string | null; purchased_at: string; created_at: string }> }>('/v1/feed'),
  sendFriendRequest: (username: string) => scoutApi<{ ok: true; status: 'pending' | 'accepted' }>('/v1/friends/requests', { method: 'POST', body: JSON.stringify({ username }) }),
  acceptFriendRequest: (requestId: string) => scoutApi<{ ok: true }>('/v1/friends/requests/accept', { method: 'POST', body: JSON.stringify({ requestId }) }),
  blockUser: (userId: string) => scoutApi<{ ok: true }>('/v1/blocks', { method: 'POST', body: JSON.stringify({ userId }) }),
};
