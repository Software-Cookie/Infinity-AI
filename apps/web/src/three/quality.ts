/** Picture quality. Chosen for the graphics card at start, lowered by itself if the picture gets slow, or fixed by the visitor. */
import type * as THREE from 'three';
export type Tier = 'low' | 'medium' | 'high' | 'ultra';
export interface Quality { tier: Tier; pr: number; msaa: number; shadow: number; shadowEvery: number; ao: 0 | 1 | 2; bloom: boolean; grass: number; hd: number; lod: number; trees: number; city: number; aniso: number; mp: number }
export const TIERS: Record<Tier, Quality> = {
  low: { tier: 'low', pr: 0.8, msaa: 0, shadow: 1024, shadowEvery: 3, ao: 0, bloom: false, grass: 0, hd: 0, lod: 0.45, trees: 0.6, city: 0.6, aniso: 2, mp: 0.9 },
  medium: { tier: 'medium', pr: 1, msaa: 0, shadow: 1536, shadowEvery: 2, ao: 1, bloom: true, grass: 9000, hd: 3, lod: 0.75, trees: 0.85, city: 0.85, aniso: 4, mp: 1.4 },
  high: { tier: 'high', pr: 1.25, msaa: 4, shadow: 2048, shadowEvery: 2, ao: 1, bloom: true, grass: 30000, hd: 6, lod: 1, trees: 1, city: 1, aniso: 8, mp: 2.1 },
  ultra: { tier: 'ultra', pr: 2, msaa: 4, shadow: 3072, shadowEvery: 1, ao: 2, bloom: true, grass: 60000, hd: 12, lod: 1.7, trees: 1, city: 1, aniso: 16, mp: 5 }
};
const KEY = 'inf.graphics';
export const saved = (): Tier | 'auto' => { try { const v = localStorage.getItem(KEY); return v && v in TIERS ? (v as Tier) : 'auto'; } catch { return 'auto'; } };
export const save = (t: Tier | 'auto') => { try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch { /* private mode */ } };
export function pick(r: THREE.WebGLRenderer): Quality {
  const url = new URLSearchParams(location.search).get('q'); if (url && url in TIERS) return { ...TIERS[url as Tier] }; const s = saved(); if (s !== 'auto') return { ...TIERS[s] };
  const gl = r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); const gpu = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (/SwiftShader|llvmpipe|Basic Render/i.test(gpu)) return { ...TIERS.low }; if (mobile) return { ...TIERS[mem >= 8 && /Apple|Adreno.*7\d\d|Adreno.*8\d\d|Immortalis/i.test(gpu) ? 'medium' : 'low'] };
  if (/RTX [345]0[6-9]0|RX (6[7-9]|7[7-9]|9)\d\d|Apple M[2-9]|RTX \d{4}/i.test(gpu)) return { ...TIERS.ultra }; if (/GeForce|GTX|RTX|Quadro|Radeon RX|Radeon Pro|Arc\b|Apple M1/i.test(gpu)) return { ...TIERS.high }; if (/Intel|Iris|UHD|Radeon|Vega/i.test(gpu)) return { ...TIERS.medium }; return { ...TIERS[mem >= 8 ? 'medium' : 'low'] };
}
