/** Loading: textures, surface materials and models, with one progress counter for the opening screen. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const BASE = import.meta.env.BASE_URL;
/** The opening screen waits for the first wave (grounds, building, sky, trees). Everything else streams in behind it. */
export const progress = { done: 0, total: 0, idle: 0 };
const bump = (d: number, t: number) => { progress.done += d; progress.total += t; progress.idle = performance.now(); };
export const ready = () => progress.total > 0 && progress.done >= progress.total;
let secondWave: () => void = () => {}; /** Resolves when the first wave is in. */
export const later = new Promise<void>(r => { secondWave = r; }); export const openLater = () => secondWave();
let prepare: (o: THREE.Object3D) => Promise<unknown> = () => Promise.resolve(); export const setPrepare = (f: typeof prepare) => { prepare = f; };
/** Build an object's shaders in the background before it is first drawn, so nothing stutters when it appears. */
export const warm = (o: THREE.Object3D): Promise<unknown> => Promise.race([prepare(o).catch(() => 0), new Promise(r => setTimeout(r, 6000))]);
export const gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
let aniso = 8; export const setAniso = (n: number) => { aniso = n; };
async function bitmap(url: string): Promise<ImageBitmap> { for (let i = 0; ; i++) { try { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); return await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { if (i > 2) throw e; await new Promise(f => setTimeout(f, 500 * (i + 1))); } } }
const cache = new Map<string, THREE.Texture>();
/** A picture decoded off the main thread. `quiet` pictures wait for the second wave. */
export function tx(file: string, srgb = false, quiet = false): THREE.Texture {
  let t = cache.get(file); if (t) return t; const n = (t = new THREE.Texture()); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.anisotropy = aniso; if (srgb) n.colorSpace = THREE.SRGBColorSpace; cache.set(file, n);
  const go = async () => { try { n.image = await bitmap(BASE + file); n.needsUpdate = true; } catch { /* the surface keeps its plain colour */ } }; if (quiet) void later.then(go); else { bump(0, 1); void go().then(() => bump(1, 0)); } return n;
}
/* ------------------------------------------------------------------ surfaces */
export type Place = 'in' | 'out';
export interface SurfaceOpts { tile: number; color?: THREE.ColorRepresentation; rough?: number; metal?: number; bump?: number; vc?: boolean; side?: THREE.Side; env?: number; plain?: boolean; late?: boolean; soft?: boolean }
const insideMats = new Set<THREE.MeshStandardMaterial>(); let insideEnv: THREE.Texture | null = null; let insideK = 1;
/** Indoor materials take their ambient light and reflections from a room, not from the open sky. */
export function indoors<T extends THREE.Material>(m: T): T { const s = m as unknown as THREE.MeshStandardMaterial; if (!('envMap' in s) || insideMats.has(s)) return m; s.userData.k = s.userData.k ?? s.envMapIntensity; insideMats.add(s); if (insideEnv) { s.envMap = insideEnv; s.envMapIntensity = s.userData.k * insideK; s.needsUpdate = true; } return m; }
export function setInside(env: THREE.Texture | null, k: number) { const swap = env !== insideEnv; insideEnv = env; insideK = k; for (const m of insideMats) { if (swap) { const had = !!m.envMap; m.envMap = env; if (!had) m.needsUpdate = true; } m.envMapIntensity = (m.userData.k ?? 1) * k; } }
export const insideTexture = () => insideEnv; export const insideLevel = () => insideK;
const surf = new Map<string, THREE.MeshStandardMaterial>();
/** A photographed surface: colour, relief, roughness and metal. UVs are in metres and divided by `tile`. */
export function surface(key: string, file: string | null, place: Place, o: SurfaceOpts): THREE.MeshStandardMaterial {
  const id = key + place; const hit = surf.get(id); if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? '#ffffff', roughness: o.rough ?? 1, metalness: o.metal ?? (file ? 1 : 0), vertexColors: !!o.vc, side: o.side ?? THREE.FrontSide }); m.name = key; m.userData.tile = o.tile; m.userData.late = o.late; m.userData.k = o.env ?? 1; m.envMapIntensity = o.env ?? 1;
  if (file) { const q = place === 'in'; m.map = tx(`tex/${file}_c.webp`, true, q); if (!o.plain) { m.normalMap = tx(`tex/${file}_n.webp`, false, q || !!o.soft); m.normalScale.setScalar(o.bump ?? 1); const orm = tx(`tex/${file}_o.webp`, false, q || !!o.soft); m.roughnessMap = orm; if (o.metal === undefined) m.metalness = 0; else m.metalnessMap = orm; } }
  surf.set(id, m); if (place === 'in') indoors(m); return m;
}
/** Window glass: clear when you look straight through, mirror-like at a shallow angle. */
export function glass(key: string, place: Place, tint: string, clear: number, o: { rough?: number; max?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const id = key + place; const hit = surf.get(id); if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: o.rough ?? 0.03, metalness: 0, transparent: true, opacity: clear, depthWrite: false, side: o.side ?? THREE.DoubleSide, premultipliedAlpha: true }); m.name = key; m.forceSinglePass = true; m.userData.tile = 1; m.userData.k = 1.15; m.envMapIntensity = 1.15; const max = (o.max ?? 0.8).toFixed(3);
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float fz = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.6); float gA = mix(diffuseColor.a, ${max}, fz); gl_FragColor = vec4(totalDiffuse * gA + totalSpecular * mix(${place === 'in' ? '0.42, 1.2' : '0.85, 1.5'}, fz), gA);`).replace('#include <premultiplied_alpha_fragment>', ''); }; m.customProgramCacheKey = () => 'glass' + max + place;
  surf.set(id, m); if (place === 'in') indoors(m); return m;
}
/* ------------------------------------------------------------------ models */
export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; local: THREE.Matrix4 }
export interface Model { name: string; lod0: Part[]; lod1: Part[]; size: THREE.Vector3; box: THREE.Box3 }
const models = new Map<string, Promise<Model>>();
export function model(name: string): Promise<Model> {
  let p = models.get(name); if (p) return p;
  p = later.then(() => gltf.loadAsync(`${BASE}models/${name}.glb`)).then(g => {
    g.scene.updateMatrixWorld(true); const out: Model = { name, lod0: [], lod1: [], size: new THREE.Vector3(), box: new THREE.Box3() };
    g.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; let low = false; for (let q: THREE.Object3D | null = m; q; q = q.parent) if (q.name.startsWith('lod1')) low = true; const mt = m.material as THREE.MeshStandardMaterial; for (const t of [mt.map, mt.normalMap, mt.roughnessMap]) if (t) t.anisotropy = Math.min(4, aniso); if (mt.alphaTest > 0) { mt.alphaToCoverage = true; mt.side = THREE.DoubleSide; } (low ? out.lod1 : out.lod0).push({ geo: m.geometry, mat: mt, local: m.matrixWorld.clone() }); if (!low) { m.geometry.computeBoundingBox(); out.box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); } });
    if (!out.lod1.length) out.lod1 = out.lod0; out.box.getSize(out.size); return out;
  });
  models.set(name, p); return p;
}
const variants = new Map<string, THREE.Material>();
/** A copy of a model's material for indoor use, or with a tint ('#rrggbb', '#rrggbb*brightness', or '#rrggbb*brightness*grey' to colour only the grey parts). Copies are shared. */
export function variant(m: THREE.Material, place: Place, tint?: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.Material { const id = m.uuid + place + (tint ?? '') + JSON.stringify(o); let v = variants.get(id) as THREE.MeshStandardMaterial | undefined; if (v) return v; v = (m as THREE.MeshStandardMaterial).clone(); if (tint) { const [c, b, grey] = tint.split('*'); const col = new THREE.Color(c); if (b) col.multiplyScalar(Number(b)); if (grey) { const u = { value: col }; v.onBeforeCompile = s => { s.uniforms.tintC = u; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 tintC;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); float sat = (mx - mn) / max(mx, 0.001); diffuseColor.rgb *= mix(tintC, vec3(1.0), smoothstep(0.22, 0.42, sat)); }'); }; v.customProgramCacheKey = () => 'greytint'; } else v.color.copy(col); } v.setValues(o); v.userData = { k: place === 'in' ? 1 : 0.9 }; v.envMapIntensity = v.userData.k; if (place === 'in') indoors(v); variants.set(id, v); return v; }
