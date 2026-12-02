// Downloads the full-resolution Rocketbox people (MIT) used by the campus into .cache/rbhd.   node scripts/assets/people-fetch.mjs
import fs from 'node:fs'; import path from 'node:path';
const root = process.cwd(), dir = path.join(root, '.cache/rbhd'); fs.mkdirSync(dir, { recursive: true }); const RAW = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/';
const tree = path.join(dir, 'tree.json'); if (!fs.existsSync(tree)) fs.writeFileSync(tree, await (await fetch('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1')).text()); const files = JSON.parse(fs.readFileSync(tree)).tree.map(t => t.path);
const names = fs.readdirSync('apps/web/public/people').filter(f => /^(?!clips).*\.glb$/.test(f)).map(f => f.replace('.glb', '')); const q = [];
for (const n of names) for (const f of files.filter(f => f.startsWith('Assets/Avatars/') && f.includes(`/${n}/`) && (/(color|normal|specular)(_[a-z])?\.tga$/.test(f) || f.endsWith(`/${n}.fbx`)))) q.push([n, f]);
console.log(names.length, 'people', q.length, 'files'); let done = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (q.length) { const [n, f] = q.shift(); const d = path.join(dir, n); fs.mkdirSync(d, { recursive: true }); const out = path.join(d, path.basename(f)); if (fs.existsSync(out) && fs.statSync(out).size > 1000) { done++; continue; } for (let i = 0; i < 5; i++) { try { const r = await fetch(RAW + f.split('/').map(encodeURIComponent).join('/')); if (!r.ok) throw new Error(r.status + ' ' + f); fs.writeFileSync(out, Buffer.from(await r.arrayBuffer())); break; } catch (e) { if (i === 4) console.log('FAIL', f, e.message); await new Promise(r => setTimeout(r, 1500)); } } if (++done % 25 === 0) console.log(done); } }));
console.log('done', done);
