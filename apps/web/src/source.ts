/**
 * Where the world comes from.
 * live   = the server's company, stepped in lockstep with it (same engine, same commands).
 * replay = any day, recomputed in this browser from its seed and commands. Works with no server at all.
 */
import { DAY, DAY_START, World, ist, istFrac, isWorkday, prevWorkday, type Command, type Company, type WorldState } from '@infinity/engine';
import { useSyncExternalStore } from 'react';
export interface DayPack { date: string; company: Company; commands: Command[] }
type Conn = 'connecting' | 'live' | 'local';
class Source {
  world: World | null = null; mode: 'live' | 'replay' = 'replay'; conn: Conn = 'connecting'; date = ''; rate = 1; playing = true; private rt = DAY_START; private lastNow = 0; offset = 0; version = 0; viewers = 0; serverOpen = false; private ws: WebSocket | null = null; private pack: DayPack | null = null; private cmds: Command[] = []; private subs = new Set<() => void>(); private seed: Company | null = null; private timer = 0; hasServer = false; private retry = 1000; private snapAt = 0; notice = '';
  now() { return Date.now() + this.offset; }
  /** Simulation time, fractional seconds since midnight IST. */
  t() { if (this.mode === 'live') return Math.min(DAY.end, istFrac(this.now()) - 0.8); return this.rt; }
  get open() { const n = ist(this.now()); return isWorkday(n.date) && n.sec >= DAY_START && n.sec < DAY.end; }
  async start() {
    if (this.timer) return; this.timer = window.setInterval(() => { this.version++; this.subs.forEach(f => f()); }, 500); this.lastNow = performance.now();
    try { const r = await fetch('/api/state', { signal: AbortSignal.timeout(6000) }); const ct = r.headers.get('content-type') ?? ''; if (r.ok && ct.includes('json')) { const j = (await r.json()) as { now: number; open: boolean; date: string; state: WorldState | null }; this.hasServer = true; this.conn = 'live'; this.offset = j.now - Date.now(); this.serverOpen = j.open; if (j.open && j.state) { this.goLive(j.state); return; } } } catch { /* no server: run locally */ }
    if (!this.hasServer) this.conn = 'local'; if (!this.hasServer && this.open) { await this.localLive(); return; } const n = ist(this.now()); await this.replay(isWorkday(n.date) && n.sec >= DAY.end ? n.date : prevWorkday(n.date), DAY_START + 4500);
  }
  private goLive(state: WorldState) { this.world = World.from(state); this.mode = 'live'; this.date = state.date; this.rate = 1; this.cmds = []; this.snapAt = Date.now(); this.connect(); this.emit(); }
  private connect() {
    this.ws?.close(); const u = new URL('/api/ws', location.href); u.protocol = u.protocol.replace('http', 'ws'); const ws = new WebSocket(u); this.ws = ws; ws.onopen = () => { this.retry = 1000; };
    ws.onmessage = e => { try { const m = JSON.parse(e.data as string) as { k: string; cmd?: Command; n?: number; t?: number; h?: number }; if (m.k === 'cmd' && m.cmd) this.cmds.push(m.cmd); else if (m.k === 'viewers') this.viewers = m.n ?? 0; else if (m.k === 'hash' && this.mode === 'live' && this.world && this.world.t === m.t && this.world.hash() !== m.h) void this.resync(); else if (m.k === 'reload') void this.resync(); } catch { /* ignore */ } };
    ws.onclose = () => { if (this.mode === 'live' && this.ws === ws) setTimeout(() => void this.resync(), (this.retry = Math.min(20000, this.retry * 2))); };
  }
  async resync() { if (Date.now() - this.snapAt < 4000) return; try { const r = await fetch('/api/state?fresh=1'); const j = (await r.json()) as { now: number; open: boolean; state: WorldState | null }; this.offset = j.now - Date.now(); if (j.open && j.state) this.goLive(j.state); } catch { /* keep running locally; the next close event retries */ } }
  private async company(): Promise<Company> { if (!this.seed) this.seed = (await (await fetch(import.meta.env.BASE_URL + 'seed.json')).json()) as Company; return JSON.parse(JSON.stringify(this.seed)) as Company; }
  private async localLive() { const c = await this.company(); const d = ist(this.now()).date; this.world = World.newDay(c, d); this.mode = 'live'; this.date = d; this.world.runTo(Math.floor(this.t())); this.emit(); }
  async replay(date: string, t = DAY_START + 4500, rate = 1) { this.notice = ''; let pack: DayPack | null = null; if (this.hasServer) try { const r = await fetch('/api/day?date=' + date); if (r.ok) pack = (await r.json()) as DayPack; } catch { /* fall through */ } if (!pack) { pack = { date, company: await this.company(), commands: [] }; if (this.hasServer) this.notice = 'No recording for that day, so this is a sample day.'; } this.pack = pack; this.mode = 'replay'; this.date = date; this.rate = rate; this.playing = true; this.ws?.close(); this.ws = null; this.seek(t); }
  async backToLive() { const r = this.hasServer ? await fetch('/api/state?fresh=1') : null; if (r?.ok) { const j = (await r.json()) as { open: boolean; state: WorldState | null; now: number }; this.offset = j.now - Date.now(); if (j.open && j.state) { this.goLive(j.state); return; } } if (this.open) await this.localLive(); }
  seek(t: number) { const p = this.pack; if (!p) return; t = Math.max(DAY_START, Math.min(DAY.end - 1, t)); if (!this.world || this.mode !== 'replay' || t < this.world.t || this.world.s.date !== p.date || (this.world as World & { pk?: DayPack }).pk !== p) { this.world = World.newDay(JSON.parse(JSON.stringify(p.company)) as Company, p.date); (this.world as World & { pk?: DayPack }).pk = p; this.cmds = [...p.commands].sort((a, b) => a.t - b.t); } this.rt = t; this.advance(Math.floor(t)); this.emit(); }
  private advance(to: number) { const w = this.world!; while (this.cmds.length && this.cmds[0].t <= to) { const c = this.cmds.shift()!; if (c.t > w.t) w.runTo(c.t); w.apply(c); } w.runTo(to); }
  /** Called every animation frame. */
  frame() { const n = performance.now(), dt = Math.min(0.25, (n - this.lastNow) / 1000); this.lastNow = n; const w = this.world; if (!w) return; if (this.mode === 'replay') { if (this.playing) this.rt = Math.min(DAY.end - 1, this.rt + dt * this.rate); } const to = Math.floor(this.t()); if (to > w.t && to - w.t < 40000) { if (to - w.t > 900 && this.mode === 'live' && this.hasServer) { void this.resync(); w.runTo(Math.min(to, w.t + 300)); } else this.advance(to); } }
  emit() { this.version++; this.subs.forEach(f => f()); }
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
}
export const source = new Source();
export const useTick = () => useSyncExternalStore(source.sub, () => source.version);
export async function api<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET', headers: Record<string, string> = {}): Promise<T> { const r = await fetch('/api' + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' }); const ct = r.headers.get('content-type') ?? ''; if (!ct.includes('json')) throw new Error('The company server is not connected. Start it with "npm run dev" or deploy it.'); const j = (await r.json()) as T & { error?: string }; if (!r.ok) throw new Error(j.error ?? 'Something went wrong'); return j; }
