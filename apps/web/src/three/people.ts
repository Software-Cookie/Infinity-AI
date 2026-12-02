/** People: shared motion capture, emotion in posture and face, full-detail skin and cloth up close, feet that stand on the stairs. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { FLOOR_H, STAIRS, type Agent, type LiveLeg } from '@infinity/engine';
import { insideLevel, insideTexture, later, warm } from './assets';
import { groundY } from './levels';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const BASE = import.meta.env.BASE_URL + 'people/';
interface Src { scene: THREE.Object3D }
const models = new Map<string, Promise<Src>>(), hdModels = new Map<string, Promise<Src>>(); const clipSets: Record<string, Promise<ClipSet>> = {};
interface ClipSet { clips: Record<string, THREE.AnimationClip>; dz: Record<string, number>; speed: number; fingers: { name: string; q: THREE.Quaternion }[] }
const loadModel = (m: string) => { let p = models.get(m); if (!p) models.set(m, (p = later.then(() => loader.loadAsync(BASE + m + '.glb')).then(g => ({ scene: g.scene })))); return p; };
const loadHd = (m: string) => { let p = hdModels.get(m); if (!p) hdModels.set(m, (p = loader.loadAsync(`${BASE}hd/${m}.glb`).then(g => { g.scene.traverse(o => { const x = o as THREE.SkinnedMesh; if (x.isMesh) { const mt = x.material as THREE.MeshStandardMaterial; for (const t of [mt.map, mt.normalMap]) if (t) t.anisotropy = 4; } }); return { scene: g.scene }; }))); return p; };
function loadClips(sex: 'm' | 'f'): Promise<ClipSet> {
  return (clipSets[sex] ??= loader.loadAsync(BASE + `clips_${sex}.glb`).then(g => {
    const out: ClipSet = { clips: {}, dz: {}, speed: 1.1, fingers: [] };
    for (const c of g.animations) {
      const root = c.tracks.find(t => t.name === 'Bip01.position'); let dz = 0;
      if (root) { const v = root.values, n = v.length / 3; dz = v[(n - 1) * 3 + 2] - v[2]; const x0 = v[0], z0 = v[2]; const moving = /^walk/.test(c.name), keep = c.name === 'sitDown' || c.name === 'standUp'; if (moving) { out.speed = c.name === 'walk' ? Math.abs(dz) / c.duration || 1.1 : out.speed; for (let i = 0; i < n; i++) { const k = root.times[i] / c.duration; v[i * 3] -= x0; v[i * 3 + 2] -= z0 + dz * k; } } else if (keep) for (let i = 0; i < n; i++) { v[i * 3] -= x0; v[i * 3 + 2] -= z0; } else { let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += v[i * 3] / n; mz += v[i * 3 + 2] / n; } for (let i = 0; i < n; i++) { v[i * 3] -= mx; v[i * 3 + 2] -= mz; } } }
      if (c.name === 'idle') { for (const t of c.tracks) if (/Finger/.test(t.name)) out.fingers.push({ name: t.name.split('.')[0], q: new THREE.Quaternion().fromArray(t.values as unknown as number[], 0) }); }
      c.tracks = c.tracks.filter(t => !/Finger|Toe/.test(t.name)); out.clips[c.name] = c; out.dz[c.name] = dz;
    }
    return out;
  }));
}
/* ------------------------------------------------------------------ skin, cloth, hair */
const SUN = `#if NUM_SUN_LIGHTS > 0
  #define INF_L sunLights[0].direction
  #define INF_C sunLights[0].color
#elif NUM_DIR_LIGHTS > 0
  #define INF_L directionalLights[0].direction
  #define INF_C directionalLights[0].color
#endif`;
/** Skin: light wraps softly round the form with a warm tint, eyes are wet and bright, faces have a faint edge glow. */
function skinMaterial(src: THREE.MeshStandardMaterial, eye: boolean): THREE.MeshStandardMaterial {
  const m = src.clone(); m.envMapIntensity = 1; m.metalness = 0; m.side = THREE.FrontSide;
  m.onBeforeCompile = s => {
    if (eye) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _eye; varying float vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = _eye;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${eye ? 'varying float vEye;' : ''}\nfloat gSkin = 0.0; float gEye = 0.0;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)); float sat = (mx - mn) / max(mx, 1e-3); gSkin = smoothstep(0.015, 0.06, c.r - c.b) * step(c.b, c.g * 1.06) * step(c.g, c.r) * smoothstep(0.18, 0.34, sat) * (1.0 - smoothstep(0.8, 0.9, sat)) * smoothstep(0.02, 0.08, mx);
      ${eye ? 'gEye = vEye;' : ''} gSkin *= 1.0 - gEye; roughnessFactor = mix(roughnessFactor, 0.05, gEye); diffuseColor.rgb *= mix(1.0, 0.82, gEye); roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.42), gSkin); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.32, 0.54, 0.14))), gSkin * 0.2); }`)
      .replace('#include <opaque_fragment>', `
      ${SUN}
      #ifdef INF_L
        { float nl = dot(normalize(vNormal), INF_L); vec3 wr = vec3(0.45, 0.17, 0.09); vec3 wl = clamp((vec3(nl) + wr) / ((1.0 + wr) * (1.0 + wr)), 0.0, 1.0); vec3 extra = max(wl - vec3(clamp(nl, 0.0, 1.0)), 0.0); float lit = clamp(dot(reflectedLight.directDiffuse, vec3(0.33)) * 4.0 + 0.12, 0.0, 1.0); outgoingLight += extra * diffuseColor.rgb * INF_C * RECIPROCAL_PI * gSkin * lit * vec3(0.8, 0.44, 0.34); }
      #endif
      { float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 4.5); outgoingLight += gSkin * fr * (reflectedLight.indirectDiffuse * vec3(0.5, 0.3, 0.24)); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'skin' + eye; return m;
}
function hairMaterial(src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial { const m = src.clone(); m.alphaTest = 0.5; m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.roughness = 0.62; m.metalness = 0; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')).replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= 0.12; reflectedLight.directSpecular *= 0.35; reflectedLight.indirectDiffuse *= 0.85;'); }; m.customProgramCacheKey = () => 'hair'; return m; }
const MAP: Record<string, string> = { sitTalk: 'sitShrug', sleep: 'sitRelax', play: 'cheer', walkFast: 'walkFast', lookAround: 'idle2' };
const ONCE = new Set(['sitDown', 'standUp', 'knock', 'nod', 'deny', 'invite']);
export interface Pose { x: number; y: number; z: number; yaw: number; floor: number; moving: boolean; speed: number; stairs: boolean }
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
/** Position along a leg at time t (seconds, fractional). */
export function legPoint(l: LiveLeg, t: number): { x: number; z: number; k: number; dx: number; dz: number } {
  let k = Math.max(0, Math.min(1, (t - l.t0) / l.dur)); const e = Math.min(0.18, 0.5 / l.dur); k = k < e ? (k * k) / (2 * e * (1 - e)) : k > 1 - e ? 1 - ((1 - k) * (1 - k)) / (2 * e * (1 - e)) : (k - e / 2) / (1 - e);
  let tot = 0; const n = l.pts.length; for (let i = 1; i < n; i++) tot += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]); let s = k * tot; for (let i = 1; i < n; i++) { const dx = l.pts[i][0] - l.pts[i - 1][0], dz = l.pts[i][1] - l.pts[i - 1][1], d = Math.hypot(dx, dz); if (s <= d || i === n - 1) { const q = d ? Math.min(1, s / d) : 1; return { x: l.pts[i - 1][0] + dx * q, z: l.pts[i - 1][1] + dz * q, k, dx, dz }; } s -= d; } return { x: l.pts[0][0], z: l.pts[0][1], k, dx: 0, dz: 1 };
}
/** Height of the stair tread under a point, or null when the point is not on stairs. */
function stairY(x: number, z: number, y: number): number | null { for (const s of STAIRS) { if (Math.abs(z - s.bz) > s.w / 2 + 0.2 || x < s.bx - 0.4 || x > s.tx + 0.35) continue; const base = s.from * FLOOR_H; if (y < base - 1 || y > base + FLOOR_H + 1) continue; const n = 20, run = (s.tx - s.bx) / n; const i = Math.floor((x - s.bx) / run); return base + Math.max(0, Math.min(n, i + 1)) * (FLOOR_H / n); } return null; }
export class Person {
  root = new THREE.Group(); ready = false; mixer?: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction> = {}; set?: ClipSet; cur = ''; yaw = 0; head?: THREE.Object3D; neck?: THREE.Object3D; jaw?: THREE.Object3D; pelvis?: THREE.Object3D; legs: { thigh: THREE.Object3D; calf: THREE.Object3D; foot: THREE.Object3D; off: number }[] = []; eyes: THREE.Object3D[] = []; face: Record<string, THREE.Object3D> = {}; rest = new Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion }>(); lookYaw = 0; lookPitch = 0; floor = 0; acc = Math.random(); smile = 0; frown = 0; talk = 0; blink = 1 + Math.random() * 4; phase = Math.random(); ring: THREE.Mesh; started = false; ringMat: THREE.MeshBasicMaterial; offX = 0; offZ = 0; gx = 0; gy = 0; gt = 0; private low: THREE.SkinnedMesh[] = []; private hd: THREE.SkinnedMesh[] = []; private hdState: 0 | 1 | 2 = 0; isHd = false; private mats: THREE.MeshStandardMaterial[] = []; private inside: boolean | null = null; private lastK = -1; private pelvisY = 0; private bones = new Map<string, THREE.Bone>(); seatDrop = 0;
  constructor(public id: string, public model: string, public sex: 'm' | 'f', parent: THREE.Object3D) { parent.add(this.root); this.root.visible = false; this.ringMat = new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0, depthWrite: false }); this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 40), this.ringMat); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.renderOrder = 2; this.root.add(this.ring); }
  async load() {
    if (this.started) return; this.started = true; const [src, set] = await Promise.all([loadModel(this.model), loadClips(this.sex)]); const m = SkeletonUtils.clone(src.scene); this.set = set;
    m.traverse(o => { const x = o as THREE.SkinnedMesh; if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone); if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; x.frustumCulled = false; const s = x.material as THREE.MeshStandardMaterial; s.metalness = 0; s.roughness = 0.82; s.vertexColors = false; const mt = /opacity/i.test(s.name) ? hairMaterial(s) : skinMaterial(s, false); this.mats.push(mt); x.material = mt; this.low.push(x); } this.rest.set(o, { p: o.position.clone(), q: o.quaternion.clone() }); if (/Eyebrow|MouthCorner|EyeBlinkTop|MUpperLip|MBottomLip/.test(o.name)) this.face[o.name.replace('Bip01_', '')] = o; if (/Bip01_[LR]Eye$/.test(o.name)) this.eyes.push(o); });
    this.head = m.getObjectByName('Bip01_Head') ?? undefined; this.neck = m.getObjectByName('Bip01_Neck') ?? undefined; this.jaw = m.getObjectByName('Bip01_MJaw') ?? undefined; this.pelvis = m.getObjectByName('Bip01_Pelvis') ?? undefined; for (const s of ['L', 'R']) { const t = m.getObjectByName(`Bip01_${s}_Thigh`), c = m.getObjectByName(`Bip01_${s}_Calf`), f = m.getObjectByName(`Bip01_${s}_Foot`); if (t && c && f) this.legs.push({ thigh: t, calf: c, foot: f, off: 0 }); } for (const f of set.fingers) m.getObjectByName(f.name)?.quaternion.copy(f.q);
    this.mixer = new THREE.AnimationMixer(m); for (const [k, c] of Object.entries(set.clips)) this.actions[k] = this.mixer.clipAction(c); await warm(m); this.root.add(m); this.ready = true; this.inside = null;
  }
  /** Swap to the close-up body. It reuses this person's bones, so nothing jumps. */
  wantHd(on: boolean) {
    if (!this.ready) return; if (on && this.hdState === 0) { this.hdState = 1; void loadHd(this.model).then(async src => { const add: THREE.SkinnedMesh[] = []; src.scene.traverse(o => { const x = o as THREE.SkinnedMesh; if (!x.isSkinnedMesh) return; const bones = x.skeleton.bones.map(b => this.bones.get(b.name)!); if (bones.some(b => !b)) return; const s = x.material as THREE.MeshStandardMaterial; const mt = /opacity/i.test(s.name) ? hairMaterial(s) : skinMaterial(s, !!x.geometry.attributes._eye); this.mats.push(mt); const n = new THREE.SkinnedMesh(x.geometry, mt); n.castShadow = n.receiveShadow = true; n.frustumCulled = false; n.bind(new THREE.Skeleton(bones, x.skeleton.boneInverses), x.bindMatrix); n.visible = false; add.push(n); }); const hold = new THREE.Group(); if (add.length) hold.add(...add); await warm(hold); for (const n of add) this.low[0].parent!.add(n); this.hd = add; this.hdState = add.length ? 2 : 1; this.inside = null; }).catch(() => { this.hdState = 1; }); }
    const show = on && this.hdState === 2; if (show !== this.isHd) { this.isHd = show; for (const l of this.low) l.visible = !show; for (const h of this.hd) h.visible = show; }
  }
  play(name: string, dur?: number) {
    const n = MAP[name] ?? name; if (this.cur === name) return; const a = this.actions[n] ?? this.actions.idle; if (!a) return; const prev = this.actions[MAP[this.cur] ?? this.cur]; const hard = this.cur === 'sitDown' || this.cur === 'standUp'; a.reset(); a.enabled = true; a.setEffectiveWeight(1);
    const once = ONCE.has(name); a.setLoop(once ? THREE.LoopOnce : /^walk/.test(n) ? THREE.LoopRepeat : THREE.LoopPingPong, Infinity); a.clampWhenFinished = true; a.timeScale = dur && once ? a.getClip().duration / dur : 1; if (!once && !/^walk/.test(n)) a.time = this.phase * a.getClip().duration; a.play(); if (prev && prev !== a) { if (hard || name === 'standUp') prev.stop(); else prev.crossFadeTo(a, 0.35, false); } this.cur = name;
  }
  /** Where this agent is, from simulation state at fractional time t. */
  static locate(a: Agent, t: number): Pose {
    if (a.leg) { const p = legPoint(a.leg, t); let y = a.leg.f * FLOOR_H; if (a.leg.k === 'stairs') y += (a.leg.up ? p.k : -p.k) * FLOOR_H; else if (a.leg.f === 0) y = groundY(p.x, p.z); return { x: p.x, z: p.z, y, yaw: Math.atan2(p.dx, p.dz), floor: a.leg.k === 'stairs' && p.k > 0.5 ? a.leg.f + (a.leg.up ? 1 : -1) : a.leg.f, moving: t < a.leg.t0 + a.leg.dur, speed: a.leg.len / a.leg.dur, stairs: a.leg.k === 'stairs' }; }
    return { x: a.x, z: a.z, y: a.f === 0 ? groundY(a.x, a.z) : a.f * FLOOR_H, yaw: Math.atan2(a.hx, a.hz), floor: a.f, moving: false, speed: 0, stairs: false };
  }
  /** Ambient light: a room inside, the sky outside. */
  light(inside: boolean) { const k = inside ? insideLevel() : 1; if (inside === this.inside && Math.abs(k - this.lastK) < 0.01) return; const tex = insideTexture(); if (inside && !tex) return; this.inside = inside; this.lastK = k; for (const m of this.mats) { m.envMap = inside ? tex : null; m.envMapIntensity = inside ? k : 0.9; } }
  update(a: Agent, t: number, dt: number, rate: number, dist: number, lookAt: THREE.Vector3 | null, mood: { e: string; v: number }, talking: boolean, push: { x: number; z: number }) {
    const p = Person.locate(a, t); this.floor = p.floor; let yaw = p.yaw; let ox = 0, oz = 0; const near = dist < 14;
    if (a.pose === 'standUp' && !a.leg) { ox = -a.hx * 0.42; oz = -a.hz * 0.42; }
    if (lookAt && !a.leg && !a.sit && a.pose !== 'standUp' && a.pose !== 'sitDown') yaw = Math.atan2(lookAt.x - p.x, lookAt.z - p.z);
    const free = !a.sit && a.pose !== 'sitDown' && a.pose !== 'standUp'; this.offX = damp(this.offX, free ? push.x : 0, 5, dt); this.offZ = damp(this.offZ, free ? push.z : 0, 5, dt); if (p.moving && free) yaw += Math.atan2(this.offX * Math.cos(p.yaw) - this.offZ * Math.sin(p.yaw), 2.2) * 0.4;
    this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-7 * dt)); this.root.position.set(p.x + ox + this.offX, p.y, p.z + oz + this.offZ); this.root.rotation.y = this.yaw; if (!this.ready) return;
    let pose = p.moving ? (p.speed > 1.8 ? 'walkFast' : 'walk') : a.pose; if (!p.moving && a.pose === 'walk') pose = a.sit ? 'sitIdle' : 'idle'; if (talking && a.sit && !/^deskThink/.test(pose)) pose = 'sitTalk'; this.play(pose, 2); if (p.moving) { const act = this.actions[pose] ?? this.actions.walk; if (act && this.set) act.timeScale = THREE.MathUtils.clamp((p.speed * rate * (p.stairs ? 1.5 : 1)) / this.set.speed, 0.4, 2.6); }
    this.acc += dt; const step = dist < 22 ? 0 : dist < 45 ? 1 / 24 : 1 / 12; if (this.acc < step) return; this.mixer!.update(this.acc); const d = this.acc; this.acc = 0; if (this.pelvis) this.pelvis.position.copy(this.rest.get(this.pelvis)!.p); if (p.stairs && dist < 30) this.feet(p.y); else this.pelvisY = 0;
    /* head look-at, mouth, brows */
    let ty = 0, tp = 0; if (lookAt && this.head) { this.head.getWorldPosition(tmpA); tmpB.copy(lookAt).sub(tmpA); ty = THREE.MathUtils.clamp(wrap(Math.atan2(tmpB.x, tmpB.z) - this.yaw), -1.1, 1.1); tp = THREE.MathUtils.clamp(Math.atan2(tmpB.y, Math.hypot(tmpB.x, tmpB.z)), -0.45, 0.35); } else if (!lookAt && free && near) { ty = Math.sin(t * 0.31 + this.phase * 40) * 0.16; } if (mood.e === 'sad' || mood.e === 'shame') tp -= 0.28 * mood.v; this.lookYaw = damp(this.lookYaw, ty, 4, d); this.lookPitch = damp(this.lookPitch, tp, 4, d);
    if ((Math.abs(this.lookYaw) > 0.01 || Math.abs(this.lookPitch) > 0.01) && this.head && this.neck) { this.root.updateMatrixWorld(true); tmpA.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); for (const [b, f] of [[this.neck, 0.4], [this.head, 0.6]] as const) { q1.setFromAxisAngle(UP, this.lookYaw * f).multiply(q2.setFromAxisAngle(tmpA, -this.lookPitch * f)); b.parent!.getWorldQuaternion(q2); b.quaternion.premultiply(q2).premultiply(q1).premultiply(q2.invert()); b.updateMatrixWorld(true); } }
    this.talk = damp(this.talk, talking ? 1 : 0, 10, d); if (this.jaw) { const r = this.rest.get(this.jaw)!; this.jaw.quaternion.copy(r.q); const n = Math.abs(Math.sin(t * 13) * Math.sin(t * 5.3 + this.phase * 6)); q1.setFromAxisAngle(tmpB.set(0, 0, 1), this.talk * (0.02 + 0.13 * n)); this.jaw.quaternion.multiply(q1); }
    if (!near) return; this.gt -= d; if (this.gt < 0) { this.gt = 0.4 + Math.random() * 2.2; this.gx = (Math.random() - 0.5) * 0.22; this.gy = (Math.random() - 0.5) * 0.1; } for (const e of this.eyes) { const r = this.rest.get(e)!; e.quaternion.copy(r.q); e.parent!.getWorldQuaternion(q2); tmpA.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); q1.setFromAxisAngle(UP, this.gx).multiply(q3.setFromAxisAngle(tmpA, this.gy)); e.quaternion.premultiply(q2).premultiply(q1).premultiply(q2.invert()); }
    const good = mood.e === 'joy' || mood.e === 'pride' ? mood.v : mood.e === 'calm' ? 0.2 : 0, bad = ['anger', 'stress', 'fear', 'sad', 'shame'].includes(mood.e) ? mood.v : 0; this.smile = damp(this.smile, good - bad * 0.7, 3, d); this.frown = damp(this.frown, mood.e === 'anger' ? mood.v : mood.e === 'stress' || mood.e === 'fear' ? -mood.v : 0, 3, d); this.blink -= d; const bl = this.blink < 0.13 ? 1 : 0; if (this.blink < 0) this.blink = 2 + Math.random() * 4;
    this.offset('LMouthCorner', this.smile * 0.011); this.offset('RMouthCorner', this.smile * 0.011); this.offset('LInnerEyebrow', -this.frown * 0.008); this.offset('RInnerEyebrow', -this.frown * 0.008); this.offset('LEyeBlinkTop', -bl * 0.009); this.offset('REyeBlinkTop', -bl * 0.009);
  }
  /** Plant both feet on the stair treads: lower the hips to the lower foot and bend each knee to reach. */
  private feet(rootY: number) {
    if (!this.pelvis || this.legs.length < 2) return; this.root.updateMatrixWorld(true); let drop = 0; const want: (number | null)[] = []; const R = this.root.position; let low = 9; for (const l of this.legs) { l.foot.getWorldPosition(tmpA); tmpA.x = R.x + (tmpA.x - R.x) * 0.55; tmpA.z = R.z + (tmpA.z - R.z) * 0.55; const s = stairY(tmpA.x, tmpA.z, rootY); want.push(s); if (s !== null) low = Math.min(low, s - rootY); } drop = low > 8 ? 0 : THREE.MathUtils.clamp(low, -0.18, 0.2); this.pelvisY = damp(this.pelvisY, drop, 12, 0.016); this.pelvis.getWorldPosition(tmpA); tmpA.y += this.pelvisY; this.pelvis.parent!.worldToLocal(tmpA); this.pelvis.position.copy(tmpA); this.pelvis.updateMatrixWorld(true);
    this.legs.forEach((l, i) => { const s = want[i]; if (s === null) return; l.foot.getWorldPosition(tmpC); const ankle = tmpC.y - this.pelvisY - rootY; tmpC.x = R.x + (tmpC.x - R.x) * 0.55; tmpC.z = R.z + (tmpC.z - R.z) * 0.55; this.ik(l, tmpC.setY(s + Math.max(0.05, ankle))); });
  }
  private ik(l: { thigh: THREE.Object3D; calf: THREE.Object3D; foot: THREE.Object3D }, target: THREE.Vector3) {
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); l.thigh.getWorldPosition(A); l.calf.getWorldPosition(B); l.foot.getWorldPosition(C); const fq = l.foot.getWorldQuaternion(new THREE.Quaternion()); const a = A.distanceTo(B), b = B.distanceTo(C); const T = target.clone(); const d = THREE.MathUtils.clamp(A.distanceTo(T), 0.2, a + b - 0.004);
    const bend = (o: THREE.Object3D, axis: THREE.Vector3, ang: number) => { const pq = o.parent!.getWorldQuaternion(new THREE.Quaternion()); const w = o.getWorldQuaternion(new THREE.Quaternion()); const nq = new THREE.Quaternion().setFromAxisAngle(axis, ang).multiply(w); o.quaternion.copy(pq.invert().multiply(nq)); o.updateMatrixWorld(true); };
    const cur = Math.acos(THREE.MathUtils.clamp((a * a + b * b - A.distanceToSquared(C)) / (2 * a * b), -1, 1)), need = Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)); const ax = new THREE.Vector3().crossVectors(B.clone().sub(A), C.clone().sub(B)); if (ax.lengthSq() < 1e-6) ax.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); ax.normalize(); bend(l.calf, ax, cur - need); l.foot.getWorldPosition(C); const q = new THREE.Quaternion().setFromUnitVectors(C.clone().sub(A).normalize(), T.clone().sub(A).normalize()); const pq = l.thigh.parent!.getWorldQuaternion(new THREE.Quaternion()), w = l.thigh.getWorldQuaternion(new THREE.Quaternion()); l.thigh.quaternion.copy(pq.invert().multiply(q.multiply(w))); l.thigh.updateMatrixWorld(true); const fp = l.foot.parent!.getWorldQuaternion(new THREE.Quaternion()); l.foot.quaternion.copy(fp.invert().multiply(fq)); l.foot.updateMatrixWorld(true);
  }
  private offset(name: string, up: number) { const b = this.face[name]; if (!b?.parent) return; const r = this.rest.get(b)!; b.parent.getWorldQuaternion(q2).invert(); tmpA.set(0, up, 0).applyQuaternion(q2); b.position.copy(r.p).add(tmpA); }
  headPos(v: THREE.Vector3) { if (this.head && this.ready) return this.head.getWorldPosition(v); return v.copy(this.root.position).add(tmpB.set(0, 1.62, 0)); }
  dispose() { this.root.removeFromParent(); for (const m of this.mats) m.dispose(); }
}
export const sexOf = (model: string): 'm' | 'f' => (/Female/.test(model) ? 'f' : 'm');
