/** Integer PRNG (mulberry32). Same sequence in every browser and on the server. */
export function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13;
  return h >>> 0;
}
export class Rng {
  constructor(public s: number) {}
  u32(): number { this.s = (this.s + 0x6d2b79f5) | 0; let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; }
  f(): number { return this.u32() / 4294967296; }
  int(a: number, b: number): number { return a + (this.u32() % (b - a + 1)); }
  chance(p: number): boolean { return this.f() < p; }
  pick<T>(a: readonly T[]): T { return a[this.u32() % a.length]; }
  /** Approximately normal, built from sums so no log/cos is needed. */
  norm(mean: number, sd: number): number { let s = 0; for (let i = 0; i < 12; i++) s += this.f(); return mean + sd * (s - 6); }
  shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = this.u32() % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const round = (v: number, d = 0) => { const k = [1, 10, 100, 1000][d]; return Math.round(v * k) / k; };
