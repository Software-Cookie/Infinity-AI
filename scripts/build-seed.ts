// Creates the company's starting history: runs five office days so a new visitor meets a company that already lives.
// npx esbuild scripts/build-seed.ts --bundle --platform=node --format=esm --outfile=.cache/seed.mjs && node .cache/seed.mjs
import { writeFileSync } from 'node:fs';
import { Co, DAY, World, addDays, isWorkday } from '../packages/engine/src/index';
let c = Co.newCompany(20261, '2026-11-23'); let d = '2026-11-23';
for (let i = 0; i < 5; i++) { while (!isWorkday(d)) d = addDays(d, 1); const w = World.newDay(c, d); w.runTo(DAY.end); w.endDay(); w.applyExits(); c = JSON.parse(JSON.stringify(w.s.company)); d = addDays(d, 1); }
// keep one seat open so hiring is visible from day one
for (const x of Co.staff(c)) if (x.id.startsWith('c') && x.team === 'QA') { Co.exitPerson(c, x.id, d, 'Contract ended'); c.exited.pop(); }
if (!c.vacancies.some(v => v.status === 'open')) Co.openVacancy(c, 'QA', '2026-11-27', 'More test capacity is needed for the next two sprints.');
c.candidates = c.candidates.filter(x => ['applied', 'shortlisted'].includes(x.status)); const v = c.vacancies.find(q => q.status === 'open')!; Co.applySynthetic(c, v, 4, 'seed2');
writeFileSync(new URL('../apps/web/public/seed.json', import.meta.url), JSON.stringify(c)); writeFileSync(new URL('../apps/worker/src/seed.json', import.meta.url), JSON.stringify(c));
console.log('seed', JSON.stringify(c).length, 'bytes', c.projects.map(p => p.name + ':' + p.status).join(' '), 'headcount', Co.headcount(c));
