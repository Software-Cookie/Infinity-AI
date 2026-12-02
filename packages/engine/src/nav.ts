/** Grid A* over the campus. Pure integer costs and IEEE sqrt only, so every machine finds the same path. */
import { DOORS, DIR, ENTRANCE, FLOOR_H, FURN, GROUNDS, getSeat, ROOMS, STAIRS, X0, X1, YARD_Z, Z0, Z1, type Door, type Seat, type Wall } from './campus';
export const RES = 0.25; const W = (X1 - X0) / RES, HG = (YARD_Z - Z0) / RES, HU = (Z1 - Z0) / RES;
const hOf = (f: number) => (f === 0 ? HG : HU);
interface Grid { w: number; h: number; block: Uint8Array; pen: Uint8Array; door: Int16Array }
export const grids: Grid[] = [];
const cx = (x: number) => Math.floor((x - X0) / RES), cz = (z: number) => Math.floor((z - Z0) / RES);
const wx = (c: number) => X0 + (c + 0.5) * RES, wz = (c: number) => Z0 + (c + 0.5) * RES;

function build(f: number): Grid {
  const w = W, h = hOf(f), block = new Uint8Array(w * h), pen = new Uint8Array(w * h), door = new Int16Array(w * h).fill(-1);
  const rect = (x0: number, z0: number, x1: number, z1: number, v: number, a: { [k: number]: number } = block) => { for (let j = Math.max(0, cz(z0)); j <= Math.min(h - 1, cz(z1)); j++) for (let i = Math.max(0, cx(x0)); i <= Math.min(w - 1, cx(x1)); i++) { const px = wx(i), pz = wz(j); if (px >= x0 && px <= x1 && pz >= z0 && pz <= z1) a[j * w + i] = v; } };
  const g = 0.22; const wall = (x0: number, z0: number, x1: number, z1: number) => rect(Math.min(x0, x1) - g, Math.min(z0, z1) - g, Math.max(x0, x1) + g, Math.max(z0, z1) + g, 1);
  for (const o of FURN) if (o.f === f && !o.nb) { const ww = o.w ?? 0.6, d = o.d ?? 0.6; rect(o.x - ww / 2 - 0.18, o.z - d / 2 - 0.18, o.x + ww / 2 + 0.18, o.z + d / 2 + 0.18, 1); }
  for (const r of ROOMS) if (r.floor === f) { const [x0, z0, x1, z1] = r.rect; const s = (side: string, k: Wall | undefined) => { if (!k || k === 'none') return; if (side === 'n') wall(x0, z0, x1, z0); if (side === 's') wall(x0, z1, x1, z1); if (side === 'w') wall(x0, z0, x0, z1); if (side === 'e') wall(x1, z0, x1, z1); }; for (const side of ['n', 's', 'e', 'w'] as const) s(side, r.walls[side]); }
  wall(X0, Z0, X1, Z0); wall(X0, Z0, X0, Z1); wall(X1, Z0, X1, Z1); wall(X0, Z1, X1, Z1);
  // stairs: block the run and the opening above it, leave both landings free
  for (const s of STAIRS) { if (s.from === f || s.from + 1 === f) rect(s.bx + 0.35, s.bz - s.w / 2 - 0.12, s.tx - 0.35, s.bz + s.w / 2 + 0.12, 1); }
  if (f === 0) { rect(X0, Z1 + 0.6, -6.8, Z1 + 3, 1); rect(-1.2, Z1 + 0.6, X1, Z1 + 3, 1); for (const o of GROUNDS) rect(o.x - o.w / 2 - 0.25, o.z - o.d / 2 - 0.25, o.x + o.w / 2 + 0.25, o.z + o.d / 2 + 0.25, 1); }
  DOORS.forEach((d, k) => { if (d.floor !== f) return; const a = d.w / 2 - 0.12; const [hx, hz] = d.axis === 'x' ? [a, 0.4] : [0.4, a]; rect(d.x - hx, d.z - hz, d.x + hx, d.z + hz, 0); const [tx, tz] = d.axis === 'x' ? [a, 0.14] : [0.14, a]; rect(d.x - tx, d.z - tz, d.x + tx, d.z + tz, k, door); });
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { if (block[j * w + i]) continue; let n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const q = (j + b) * w + i + a; if (q >= 0 && q < block.length && block[q]) n++; } pen[j * w + i] = n > 0 ? 3 + Math.min(6, n) : 0; }
  return { w, h, block, pen, door };
}
for (let f = 0; f < 3; f++) grids.push(build(f));
export const free = (f: number, x: number, z: number) => { const g = grids[f], i = cx(x), j = cz(z); return i >= 0 && j >= 0 && i < g.w && j < g.h && !g.block[j * g.w + i]; };
function nearestFree(f: number, x: number, z: number): number {
  const g = grids[f], i0 = cx(x), j0 = cz(z);
  for (let r = 0; r < 14; r++) { let best = -1, bd = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const i = i0 + a, j = j0 + b; if (i < 0 || j < 0 || i >= g.w || j >= g.h || g.block[j * g.w + i]) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = j * g.w + i; } } if (best >= 0) return best; }
  return -1;
}
/* binary heap on (f, node) */
function astar(f: number, s: number, t: number): number[] | null {
  const g = grids[f], N = g.w * g.h; const cost = new Int32Array(N).fill(0x7fffffff), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const hk: number[] = [], hv: number[] = []; const tx = t % g.w, tz = (t / g.w) | 0;
  const heur = (n: number) => { const dx = Math.abs((n % g.w) - tx), dz = Math.abs(((n / g.w) | 0) - tz); return 10 * Math.max(dx, dz) + 4 * Math.min(dx, dz); };
  const push = (k: number, v: number) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] < k || (hk[p] === k && hv[p] <= v)) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], lk = hk.pop()!, lv = hv.pop()!; const n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && (hk[c + 1] < hk[c] || (hk[c + 1] === hk[c] && hv[c + 1] < hv[c]))) c++; if (hk[c] > lk || (hk[c] === lk && hv[c] >= lv)) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; } return v; };
  cost[s] = 0; push(heur(s), s);
  while (hk.length) {
    const u = pop(); if (done[u]) continue; done[u] = 1; if (u === t) { const p = [t]; let c = t; while (from[c] >= 0) { c = from[c]; p.push(c); } return p.reverse(); }
    const ui = u % g.w, uj = (u / g.w) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue; const i = ui + a, j = uj + b; if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue; const v = j * g.w + i; if (g.block[v] || done[v]) continue;
      if (a && b && (g.block[uj * g.w + i] || g.block[j * g.w + ui])) continue;
      const c = cost[u] + (a && b ? 14 : 10) + g.pen[v] + (g.door[v] >= 0 ? 4 : 0); if (c < cost[v]) { cost[v] = c; from[v] = u; push(c + heur(v), v); }
    }
  }
  return null;
}
function clear(f: number, ax: number, az: number, bx: number, bz: number): boolean { const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.sqrt(dx * dx + dz * dz) / 0.12); for (let i = 0; i <= n; i++) if (!free(f, ax + (dx * i) / n, az + (dz * i) / n)) return false; return true; }
export type Pt = [number, number];
export interface Leg { k: 'walk' | 'door' | 'stairs'; f: number; pts: Pt[]; len: number; door?: string; room?: string; into?: boolean; up?: boolean }
export const plen = (p: Pt[]) => { let L = 0; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1]; L += Math.sqrt(dx * dx + dz * dz); } return L; };
function smooth(f: number, p: Pt[]): Pt[] {
  if (p.length < 3) return p; const out: Pt[] = [p[0]]; let i = 0;
  while (i < p.length - 1) { let j = Math.min(p.length - 1, i + 60); while (j > i + 1 && !clear(f, p[i][0], p[i][1], p[j][0], p[j][1])) j--; out.push(p[j]); i = j; }
  // round corners once
  if (out.length < 3) return out; const r: Pt[] = [out[0]]; for (let k = 1; k < out.length - 1; k++) { const a = out[k - 1], b = out[k], c = out[k + 1]; const la = plen([a, b]), lc = plen([b, c]); const ta = Math.min(0.45, la / 2.2) / la, tc = Math.min(0.45, lc / 2.2) / lc; const p1: Pt = [b[0] + (a[0] - b[0]) * ta, b[1] + (a[1] - b[1]) * ta], p2: Pt = [b[0] + (c[0] - b[0]) * tc, b[1] + (c[1] - b[1]) * tc]; const m: Pt = [(p1[0] + 2 * b[0] + p2[0]) / 4, (p1[1] + 2 * b[1] + p2[1]) / 4]; r.push(p1, m, p2); } r.push(out[out.length - 1]); return r;
}
/** Where a person stands before sitting on this seat. */
export function approach(s: Seat): Pt { if (s.kind === 'stand' || s.kind === 'hidden' || s.kind === 'nap') return [s.x, s.z]; return [s.x + DIR[s.r][0] * 0.42, s.z + DIR[s.r][1] * 0.42]; }
function inRoom(d: Door, x: number, z: number): boolean { const r = ROOMS.find(q => q.id === d.room)!; return x >= r.rect[0] && x <= r.rect[2] && z >= r.rect[1] && z <= r.rect[3]; }
function floorLegs(f: number, a: Pt, b: Pt): Leg[] | null {
  const g = grids[f], s = nearestFree(f, a[0], a[1]), t = nearestFree(f, b[0], b[1]); if (s < 0 || t < 0) return null; const p = astar(f, s, t); if (!p) return null;
  const pts: Pt[] = p.map(n => [wx(n % g.w), wz((n / g.w) | 0)]); const legs: Leg[] = []; let seg: Pt[] = [a]; let i = 0;
  const flush = (end?: Pt) => { if (end) seg.push(end); if (seg.length > 1) { const first = seg[0], last = seg[seg.length - 1]; const mid = seg.slice(1, -1); let q = smooth(f, mid.length ? mid : [first, last]); if (mid.length) q = [first, ...q, last]; const L = plen(q); if (L > 0.05) legs.push({ k: 'walk', f, pts: q, len: L }); } };
  while (i < p.length) {
    const dk = g.door[p[i]];
    if (dk >= 0) {
      const d = DOORS[dk]; let j = i; while (j < p.length && g.door[p[j]] === dk) j++;
      const prev = pts[Math.max(0, i - 1)], sgn = d.axis === 'x' ? (prev[1] < d.z ? -1 : 1) : prev[0] < d.x ? -1 : 1; const k = 0.85;
      const pre: Pt = d.axis === 'x' ? [d.x, d.z + sgn * k] : [d.x + sgn * k, d.z], post: Pt = d.axis === 'x' ? [d.x, d.z - sgn * k] : [d.x - sgn * k, d.z];
      while (seg.length > 1) { const e = seg[seg.length - 1]; const dd = d.axis === 'x' ? Math.abs(e[1] - d.z) : Math.abs(e[0] - d.x); if (dd < k) seg.pop(); else break; }
      flush(pre); if (seg.length < 2 && plen([seg[0], pre]) > 0.05) legs.push({ k: 'walk', f, pts: [seg[0], pre], len: plen([seg[0], pre]) });
      legs.push({ k: 'door', f, pts: [pre, post], len: 2 * k, door: d.id, room: d.room, into: d.id === 'entrance' ? post[1] < d.z : inRoom(d, post[0], post[1]) });
      seg = [post]; i = j; while (i < p.length) { const e = pts[i]; const dd = d.axis === 'x' ? Math.abs(e[1] - d.z) : Math.abs(e[0] - d.x); if (dd < k && g.door[p[i]] < 0 && Math.abs(d.axis === 'x' ? e[0] - d.x : e[1] - d.z) < 1) i++; else break; }
    } else { seg.push(pts[i]); i++; }
  }
  flush(b); return legs;
}
const cache = new Map<string, Leg[] | null>();
/** Route between two points on any floors. */
export function route(fa: number, a: Pt, fb: number, b: Pt): Leg[] | null {
  const key = `${fa},${a[0]},${a[1]}>${fb},${b[0]},${b[1]}`; const hit = cache.get(key); if (hit !== undefined) return hit;
  let out: Leg[] | null = []; let f = fa, p = a;
  while (out && f !== fb) {
    const up = fb > f, st = STAIRS[up ? f : f - 1]; const s0: Pt = up ? [st.bx, st.bz] : [st.tx, st.tz], s1: Pt = up ? [st.tx, st.tz] : [st.bx, st.bz];
    const l = floorLegs(f, p, s0); if (!l) { out = null; break; } const run = plen([s0, s1]); out.push(...l, { k: 'stairs', f, pts: [s0, s1], len: Math.sqrt(run * run + FLOOR_H * FLOOR_H), up }); f += up ? 1 : -1; p = s1;
  }
  if (out) { const l = floorLegs(f, p, b); out = l ? [...out, ...l] : null; }
  if (cache.size > 6000) cache.clear(); cache.set(key, out); return out;
}
export const routeToSeat = (f: number, p: Pt, seatId: string) => { const s = getSeat(seatId); return route(f, p, s.floor, approach(s)); };
export { ENTRANCE };
