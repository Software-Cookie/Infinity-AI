// node scripts/shots.mjs <outDir> [name=url ...]   Takes screenshots of the running site (default http://127.0.0.1:4173).
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const out = process.argv[2] || '.cache/shots'; fs.mkdirSync(out, { recursive: true }); const base = process.env.BASE || 'http://127.0.0.1:4173'; const list = process.argv.slice(3).map(a => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)]; });
const W = Number(process.env.W || 1500), H = Number(process.env.H || 850), wait = Number(process.env.WAIT || 9000);
const seen = new Set();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') void 0; if (!seen.has(m.text()) && seen.add(m.text())) console.log('[' + m.type() + ']', m.text().slice(0, 300)); }); p.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 400), (e.stack || '').split('\n')[1]));
for (const [n, u] of list) { await p.goto(base + u, { waitUntil: 'load' }); await p.waitForTimeout(wait); if (process.env.EVAL) console.log(n, JSON.stringify(await p.evaluate(process.env.EVAL))); await p.screenshot({ path: `${out}/${n}.png` }); const i = await p.evaluate(() => { const v = window.__view; return v ? { fps: Math.round(v.fps), calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles, people: [...v.people.values()].filter(x => x.ready).length, q: v.quality } : null; }); console.log(n, JSON.stringify(i)); }
await b.close();
