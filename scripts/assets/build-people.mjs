// Downloads Microsoft Rocketbox avatars + mocap (MIT licence) and converts them to small web GLBs.
// Usage: node scripts/assets/build-people.mjs [people|clips|all] [workDir]
// Output: apps/web/public/people/*.glb   (already committed; only re-run to add people)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const sharp = require('sharp');
const { NodeIO, PropertyType } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const F = require('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer');
const fbx2gltf = path.join(path.dirname(require.resolve('fbx2gltf/package.json')), 'bin', process.platform === 'win32' ? 'Windows_NT/FBX2glTF.exe' : process.platform === 'darwin' ? 'Darwin/FBX2glTF' : 'Linux/FBX2glTF');

const mode = process.argv[2] || 'all';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const work = process.argv[3] || path.join(root, '.cache/rocketbox'); const out = path.join(root, 'apps/web/public/people');
fs.mkdirSync(work, { recursive: true }); fs.mkdirSync(out, { recursive: true });
const RAW = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/';

const PEOPLE = [
  ...[2, 4, 5, 6, 7].map(i => `Professions/Business_Male_0${i}`), ...[1, 2, 3, 4].map(i => `Professions/Business_Female_0${i}`),
  ...['02', '03', '04', '06', '07', '08', '09', '10', '11', '12', '13', '14', '17'].map(i => `Adults/Male_Adult_${i}`),
  ...['01', '02', '05', '06', '08', '09', '11', '14', '15', '17'].map(i => `Adults/Female_Adult_${i}`),
  'Professions/Security_Male_01', 'Professions/Gardener_Male_01', 'Professions/Chef_Female_01'
];
// name -> [file, loop]
const CLIPS = {
  walk: 'walk_neutral', walkFast: 'walk_fast_01', walkSlow: 'walk_slow_01', idle: 'idle_neutral_01', idle2: 'idle_breathe_02', waitIdle: 'idle_waiting_01',
  knock: 'knock_door', invite: 'invite_sit', sitDown: 'sit_down_chair_01', standUp: 'sit_stand_up_chair_01', sitIdle: 'sit_chair_idle_neutral_01', deskIdle: 'sit_table_idle_neutral_01',
  deskThink: 'sit_table_gestic_thoughtful', deskYawn: 'sit_table_idle_yawn', sitShrug: 'sit_chair_gestic_shrug_01', sitRelax: 'sit_chair_idle_relaxed_01', sitLook: 'sit_table_idle_look_around',
  talk: 'gestic_talk_neutral_01', talkAngry: 'gestic_talk_angry_01', talkExcited: 'gestic_talk_excited_01', talkNervous: 'gestic_talk_nervous_01', talkSad: 'gestic_talk_sad_01',
  nod: 'gestic_listen_accept_01', deny: 'gestic_listen_deny_01', laugh: 'gestic_laugh_loud', shrug: 'gestic_shrug_01', think: 'gestic_thoughtful_01', present: 'gestic_presentation_left_01',
  drink: 'drink_drinking', clap: 'claphands_01', cheer: 'cheer_01', text: 'cell_phone_textmessage', yawn: 'idle_yawn_01', stretch: 'idle_stretch_arms_01', nervousIdle: 'idle_nervous_01', angryIdle: 'idle_angry_01', wave: 'wave_01', work: 'work_table'
};
const FACE = /(Eyebrow|Lip|Mouth|Cheek|Masseter|Caninus|EyeBlink|Tongue|Jaw|LEye$|REye$|MNose)/;

async function dl(p, f) {
  if (fs.existsSync(f) && fs.statSync(f).size > 500) return f;
  for (let i = 0; i < 4; i++) { try { const r = await fetch(RAW + p.split('/').map(encodeURIComponent).join('/')); if (!r.ok) throw new Error(r.status + ' ' + p); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); return f; } catch (e) { if (i === 3) throw e; await new Promise(r => setTimeout(r, 1500)); } }
}
function tga(buf) { // uncompressed or RLE 24/32-bit
  const id = buf[0], type = buf[2], w = buf.readUInt16LE(12), h = buf.readUInt16LE(14), bpp = buf[16] / 8, top = buf[17] & 0x20; let o = 18 + id;
  const px = Buffer.alloc(w * h * 4); let i = 0; const put = q => { px[i++] = buf[q + 2]; px[i++] = buf[q + 1]; px[i++] = buf[q]; px[i++] = bpp === 4 ? buf[q + 3] : 255; };
  if (type === 2) while (i < px.length) { put(o); o += bpp; }
  else if (type === 10) while (i < px.length) { const c = buf[o++], n = (c & 127) + 1; if (c & 128) { for (let k = 0; k < n; k++) put(o); o += bpp; } else for (let k = 0; k < n; k++) { put(o); o += bpp; } }
  else throw new Error('tga type ' + type);
  let s = sharp(px, { raw: { width: w, height: h, channels: 4 } }); if (!top) s = s.flip(); return s;
}
let tree; async function list() { if (tree) return tree; const f = path.join(work, 'tree.json'); if (!fs.existsSync(f)) fs.writeFileSync(f, await (await fetch('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1')).text()); return tree = JSON.parse(fs.readFileSync(f)).tree.map(t => t.path); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); await MeshoptEncoder.ready; await MeshoptDecoder.ready; io.registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const conv = (fbx, glb) => { execFileSync(fbx2gltf, ['-i', fbx, '-o', glb, '-b', '--no-flip-v'].filter(x => x !== '--no-flip-v'), { stdio: 'pipe' }); return glb; };

async function person(p) {
  const name = p.split('/')[1], dst = path.join(out, name + '.glb'); if (fs.existsSync(dst)) return;
  const files = (await list()).filter(f => f.startsWith(`Assets/Avatars/${p}/`));
  const fbx = await dl(`Assets/Avatars/${p}/Export/${name}.fbx`, path.join(work, name + '.fbx')); const raw = conv(fbx, path.join(work, name + '_raw.glb'));
  const doc = await io.read(raw); doc.getRoot().listAnimations().forEach(a => a.dispose()); doc.getRoot().listTextures().forEach(t => t.dispose());
  for (const m of doc.getRoot().listMaterials()) {
    const base = m.getName().replace(/\s+/g, '_'); const tf = files.find(f => f.toLowerCase().endsWith((base + '_color.tga').toLowerCase())) || files.find(f => /_color(_[a-z]+)?[.]tga$/.test(f) && f.includes(base.split('_').pop()));
    if (!tf) { console.warn('no texture for', name, base); continue; }
    const local = await dl(tf, path.join(work, path.basename(tf))); const isOp = /opacity/i.test(base);
    const img = await tga(fs.readFileSync(local)).resize(/head/i.test(base) ? 512 : isOp ? 256 : 768).webp({ quality: 82, alphaQuality: 80 }).toBuffer(); fs.rmSync(local);
    const t = doc.createTexture(base).setMimeType('image/webp').setImage(img); m.setBaseColorTexture(t).setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(0.85).setMetallicRoughnessTexture(null).setNormalTexture(null).setDoubleSided(isOp);
    m.setAlphaMode(isOp ? 'MASK' : 'OPAQUE'); if (isOp) m.setAlphaCutoff(0.4);
  }
  doc.createExtension(require('@gltf-transform/extensions').EXTTextureWebP).setRequired(true);
  await doc.transform(F.dedup(), F.prune({ propertyTypes: [PropertyType.TEXTURE, PropertyType.ACCESSOR, PropertyType.BUFFER] }), F.weld(), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(dst, doc); console.log(name, (fs.statSync(dst).size / 1024 | 0) + ' KB'); fs.rmSync(raw); fs.rmSync(fbx);
}
async function clips(g) {
  const dst = path.join(out, `clips_${g}.glb`), files = await list(); let base = null;
  for (const [name, file] of Object.entries(CLIPS)) {
    const f = files.find(x => x.endsWith(`/${g}_${file}.max.fbx`)) || files.find(x => x.endsWith(`/${g}_${file.replace(/_01$/, '_02')}.max.fbx`)); if (!f) { console.warn('missing', g, file); continue; }
    const fbx = await dl(f, path.join(work, `${g}_${name}.fbx`)); const raw = conv(fbx, path.join(work, `${g}_${name}.glb`)); const doc = await io.read(raw); const r = doc.getRoot();
    const anim = r.listAnimations()[0]; r.listAnimations().slice(1).forEach(a => a.dispose()); anim.setName(name);
    for (const c of anim.listChannels()) { const n = c.getTargetNode(), nm = n ? n.getName() : ''; const face = FACE.test(nm); const trans = c.getTargetPath() === 'translation' && !/^Bip01( Pelvis)?$/.test(nm); if (face || trans || c.getTargetPath() === 'scale' || (/Finger|Nub|Toe/.test(nm) && name !== 'idle') || /Footsteps/.test(nm) || !/^Bip01/.test(nm)) { const s = c.getSampler(); c.dispose(); s?.dispose(); } }
    r.listMeshes().forEach(m => m.dispose()); r.listSkins().forEach(s => s.dispose()); r.listMaterials().forEach(m => m.dispose()); r.listTextures().forEach(t => t.dispose());
    // trim long loops to 6 s (played ping-pong in the browser, so there is no pop)
    const keep = /^(walk|walkFast|walkSlow|sitDown|standUp|knock|invite)$/.test(name) ? 99 : 6;
    for (const sm of anim.listSamplers()) { const i = sm.getInput(), o = sm.getOutput(); const t = i.getArray(), v = o.getArray(), n = o.getElementSize(); let k = t.length; while (k > 2 && t[k - 1] > keep) k--; if (k < t.length) { sm.setInput(doc.createAccessor().setType('SCALAR').setArray(t.slice(0, k)).setBuffer(r.listBuffers()[0])); sm.setOutput(doc.createAccessor().setType(o.getType()).setArray(v.slice(0, k * n)).setBuffer(r.listBuffers()[0])); } }
    const { mergeDocuments } = F;
    await doc.transform(F.resample({ tolerance: 0.0025 }), F.prune({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.BUFFER] }));
    if (!base) base = doc; else {
      const map = new Map(base.getRoot().listNodes().map(n => [n.getName(), n])); const before = new Set(base.getRoot().listNodes());
      mergeDocuments(base, doc); const a = base.getRoot().listAnimations().at(-1); for (const c of a.listChannels()) { const t = map.get(c.getTargetNode()?.getName()); if (t) c.setTargetNode(t); else c.dispose(); }
      base.getRoot().listNodes().forEach(n => { if (!before.has(n)) n.dispose(); }); base.getRoot().listScenes().slice(1).forEach(s => s.dispose());
    }
    const dur = anim.listSamplers()[0]?.getInput()?.getMax([])[0]; console.log(g, name, path.basename(f), Math.min(keep, dur || 0).toFixed(2) + 's'); fs.rmSync(raw); fs.rmSync(fbx);
  }
  await base.transform(F.dedup(), F.unpartition(), F.prune({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.BUFFER] }), F.quantize({ pattern: /^$/ }), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(dst, base); console.log('clips', g, (fs.statSync(dst).size / 1024 | 0) + ' KB');
}
if (mode !== 'people') { await clips('m'); await clips('f'); }
if (mode !== 'clips') { const q = [...PEOPLE]; await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const p = q.shift(); try { await person(p); } catch (e) { console.error('FAILED', p, e.message); } } })); }
console.log('done');
