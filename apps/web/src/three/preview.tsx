import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { openLater } from './assets';
import { Person, sexOf } from './people';
/** A small turntable for choosing a look. It shows the same close-up body as the campus. */
export default function Preview({ model, face }: { model: string; face?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null); const cur = useRef<{ p: Person | null; scene: THREE.Scene | null }>({ p: null, scene: null });
  useEffect(() => {
    const c = ref.current!; const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const sc = new THREE.Scene(); cur.current.scene = sc; sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.62;
    const key = new THREE.DirectionalLight('#fff1de', 2.1); key.position.set(1.6, 3.2, 2.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 2.2, bottom: -0.4, near: 0.5, far: 8 }); sc.add(key); const rim = new THREE.DirectionalLight('#d7e6ff', 1.1); rim.position.set(-2.2, 2.6, -2.4); sc.add(rim);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.8, 64), new THREE.MeshStandardMaterial({ color: '#c7dcf7', roughness: 0.9 })); disc.rotation.x = -Math.PI / 2; disc.receiveShadow = true; sc.add(disc);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30); if (face) { cam.fov = 22; disc.visible = false; } else { cam.position.set(0, 1.25, 4.1); cam.lookAt(0, 0.95, 0); }
    let raf = 0, last = performance.now(); const head = new THREE.Vector3(), eye = new THREE.Vector3(), eye2 = new THREE.Vector3(); const loop = (n: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (n - last) / 1000); last = n; const w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      const p = cur.current.p; if (p?.ready) { p.root.visible = true; p.wantHd(true); p.play('idle'); p.mixer!.update(dt); if (face) { p.headPos(head); const L = p.eyes.find(e => /LEye/.test(e.name)), R = p.eyes.find(e => /REye/.test(e.name)); let yaw = 0; if (L && R) { L.getWorldPosition(eye); R.getWorldPosition(eye2); eye.sub(eye2); yaw = Math.atan2(-eye.z, eye.x); } yaw += 0.16; cam.position.set(head.x + Math.sin(yaw) * 1.18, head.y + 0.12, head.z + Math.cos(yaw) * 1.18); cam.lookAt(head.x, head.y + 0.058, head.z); key.position.set(head.x + Math.sin(yaw + 0.5) * 3, 3.2, head.z + Math.cos(yaw + 0.5) * 3); rim.position.set(Math.sin(yaw + 2.5) * 3, 2.6, Math.cos(yaw + 2.5) * 3); } else p.root.rotation.y += dt * 0.5; c.dataset.hd = p.isHd ? model : ''; }
      r.render(sc, cam);
    }; raf = requestAnimationFrame(loop); return () => { cancelAnimationFrame(raf); r.dispose(); };
  }, []);
  useEffect(() => { const sc = cur.current.scene!; cur.current.p?.dispose(); const p = new Person('pv', model, sexOf(model), sc); p.ring.visible = false; cur.current.p = p; openLater(); void p.load(); }, [model]);
  return <canvas ref={ref} style={face ? { width: 320, height: 320, background: 'linear-gradient(160deg,#c7dcf7,#fbe3c4)' } : { width: '100%', height: 380, borderRadius: 16, background: 'linear-gradient(180deg,#dbeafe,#fef3e2)' }} aria-label="Preview of your agent" />;
}
