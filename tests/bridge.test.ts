import { beforeEach, describe, expect, it } from 'vitest';
import { defaults, type State } from '../src/core/state';
import { applyPatch, readPatch, shareable, summary } from '../src/core/bridge';
import { check, letters, push, resetSyncCache, restore, FILE, INBOX } from '../src/core/sync';

const T = '2026-06-15';
const s = (): State => ({ ...defaults(T), weights: [{ t: '2026-06-14T06:00:00.000Z', kg: 88, src: 'waage' }], scale: { cak: 'geheim' }, sync: { repo: 'a/b', token: 'ghp_geheim', seen: [] } });

describe('Austausch mit Claude', () => {
  it('gibt nie Schlüssel oder Fotos heraus', () => {
    const x = s(); x.meals = [{ id: '1', t: '2026-06-14T10:00:00.000Z', name: 'Teller', kind: 'mahlzeit', kcal: 700, photo: 'data:xyz' }];
    const out = JSON.stringify(shareable(x)) + summary(x, new Date(2026, 5, 15, 12));
    expect(out).not.toMatch(/geheim|data:xyz/); expect(out).toContain('Teller');
  });
  it('ergänzt Verläufe, statt sie zu ersetzen', () => {
    const r = applyPatch(s(), { profile: { goalKg: 77 }, weights: [{ t: '2026-06-15T06:00:00.000Z', kg: 87.5, src: 'import' }], plan: { wake: { now: '09:00' } } }, T);
    expect(r.weights.map((w) => w.kg)).toEqual([88, 87.5]); expect(r.profile).toMatchObject({ goalKg: 77, height: 175 }); expect(r.plan.wake).toMatchObject({ now: '09:00', need: 3 });
    expect(applyPatch(r, { weights: [{ t: '2026-06-15T06:00:00.000Z', kg: 87.5, src: 'import' }] }, T).weights).toHaveLength(2);
  });
  it('liest Datei, Code und Chat-Antwort', () => {
    const j = { plan: { eatFrom: '11:00', note: 'Süß' } };
    const code = 'panelka1:' + Buffer.from(JSON.stringify(j)).toString('base64url');
    for (const t of [JSON.stringify(j), `Hier:\n\`\`\`json\n${JSON.stringify(j)}\n\`\`\`\nViel Erfolg`, `Text davor ${code}`]) expect(readPatch(t)).toEqual(j);
    expect(() => readPatch('hallo')).toThrow(/keine Einrichtung/); expect(() => readPatch('{kaputt}')).toThrow(/beschädigt/);
    expect(() => applyPatch(s(), [], T)).toThrow();
  });
});

describe('privates Repo', () => {
  beforeEach(() => resetSyncCache());
  const cfg = { repo: 'a/b', token: 't' };
  const hub = (o: { private?: boolean; files?: Record<string, string>; conflictOnce?: boolean } = {}) => {
    const files: Record<string, { c: string; sha: string }> = {}; let n = 0, clash = !!o.conflictOnce;
    for (const [k, v] of Object.entries(o.files ?? {})) files[k] = { c: Buffer.from(v).toString('base64'), sha: 's' + ++n };
    const f = (async (url: string, init: RequestInit = {}) => {
      const p = String(url).replace('https://api.github.com/repos/a/b', '');
      const res = (status: number, b: unknown = {}) => new Response(JSON.stringify(b), { status });
      if (p === '') return res(200, { private: o.private ?? true, permissions: { push: true } });
      const k = p.replace('/contents/', '');
      if (init.method === 'PUT') {
        const b = JSON.parse(String(init.body)) as { content: string; sha?: string };
        if (clash) { clash = false; files[k] = { c: 'e30=', sha: 'fremd' }; return res(409); }
        if (files[k] && files[k]!.sha !== b.sha) return res(409);
        files[k] = { c: b.content, sha: 's' + ++n }; return res(200, { content: { sha: files[k]!.sha } });
      }
      return files[k] ? res(200, { content: files[k]!.c, sha: files[k]!.sha, encoding: 'base64' }) : res(404);
    }) as unknown as typeof fetch;
    return { f, files };
  };
  it('weigert sich bei einem öffentlichen Repo', async () => {
    await expect(check(cfg, hub({ private: false }).f)).rejects.toThrow(/öffentlich/); await expect(check(cfg, hub().f)).resolves.toBeUndefined();
    await expect(check({ repo: 'quatsch', token: '' }, hub().f)).rejects.toThrow(/fehlt/);
  });
  it('sichert, überschreibt den eigenen Stand und stellt wieder her', async () => {
    const h = hub(); await push(cfg, s(), new Date(), h.f); await push(cfg, s(), new Date(), h.f);
    expect(Object.keys(h.files)).toEqual([FILE]);
    expect((await restore(cfg, h.f) as State).weights[0]!.kg).toBe(88);
    expect(Buffer.from(h.files[FILE]!.c, 'base64').toString()).not.toContain('geheim');
  });
  it('sagt, welche Version läuft und welche Nachrichten gelesen sind', async () => {
    const h = hub(), x = s(); x.sync.seen = ['neu-1.0.15', 'a', 'b']; x.sync.took = ['b']; await push(cfg, x, new Date(), h.f, '1.0.16');
    expect(JSON.parse(Buffer.from(h.files[FILE]!.c, 'base64').toString())).toMatchObject({ app: '1.0.16', post: { gelesen: ['a', 'b'], uebernommen: ['b'] } });
  });
  it('löst einen Konflikt durch neues Lesen', async () => {
    const h = hub({ files: { [FILE]: '{}' }, conflictOnce: true }); await push(cfg, s(), new Date(), h.f);
    expect(Buffer.from(h.files[FILE]!.c, 'base64').toString()).toContain('"kg": 88');
  });
  it('holt Post und übersteht Unsinn', async () => {
    expect(await letters(cfg, hub({ files: { [INBOX]: JSON.stringify({ post: [{ id: '1', at: 'x', text: 'Grüße' }, { kaputt: 1 }] }) } }).f)).toEqual([{ id: '1', at: 'x', text: 'Grüße' }]);
    expect(await letters(cfg, hub({ files: { [INBOX]: 'nein' } }).f)).toEqual([]); expect(await letters(cfg, hub().f)).toEqual([]);
  });
});
