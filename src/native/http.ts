// fetch über Android statt über die Webansicht: keine CORS-Regeln, gleiche Form.
import { CapacitorHttp } from '@capacitor/core';
import { native } from './env';

export const http: typeof fetch = !native ? (...a) => fetch(...a) : async (input, init = {}) => {
  const r = await CapacitorHttp.request({
    url: String(input), method: init.method ?? 'GET', connectTimeout: 12_000, readTimeout: 30_000,
    headers: { 'User-Agent': 'Panelka/1.0 (private Android-App)', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers as Record<string, string> | undefined) },
    ...(init.body ? { data: String(init.body) } : {}),
  });
  const json = () => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as unknown;
  return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => json(), text: async () => (typeof r.data === 'string' ? r.data : JSON.stringify(r.data)) } as Response;
};
