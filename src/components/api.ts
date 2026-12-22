import type { Dictionary } from '@/i18n';

type ErrorKey = keyof Dictionary['errors'];

/** Posts JSON and turns every failure into a key the dictionary can explain. */
export async function post<T>(url: string, body: unknown): Promise<{ data: T } | { error: ErrorKey }> {
  let response: Response;
  try {
    response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    return { error: 'network' };
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return { data: data as T };
  return { error: (data?.error as ErrorKey | undefined) ?? 'server' };
}
