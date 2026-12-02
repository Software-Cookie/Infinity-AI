// Runs N simulated office days and prints what happened:  npx vitest run is for tests; this is for reading.
// Usage: node --import ./scripts/ts-hook.mjs scripts/simday.ts 2 feed
import { World, Co, DAY, isWorkday, addDays, hhmm } from '../packages/engine/src/index';
const days = Number(process.argv[2] ?? 1), mode = process.argv[3] ?? 'sum', start = process.argv[4] ?? '2026-11-30';
let c = Co.newCompany(7, start); let d = start;
for (let i = 0; i < days; i++) {
  while (!isWorkday(d)) d = addDays(d, 1);
  const w = World.newDay(c, d); const t0 = performance.now(); const cnt: Record<string, number> = {}; let idle = 0;
  w.runTo(DAY.end); for (const e of w.out) { cnt[e.type] = (cnt[e.type] ?? 0) + 1; if (mode === 'feed' || (mode === 'door' && /door|people/.test(e.type))) console.log(hhmm(e.t), e.type.padEnd(26), e.text, e.why ? `[${e.why}]` : ''); }
  const still = w.s.order.filter(x => w.s.agents[x].st === 'in'); w.endDay(); w.applyExits();
  console.log('==', d, Math.round(performance.now() - t0) + 'ms', JSON.stringify(w.s.stats), 'mood', w.companyMood(), 'still in:', still.join(','), 'nopath', w.s.order.filter(x => w.s.agents[x].cd.nopath).length, 'bytes', JSON.stringify(w.toJSON()).length);
  console.log('  ', Object.entries(cnt).map(([k, v]) => k + ':' + v).join(' ')); console.log('   proj', c.projects.map(p => `${p.name}:${p.status} v${p.version} ${p.budget?.price ?? ''} ${p.stories.filter(s => s.status === 'done').length}/${p.stories.length}`).join(' | '), 'hc', Co.headcount(c), 'bench', Object.keys(c.bench).join()); void idle;
  c = JSON.parse(JSON.stringify(c)); d = addDays(d, 1);
}
