// Renders the website pictures from the real 3D campus:  BASE=http://127.0.0.1:4173 node scripts/hero.mjs [name]
import { chromium } from 'playwright-core'; import sharp from 'sharp'; import fs from 'node:fs';
const base = process.env.BASE || 'http://127.0.0.1:4173', out = 'apps/web/public/img'; fs.mkdirSync(out, { recursive: true }); const only = process.argv[2];
const orbit = (f, p, t) => `const v = window.__view; ${f === null ? "v.setMode('campus', true);" : f === 'stack' ? "v.setMode('stack', true);" : `v.setFloor(${f});`} v.fly = 0; v.cam.position.set(${p}); v.ctl.target.set(${t});`;
const walk = (x, y, z, yaw, pitch = 0) => `const v = window.__view; v.setMode('walk'); v.walkPos.set(${x}, ${y}, ${z}); v.walkYaw = ${yaw}; v.walkPitch = ${pitch}; v.phys.place(${x}, ${y}, ${z});`;
const S = [
  ['campus', 34500, 1800, 1000, orbit(null, '23, 13.2, 55', '-3, 5.6, 2')],
  ['work', 38400, 1400, 875, orbit(1, '2.6, 6.3, 8.4', '-2.4, 4.5, -1.4')],
  ['meeting', 33700, 1400, 875, orbit(1, '8.6, 7.2, -5.2', '5, 4.7, -10.6')],
  ['lunch', 47900, 1400, 875, orbit(0, '13.4, 2.9, 12.2', '9.6, 0.9, 5')],
  ['floors', 39400, 1600, 1000, orbit('stack', '34, 40, 44', '0, 11, 1')],
  ['leaders', 39400, 1400, 875, orbit(2, '4, 34, 26', '0, 7.6, 0.5')],
  ['entrance', 34800, 1400, 875, walk(-4.6, -0.15, 24.5, Math.PI + 0.02, 0.02)],
  ['lobby', 36000, 1400, 875, walk(-9.4, 0, 10.6, 2.2, -0.02)],
  ['people', 38400, 1400, 875, `const v = window.__view; v.followAgent('priya');`]
];
const HIDE = '.tl,.tr,.tick,.dock,.drawer,.cap,.rtag,.bub,.pad{display:none!important}';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
async function open(w, h, t) { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(`${base}/campus?date=2026-12-01&t=${t - 40}&q=high`); await p.waitForFunction(() => window.__view?.opened && window.__view.phys.ok && window.__source?.world, null, { timeout: 90000 }); await p.evaluate(() => { window.__view.ease = () => {}; }); await p.waitForTimeout(7000); await p.addStyleTag({ content: HIDE }); return p; }
for (const [n, t, w, h, js] of S) { if (only && only !== n) continue; const p = await open(w, h, t); await p.evaluate(t => { const s = window.__source; s.seek(t); s.playing = true; }, t); await p.evaluate(js); await p.waitForTimeout(n === 'people' ? 7000 : 5500); await sharp(await p.screenshot()).webp({ quality: 86 }).toFile(`${out}/${n}.webp`); console.log(n); await p.close(); }
if (!only || only === 'door') { const p = await open(1400, 875, 38046); await p.evaluate(() => { window.__source.seek(37990); window.__view.followAgent('ishaan'); }); await p.waitForFunction(() => window.__source.world.s.agents.ishaan.pose === 'knock', null, { timeout: 120000, polling: 50 }); await p.waitForTimeout(900); await sharp(await p.screenshot()).webp({ quality: 86 }).toFile(`${out}/door.webp`); console.log('door'); await p.close(); }
await b.close();
