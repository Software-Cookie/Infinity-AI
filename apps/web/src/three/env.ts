/** Sky, sun and ambient light. Photographed skies are blended through the day and the sun follows its real path over Hyderabad. */
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import skies from './skies.json';
import { setInside, tx } from './assets';
type Sky = keyof typeof skies;
const KEYS: [number, Sky][] = [[8.2, 'morning'], [9.4, 'day'], [15.9, 'day'], [16.9, 'evening'], [17.5, 'evening'], [18.1, 'dusk']];
const GAIN: Record<Sky, number> = { morning: 0.36, day: 0.47, evening: 0.38, dusk: 0.12 }; // average sky brightness each photo is scaled to
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const FRAG = /* glsl */`
uniform sampler2D tA, tB; uniform float mixK, gA, gB, rA, rB, night; uniform vec3 sunDir, sunCol, ground, haze; uniform float disc; varying vec3 vD;
vec3 sky(sampler2D t, float g, float r, vec3 d) { float u = fract(atan(d.x, -d.z) / 6.2831853 + 0.5 + r); float v = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963; vec3 c = texture2D(t, vec2(u, clamp(v, 0.002, 0.998))).rgb; return c * c * g; }
void main() {
  vec3 d = normalize(vD); vec3 up = vec3(d.x, max(d.y, 0.0), d.z); vec3 c = mix(sky(tA, gA, rA, up), sky(tB, gB, rB, up), mixK); float cs = dot(d, sunDir);
  c += sunCol * (smoothstep(0.99985, 0.99996, cs) * 40.0 + pow(max(cs, 0.0), 900.0) * 1.6 + pow(max(cs, 0.0), 60.0) * 0.12) * disc * smoothstep(-0.02, 0.03, d.y);
  c = mix(c, haze, exp(-max(d.y, 0.0) * 15.0) * 0.72); c = mix(c, ground, smoothstep(0.0, -0.045, d.y)); gl_FragColor = vec4(c, 1.0);
}`;
const VERT = 'varying vec3 vD; void main() { vD = (modelMatrix * vec4(position, 0.0)).xyz; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.9999995; }';
export class Env {
  sun: SunLight; dome: THREE.Mesh; private mat: THREE.ShaderMaterial; private envMat: THREE.ShaderMaterial; private envScene = new THREE.Scene(); private pm: THREE.PMREMGenerator; private rt: THREE.WebGLRenderTarget | null = null; private inRt: THREE.WebGLRenderTarget | null = null; private tex: Record<string, THREE.Texture> = {}; private last = 0; private lastAt = 0; fog: THREE.FogExp2; sunDir = new THREE.Vector3(0.3, 0.8, 0.5); day = 1; gold = 0; private avg: Record<string, THREE.Color> = {}; level = 1; lamps = 0; private inScene: THREE.Scene; private win: THREE.MeshBasicMaterial; private seen = '';
  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer, far: number) {
    this.sun = new SunLight('#fff2dd', 4); this.sun.castShadow = true; this.sun.shadow.bias = -0.00012; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = 1.5; this.sun.shadow.camera.far = 150; scene.add(this.sun);
    const u = () => ({ tA: { value: null }, tB: { value: null }, mixK: { value: 0 }, gA: { value: 1 }, gB: { value: 1 }, rA: { value: 0 }, rB: { value: 0 }, night: { value: 0 }, sunDir: { value: this.sunDir }, sunCol: { value: new THREE.Color('#fff2dd') }, ground: { value: new THREE.Color('#5c5a4c') }, haze: { value: new THREE.Color('#c9d8e6') }, disc: { value: 1 } });
    this.mat = new THREE.ShaderMaterial({ uniforms: u(), vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false }); this.envMat = this.mat.clone(); this.envMat.uniforms = { ...u(), disc: { value: 0 } }; this.dome = new THREE.Mesh(new THREE.SphereGeometry(far * 0.9, 40, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), this.envMat));
    this.fog = new THREE.FogExp2('#c9d8e6', 0.0015); scene.fog = this.fog; this.pm = new THREE.PMREMGenerator(renderer); for (const k of Object.keys(skies)) this.load(k as Sky);
    /* a typical bright office, used as the ambient light and the reflections indoors */
    const s = (this.inScene = new THREE.Scene()); const wall = (w: number, h: number, x: number, y: number, z: number, rx: number, ry: number, c: string, k: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); return m; };
    wall(26, 18, 0, -1.65, 0, -Math.PI / 2, 0, '#d3c8ba', 0.56); wall(26, 18, 0, 1.75, 0, Math.PI / 2, 0, '#f4efe6', 0.62); wall(26, 3.4, 0, 0, -9, 0, 0, '#e9e1d4', 0.5); wall(18, 3.4, -13, 0, 0, 0, Math.PI / 2, '#dfe3e6', 0.5); wall(18, 3.4, 13, 0, 0, 0, -Math.PI / 2, '#e8ddd0', 0.48); const ww = wall(26, 2.5, 0, 0.2, 9, 0, Math.PI, '#dcebf8', 1); this.win = ww.material as THREE.MeshBasicMaterial; wall(26, 0.7, 0, -1.4, 8.98, 0, Math.PI, '#8c8478', 0.4);
    for (let x = -10; x <= 10; x += 4) for (let z = -6; z <= 6; z += 4) { const m = wall(1.2, 0.5, x, 1.72, z, Math.PI / 2, 0, '#fff4e2', 5.2); void m; } for (let x = -12; x <= 12; x += 3) wall(0.16, 2.5, x, 0.2, 8.96, 0, Math.PI, '#4a4a4a', 0.4); for (const [x, z, w, h, c] of [[-6, -3, 2.4, 1.4, '#8a6a48'], [5, -5, 1.6, 1.6, '#4f6f52'], [8, 2, 2.2, 1.2, '#5b5f66'], [-9, 4, 1.4, 1.8, '#6a7c58']] as const) wall(w, h, x, -1, z, 0, 0.4, c, 0.5);
  }
  private load(k: Sky) { const t = tx(`sky/${k}.jpg`); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping; this.tex[k] = t; this.avg[k] = new THREE.Color(...(skies[k].haze as [number, number, number])); }
  /** Update for the time of day (seconds since midnight, India). Ambient light is re-made when the light has changed enough. */
  update(sec: number, camPos: THREE.Vector3, inside: number, cutaway: number) {
    const h = sec / 3600; const k = (h - 6.47) / (17.68 - 6.47); const el = Math.sin(Math.max(-0.08, Math.min(1.08, k)) * Math.PI) * 0.9; const az = ((113 + k * 134) * Math.PI) / 180; const e = Math.max(el, 0.04); this.sunDir.set(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)).normalize();
    const day = (this.day = smooth(-0.03, 0.2, el)); const gold = (this.gold = (1 - smooth(0.1, 0.5, el)) * day); this.lamps = 1 - smooth(0.05, 0.2, el);
    let a: Sky = KEYS[0][1], b: Sky = a, m = 0; for (let i = 0; i < KEYS.length - 1; i++) if (h >= KEYS[i][0]) { a = KEYS[i][1]; b = KEYS[i + 1][1]; m = smooth(KEYS[i][0], KEYS[i + 1][0], h); } if (h >= KEYS[KEYS.length - 1][0]) { a = b = 'dusk'; m = 0; }
    const sunAz = Math.atan2(this.sunDir.x, -this.sunDir.z); const rot = (s: Sky) => { const d = skies[s].sun; return (Math.atan2(d[0], -d[2]) - sunAz) / (Math.PI * 2); }; const gain = (s: Sky) => (skies[s].cap * GAIN[s]) / skies[s].mean;
    const sunI = (0.15 + 4.6 * day) * (1 - gold * 0.3); const sc = new THREE.Color('#fff3e2').lerp(new THREE.Color('#ffb877'), gold * 0.85); this.sun.position.copy(this.sunDir); this.sun.color.copy(sc); this.sun.intensity = sunI * (1 - cutaway * 0.42); this.sun.visible = day > 0.01;
    const hz = this.avg[a].clone().multiplyScalar(gain(a)).lerp(this.avg[b].clone().multiplyScalar(gain(b)), m); const gnd = new THREE.Color('#8f8a72').multiplyScalar(0.1 + 0.42 * day).lerp(hz, 0.35);
    for (const mt of [this.mat, this.envMat]) { const u = mt.uniforms; u.tA.value = this.tex[a]; u.tB.value = this.tex[b]; u.mixK.value = m; u.gA.value = gain(a); u.gB.value = gain(b); u.rA.value = rot(a); u.rB.value = rot(b); (u.sunCol.value as THREE.Color).copy(sc); (u.haze.value as THREE.Color).copy(hz); (u.ground.value as THREE.Color).copy(gnd); } this.mat.uniforms.disc.value = day; this.fog.color.copy(hz); this.dome.position.set(camPos.x, 0, camPos.z); this.dome.updateMatrix();
    const now = performance.now(); const have = this.tex[a].image && this.tex[b].image ? a + b : ''; if (!this.rt || (have && (have !== this.seen || (Math.abs(h - this.last) > 0.12 && now - this.lastAt > 1500)))) { this.seen = have; this.last = h; this.lastAt = now; const old = this.rt; this.rt = this.pm.fromScene(this.envScene, 0, 0.1, 100, { size: 128 }); this.scene.environment = this.rt.texture; old?.dispose(); this.win.color.copy(hz).multiplyScalar(1.5 + 1.4 * day); const o2 = this.inRt; this.inRt = this.pm.fromScene(this.inScene, 0.02, 0.1, 60, { size: 128 }); o2?.dispose(); }
    this.scene.environmentIntensity = 1.0; const ik = 1.12 + 0.16 * day; if (this.inRt) setInside(this.inRt.texture, ik * (1 + 0.1 * inside)); this.level = 0.35 + 0.65 * day;
  }
  dispose() { this.rt?.dispose(); this.inRt?.dispose(); this.pm.dispose(); }
}
