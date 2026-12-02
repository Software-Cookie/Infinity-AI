/** Company OS: real business rules in code. Agents propose, this file disposes. Money is in virtual rupees (lakh unless noted). */
import { clamp, hash32, Rng, round } from './rng';
import { CAST, NPCS, SKILL_SETS, syntheticCandidate, type PersonDef } from './persona';
import type { Case, ConductRecord } from './conduct';
export const CONFIG = { headcountMax: 10, shortlistMax: 10, ceoLimitL: 25, boardLimitL: 50, benchThreshold: 0.55, readyThreshold: 0.7, sprintDays: 10, hireBar: 3.5, lateAfter: 9 * 3600 + 30 * 60, contingency: 0.15, margin: 0.25, minMargin: 0.2, hardMargin: 0.1, maxRevisions: 3 };
export const RATES: Record<string, number> = { Frontend: 12000, Backend: 12000, 'AI/ML': 16000, DevOps: 14000, Design: 10000, QA: 9000, Marketing: 8000 };
export type StoryStatus = 'backlog' | 'ready' | 'progress' | 'review' | 'qa' | 'done';
export interface Story { id: string; title: string; team: string; pts: number; skills: Record<string, number>; status: StoryStatus; who?: string; progress: number; bounces: number; pr?: number; skipped?: boolean; file: string; sprint: number; blocked?: boolean; artifact?: string; ready?: number }
export interface Bug { id: string; story: string; sev: number; title: string; status: 'open' | 'fixed'; by: string }
export interface Wbs { team: string; o: number; m: number; p: number }
export interface Risk { text: string; p: number; i: number; mit: boolean }
export interface Budget { days: number; p80: number; cost: number; price: number; margin: number; weeks: number; lines: { team: string; days: number; cost: number }[] }
export type PStatus = 'requested' | 'drafting' | 'review' | 'board' | 'approved' | 'delivery' | 'uat' | 'closed' | 'rejected';
export interface Decision { by: string; date: string; t: number; outcome: string; why: string; checks: { rule: string; pass: boolean; note: string }[] }
export interface Project { id: string; name: string; brief: string; client: string; status: PStatus; wbs: Wbs[]; risks: Risk[]; budget?: Budget; version: number; discount: number; decisions: Decision[]; stories: Story[]; bugs: Bug[]; started?: string; source: 'generator' | 'client' | 'owner'; spent: number; stage?: string; draft: number; prose?: string }
export interface Candidate { id: string; def: PersonDef; vac: string; status: 'applied' | 'shortlisted' | 'interview' | 'offered' | 'hired' | 'rejected' | 'declined'; synthetic: boolean; score?: number; notes: string[]; tech?: number; hr?: number; slot?: { date: string; t: number }; flagged?: boolean; userId?: string }
export interface Vacancy { id: string; title: string; team: string; skills: string[]; band: [number, number]; manager: string; reason: string; posted: string; status: 'open' | 'filled' | 'closed' }
export interface Rel { a: number; tr: number }
export interface Company { seed: number; date: string; people: Record<string, PersonDef>; projects: Project[]; vacancies: Vacancy[]; candidates: Candidate[]; records: Record<string, ConductRecord[]>; cases: Case[]; rel: Record<string, Rel>; suspended: Record<string, string>; pip: Record<string, string>; bench: Record<string, { topic: string; hours: number; skill: string }>; exited: { id: string; name: string; date: string; why: string }[]; revenue: number; spent: number; payroll: { date: string; total: number }[]; commits: number; prNo: number; bugNo: number; kudos: { date: string; to: string; by: string; why: string }[]; mood: Record<string, number>; log: { date: string; text: string }[]; briefNo: number; memory: Record<string, string[]>; founderName?: string }
export interface Brief { name: string; client: string; text: string; size: number; teams: string[]; modules: [string, string, string][] }
/** Module: [team, story title, file]. */
export const BRIEFS: Brief[] = [
  { name: 'ClinicBook', client: 'Sunrise Clinics', size: 1, text: 'Clinic appointment booking with slots, UPI payments and reminders.', teams: ['Frontend', 'Backend', 'DevOps', 'QA', 'Design', 'AI/ML'], modules: [['Backend', 'Slots API with pagination', 'slots.ts'], ['Backend', 'UPI payments', 'payments.ts'], ['Backend', 'Patient sign-up', 'signup.ts'], ['Backend', 'Cancel and refund API', 'refund.ts'], ['Frontend', 'Booking form', 'BookingForm.tsx'], ['Frontend', 'Doctor calendar view', 'Calendar.tsx'], ['Frontend', 'Appointment reminders UI', 'Reminders.tsx'], ['DevOps', 'CI pipeline', 'pipeline.ts'], ['DevOps', 'Staging alerts', 'alerts.ts'], ['Design', 'Payment error states', 'error-states.svg'], ['AI/ML', 'Suggest the best slot', 'suggest.py'], ['QA', 'Booking end-to-end suite', 'booking.spec.ts']] },
  { name: 'CafeStock', client: 'Brew & Co', size: 0.7, text: 'Inventory dashboard for a cafe chain with low-stock alerts.', teams: ['Frontend', 'Backend', 'QA', 'Design'], modules: [['Backend', 'Stock ledger API', 'stock.ts'], ['Backend', 'Supplier orders', 'orders.ts'], ['Frontend', 'Dashboard charts', 'Dashboard.tsx'], ['Frontend', 'Barcode scan screen', 'Scan.tsx'], ['Design', 'Dashboard layout', 'layout.svg'], ['QA', 'Stock regression suite', 'stock.spec.ts']] },
  { name: 'GymPass', client: 'FitNation', size: 1.1, text: 'Gym memberships with check-in, plans and trainer booking.', teams: ['Frontend', 'Backend', 'DevOps', 'QA', 'Design'], modules: [['Backend', 'Membership plans API', 'plans.ts'], ['Backend', 'Check-in service', 'checkin.ts'], ['Backend', 'Invoice generator', 'invoice.ts'], ['Frontend', 'Member home', 'Home.tsx'], ['Frontend', 'Trainer booking', 'Trainer.tsx'], ['DevOps', 'Blue-green deploy', 'deploy.ts'], ['Design', 'Onboarding flow', 'onboarding.svg'], ['QA', 'Membership test suite', 'plans.spec.ts']] },
  { name: 'AskDocs', client: 'LexHelp Legal', size: 1.5, text: 'A question-answering assistant over legal documents with citations.', teams: ['AI/ML', 'Backend', 'Frontend', 'QA', 'DevOps'], modules: [['AI/ML', 'Document chunker', 'chunker.py'], ['AI/ML', 'Retriever with re-ranking', 'retriever.py'], ['AI/ML', 'Citation checker', 'citations.py'], ['Backend', 'Ask API with quotas', 'ask.ts'], ['Frontend', 'Chat with sources', 'Chat.tsx'], ['DevOps', 'Embedding job queue', 'queue.ts'], ['QA', 'Answer quality suite', 'answers.spec.ts']] },
  { name: 'SchoolBus', client: 'Vidya Schools', size: 1.9, text: 'Live school-bus tracking with parent alerts and route planning.', teams: ['Frontend', 'Backend', 'DevOps', 'QA', 'AI/ML', 'Design'], modules: [['Backend', 'Location ingest API', 'ingest.ts'], ['Backend', 'Parent alerts', 'notify.ts'], ['Backend', 'Route planner', 'routes.ts'], ['Frontend', 'Live map', 'Map.tsx'], ['Frontend', 'Parent app screens', 'Parent.tsx'], ['AI/ML', 'Arrival-time model', 'eta.py'], ['DevOps', 'Stream autoscaling', 'scale.ts'], ['Design', 'Map icon set', 'icons.svg'], ['QA', 'Tracking test suite', 'tracking.spec.ts']] },
  { name: 'FarmConnect', client: 'Kisan Cooperative', size: 1.2, text: 'A marketplace linking farmers to buyers, in Telugu and Hindi.', teams: ['Frontend', 'Backend', 'QA', 'Design', 'Marketing'], modules: [['Backend', 'Listings API', 'listings.ts'], ['Backend', 'Offers and bids', 'bids.ts'], ['Frontend', 'Multilingual listing form', 'Listing.tsx'], ['Frontend', 'Price chart', 'Price.tsx'], ['Design', 'Icon-first navigation', 'nav.svg'], ['QA', 'Language regression suite', 'i18n.spec.ts']] }
];
const SKILL_OF: Record<string, Record<string, number>> = { Frontend: { react: 70, typescript: 65 }, Backend: { java: 68, rest: 68, sql: 60 }, DevOps: { docker: 66, cicd: 66 }, 'AI/ML': { python: 72, rag: 66 }, Design: { design: 70 }, QA: { testing: 72, playwright: 62 }, Marketing: { copy: 70 } };
const PRE: Record<string, string> = { Frontend: 'FE', Backend: 'BE', DevOps: 'OPS', 'AI/ML': 'AI', Design: 'UX', QA: 'QA', Marketing: 'MK' };
export function newCompany(seed: number, date: string): Company {
  const people: Record<string, PersonDef> = {}; for (const p of [...CAST, ...NPCS]) people[p.id] = JSON.parse(JSON.stringify(p)) as PersonDef;
  const rel: Record<string, Rel> = {}; const R = new Rng(seed ^ 0x51ed); const ids = CAST.map(c => c.id);
  for (const a of ids) for (const b of ids) if (a < b) { const x = people[a], y = people[b]; rel[a + '|' + b] = { a: Math.round(clamp((x.team === y.team ? 18 : 4) + R.norm(0, 14) + (x.persona.traits.A + y.persona.traits.A - 120) * 0.2, -35, 60)), tr: Math.round(clamp(R.norm(52, 9), 25, 80)) }; }
  const c: Company = { seed, date, people, projects: [], vacancies: [], candidates: [], records: {}, cases: [], rel, suspended: {}, pip: {}, bench: {}, exited: [], revenue: 0, spent: 0, payroll: [], commits: 0, prNo: 40, bugNo: 200, kudos: [], mood: {}, log: [], briefNo: 0, memory: {} };
  const p = addProject(c, BRIEFS[0], 'generator'); Object.assign(p, { status: 'delivery', started: date, version: 2 }); p.budget = computeBudget(p); p.stories = makeStories(p, 1); p.decisions.push({ by: 'vikram', date, t: 42000, outcome: 'approve', why: 'Margin and risks are in order after the revision.', checks: proposalChecks(p) });
  c.briefNo = 1; p.stories.slice(0, 3).forEach(s => { s.status = 'done'; s.progress = 1; }); allocate(c, p); openVacancy(c, 'QA', date, 'ClinicBook needs more test capacity for the next two sprints.'); return c;
}
export function addProject(c: Company, b: Brief, source: Project['source']): Project {
  const k = b.size; const wbs: Wbs[] = b.teams.map(t => { const n = Math.max(1, b.modules.filter(m => m[0] === t).length); const m = round(n * 4.2 * k * (t === 'AI/ML' ? 1.25 : 1), 1); return { team: t, o: round(m * 0.7, 1), m, p: round(m * 1.7, 1) }; });
  const risks: Risk[] = [{ text: 'Payment or third-party gateway delays', p: 4, i: 4, mit: false }, { text: 'Scope grows during the sprint', p: 3, i: 3, mit: true }, { text: 'Key skill is thin in one team', p: 3, i: 4, mit: true }];
  const p: Project = { id: 'p' + (c.projects.length + 1), name: b.name, brief: b.text, client: b.client, status: 'requested', wbs, risks, version: 0, discount: 0.1, decisions: [], stories: [], bugs: [], source, spent: 0, draft: 0 }; c.projects.push(p); return p;
}
/** PERT effort, P80, contingency, price and margin. Computed by code; an agent can argue but cannot type the numbers. */
export function computeBudget(p: Project): Budget {
  let days = 0, vari = 0, cost = 0; const lines = p.wbs.map(w => { const e = (w.o + 4 * w.m + w.p) / 6, sd = (w.p - w.o) / 6; days += e; vari += sd * sd; const ct = e * (RATES[w.team] ?? 10000); cost += ct; return { team: w.team, days: round(e, 1), cost: round(ct / 100000, 2) }; });
  const withCont = cost * (1 + CONFIG.contingency), price = (withCont / (1 - CONFIG.margin)) * (1 - p.discount); const margin = (price - withCont) / price;
  return { days: round(days, 1), p80: round(days + 0.84 * Math.sqrt(vari), 1), cost: round(withCont / 100000, 2), price: round(price / 100000, 2), margin: round(margin, 3), weeks: Math.max(2, Math.ceil((days + 0.84 * Math.sqrt(vari)) / 22)), lines };
}
export function proposalChecks(p: Project) { const b = p.budget!; const bad = p.risks.find(r => r.p * r.i >= 16 && !r.mit); const pc = (v: number) => Math.round(v * 100) + '%'; return [{ rule: 'Margin at or above 20%', pass: b.margin >= CONFIG.minMargin, note: pc(b.margin) }, { rule: 'High risks have a mitigation', pass: !bad, note: bad ? bad.text : 'all covered' }, { rule: 'Capacity available in the timeline', pass: b.weeks <= 12, note: b.weeks + ' weeks' }, { rule: 'Within CEO limit (25 L)', pass: b.price <= CONFIG.ceoLimitL, note: b.price + ' L' }]; }
/** Who may approve: CEO up to 25 L, CEO + Director up to 50 L, the Board above that. */
export const approverFor = (priceL: number): 'ceo' | 'director' | 'board' => (priceL <= CONFIG.ceoLimitL ? 'ceo' : priceL <= CONFIG.boardLimitL ? 'director' : 'board');
export type Outcome = 'approve' | 'revise' | 'reject' | 'route';
export function decideProposal(p: Project): { outcome: Outcome; why: string; checks: Decision['checks'] } {
  const checks = proposalChecks(p), b = p.budget!; const m = checks[0], k = checks[1];
  if (b.margin < CONFIG.hardMargin) return { outcome: p.version >= CONFIG.maxRevisions ? 'reject' : 'revise', why: `Margin ${m.note} is below the 10% hard floor`, checks };
  if (!m.pass || !k.pass) { const why = [!m.pass ? `Margin is ${m.note}, below our 20% target` : '', !k.pass ? `no mitigation for "${k.note}"` : ''].filter(Boolean).join(' and '); return { outcome: p.version >= CONFIG.maxRevisions ? 'reject' : 'revise', why, checks }; }
  if (approverFor(b.price) !== 'ceo') return { outcome: 'route', why: `Price ${b.price} L is above the CEO limit of ${CONFIG.ceoLimitL} L`, checks };
  return { outcome: 'approve', why: `Margin ${m.note}, risks covered, ${b.weeks} weeks`, checks };
}
export function reviseProposal(p: Project) { p.discount = Math.max(0, round(p.discount - 0.06, 2)); for (const r of p.risks) r.mit = true; p.version++; p.budget = computeBudget(p); }
/** Hard guard used by every approval command, human or agent. */
export function assertAuthority(level: 'ceo' | 'director' | 'board', priceL: number) { const need = approverFor(priceL); const rank = { ceo: 0, director: 1, board: 2 }; if (rank[level] < rank[need]) throw new Error('AUTHORITY_EXCEEDED'); }
export const SKILL_OF_TEAM = SKILL_OF;
export function makeStories(p: Project, sprint: number): Story[] {
  const b = BRIEFS.find(x => x.name === p.name); const R = new Rng(hash32(p.name + p.id)); const n: Record<string, number> = {};
  const mods = b?.modules ?? p.wbs.flatMap(w => [0, 1].map(k => [w.team, `${p.name} ${w.team} part ${k + 1}`, `${w.team.toLowerCase().replace(/\W/g, '')}${k + 1}.ts`] as [string, string, string]));
  return mods.map(([team, title, file]) => { n[team] = (n[team] ?? 0) + 1; const pts = R.pick([2, 3, 3, 5, 5]); const sk = Object.fromEntries(Object.entries(SKILL_OF[team] ?? {}).map(([k, v]) => [k, v + (pts >= 5 ? 6 : 0) - 8])); return { id: `${PRE[team]}-${String(n[team]).padStart(2, '0')}${p.id === 'p1' ? '' : p.id.slice(1)}`, title, team, pts, skills: sk, status: 'ready', progress: 0, bounces: 0, file, sprint } as Story; });
}
export function fit(e: PersonDef, s: Story): number { let w = 0, sum = 0; for (const [k, need] of Object.entries(s.skills)) { const have = e.skills[k] ?? 0; if (have < 0.6 * need) return 0; sum += Math.min(1, have / need); w++; } return w ? sum / w : 0.6; }
export const employees = (c: Company) => Object.values(c.people).filter(p => p.kind === 'emp');
export const staff = (c: Company) => employees(c).filter(p => p.level <= 3);
export const headcount = (c: Company) => staff(c).length;
/** Skill-match allocation (blueprint 7.1): greedy by score with a load penalty. Unfit people are benched to learn. */
export function allocate(c: Company, p: Project): { who: string; story: string; score: number }[] {
  const out: { who: string; story: string; score: number }[] = []; const load = new Map<string, number>(); for (const q of c.projects) for (const s of q.stories) if (s.who && s.status !== 'done') load.set(s.who, (load.get(s.who) ?? 0) + s.pts);
  const open = p.stories.filter(s => !s.who && s.status !== 'done').sort((a, b) => b.pts - a.pts || (a.id < b.id ? -1 : 1));
  for (const s of open) {
    const cands = employees(c).filter(e => e.team === s.team && !c.suspended[e.id] && (e.level <= 3 || !staff(c).some(x => x.team === s.team))).map(e => ({ e, sc: 0.45 * fit(e, s) + 0.15 * clamp(1 - (load.get(e.id) ?? 0) / 20, 0, 1) + 0.15 * (e.persona.facets.diligence / 100) + 0.1 * (e.persona.facets.learning / 100) + 0.15 - 0.02 * (load.get(e.id) ?? 0), f: fit(e, s) })).filter(x => x.f > 0).sort((a, b) => b.sc - a.sc || (a.e.id < b.e.id ? -1 : 1));
    const best = cands[0]; if (best) { s.who = best.e.id; load.set(best.e.id, (load.get(best.e.id) ?? 0) + s.pts); out.push({ who: best.e.id, story: s.id, score: round(best.sc, 2) }); }
  }
  for (const e of staff(c)) { const mine = p.stories.filter(s => s.team === e.team && s.status !== 'done'); if (!mine.length || c.projects.some(q => q.stories.some(s => s.who === e.id && s.status !== 'done'))) continue; const best = Math.max(...mine.map(s => fit(e, s))); if (best < CONFIG.benchThreshold && !c.bench[e.id]) { const sk = Object.keys(mine[0].skills).sort((a, b) => (e.skills[a] ?? 0) - (e.skills[b] ?? 0))[0]; c.bench[e.id] = { topic: `${p.name} documents and ${sk}`, hours: 0, skill: sk }; } else if (best >= CONFIG.readyThreshold) delete c.bench[e.id]; }
  return out;
}
export function openVacancy(c: Company, team: string, date: string, reason: string): Vacancy {
  if (headcount(c) >= CONFIG.headcountMax) throw new Error('HEADCOUNT_CAP_REACHED');
  const lead = employees(c).find(p => p.team === team && p.level === 5); const v: Vacancy = { id: 'v' + (c.vacancies.length + 1), title: team === 'QA' ? 'QA Engineer' : team === 'AI/ML' ? 'AI Engineer' : team === 'Design' ? 'Product Designer' : team === 'Marketing' ? 'Marketing Executive' : team + ' Developer', team, skills: SKILL_SETS[team] ?? [], band: team === 'AI/ML' ? [12, 16] : [7, 12], manager: lead?.id ?? 'lakshmi', reason, posted: date, status: 'open' };
  c.vacancies.push(v); return v;
}
export function applySynthetic(c: Company, v: Vacancy, n: number, salt: string) { for (let i = 0; i < n; i++) { const def = syntheticCandidate(`${v.id}${salt}${i}`, v.team); if (c.candidates.some(x => x.id === def.id)) continue; c.candidates.push({ id: def.id, def, vac: v.id, status: 'applied', synthetic: true, notes: [] }); } }
/** Screening uses skills only. Name, gender, city and looks are never inputs. */
export function screen(c: Company, v: Vacancy) { const list = c.candidates.filter(x => x.vac === v.id && x.status === 'applied'); const s = (x: Candidate) => v.skills.reduce((t, k) => t + (x.def.skills[k] ?? 0), 0) / Math.max(1, v.skills.length); list.sort((a, b) => s(b) - s(a) || (a.id < b.id ? -1 : 1)); const room = Math.max(0, CONFIG.shortlistMax - c.candidates.filter(x => x.vac === v.id && x.status === 'shortlisted').length); list.forEach((x, i) => { x.status = i < room && s(x) >= 48 ? 'shortlisted' : 'rejected'; x.notes.push(`Screening score ${Math.round(s(x))}`); }); }
/** Skill-bounded answer (blueprint 7.5): does this candidate really know it? */
export const knows = (prof: number, diff: number, r: Rng) => { const x = (prof - diff) / 16; const p = clamp(0.5 + x * 0.5, 0.04, 0.96); return r.chance(p); };
/** Hire bar: weighted 3.5 and no competency at 1. */
export function scorecard(tech: number, hr: number, integrity: number): { total: number; pass: boolean } { const total = round(tech * 0.5 + hr * 0.4 + integrity * 0.1, 2); return { total, pass: total >= CONFIG.hireBar && Math.min(tech, hr, integrity) > 1 }; }
export function hire(c: Company, x: Candidate, v: Vacancy, desk: string): PersonDef { if (headcount(c) >= CONFIG.headcountMax) throw new Error('HEADCOUNT_CAP_REACHED'); const lead = employees(c).find(p => p.team === v.team && p.level === 5)?.id ?? 'lakshmi'; const def: PersonDef = { ...x.def, kind: 'emp', level: 3, role: v.title, team: v.team, lead, desk, salaryL: clamp(x.def.salaryL, v.band[0], v.band[1]), owner: !x.synthetic }; c.people[def.id] = def; x.status = 'hired'; v.status = 'filled'; return def; }
export function exitPerson(c: Company, id: string, date: string, why: string) { const p = c.people[id]; if (!p) return; for (const q of c.projects) for (const s of q.stories) if (s.who === id && s.status !== 'done') { s.who = undefined; s.status = 'ready'; } delete c.people[id]; delete c.bench[id]; delete c.pip[id]; c.exited.push({ id, name: p.name, date, why }); }
/** Monthly payroll in rupees: basic 50%, HRA 20%, allowances 30%, PF 12% of basic. */
export function payslip(salaryL: number) { const gross = Math.round((salaryL * 100000) / 12), basic = Math.round(gross * 0.5), hra = Math.round(gross * 0.2), allow = gross - basic - hra, pf = Math.round(basic * 0.12); return { gross, basic, hra, allow, pf, net: gross - pf }; }
export function runPayroll(c: Company, date: string) { const total = employees(c).reduce((s, p) => s + payslip(p.salaryL).gross, 0); c.payroll.push({ date, total }); c.spent += total / 100000; return total; }
export const relKey = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a);
export const getRel = (c: Company, a: string, b: string): Rel => c.rel[relKey(a, b)] ?? { a: 6, tr: 50 };
export function bumpRel(c: Company, a: string, b: string, da: number, dt = 0) { const k = relKey(a, b), r = c.rel[k] ?? (c.rel[k] = { a: 6, tr: 50 }); r.a = Math.round(clamp(r.a + da, -100, 100)); r.tr = Math.round(clamp(r.tr + dt, 0, 100)); }
export const activeProject = (c: Company) => c.projects.filter(p => p.status === 'delivery');
export const history90 = (c: Company, id: string, date: string): ConductRecord[] => (c.records[id] ?? []).filter(r => Date.parse(date) - Date.parse(r.date) <= 90 * 86400000);
