/** Many copies of real models: drawn together, detailed up close, simple far away, skipped when off screen. */
import * as THREE from 'three';
import { model, variant, warm, type Model, type Place } from './assets';
export interface Item { m: THREE.Matrix4; p: THREE.Vector3; r: number; tint?: string; hidden?: boolean; id?: string; mover?: boolean }
interface Set_ { name: string; model?: Model; items: Item[]; tint?: string; lods: { im: THREE.InstancedMesh; local: THREE.Matrix4 }[][]; reach: number; cast: boolean; overrides: Partial<THREE.MeshStandardMaterialParameters> }
const tmp = new THREE.Matrix4(), frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), sph = new THREE.Sphere(), wp = new THREE.Vector3(), cam = new THREE.Vector3();
export class Scatter {
  private sets = new Map<string, Set_>(); group = new THREE.Group(); private dirty = true; private tick = 0; pending = 0;
  constructor(private place: Place, private near = 9, private far = 70, parent?: THREE.Object3D) { parent?.add(this.group); }
  add(name: string, x: number, y: number, z: number, o: { ry?: number; s?: number | [number, number, number]; tint?: string; reach?: number; cast?: boolean; id?: string; rx?: number; rz?: number; mat?: Partial<THREE.MeshStandardMaterialParameters> } = {}): Item {
    const key = name + (o.tint ?? '') + (o.mat ? JSON.stringify(o.mat) : ''); let s = this.sets.get(key); if (!s) this.sets.set(key, (s = { name, items: [], tint: o.tint, lods: [], reach: o.reach ?? this.far, cast: o.cast !== false, overrides: o.mat ?? {} }));
    const sc = o.s ?? 1; const v = typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : new THREE.Vector3(...sc); const item: Item = { m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), v), p: new THREE.Vector3(x, y, z), r: 1, id: o.id }; s.items.push(item); this.dirty = true; return item;
  }
  /** Load the models used and build the draw lists. */
  async start() {
    await Promise.all([...this.sets.values()].map(async s => {
      this.pending++; try { s.model = await model(s.name); } catch { this.pending--; return; } this.pending--; const n = s.items.length; const rad = s.model.size.length() / 2; for (const it of s.items) it.r = rad * it.m.getMaxScaleOnAxis() + 0.1;
      const hold = new THREE.Group(); const lods = [s.model.lod0, s.model.lod1].map((parts, k) => parts.map(p => { const im = new THREE.InstancedMesh(p.geo, variant(p.mat, this.place, s.tint, s.overrides), n); im.count = 0; im.frustumCulled = false; im.userData.cast = s.cast && rad * s.items[0].m.getMaxScaleOnAxis() > 0.17; im.castShadow = this.shade && im.userData.cast; im.receiveShadow = true; im.name = s.name + k; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); hold.add(im); return { im, local: p.local }; })); await warm(hold); this.group.add(...hold.children); s.lods = lods; this.dirty = true;
    }));
  }
  touch() { this.dirty = true; }
  private shade = true;
  /** Furniture seen only through the windows does not need to cast shadows. */
  shadows(on: boolean) { if (on === this.shade) return; this.shade = on; for (const s of this.sets.values()) for (const l of s.lods) for (const q of l) q.im.castShadow = on && !!q.im.userData.cast; }
  /** Choose detail for every copy. Cheap, so it runs a few times a second and whenever something moves. */
  update(camera: THREE.PerspectiveCamera, lod: number, force = false, far = Math.max(0.8, lod)) {
    if (!this.group.visible) return; if (!force && !this.dirty && ++this.tick % 4) return; this.dirty = false; this.group.updateWorldMatrix(true, false); const w = this.group.matrixWorld; vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(vp); camera.getWorldPosition(cam); const fov = Math.tan((camera.fov * Math.PI) / 360) / 0.38;
    for (const s of this.sets.values()) {
      if (!s.lods.length) continue; let a = 0, b = 0; const [l0, l1] = s.lods; const nr = (this.near * lod) / fov, rr = s.reach * far;
      for (const it of s.items) { if (it.hidden) continue; wp.setFromMatrixPosition(it.m).applyMatrix4(w); const d = wp.distanceTo(cam) - it.r; if (d > rr || d > it.r * 85 * far) continue; sph.center.copy(wp); sph.radius = it.r + 2.5; if (!frustum.intersectsSphere(sph)) continue; if (d < nr * Math.max(1, it.r * 0.8)) { for (const q of l0) q.im.setMatrixAt(a, tmp.multiplyMatrices(it.m, q.local)); a++; } else { for (const q of l1) q.im.setMatrixAt(b, tmp.multiplyMatrices(it.m, q.local)); b++; } }
      for (const q of l0) { q.im.count = a; q.im.visible = a > 0; if (a) q.im.instanceMatrix.needsUpdate = true; } for (const q of l1) { q.im.count = b; q.im.visible = b > 0; if (b) q.im.instanceMatrix.needsUpdate = true; }
    }
  }
}
