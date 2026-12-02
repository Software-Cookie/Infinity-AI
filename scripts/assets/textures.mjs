// Real surface materials (CC0, ambientCG) packed for the web.   node scripts/assets/textures.mjs
// Output: apps/web/public/tex/<name>_{c,n,o}.webp  (colour, OpenGL normal, occlusion/roughness/metal)  and _e for lit windows.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import sharp from 'sharp';
const out = 'apps/web/public/tex', work = '.cache/acg'; fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(work, { recursive: true });
export const SET = { // name: [ambientCG id, pixels, quality]
  terrazzo: ['Terrazzo012', 1024], oak: ['WoodFloor051', 1024], walnut: ['WoodFloor064', 1024], herring: ['WoodFloor053', 1024], carpet: ['Carpet012', 512], loop: ['Carpet016', 512], tile: ['Tiles107', 512], deck: ['Planks037B', 1024],
  plaza: ['PavingStones128', 1024], path: ['PavingStones146', 1024], asphalt: ['Asphalt025C', 1024], road: ['Road012B', 1024], grass: ['Grass005', 1024], grass2: ['Grass004', 1024], soil: ['Ground037', 512], gravel: ['Gravel022', 512],
  plaster: ['Plaster001', 512], concrete: ['Concrete034', 1024], stone: ['Travertine009', 1024], slat: ['Wood051', 512], ceiling: ['OfficeCeiling001', 512], marble: ['Marble012', 1024], fabric: ['Fabric030', 512], leather: ['Leather026', 512], metal: ['Metal009', 512], rubber: ['Rubber004', 512],
  facadeA: ['Facade001', 1024], facadeB: ['Facade005', 1024], facadeC: ['Facade006', 1024], facadeD: ['Facade018A', 1024], facadeE: ['Facade019A', 1024], facadeF: ['Facade020A', 1024], brick: ['Bricks097', 512], hedge: ['Ground080', 512]
};
const only = process.argv.slice(2);
for (const [name, [id, px]] of Object.entries(SET)) {
  if (only.length && !only.includes(name)) continue; if (!only.length && fs.existsSync(`${out}/${name}_c.webp`)) continue;
  try {
    const zip = `${work}/${id}.zip`, dir = `${work}/${id}`; if (!fs.existsSync(zip) || fs.statSync(zip).size < 5000) { const r = await fetch(`https://ambientcg.com/get?file=${id}_${px > 1024 ? 2 : 1}K-JPG.zip`, { headers: { 'user-agent': 'Mozilla/5.0 asset-fetch' } }); if (!r.ok) throw new Error('http ' + r.status); fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer())); }
    fs.mkdirSync(dir, { recursive: true }); execFileSync('C:/Windows/System32/tar.exe', ['-xf', path.resolve(zip), '-C', path.resolve(dir)]);
    const f = k => { const x = fs.readdirSync(dir).find(n => n.endsWith(`_${k}.jpg`)); return x ? `${dir}/${x}` : null; };
    const raw = async (p, d) => p ? sharp(p).resize(px, px).greyscale().raw().toBuffer() : Buffer.alloc(px * px, d);
    await sharp(f('Color')).resize(px, px).webp({ quality: 84 }).toFile(`${out}/${name}_c.webp`); if (f('NormalGL')) await sharp(f('NormalGL')).resize(px, px).webp({ quality: 86 }).toFile(`${out}/${name}_n.webp`);
    const ao = await raw(f('AmbientOcclusion'), 255), ro = await raw(f('Roughness'), 200), me = await raw(f('Metalness'), 0); const orm = Buffer.alloc(px * px * 3); for (let i = 0; i < px * px; i++) { orm[i * 3] = ao[i]; orm[i * 3 + 1] = ro[i]; orm[i * 3 + 2] = me[i]; } await sharp(orm, { raw: { width: px, height: px, channels: 3 } }).webp({ quality: 80 }).toFile(`${out}/${name}_o.webp`);
    if (f('Emission')) await sharp(f('Emission')).resize(px, px).webp({ quality: 80 }).toFile(`${out}/${name}_e.webp`); console.log(name, id, 'ok');
  } catch (e) { console.log(name, id, 'FAILED', e.message); }
}
