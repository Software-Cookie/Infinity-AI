/** Geometry kit: collects shapes per material with texture coordinates in metres, then merges them into a few draw calls. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
type Mat = THREE.Material;
const col = new THREE.Color(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), N3 = new THREE.Matrix3();
const clean = (g: THREE.BufferGeometry) => { const x = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') x.deleteAttribute(k); x.morphAttributes = {}; return x; };
const cache = new Map<string, THREE.BufferGeometry>(); const get = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = clean(f()))); return g; };
/** UVs from position: every face is mapped by the two axes it lies along, so a tile is the same size everywhere. */
function metreUv(g: THREE.BufferGeometry, tile: number, turn: boolean) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) { let nx = 0, ny = 0, nz = 0; for (let k = 0; k < 3; k++) { nx += n.getX(i + k); ny += n.getY(i + k); nz += n.getZ(i + k); } const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); for (let k = 0; k < 3; k++) { const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k); let u: number, v: number; if (ay >= ax && ay >= az) { u = x; v = -z; } else if (ax >= az) { u = nx > 0 ? -z : z; v = y; } else { u = nz > 0 ? x : -x; v = y; } if (turn) [u, v] = [v, u]; uv[(i + k) * 2] = u / tile; uv[(i + k) * 2 + 1] = v / tile; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
export interface ShapeOpts { color?: THREE.ColorRepresentation; rx?: number; ry?: number; rz?: number; keepUv?: boolean; turn?: boolean }
export class Kit {
  private parts = new Map<Mat, THREE.BufferGeometry[]>(); private ox = 0; private oy = 0; private oz = 0; private oa = 0;
  /** Local frame: position plus quarter turns (0:+z 1:+x 2:-z 3:-x). */
  at(x: number, z: number, r = 0, y = 0) { this.ox = x; this.oy = y; this.oz = z; this.oa = (r * Math.PI) / 2; return this; }
  angle(x: number, z: number, a: number, y = 0) { this.ox = x; this.oy = y; this.oz = z; this.oa = a; return this; }
  put(m: Mat, g0: THREE.BufferGeometry, x: number, y: number, z: number, o: ShapeOpts = {}) {
    const g = g0.index ? clean(g0) : g0.clone(); const cs = Math.cos(this.oa), sn = Math.sin(this.oa); P.set(this.ox + x * cs + z * sn, this.oy + y, this.oz - x * sn + z * cs); E.set(o.rx ?? 0, (o.ry ?? 0) + this.oa, o.rz ?? 0, 'YXZ'); Q.setFromEuler(E); M4.compose(P, Q, ONE); g.applyMatrix4(M4); void N3;
    if (!o.keepUv) metreUv(g, (m.userData.tile as number) ?? 1, !!o.turn); if ((m as THREE.MeshStandardMaterial).vertexColors) { const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(o.color ?? '#ffffff'); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    const l = this.parts.get(m); if (l) l.push(g); else this.parts.set(m, [g]); return this;
  }
  box(m: Mat, w: number, h: number, d: number, x: number, y: number, z: number, o?: ShapeOpts) { return w > 0 && h > 0 && d > 0 ? this.put(m, get(`b${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)}`, () => new THREE.BoxGeometry(w, h, d)), x, y, z, o) : this; }
  /** Box from corner to corner. */
  span(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o?: ShapeOpts) { return this.box(m, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o); }
  soft(m: Mat, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02, o?: ShapeOpts) { return this.put(m, get(`r${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.05, h / 2.05, d / 2.05))), x, y, z, o); }
  cyl(m: Mat, r1: number, r2: number, h: number, x: number, y: number, z: number, seg = 18, o?: ShapeOpts) { return this.put(m, get(`c${r1},${r2},${h},${seg}`, () => new THREE.CylinderGeometry(r1, r2, h, seg)), x, y, z, o); }
  ball(m: Mat, r: number, x: number, y: number, z: number, seg = 14, o?: ShapeOpts) { return this.put(m, get(`s${r},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1))), x, y, z, o); }
  /** Upright sheet (glass): runs along x or z at a fixed place. */
  sheet(m: Mat, axis: 'x' | 'z', fixed: number, a0: number, a1: number, y0: number, y1: number) { const w = a1 - a0, h = y1 - y0; if (w <= 0.001 || h <= 0.001) return this; const g = get(`p${w.toFixed(3)},${h.toFixed(3)},${axis}`, () => { const q = new THREE.PlaneGeometry(w, h); if (axis === 'z') q.rotateY(Math.PI / 2); return q; }); return this.put(m, g, axis === 'x' ? (a0 + a1) / 2 : fixed, (y0 + y1) / 2, axis === 'x' ? fixed : (a0 + a1) / 2); }
  /** Flat horizontal rectangle facing up. */
  floor(m: Mat, x0: number, z0: number, x1: number, z1: number, y: number, o?: ShapeOpts) { const w = x1 - x0, d = z1 - z0; if (w <= 0.001 || d <= 0.001) return this; return this.put(m, get(`f${w.toFixed(3)},${d.toFixed(3)}`, () => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), (x0 + x1) / 2, y, (z0 + z1) / 2, o); }
  disc(m: Mat, r: number, x: number, y: number, z: number, seg = 48, o?: ShapeOpts) { return this.put(m, get(`d${r},${seg}`, () => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2)), x, y, z, o); }
  ring(m: Mat, r0: number, r1: number, x: number, y: number, z: number, seg = 48, o?: ShapeOpts) { return this.put(m, get(`g${r0},${r1},${seg}`, () => new THREE.RingGeometry(r0, r1, seg).rotateX(-Math.PI / 2)), x, y, z, o); }
  lathe(m: Mat, pts: [number, number][], x: number, y: number, z: number, seg = 32, o?: ShapeOpts) { return this.put(m, get('l' + JSON.stringify(pts) + seg, () => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg)), x, y, z, o); }
  build(parent: THREE.Object3D, o: { cast?: boolean; recv?: boolean; name?: string } = {}): THREE.Mesh[] {
    const out: THREE.Mesh[] = []; for (const [m, l] of this.parts) { const g = mergeGeometries(l, false); l.forEach(x => x.dispose()); if (!g) continue; g.computeBoundingSphere(); const clear = (m as THREE.MeshStandardMaterial).transparent; const lit = (m as THREE.MeshBasicMaterial).isMeshBasicMaterial; const mesh = new THREE.Mesh(g, m); mesh.castShadow = o.cast !== false && !clear && !lit; mesh.receiveShadow = o.recv !== false && !lit; if (clear) mesh.renderOrder = 4; else if (m.userData.late) mesh.renderOrder = 2; mesh.name = (o.name ?? '') + (m.name || ''); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); parent.add(mesh); out.push(mesh); } this.parts.clear(); return out;
  }
}
