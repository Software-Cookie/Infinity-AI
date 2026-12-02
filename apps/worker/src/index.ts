import { CompanyDO } from './company';
import { cookie, same, sign, totp, verifyToken } from './auth';
export { CompanyDO };
export interface Env { COMPANY: DurableObjectNamespace<CompanyDO>; ASSETS: Fetcher; AI?: Ai; OWNER_KEY?: string; OWNER_TOTP?: string; GROQ_API_KEY?: string; GEMINI_API_KEY?: string; GITHUB_TOKEN?: string; GITHUB_REPO?: string; DEV_TIME?: string; OWNER_CONTACT?: string; LLM_DAILY_CALLS: string; LLM_ENABLED: string; WORKERS_AI_MODEL: string; GROQ_MODEL: string; GEMINI_MODEL: string }
const SEC: Record<string, string> = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'strict-transport-security': 'max-age=31536000; includeSubDomains', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" };
const text = (s: string) => new Response(s, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC } });
const json = (b: unknown, status = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC, ...h } });
const MAX = 40000, VERSION = '1.1.0';
async function body(req: Request, max = MAX): Promise<any> { const len = Number(req.headers.get('content-length') ?? 0); if (len > max) throw new Error('too large'); const t = await req.text(); if (t.length > max) throw new Error('too large'); return t ? JSON.parse(t) : {}; }
export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const u = new URL(req.url); const p = u.pathname; if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);
    const co = env.COMPANY.get(env.COMPANY.idFromName("infinity")) as unknown as Pick<CompanyDO, "fetch" | "state" | "summary" | "dayPack" | "ledger" | "verifyLedger" | "askMeeting" | "brief" | "register" | "me" | "meAction" | "limit" | "console" | "consoleAct">; const ip = req.headers.get('cf-connecting-ip') ?? 'local'; const m = req.method;
    try {
      if (m === 'POST') { const o = req.headers.get('origin'); if (o && new URL(o).host !== u.host && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(new URL(o).host)) return json({ error: 'Wrong origin' }, 403); }
      if (p === '/api/health') return json({ ok: true, at: Date.now(), version: VERSION });
      if (p === '/api/ws') return co.fetch(req);
      if (p === '/api/state' || p === '/api/summary' || p === '/api/day') {
        // The edge keeps a copy for a few seconds so a crowd costs the same as one viewer.
        const key = new Request(u.origin + p + (p === '/api/day' ? '?date=' + (u.searchParams.get('date') ?? '') : '')); const cache = (caches as unknown as { default: Cache }).default; const fresh = u.searchParams.has('fresh') && (await co.limit('fresh:' + ip, 40, 60)); if (!fresh) { const hit = await cache.match(key); if (hit) { const r = new Response(hit.body, hit); r.headers.set('cache-control', 'no-store'); return r; } }
        let res: Response; if (p === '/api/state') res = text(await co.state()); else if (p === '/api/summary') res = text(await co.summary()); else { const d = u.searchParams.get('date') ?? ''; if (!/^\d{4}-\d\d-\d\d$/.test(d)) return json({ error: 'Bad date' }, 400); const r = await co.dayPack(d); res = json(r.body, r.status); }
        if (res.ok) { const c = res.clone(); const h = new Headers(c.headers); h.set('cache-control', `max-age=${p === '/api/state' ? 2 : p === '/api/summary' ? 10 : 60}`); ctx.waitUntil(cache.put(key, new Response(c.body, { status: 200, headers: h }))); } return res;
      }
      if (p === '/api/ledger') return json(await co.ledger(Number(u.searchParams.get('after')) || 0, u.searchParams.get('date'), await isOwner(req, env)));
      if (p === '/api/ledger/verify') { if (!(await co.limit('verify:' + ip, 6, 600))) return json({ error: 'Please wait a little.' }, 429); return json(await co.verifyLedger()); }
      if (p === '/api/meetings/ask' && m === 'POST') { const r = await co.askMeeting(await body(req), ip); return json(r.body, r.status); }
      if (p === '/api/briefs' && m === 'POST') { const r = await co.brief(await body(req), ip); return json(r.body, r.status); }
      if (p === '/api/agents' && m === 'POST') { const r = await co.register(await body(req), ip); return json(r.body, r.status); }
      if (p === '/api/me') { if (!(await co.limit('me:' + ip, 120, 300))) return json({ error: 'Too many requests' }, 429); const k = req.headers.get('x-agent-key'); const r = m === 'POST' ? await co.meAction(k, await body(req)) : await co.me(k); return json(r.body, r.status); }
      if (p === '/api/owner/login' && m === 'POST') {
        if (!env.OWNER_KEY || env.OWNER_KEY.length < 12) return json({ error: 'The owner key is not set. See the deployment guide, step "Secrets".' }, 503); if (!(await co.limit('login:' + ip, 6, 900)) || !(await co.limit('login:all', 40, 900))) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
        const b = await body(req); if (!(await same(String(b.key ?? ''), env.OWNER_KEY)) || (env.OWNER_TOTP && !(await totp(env.OWNER_TOTP, String(b.code ?? ''))))) return json({ error: 'That did not match.' }, 401); const t = await sign(env.OWNER_KEY + (env.OWNER_TOTP ?? ''), { role: 'owner', exp: Date.now() + 8 * 3600000 }); return json({ ok: true }, 200, { 'set-cookie': `owner=${t}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=28800${u.protocol === 'https:' ? '; Secure' : ''}` });
      }
      if (p === '/api/owner/logout' && m === 'POST') return json({ ok: true }, 200, { 'set-cookie': 'owner=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0' });
      if (p === '/api/console') { if (!(await isOwner(req, env))) return json({ error: 'Sign in first.' }, 401); if (m === 'POST') { const r = await co.consoleAct(await body(req, 3_000_000)); return json(r.body, r.status); } return json(await co.console()); }
      return json({ error: 'Not found' }, 404);
    } catch (e) { const msg = (e as Error).message; if (/JSON|too large/.test(msg)) return json({ error: 'Bad request' }, 400); console.error(p, (e as Error).stack); return json({ error: 'The office has a network issue. Please try again.' }, 500); }
  },
  async scheduled(_e: ScheduledController, env: Env): Promise<void> { await env.COMPANY.get(env.COMPANY.idFromName('infinity')).tick(); }
} satisfies ExportedHandler<Env>;
async function isOwner(req: Request, env: Env): Promise<boolean> { if (!env.OWNER_KEY) return false; return !!(await verifyToken<{ exp: number; role: string }>(env.OWNER_KEY + (env.OWNER_TOTP ?? ''), cookie(req, 'owner'))); }
