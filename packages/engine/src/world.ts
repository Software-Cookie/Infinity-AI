/**
 * The living company. A deterministic simulation stepped once per second of office time.
 * Server, browser and tests run this same file, so a day can be replayed from its seed and command list.
 */
import { clamp, hash32, Rng, round } from './rng';
import { CLOSE, DAY_END, DAY_START, dow, festival, H, hhmm, isMonthEnd, nextWorkday, sprintOf, workIndex } from './time';
import { approach, route, type Leg, type Pt } from './nav';
import { DIR, getDoor, getRoom, getSeat, ROOMS, roomAt, SEATS, seatsIn } from './campus';
import { first, say, speakSec, type Speaker, type Vars } from './lines';
import { bargesIn, entryNeed, exitNeed, hostDecision, leaveDecision, walksOut, type Party } from './etiquette';
import { authorityFor, band, detectChance, OFFENCES, reportChance, respond, SANCTION_LABEL, verdict, type Case, type OffenceId, type Sanction } from './conduct';
import * as C from './company';
import type { PersonDef } from './persona';

export type Emo = 'joy' | 'pride' | 'anger' | 'stress' | 'sad' | 'shame' | 'fear' | 'calm';
export interface Speech { text: string; t0: number; dur: number; to?: string }
export interface LiveLeg { k: 'walk' | 'door' | 'stairs'; f: number; pts: Pt[]; len: number; t0: number; dur: number; up?: boolean; door?: string }
export interface Needs { energy: number; hunger: number; caf: number; bladder: number; social: number; fun: number; stress: number }
interface Act { k: 'go' | 'do' | 'meet' | 'visit' | 'knock' | 'leave' | 'out' | 'host'; ph: number; seat?: string; pt?: { f: number; x: number; z: number; hx: number; hz: number }; legs?: Leg[]; i?: number; ok?: string[]; until?: number; pose?: string; lab?: string; kind?: string; id?: string; host?: string; room?: string; tw?: number; n?: number; door?: string; data?: string; urgent?: boolean; reason?: 'done' | 'urgent' | 'personal'; ann?: boolean; late?: boolean; tries?: number; expected?: boolean; bail?: number }
export interface Agent { id: string; st: 'home' | 'in' | 'gone' | 'leave' | 'suspended' | 'paused'; f: number; x: number; z: number; hx: number; hz: number; seat: string | null; room: string; leg: LiveLeg | null; q: Act[]; pose: string; pt0: number; lab: string; why: string; look: string | null; sp: Speech | null; emo: Partial<Record<Emo, number>>; need: Needs; conv: string | null; visit: { room: string; host: string; dismissed: boolean } | null; arr: number; dep: number; sit: boolean; cd: Record<string, number>; task: string | null; brk: number; late: boolean; used: Record<string, number>; inAt?: number; outAt?: number; plan: { t: number; host: string; kind: string; data?: string }[] }
interface Line { by: string; text: string; clip?: string; fx?: string; to?: string }
interface Conv { id: string; mem: string[]; lines: Line[]; i: number; tn: number; room: string; kind: string; data?: string }
export interface Meeting { id: string; title: string; kind: string; room: string; t0: number; t1: number; chair: string; att: string[]; st: 'sched' | 'live' | 'done'; lines: Line[]; i: number; tn: number; said: { t: number; by: string; text: string }[]; scripted?: boolean; data?: string; opened?: number }
export interface Feed { n: number; t: number; type: string; who: string; text: string; room?: string; why?: string; vis?: 'public' | 'owner'; data?: string; ref?: string }
export interface Command { t: number; kind: string; payload: Record<string, unknown> }
export interface WorldState { v: number; date: string; t: number; rng: number; agents: Record<string, Agent>; order: string[]; doors: Record<string, number>; convs: Record<string, Conv>; meetings: Meeting[]; res: Record<string, string>; feed: Feed[]; seq: number; cid: number; company: C.Company; paused: boolean; stopped: boolean; power: number; fest: string | null; reqs: { id: string; kind: string; ref: string; by: string }[]; stats: { commits: number; knocks: number; granted: number; waited: number; refused: number; leaves: number; held: number; walkouts: number; cases: number }; pending: { id: string; type: string; text: string; by: string; t: number; ref?: string }[] }

const SEATED = new Set(['desk', 'chair', 'sofa', 'stool']);
const SOCIAL = new Set(['coffee', 'lunch', 'play', 'tea', 'tt']);
const POSE_BY_KIND: Record<string, string> = { desk: 'deskIdle', chair: 'sitIdle', sofa: 'sitRelax', stool: 'sitIdle', stand: 'idle', nap: 'sleep', hidden: 'idle' };

export class World {
  s: WorldState; rng: Rng; out: Feed[] = [];
  constructor(s: WorldState) { this.s = s; this.rng = new Rng(s.rng); }
  static newDay(company: C.Company, date: string): World {
    const seed = hash32(date + ':' + company.seed); const w = new World({ v: 1, date, t: DAY_START, rng: seed | 0, agents: {}, order: [], doors: {}, convs: {}, meetings: [], res: {}, feed: [], seq: 0, cid: 1, company, paused: false, stopped: false, power: 0, fest: festival(date), reqs: [], stats: { commits: 0, knocks: 0, granted: 0, waited: 0, refused: 0, leaves: 0, held: 0, walkouts: 0, cases: 0 }, pending: [] });
    company.date = date; w.planDay(); return w;
  }
  toJSON(): WorldState { this.s.rng = this.rng.s; return this.s; }
  static from(s: WorldState) { return new World(s); }
  get t() { return this.s.t; } get co() { return this.s.company; }
  def(id: string): PersonDef { return this.co.people[id] ?? this.co.candidates.find(x => x.id === id)?.def ?? this.co.people.kavya; }
  spk(id: string): Speaker { const d = this.def(id); return { name: d.name, hon: d.hon, level: d.level, style: d.persona.style }; }
  party(id: string): Party { const d = this.def(id), a = this.s.agents[id]; return { id, level: d.level, persona: d.persona, anger: a?.emo.anger ?? 0, stress: Math.max(a?.emo.stress ?? 0, (a?.need.stress ?? 0) / 130), joy: a?.emo.joy ?? 0 }; }
  aff(a: string, b: string) { return C.getRel(this.co, a, b).a; }

  /* ------------------------------------------------------------------ the plan for the day */
  private planDay() {
    const c = this.co, r = this.rng, date = this.s.date, d = dow(date);
    for (const id of Object.keys(c.people)) {
      const p = c.people[id]; const par = p.persona.params; const npc = p.kind === 'npc';
      let arr = npc ? H(8, 25) + r.int(0, 400) : H(9) + Math.round(r.norm(par.arrivalMin, par.arrivalSd * 0.8) * 60); if (p.level >= 7) arr += 300; arr = Math.round(clamp(arr, H(8, 27), H(10, 5)));
      const dep = npc ? H(17, 18) + r.int(0, 600) : Math.round(Math.min(H(17, 24), CLOSE + r.int(60, 1000) + (p.persona.facets.diligence - 50) * 6)); const a = this.mk(id, arr, dep);
      if (c.suspended[id]) { if (c.suspended[id] >= date) a.st = 'suspended'; else delete c.suspended[id]; }
      else if (!npc && p.level < 6 && r.chance(0.02)) { a.st = 'leave'; this.feed('hr.leave', id, `${p.name} is on planned leave today`); }
    }
    const M = (title: string, kind: string, room: string, t0: number, mins: number, chair: string, att: string[], data?: string) => { const here = att.filter(x => c.people[x] && this.s.agents[x]?.st === 'home'); if (!c.people[chair] || this.s.agents[chair]?.st !== 'home') chair = here.sort((x, y) => c.people[y].level - c.people[x].level)[0]; if (!chair || here.length < 2) return; this.s.meetings.push({ id: 'm' + this.s.cid++, title, kind, room, t0, t1: t0 + mins * 60, chair, att: here.filter(x => x !== chair), st: 'sched', lines: [], i: 0, tn: 0, said: [], data }); };
    const eng = C.employees(c).filter(p => ['Frontend', 'Backend', 'DevOps', 'AI/ML', 'QA', 'Design'].includes(p.team)).map(p => p.id); const leads = C.employees(c).filter(p => p.level === 5 && p.team !== 'Marketing' && p.team !== 'Delivery').map(p => p.id);
    const sp = sprintOf(date); M('Daily stand-up', 'standup', 'sprint', H(9, 20), 16, 'karthik', [...eng, 'ananya', 'farhan'].slice(0, 17));
    if (d === 1) M('Leadership sync', 'leadership', 'board', H(10), 34, 'vikram', ['ananya', 'farhan', 'lakshmi', 'sneha', 'meera']);
    if (sp.day === 1) M(`Sprint ${sp.sprint} planning`, 'planning', 'orion', H(10, 45), 40, 'karthik', ['ananya', 'farhan', ...leads].slice(0, 7));
    if (sp.day === 6) M('Backlog refinement', 'refine', 'orion', H(15), 30, 'ananya', ['karthik', 'farhan', ...leads.slice(0, 4)]);
    M('Design and code review', 'review', 'nova', H(11, 40), 24, 'farhan', r.shuffle([...leads]).slice(0, 3).concat(r.pick(C.staff(c).map(p => p.id))));
    if (d === 3) M('Campaign review', 'campaign', 'content', H(11, 10), 16, 'sneha', ['zoya']);
    if (sp.day === 10) { M('Sprint review and demo', 'demo', 'andromeda', H(14), 36, 'karthik', ['vikram', 'ananya', 'farhan', ...leads].slice(0, 9)); M('Retrospective', 'retro', 'sprint', H(15, 30), 30, 'karthik', eng.slice(0, 14)); }
    if (d === 4 && workIndex(date) % 10 < 5) M('Board review', 'boardmeet', 'board', H(11), 30, 'founder', ['meera', 'vikram']);
    if (d === 5) M('Weekly status report', 'status', 'board', H(16), 18, 'vikram', ['ananya', 'farhan', 'lakshmi']);
    if (Number(date.slice(8)) <= 7 && d === 2) M('Town hall', 'townhall', 'lobby', H(16, 15), 18, 'founder', C.employees(c).map(p => p.id).slice(0, 20));
    for (const p of c.projects.filter(x => x.status === 'approved').slice(0, 1)) M(`${p.name} kickoff`, 'kickoff', 'sprint', H(14, 15), 24, 'karthik', ['ananya', 'farhan', ...leads].slice(0, 9), p.id);
    for (const p of c.projects.filter(x => x.status === 'uat').slice(0, 1)) M(`${p.name} client demo`, 'client', 'andromeda', H(14, 20), 24, 'ananya', ['vikram', 'farhan', 'divya', 'neha', 'sneha'], p.id);
    // hiring: a slot per shortlisted candidate, up to three a day
    const slots = [H(10, 50), H(12, 15), H(14, 40)]; const dayNo = workIndex(date);
    for (const v of c.vacancies.filter(v => v.status === 'open')) { if (c.candidates.filter(x => x.vac === v.id && x.synthetic).length < 4) C.applySynthetic(c, v, 2, date); C.screen(c, v); }
    if (dayNo % 2 === 1 || c.candidates.some(x => x.status === 'shortlisted' && !x.synthetic)) {
      const list = c.candidates.filter(x => x.status === 'shortlisted' && c.vacancies.find(v => v.id === x.vac)?.status === 'open').sort((a, b) => Number(a.synthetic) - Number(b.synthetic));
      for (const x of list.slice(0, 3)) { const t = slots.shift()!; x.slot = { date, t }; const par = x.def.persona.params; const a = this.mk(x.id, Math.round(clamp(t - 900 + par.arrivalMin * 40, H(9, 5), t - 120)), t + 4200); a.cd.slot = t; this.feed('hr.interview.scheduled', 'lakshmi', `${x.synthetic ? '' : 'Persona agent '}${x.def.name} will interview at ${hhmm(t)}`, { vis: x.synthetic ? 'public' : 'owner' }); }
    }
    for (const p of c.projects) for (const x of p.stories) x.ready = 0;
    // the conversations people intend to have today
    const V = (id: string, host: string, kind: string, t: number, pr = 1) => { const a = this.s.agents[id], h = this.s.agents[host]; if (a?.st === 'home' && h?.st === 'home' && id !== host && r.chance(pr)) a.plan.push({ t: t + r.int(-400, 500), host, kind }); };
    V('karthik', 'ananya', 'update', H(10, 10)); V('lakshmi', 'vikram', 'update', H(11, 15), 0.8); V('vikram', 'founder', 'update', H(12, 10), 0.75); V('sneha', 'vikram', 'request', H(14, 40), 0.6); V('farhan', 'vikram', 'update', H(12, 30), 0.6); V('meera', 'vikram', 'update', H(14, 30), 0.4); V('farhan', 'founder', 'update', H(15, 30), 0.3); V('vikram', 'meera', 'update', H(16), 0.35);
    for (const p of C.employees(c)) {
      if (p.level === 5) V(p.id, 'ananya', 'update', H(11) + r.int(0, 15000), 0.35);
      if (p.level <= 5 && p.id !== 'karthik') V(p.id, 'lakshmi', 'request', H(10, 20) + r.int(0, 20000), p.persona.traits.A > 50 ? 0.1 : 0.16);
      if (p.level === 3) {
        V(p.id, 'ananya', 'update', H(10, 30) + r.int(0, 19000), 0.12); const mates = C.employees(c).filter(q => q.team === p.team && q.id !== p.id); if (mates.length) V(p.id, r.pick(mates).id, 'help', H(10) + r.int(0, 22000), 0.75);
        V(p.id, r.pick(C.staff(c)).id, 'help', H(11) + r.int(0, 18000), 0.3); if (p.persona.traits.A < 45) V(p.id, 'vikram', 'complain', H(15), 0.3);
      }
    }
    for (const a of Object.values(this.s.agents)) a.plan.sort((x, y) => x.t - y.t);
    for (const cs of c.cases) if (cs.status === 'scheduled') { cs.status = 'open'; cs.at = undefined; }
    this.s.order = Object.keys(this.s.agents);
  }
  private mk(id: string, arr: number, dep: number): Agent { const g = getSeat('yard.gate'); const N = () => this.rng.int(72, 96); const a: Agent = { id, st: 'home', f: 0, x: g.x, z: g.z, hx: 0, hz: -1, seat: null, room: 'yard', leg: null, q: [], pose: 'idle', pt0: 0, lab: 'Not in yet', why: '', look: null, sp: null, emo: {}, need: { energy: N(), hunger: N(), caf: this.rng.int(35, 80), bladder: N(), social: N(), fun: N(), stress: this.rng.int(0, 20) }, conv: null, visit: null, arr, dep, sit: false, cd: {}, task: null, brk: 0, late: false, used: {}, plan: [] }; this.s.agents[id] = a; if (this.s.order.length) this.s.order.push(id); return a; }

  /* ------------------------------------------------------------------ small helpers */
  feed(type: string, who: string, text: string, o: Partial<Feed> = {}) { const e: Feed = { n: ++this.s.seq, t: this.s.t, type, who, text, ...o }; this.s.feed.push(e); if (this.s.feed.length > 260) this.s.feed.splice(0, this.s.feed.length - 220); this.out.push(e); return e; }
  feel(id: string, e: Emo, v: number) { const a = this.s.agents[id]; if (!a || this.def(id).kind === 'npc') return; const g = v > 0 ? this.def(id).persona.params.emoGain : 1; a.emo[e] = round(clamp((a.emo[e] ?? 0) + v * g, 0, 1), 3); if (e === 'stress' && v > 0) a.need.stress = clamp(a.need.stress + v * 40, 0, 100); }
  dominant(a: Agent): { e: Emo | 'neutral'; v: number } { let e: Emo | 'neutral' = 'neutral', v = 0.16; for (const k of ['anger', 'shame', 'sad', 'fear', 'stress', 'pride', 'joy', 'calm'] as Emo[]) if ((a.emo[k] ?? 0) > v) { e = k; v = a.emo[k]!; } return { e, v }; }
  moodScore(id: string): number { const a = this.s.agents[id]; if (!a) return 70; const e = a.emo; return Math.round(clamp(70 + (50 - this.def(id).persona.traits.N) * 0.16 + 22 * ((e.joy ?? 0) + (e.pride ?? 0)) - 26 * ((e.anger ?? 0) + (e.sad ?? 0)) - 16 * ((e.stress ?? 0) + (e.shame ?? 0)) - a.need.stress * 0.12, 5, 100)); }
  companyMood(): number { const l = C.employees(this.co).filter(p => this.s.agents[p.id]?.st === 'in'); return l.length ? Math.round(l.reduce((s, p) => s + this.moodScore(p.id), 0) / l.length) : 72; }
  private pose(a: Agent, p: string) { if (a.pose !== p) { a.pose = p; a.pt0 = this.s.t; } }
  private idlePose(a: Agent): string { if (a.sit && a.seat) return POSE_BY_KIND[getSeat(a.seat).kind] ?? 'sitIdle'; const d = this.dominant(a); return d.e === 'anger' && d.v > 0.35 ? 'angryIdle' : (d.e === 'stress' || d.e === 'fear') && d.v > 0.35 ? 'nervousIdle' : 'idle'; }
  talkClip(id: string): string { const a = this.s.agents[id]; if (!a) return 'talk'; if (a.sit) return 'sitTalk'; const d = this.dominant(a); return d.v < 0.25 ? 'talk' : d.e === 'anger' ? 'talkAngry' : d.e === 'joy' || d.e === 'pride' ? 'talkExcited' : d.e === 'stress' || d.e === 'fear' ? 'talkNervous' : d.e === 'sad' || d.e === 'shame' ? 'talkSad' : 'talk'; }
  speak(id: string, text: string, to?: string, clip?: string): number { const a = this.s.agents[id]; const dur = speakSec(text); if (a) { a.sp = { text, t0: this.s.t, dur, to }; if (to && this.s.agents[to]) a.look = to; this.pose(a, clip ?? this.talkClip(id)); } return dur; }
  line(intent: string, by: string, to?: string | null, v: Vars = {}): string { return say(this.rng, intent, this.spk(by), to ? this.spk(to) : null, v); }
  occupants(room: string, except?: string): Agent[] { return this.s.order.map(i => this.s.agents[i]).filter(x => x.st === 'in' && x.room === room && x.id !== except && this.def(x.id).kind !== 'npc'); }
  meetingIn(room: string): Meeting | undefined { return this.s.meetings.find(m => m.room === room && (m.st === 'live' || (m.st === 'sched' && this.s.t >= m.t0 - 420))); }
  private openDoor(id: string, sec: number) { this.s.doors[id] = Math.max(this.s.doors[id] ?? 0, this.s.t + sec); }
  private busy(a: Agent): boolean { return !!a.conv || a.q.some(q => q.k === 'meet' || q.k === 'knock' || q.k === 'leave' || q.k === 'out' || q.k === 'visit' || q.k === 'host'); }
  private topic(id: string): string { const a = this.s.agents[id]; const s = a?.task ? this.story(a.task) : null; return s ? s.title : C.activeProject(this.co)[0]?.name ?? 'the release'; }
  story(id: string): C.Story | undefined { for (const p of this.co.projects) for (const s of p.stories) if (s.id === id) return s; return undefined; }
  projectOf(id: string): C.Project | undefined { return this.co.projects.find(p => p.stories.some(s => s.id === id)); }
  private remember(id: string, text: string) { const m = this.co.memory[id] ?? (this.co.memory[id] = []); m.push(`${this.s.date} ${hhmm(this.s.t)}: ${text}`); if (m.length > 40) m.splice(0, m.length - 40); }

  /* ------------------------------------------------------------------ main loop */
  step() {
    const s = this.s; if (s.stopped) { s.t++; return; } s.t++; const t = s.t;
    if (s.paused) return;
    if (t % 60 === 0) this.minute();
    for (const m of s.meetings) this.stepMeeting(m);
    for (const id of Object.keys(s.convs)) this.stepConv(s.convs[id]);
    for (const id of s.order) { const a = s.agents[id]; if (a.sp && t >= a.sp.t0 + a.sp.dur) { a.sp = null; if (!a.leg && a.pose.startsWith('talk') || a.pose === 'sitTalk') this.pose(a, this.idlePose(a)); } this.stepAgent(a); }
  }
  runTo(t: number) { while (this.s.t < t) this.step(); }
  private minute() {
    const s = this.s, t = s.t, r = this.rng;
    for (const id of s.order) {
      const a = s.agents[id]; if (a.st !== 'in') continue; const p = this.def(id).persona, n = a.need; const npc = this.def(id).kind === 'npc'; if (npc) continue;
      n.energy = clamp(n.energy - (t > H(13, 45) && t < H(15) ? 0.22 : 0.13), 0, 100); n.hunger = clamp(n.hunger - 0.22, 0, 100); n.caf = clamp(n.caf - (p.caffeine === 'none' ? 0 : 60 / p.params.coffeeMin), 0, 100); n.bladder = clamp(n.bladder - 0.42, 0, 100); n.social = clamp(n.social - 0.1 * (p.traits.E / 50), 0, 100); n.fun = clamp(n.fun - 0.1 * (1 + p.facets.humour / 100), 0, 100); n.stress = clamp(n.stress - 0.35, 0, 100);
      const k = 1 - 0.693 / p.params.emoHalf; for (const e of Object.keys(a.emo) as Emo[]) { const v = a.emo[e]! * k; if (v < 0.03) delete a.emo[e]; else a.emo[e] = round(v, 3); }
    }
    if (t % 300 === 0) this.company5();
    if (t === H(9)) this.feed('world.office.opened', 'system', 'The office is open');
    if (t === H(17)) this.feed('world.office.closed', 'system', 'Office hours are over. Good work, everyone.');
    if (s.power && t >= s.power) { s.power = 0; this.feed('world.power', 'joshi', 'Power is back'); }
    if (t === H(16, 45)) { const done = s.stats.commits; this.feed('work.eod', 'karthik', `End of day: ${done} commits, mood ${this.companyMood()}%`); }
    if (t === H(15) && isMonthEnd(s.date)) { const tot = C.runPayroll(this.co, s.date); this.feed('finance.payroll.run', 'lakshmi', `Payroll completed: ₹v ${(tot / 100000).toFixed(1)} L`); for (const p of C.employees(this.co)) this.feel(p.id, 'joy', 0.5); }
    if (t === H(16, 20)) this.hiringDecision();
    // integrity slips (rare, by character and pressure)
    if (t > H(10) && t < H(16, 30) && t % 1800 === 0) for (const p of C.staff(this.co)) { const a = s.agents[p.id]; if (a?.st !== 'in') continue; const pressure = clamp(0.25 + a.need.stress / 130, 0, 1); if (r.chance(0.012 * p.persona.params.shortcut * pressure)) this.offence(p.id, 'false_hours', 'the timesheet audit', 'lakshmi', 0.75); if (r.chance(0.008 * p.persona.params.shortcut * pressure)) this.offence(p.id, 'credit', 'a status note', p.lead ?? 'farhan', 0.6); }
    this.scheduleHearings();
  }
  endDay() { const s = this.s; for (const p of C.employees(this.co)) { this.co.mood[p.id] = this.moodScore(p.id); } this.co.log.push({ date: s.date, text: `${s.stats.commits} commits, ${s.stats.cases} conduct cases, mood ${this.companyMood()}%` }); if (this.co.log.length > 60) this.co.log.shift(); for (const p of this.co.projects) if (p.status === 'drafting') p.status = 'requested'; this.co.date = s.date; }

  /* ------------------------------------------------------------------ agents */
  private stepAgent(a: Agent) {
    const t = this.s.t; if (a.st === 'home') { if (t >= a.arr) this.arrive(a); return; } if (a.st !== 'in') return;
    if (a.leg) { if (t >= a.leg.t0 + a.leg.dur) this.endLeg(a); else return; }
    if (a.conv) return; const act = a.q[0]; if (!act) { this.think(a); return; } this.run(a, act);
  }
  private arrive(a: Agent) {
    const d = this.def(a.id); a.st = 'in'; a.inAt = this.s.t; a.lab = 'Arriving'; const g = getSeat('yard.gate'); a.f = 0; a.x = g.x; a.z = g.z; a.room = 'yard';
    if (d.kind === 'cand') { const x = this.co.candidates.find(q => q.id === a.id); this.feed('hr.candidate.arrived', a.id, `${d.name} arrived for an interview`, { vis: x && !x.synthetic ? 'owner' : 'public' }); a.q.push({ k: 'go', ph: 0, seat: 'lobby.desk1', lab: 'Checking in at reception' }, { k: 'do', ph: 0, until: t0(this) + 400, pose: 'idle', kind: 'checkin', lab: 'Checking in', n: 8 }); return; }
    if (d.kind === 'emp') {
      this.feed('world.agent.arrived', a.id, `${d.name} badged in at ${hhmm(this.s.t)}`);
      if (this.s.t > C.CONFIG.lateAfter && d.level <= 5) { a.late = true; this.feel(a.id, 'stress', 0.25); this.offence(a.id, 'late', 'the badge gate', d.lead ?? 'lakshmi', 1); }
    }
    const desk = d.desk || 'lobby.desk1'; this.reserve(a, desk); a.q.push({ k: 'go', ph: 0, seat: desk, lab: d.kind === 'npc' ? 'Going to their post' : 'Walking to their desk' });
  }
  private reserve(a: Agent, seat: string): boolean { const cur = this.s.res[seat]; if (cur && cur !== a.id) return false; for (const k of Object.keys(this.s.res)) if (this.s.res[k] === a.id && k !== seat && k !== this.def(a.id).desk) delete this.s.res[k]; this.s.res[seat] = a.id; return true; }
  private freeSeat(list: { id: string }[]): string | null { const f = list.filter(s => !this.s.res[s.id]); return f.length ? this.rng.pick(f).id : null; }
  private face(a: Agent, x: number, z: number) { const dx = x - a.x, dz = z - a.z, l = Math.sqrt(dx * dx + dz * dz); if (l > 0.05) { a.hx = round(dx / l, 3); a.hz = round(dz / l, 3); } }
  private startLeg(a: Agent, L: Leg) {
    const d = this.dominant(a); let sp = this.def(a.id).persona.params.walk * 1.04; if (d.e === 'sad' || d.e === 'shame') sp *= 0.86; if (d.e === 'anger' || a.q[0]?.urgent) sp *= 1.14; if (a.need.energy < 25) sp *= 0.88; if (L.k === 'stairs') sp *= 0.62; if (L.k === 'door') sp *= 0.9;
    a.sit = false; a.leg = { k: L.k, f: L.f, pts: L.pts, len: round(L.len, 2), t0: this.s.t, dur: Math.max(1, Math.round(L.len / sp)), up: L.up, door: L.door };
    this.pose(a, 'walk'); if (!a.sp) a.look = null; if (L.k === 'door' && L.door) this.openDoor(L.door, a.leg.dur + 1);
  }
  private endLeg(a: Agent) {
    const L = a.leg!; const e = L.pts[L.pts.length - 1], p = L.pts[L.pts.length - 2] ?? e; a.x = e[0]; a.z = e[1]; if (L.k === 'stairs') a.f = L.up ? L.f + 1 : L.f - 1; const dx = e[0] - p[0], dz = e[1] - p[1], l = Math.sqrt(dx * dx + dz * dz) || 1; a.hx = round(dx / l, 3); a.hz = round(dz / l, 3);
    a.leg = null; const rm = roomAt(a.f, a.x, a.z).id; if (rm !== a.room) { if (a.visit && a.visit.room === a.room) a.visit = null; a.room = rm; }
    if (L.k === 'door' && L.door === 'entrance' && a.room === 'lobby' && this.def(a.id).kind === 'emp' && this.s.t < H(10, 30) && !a.cd.greet) { a.cd.greet = 1; const k = this.s.agents.kavya; a.sp = { text: this.line('greet', a.id, 'kavya'), t0: this.s.t, dur: 3, to: 'kavya' }; if (k?.st === 'in' && !k.sp) { k.sp = { text: this.line('greetBack', 'kavya', a.id), t0: this.s.t + 2, dur: 3, to: a.id }; k.look = a.id; } }
  }
  /** One second of the current action. */
  private run(a: Agent, act: Act) { switch (act.k) { case 'go': return this.runGo(a, act); case 'do': return this.runDo(a, act); case 'meet': return this.runMeet(a, act); case 'visit': return this.runVisit(a, act); case 'knock': return this.runKnock(a, act); case 'leave': return this.runLeave(a, act); case 'host': return this.runHost(a, act); case 'out': a.st = 'gone'; a.outAt = this.s.t; a.q = []; a.lab = 'Gone home'; for (const k of Object.keys(this.s.res)) if (this.s.res[k] === a.id) delete this.s.res[k]; if (this.def(a.id).kind === 'emp') this.feed('world.agent.left', a.id, `${this.def(a.id).name} left for the day`); return; } }

  private runGo(a: Agent, act: Act) {
    const t = this.s.t;
    if (act.ph === 0) {
      if (act.seat && a.seat === act.seat && !a.leg) { a.q.shift(); return; }
      if (act.seat && this.s.res[act.seat] && this.s.res[act.seat] !== a.id && !act.seat.startsWith('yard.')) { const k = getSeat(act.seat); const alt = this.freeSeat(SEATS.filter(x => x.room === k.room && x.kind === k.kind && x.tag === k.tag)); if (!alt) { a.q.shift(); return; } act.seat = alt; this.reserve(a, alt); }
      if (act.seat && !act.seat.startsWith('yard.')) this.s.res[act.seat] = a.id;
      const target = act.seat ? getSeat(act.seat) : null; const tr = target ? target.room : act.pt ? roomAt(act.pt.f, act.pt.x, act.pt.z).id : a.room;
      if (tr !== a.room && !act.ann) {
        const need = this.exitCheck(a);
        if (need.need === 'ask') { act.ann = true; a.q.unshift({ k: 'leave', ph: 0, host: need.host!, n: 0, kind: need.step ? 'step' : 'leave', reason: act.urgent ? 'urgent' : need.step ? 'personal' : 'done', room: a.room }); return; }
        if (need.need === 'announce') { act.ann = true; a.sp = { text: this.line('announce', a.id, null), t0: t, dur: 3 }; this.feed('door.announce', a.id, `${first(this.def(a.id).name)} announced they are leaving ${getRoom(a.room).name}`, { room: a.room, why: 'Senior, owner or chair: no permission needed' }); act.ph = 5; act.tw = t + 3; return; }
      }
      const to: Pt = target ? approach(target) : [act.pt!.x, act.pt!.z]; const legs = route(a.f, [a.x, a.z], target ? target.floor : act.pt!.f, to); if (!legs) { a.q.shift(); a.cd.nopath = t; return; }
      act.legs = legs; act.i = 0; act.ok = act.ok ?? []; a.lab = act.lab ?? a.lab;
      if (a.sit) { this.pose(a, 'standUp'); act.tw = t + 2; act.ph = 1; const s = a.seat ? getSeat(a.seat) : null; if (s) { const p = approach(s); a.x = p[0]; a.z = p[1]; a.hx = DIR[s.r][0]; a.hz = DIR[s.r][1]; } a.sit = false; a.seat = null; return; }
      a.seat = null; act.ph = 2;
    }
    if (act.ph === 5) { if (t >= act.tw!) act.ph = 0; return; }
    if (act.ph === 1) { if (t < act.tw!) return; act.ph = 2; }
    if (act.ph === 2) {
      const L = act.legs![act.i!]; if (!L) { act.ph = 3; } else {
        if (L.k === 'door' && L.into && L.room && L.room !== a.room && !act.ok!.includes(L.door!)) { const rm = getRoom(L.room); const n = this.entryCheck(a, L.room); if (n !== 'free') { a.q.unshift({ k: 'knock', ph: 0, door: L.door, room: rm.id, n: 0, late: n === 'late', kind: act.data, urgent: act.urgent, expected: act.expected }); return; } }
        act.i!++; this.startLeg(a, L); return;
      }
    }
    if (act.ph === 3) {
      if (!act.seat) { a.hx = act.pt!.hx; a.hz = act.pt!.hz; this.pose(a, this.idlePose(a)); a.q.shift(); return; }
      const s = getSeat(act.seat); a.hx = DIR[s.r][0]; a.hz = DIR[s.r][1]; a.room = s.room; a.seat = s.id;
      if (SEATED.has(s.kind)) { this.pose(a, 'sitDown'); act.tw = t + 2; act.ph = 4; return; }
      a.x = s.x; a.z = s.z; this.pose(a, this.idlePose(a)); a.q.shift(); return;
    }
    if (act.ph === 4) { if (t < act.tw!) return; const s = getSeat(act.seat!); a.x = s.x; a.z = s.z; a.sit = true; this.pose(a, this.idlePose(a)); a.q.shift(); }
  }
  /* ---------- entering */
  private entryCheck(a: Agent, room: string) { const rm = getRoom(room), m = this.meetingIn(room); return entryNeed({ privacy: rm.privacy, others: this.occupants(room, a.id).length, isOwner: rm.owner === a.id, meeting: m ? { started: m.st === 'live', attendee: m.att.includes(a.id), chair: m.chair === a.id } : null, invited: false }); }
  /** Who answers the door: the chair, then the owner, then the most senior person inside. */
  private hostOf(room: string, except: string): string | null { const occ = this.occupants(room, except); if (!occ.length) return null; const m = this.meetingIn(room); if (m && occ.some(o => o.id === m.chair)) return m.chair; const ow = getRoom(room).owner; if (ow && occ.some(o => o.id === ow)) return ow; return occ.slice().sort((x, y) => this.def(y.id).level - this.def(x.id).level || (x.id < y.id ? -1 : 1))[0].id; }
  private runKnock(a: Agent, act: Act) {
    const t = this.s.t, rm = getRoom(act.room!), host = this.hostOf(rm.id, a.id), d = this.def(a.id); const go = a.q.find(q => q.k === 'go'); const pass = () => { go?.ok?.push(act.door!); a.lab = `Entering ${rm.name}`; a.q.shift(); };
    if (!host) { pass(); return; }
    const h = this.s.agents[host], hd = this.def(host), v = this.party(a.id), dr = getDoor(act.door!);
    if (act.ph === 0) {
      this.face(a, dr.x, dr.z); a.lab = `At the door of ${rm.name}`;
      if (!act.late && bargesIn(v, hd.level, this.rng)) { this.speak(a.id, this.line('barge', a.id, host), host, 'talkAngry'); h.look = a.id; this.feed('door.barged', a.id, `${first(d.name)} walked into ${rm.name} without knocking`, { room: rm.id, why: `Character: ${d.persona.style}, mood ${this.dominant(a).e}` }); this.offence(a.id, 'no_knock', rm.name, host, detectChance(hd.persona.facets.diligence) + 0.2); h.sp = { text: this.line('bargeScold', host, a.id), t0: t + 4, dur: 3, to: a.id }; this.feel(host, 'anger', 0.22); C.bumpRel(this.co, a.id, host, -4, -3); pass(); return; }
      this.s.stats.knocks++; this.pose(a, 'knock'); act.tw = t + 3; act.ph = 1; h.look = a.id; this.feed('door.knock', a.id, `${first(d.name)} knocked at ${rm.name}`, { room: rm.id }); return;
    }
    if (act.ph === 1) { if (t < act.tw!) return; const intent = act.late ? 'lateAsk' : act.n ? 'knockRetry' : 'knockAsk'; act.tw = t + this.speak(a.id, this.line(intent, a.id, host), host); act.ph = 2; return; }
    if (act.ph === 2) {
      if (t < act.tw!) return; const inConv = !!h.conv || (this.meetingIn(rm.id)?.st === 'live');
      const dec = hostDecision(this.party(host), v, { affinity: this.aff(a.id, host), expected: !!act.expected || !!act.late, busy: inConv ? 0.8 : h.lab.startsWith('Deep') ? 0.6 : 0.25, waited: act.n!, urgent: !!act.urgent }, this.rng);
      const reply = dec.reply === 'refuse' && act.n! >= 2 ? 'refuse' : act.n! >= 2 ? 'grant' : dec.reply; const L = this.line(reply === 'grant' ? (act.late ? 'grantLate' : 'grant') : reply, host, a.id); act.tw = t + this.speak(host, L, a.id, h.sit ? 'sitTalk' : 'talk'); act.kind = reply;
      this.feed('door.permission', host, `${first(hd.name)} ${reply === 'grant' ? 'let ' + first(d.name) + ' in' : reply === 'wait' ? 'asked ' + first(d.name) + ' to wait' : 'said no to ' + first(d.name)}`, { room: rm.id, why: `${first(hd.name)} ${dec.why}` }); this.s.stats[reply === 'grant' ? 'granted' : reply === 'wait' ? 'waited' : 'refused']++; act.ph = 3; return;
    }
    if (act.ph === 3) {
      if (t < act.tw!) return;
      if (act.kind === 'grant') { if (act.late && hd.level > 2) this.offence(a.id, 'late_meeting', rm.name, host, 0.5); this.speak(a.id, this.line('thanksIn', a.id, host), host); pass(); return; }
      if (act.kind === 'wait') { this.speak(a.id, this.line('waitOk', a.id, host), host); this.feel(a.id, 'stress', 0.06); act.n!++; act.tw = t + this.rng.int(25, 60); act.ph = 4; a.lab = `Waiting outside ${rm.name}`; return; }
      this.speak(a.id, this.line('refusedOk', a.id, host), host); this.feel(a.id, d.persona.traits.A < 45 ? 'anger' : 'sad', 0.22); C.bumpRel(this.co, a.id, host, -2); a.q.shift(); while (a.q[0] && a.q[0].k !== 'visit' && a.q[0].k !== 'meet') a.q.shift(); if (a.q[0]?.k === 'visit') { a.q[0].ph = 9; } else a.q = []; a.lab = 'Turned away'; return;
    }
    if (act.ph === 4) { if (t === act.tw! - 20 || t % 23 === 0) this.pose(a, 'waitIdle'); if (t >= act.tw!) { act.ph = 1; act.tw = t; } }
  }
  /* ---------- leaving: never a knock */
  private exitCheck(a: Agent): { need: 'free' | 'announce' | 'ask'; host?: string; step?: boolean } {
    const rm = getRoom(a.room); if (!rm) return { need: 'free' }; const occ = this.occupants(rm.id, a.id); const m = this.s.meetings.find(x => x.room === rm.id && x.st === 'live' && (x.chair === a.id || x.att.includes(a.id)));
    const vis = !!a.visit && a.visit.room === rm.id && occ.some(o => o.id === a.visit!.host); const host = m ? m.chair : vis ? a.visit!.host : null; const hostIn = !!host && occ.some(o => o.id === host);
    const need = exitNeed({ privacy: rm.privacy, others: occ.length, topOther: occ.reduce((x, o) => Math.max(x, this.def(o.id).level), 0), level: this.def(a.id).level, isOwner: rm.owner === a.id, isChair: m?.chair === a.id, meetingLive: !!m, visitLive: vis, dismissed: !!a.visit?.dismissed && !m }); if (need === 'ask' && !hostIn) return { need: 'free' }; return { need, host: host ?? undefined, step: !!m };
  }
  private runLeave(a: Agent, act: Act) {
    const t = this.s.t, host = act.host!, h = this.s.agents[host], d = this.def(a.id), hd = this.def(host);
    if (!h || h.room !== a.room) { a.q.shift(); return; }
    if (act.ph === 0) { if (act.tw && t < act.tw) return; if (h.sp && t < h.sp.t0 + h.sp.dur) return; const intent = act.n ? 'leaveAgain' : act.kind === 'step' ? 'stepOutAsk' : 'leaveAsk'; act.tw = t + this.speak(a.id, this.line(intent, a.id, host), host); h.look = a.id; a.lab = `Asking ${first(hd.name)} for leave`; this.s.stats.leaves++; this.feed('door.leave.asked', a.id, `${first(d.name)} asked ${first(hd.name)} for permission to leave`, { room: a.room }); act.ph = 1; return; }
    if (act.ph === 1) {
      if (t < act.tw!) return; const m = this.s.meetings.find(x => x.room === a.room && x.st === 'live'); const needed = !!m && m.lines.slice(m.i).some(l => l.by === a.id);
      const dec = leaveDecision(this.party(host), this.party(a.id), { affinity: this.aff(a.id, host), reason: act.reason ?? 'done', holds: act.n!, needed }, this.rng);
      act.tw = t + this.speak(host, this.line(dec.ok ? 'leaveGrant' : 'leaveHold', host, a.id), a.id, h.sit ? 'sitTalk' : undefined); act.data = dec.ok ? 'ok' : 'hold'; this.feed(dec.ok ? 'door.leave.granted' : 'door.leave.held', host, dec.ok ? `${first(hd.name)} let ${first(d.name)} leave` : `${first(hd.name)} asked ${first(d.name)} to stay a little longer`, { room: a.room, why: `${first(hd.name)} ${dec.why === 'courtesy' ? 'was courteous' : 'weighed: ' + dec.why}` }); if (!dec.ok) this.s.stats.held++; act.ph = 2; return;
    }
    if (act.ph === 2) {
      if (t < act.tw!) return;
      if (act.data === 'ok') { a.sp = { text: this.line('thanksIn', a.id, host), t0: t, dur: 2, to: host }; a.q.shift(); return; }
      if (walksOut(this.party(a.id), this.rng)) { this.speak(a.id, this.line('walkout', a.id, host), host, 'talkAngry'); this.s.stats.walkouts++; this.feed('door.walkout', a.id, `${first(d.name)} walked out of ${getRoom(a.room).name} without permission`, { room: a.room, why: `Character: ${d.persona.style}, mood ${this.dominant(a).e}` }); this.offence(a.id, 'walkout', getRoom(a.room).name, host, 1); this.feel(host, 'anger', 0.3); C.bumpRel(this.co, a.id, host, -8, -6); a.q.shift(); return; }
      this.speak(a.id, this.line('leaveHoldOk', a.id, host), host); act.n!++; act.tw = t + this.rng.int(40, 100); act.ph = 3; a.lab = `Staying a little longer in ${getRoom(a.room).name}`; return;
    }
    if (act.ph === 3) { if (t < act.tw!) return; act.ph = 0; act.tw = 0; }
  }
  /* ---------- doing things in place */
  private runDo(a: Agent, act: Act) {
    const t = this.s.t, d = this.def(a.id);
    if (act.ph === 0) { act.ph = 1; if (act.n) act.until = t + act.n; a.lab = act.lab ?? a.lab; this.pose(a, act.pose ?? this.idlePose(a)); this.beginDo(a, act); }
    if (act.kind === 'work') this.workTick(a); else if (act.kind === 'learn') { if (this.nextMeeting(a) || this.summons(a)) { a.q.shift(); return; } const b = this.co.bench[a.id]; if (b) b.hours += 1 / 3600; }
    else if (act.kind === 'calm') a.need.stress = clamp(a.need.stress - 0.12, 0, 100); else if (act.kind === 'nap') a.need.energy = clamp(a.need.energy + 0.045, 0, 100); else if (act.kind === 'play' || act.kind === 'tt') a.need.fun = clamp(a.need.fun + 0.06, 0, 100); else if (act.kind === 'gym') { a.need.energy = clamp(a.need.energy + 0.006, 0, 100); a.need.stress = clamp(a.need.stress - 0.02, 0, 100); }
    if (act.kind === 'work' && d.kind === 'emp') { if (t % 97 === 0 && !a.sp && a.sit) { const e = a.need.energy; this.pose(a, e < 28 ? 'deskYawn' : this.rng.chance(0.4) ? 'deskThink' : 'deskIdle'); } if (this.nextMeeting(a) || this.summons(a) || this.interviewDue(a)) { a.q.shift(); return; } }
    if (act.kind && SOCIAL.has(act.kind) && t % 9 === 0 && !a.sp) this.trySmallTalk(a);
    if (t >= act.until!) { this.endDo(a, act); a.q.shift(); }
  }
  private beginDo(a: Agent, act: Act) {
    if (act.kind === 'coffee') { const j = this.s.agents.joseph; if (a.room === 'coffee' && j?.st === 'in') { this.speak(a.id, this.line('coffee', a.id, 'joseph'), 'joseph'); if (!j.sp) j.sp = { text: this.line('coffeeBack', 'joseph', a.id), t0: this.s.t + 4, dur: 3, to: a.id }; j.look = a.id; } }
    if (act.kind === 'checkin') { this.speak(a.id, 'Good day. I am here for an interview.', 'kavya'); const k = this.s.agents.kavya; if (k) k.sp = { text: `Welcome, ${first(this.def(a.id).name)}! Please take a seat in the lounge.`, t0: this.s.t + 4, dur: 4, to: a.id }; }
    if (act.kind === 'lunch') { const x = this.line('lunch', a.id, null); if (this.rng.chance(0.3)) a.sp = { text: x, t0: this.s.t + 5, dur: 3 }; }
    if (act.kind === 'tt' && this.rng.chance(0.6)) a.sp = { text: this.line('tt', a.id, null), t0: this.s.t + 10, dur: 2 };
  }
  private endDo(a: Agent, act: Act) {
    const n = a.need; if (act.kind === 'coffee') { n.caf = 100; n.energy = clamp(n.energy + 10, 0, 100); n.bladder = clamp(n.bladder - 8, 0, 100); } if (act.kind === 'wc') n.bladder = 100; if (act.kind === 'lunch') { n.hunger = 100; n.energy = clamp(n.energy + 8, 0, 100); } if (act.kind === 'tea') { n.caf = 100; n.social = clamp(n.social + 20, 0, 100); }
    if (act.kind === 'play' || act.kind === 'tt') this.feel(a.id, 'joy', 0.14); if (act.kind === 'calm') { this.feel(a.id, 'calm', 0.3); for (const e of ['anger', 'stress', 'fear'] as Emo[]) if (a.emo[e]) a.emo[e] = round(a.emo[e]! * 0.4, 3); }
    if (act.data === 'overstay') this.offence(a.id, 'long_break', getRoom(a.room).name, this.def(a.id).lead ?? 'lakshmi', 0.55);
  }
  private trySmallTalk(a: Agent) {
    if (this.busy(a)) return; const p = this.def(a.id).persona; if ((a.cd.chat ?? 0) > this.s.t) return;
    const near = this.s.order.map(i => this.s.agents[i]).filter(b => b.id !== a.id && b.st === 'in' && b.f === a.f && b.room === a.room && !b.leg && !this.busy(b) && this.def(b.id).kind === 'emp' && b.q[0]?.k === 'do' && SOCIAL.has(b.q[0].kind ?? '') && (b.x - a.x) * (b.x - a.x) + (b.z - a.z) * (b.z - a.z) < 9); if (!near.length) return;
    const b = this.rng.pick(near); const pr = clamp(p.params.chat * 0.5 + this.aff(a.id, b.id) * 0.003, 0.02, 0.8); if (!this.rng.chance(pr)) return; a.cd.chat = b.cd.chat = this.s.t + 160;
    const top = this.topic(b.id); const ls: Line[] = [{ by: a.id, text: this.line('small', a.id, b.id, { topic: top }) }, { by: b.id, text: this.line('smallBack', b.id, a.id) }]; if (p.params.turnsMax > 3) ls.push({ by: a.id, text: this.line('small', a.id, b.id, { topic: this.topic(a.id) }) }, { by: b.id, text: this.line('smallBack', b.id, a.id), clip: this.rng.chance(0.25) && !b.sit ? 'laugh' : undefined }); ls.push({ by: a.id, text: this.line('smallEnd', a.id, b.id), fx: `rel:${a.id}:${b.id}:2` }); this.startConv('small', [a.id, b.id], ls, a.room);
  }
  /* ------------------------------------------------------------------ conversations */
  startConv(kind: string, mem: string[], lines: Line[], room: string, data?: string): Conv { const id = 'k' + this.s.cid++; const c: Conv = { id, mem, lines, i: 0, tn: this.s.t + 1, room, kind, data }; this.s.convs[id] = c; for (const m of mem) { const a = this.s.agents[m]; if (a) { a.conv = id; a.look = mem.find(x => x !== m) ?? null; } } if (kind !== 'small' || this.rng.chance(0.12)) this.feed('agent.talk', mem[0], `${mem.map(m => first(this.def(m).name)).join(' and ')} ${kind === 'small' ? 'are chatting' : 'are talking'} in ${getRoom(room).name}`, { room, vis: ['interview', 'hrround', 'hearing'].includes(kind) && mem.some(m => this.def(m).owner) ? 'owner' : 'public' }); return c; }
  private stepConv(c: Conv) {
    if (this.s.t < c.tn) return; const l = c.lines[c.i++];
    if (!l) { delete this.s.convs[c.id]; for (const m of c.mem) { const a = this.s.agents[m]; if (a && a.conv === c.id) { a.conv = null; a.look = null; this.pose(a, this.idlePose(a)); a.need.social = clamp(a.need.social + 12, 0, 100); } } return; }
    if (l.fx) this.fx(l.fx, c); for (const m of c.mem) if (m !== l.by) { const b = this.s.agents[m]; if (b) { b.look = l.by; if (!b.sit && this.rng.chance(0.4)) this.pose(b, this.rng.chance(0.8) ? 'nod' : 'deny'); } }
    c.tn = this.s.t + this.speak(l.by, l.text, l.to ?? c.mem.find(m => m !== l.by), l.clip) + 1;
  }
  /** Side effects that happen exactly when a line is spoken. Strings, so state stays serialisable. */
  private fx(code: string, c: Conv) {
    const [k, a, b, n] = code.split(':');
    if (k === 'rel') C.bumpRel(this.co, a, b, Number(n), 1); else if (k === 'feel') this.feel(a, b as Emo, Number(n)); else if (k === 'dismiss') { const x = this.s.agents[a]; if (x?.visit) x.visit.dismissed = true; }
    else if (k === 'harsh') { this.feel(b, 'sad', 0.35); this.feel(b, 'anger', 0.2 * (1 - this.def(b).persona.traits.A / 100)); C.bumpRel(this.co, a, b, -9, -4); this.offence(a, 'harsh', getRoom(c.room).name, this.witness(c.room, [a, b]) ?? b, 0.75); }
    else if (k === 'proposal') this.decide(a); else if (k === 'verdict') this.closeCase(a); else if (k === 'itv') this.scoreInterview(a, b as 'tech' | 'hr'); else if (k === 'kudos') { this.feel(b, 'pride', 0.5); this.feel(b, 'joy', 0.4); this.co.kudos.push({ date: this.s.date, to: b, by: a, why: this.topic(b) }); this.feed('people.kudos', a, `${first(this.def(a).name)} recognised ${first(this.def(b).name)} for great work`); C.bumpRel(this.co, a, b, 6, 4); }
    else if (k === 'review') this.finishReview(a, b === 'ok'); else if (k === 'rest') { this.feel(a, 'calm', 0.2); const x = this.s.agents[a]; if (x) x.need.stress = clamp(x.need.stress - 15, 0, 100); }
  }
  private witness(room: string, not: string[]): string | null { const o = this.s.order.map(i => this.s.agents[i]).filter(x => x.st === 'in' && x.room === room && !not.includes(x.id) && this.def(x.id).kind === 'emp'); return o.length ? o.sort((x, y) => this.def(y.id).level - this.def(x.id).level || (x.id < y.id ? -1 : 1))[0].id : null; }

  /* ------------------------------------------------------------------ visits */
  private officeOf(id: string): string | null { return this.def(id).office ?? null; }
  private runVisit(a: Agent, act: Act) {
    const t = this.s.t, host = act.host!, h = this.s.agents[host]; const room = act.room ?? this.officeOf(host);
    if (act.ph === 9 || !h || h.st !== 'in') { a.q.shift(); a.cd['v' + host] = t + 1500; if (act.kind === 'approval') a.cd.approval = t + 900; return; }
    if (act.ph === 0) {
      const ready = room ? h.room === room && !h.leg && h.sit && !h.conv && !h.q.some(q => q.k === 'leave' || q.k === 'knock') : h.sit && !h.conv && !h.leg && h.q[0]?.k === 'do' && h.seat === this.def(host).desk;
      if (!ready) { act.tries = (act.tries ?? 0) + 1; a.lab = `Waiting for ${first(this.def(host).name)} to be free`; if (act.tries > (act.expected ? 1500 : 240)) act.ph = 9; return; }
      if (room) { const g = seatsIn(room, 'guest').filter(s => !this.s.res[s.id] || this.s.res[s.id] === a.id)[0]; if (!g) { act.ph = 9; return; } this.reserve(a, g.id); act.ph = 1; a.q.unshift({ k: 'go', ph: 0, seat: g.id, lab: `Going to see ${first(this.def(host).name)}`, expected: act.expected, urgent: act.urgent }); h.cd.hold = t + 240; }
      else { const s = getSeat(this.def(host).desk); const sx = s.x - DIR[s.r][0] * 0.15 + DIR[(s.r + 1) % 4][0] * 0.95, sz = s.z - DIR[s.r][1] * 0.15 + DIR[(s.r + 1) % 4][1] * 0.95; const l = Math.sqrt((s.x - sx) * (s.x - sx) + (s.z - sz) * (s.z - sz)); act.ph = 1; a.q.unshift({ k: 'go', ph: 0, pt: { f: s.floor, x: sx, z: sz, hx: round((s.x - sx) / l, 3), hz: round((s.z - sz) / l, 3) }, lab: `Going to ${first(this.def(host).name)}'s desk` }); }
      return;
    }
    if (act.ph === 1) {
      if (room && a.room !== room) { act.ph = 9; return; }
      if (h.conv || h.leg || (room ? h.room !== room : !h.sit)) { act.tries = (act.tries ?? 0) + 1; if (act.tries > 300) act.ph = 9; return; }
      a.visit = room ? { room, host, dismissed: false } : null; act.ph = 2; a.lab = `Talking with ${first(this.def(host).name)}`; const ls = this.visitLines(act.kind!, a.id, host, act.data); this.startConv(act.kind!, [a.id, host], ls, a.room, act.data); return;
    }
    if (act.ph === 2) { if (!a.conv) { a.q.shift(); if (!room) return; } }
  }
  private visitLines(kind: string, a: string, h: string, data?: string): Line[] {
    const L = (by: string, intent: string, v: Vars = {}, fx?: string, clip?: string): Line => ({ by, text: this.line(intent, by, by === a ? h : a, v), fx, clip }); const out: Line[] = []; const task = this.topic(a);
    const dismiss = () => { if (this.rng.chance(0.35)) out.push(L(h, 'dismiss', {}, 'dismiss:' + a)); };
    if (kind === 'approval') {
      const p = this.co.projects.find(x => x.id === data)!; const b = p.budget!; out.push(L(a, 'present', { title: p.name, price: `₹v ${b.price} L`, margin: Math.round(b.margin * 100) + '%' }));
      if (p.prose) out.push({ by: a, text: p.prose.slice(0, 220) }); const lvl = h === 'vikram' ? 'ceo' : h === 'meera' ? 'director' : 'board'; const dec = C.decideProposal(p); const oc = lvl !== 'ceo' && dec.outcome === 'route' ? 'approve' : dec.outcome;
      out.push({ by: h, text: this.line('think', h, null) }, L(h, oc === 'approve' ? 'ceoApprove' : oc === 'revise' ? 'ceoRevise' : oc === 'route' ? 'ceoRoute' : 'ceoReject', { why: dec.why }, 'proposal:' + p.id)); out.push(L(a, oc === 'approve' ? 'thanksIn' : 'fix', {}, `feel:${a}:${oc === 'approve' ? 'joy' : 'stress'}:${oc === 'approve' ? 0.5 : 0.25}`)); dismiss();
    } else if (kind === 'review') {
      const s = this.story(data!); if (!s) return [L(a, 'greet')]; const rv = this.def(a), q = this.reviewOk(s, a); const v = { task: s.title };
      if (q) out.push(L(a, 'praise', v, `feel:${h}:joy:0.35`), L(h, 'thanksIn', {}, `review:${s.id}:ok`));
      else { const angry = (this.s.agents[a].emo.anger ?? 0) + (rv.persona.traits.A < 45 ? 0.18 : 0) + s.bounces * 0.12; const harsh = this.rng.chance(clamp(angry * 0.35, 0, 0.4)); out.push(L(a, harsh ? 'harsh' : 'critic', v, harsh ? `harsh:${a}:${h}` : `feel:${h}:stress:0.15`, harsh ? 'talkAngry' : undefined)); out.push(L(h, harsh ? 'hurt' : 'fix', {}, `review:${s.id}:no`)); }
    } else if (kind === 'one') { out.push(L(h, 'oneOnOne'), L(a, 'oneBack'), L(h, 'reassure', {}, `rest:${a}:x`), L(a, 'thanksIn', {}, `rel:${a}:${h}:3`)); dismiss(); }
    else if (kind === 'update') { out.push(L(a, 'update', { task }), L(h, this.rng.chance(0.6) ? 'ack' : 'probe', { task })); if (this.rng.chance(0.6)) out.push(L(a, 'smallBack'), L(h, 'ack', { task }, `rel:${a}:${h}:1`)); dismiss(); }
    else if (kind === 'request') { const what = this.rng.pick(['a day of leave on Friday', 'a better monitor', 'a training budget', 'working from the terrace twice a week', 'an extra tester for a week']); const sc = 0.5 + (this.def(h).persona.traits.A - 50) * 0.006 + this.aff(a, h) * 0.004 + (this.def(a).persona.facets.diligence - 60) * 0.004 - (this.s.agents[h].emo.stress ?? 0) * 0.2; const ok = this.rng.f() < sc; out.push(L(a, 'request', { what }), L(h, ok ? 'reqYes' : 'reqNo', { what }, `feel:${a}:${ok ? 'joy' : this.def(a).persona.traits.A < 45 ? 'anger' : 'sad'}:${ok ? 0.35 : 0.3}`), L(a, ok ? 'thanksIn' : 'refusedOk', {}, `rel:${a}:${h}:${ok ? 3 : -2}`)); dismiss(); }
    else if (kind === 'complain') { out.push(L(a, 'complain', { task }), L(h, 'calmDown', {}, `rest:${a}:x`), L(a, 'thanksIn', {}, `feel:${a}:calm:0.3`)); dismiss(); }
    else if (kind === 'help') { const sharp = this.def(h).persona.traits.A < 45 && this.rng.chance(clamp(0.18 + (this.s.agents[h].emo.stress ?? 0) * 0.4 + (this.s.agents[h].emo.anger ?? 0) * 0.5, 0, 0.5)); out.push(L(a, 'helpAsk', { task })); if (sharp) out.push(L(h, 'harsh', {}, `harsh:${h}:${a}`), L(a, 'hurt')); else out.push(L(h, 'helpYes', { task }, `rel:${a}:${h}:3`), L(a, 'thanksIn', {}, `feel:${a}:joy:0.15`)); }
    else if (kind === 'kudos') { out.push(L(h, 'kudos', { task }, `kudos:${h}:${a}`), L(a, 'thanksIn')); dismiss(); }
    else if (kind === 'hearing') {
      const cs = this.co.cases.find(x => x.id === data)!; const o = OFFENCES[cs.offence]; const guilty = true; cs.status = 'hearing'; cs.response = respond(this.def(a).persona, guilty, this.s.agents[a].emo.shame ?? 0, this.rng);
      const hist = C.history90(this.co, a, this.s.date); const vd = verdict(this.def(h).persona, band(o.sev, hist), cs.response, this.s.agents[h].emo.anger ?? 0, this.aff(a, h)); cs.sanction = vd.sanction; cs.rationale = `${first(this.def(a).name)} ${vd.why}. Severity ${o.sev}, ${hist.length} record(s) in 90 days. Allowed band: ${band(o.sev, hist).map(x => SANCTION_LABEL[x]).join(' to ')}.`;
      out.push(L(h, 'hearOpen', { what: o.what }, `feel:${a}:shame:0.3`), L(h, 'hearFact', { wit: cs.witness === h ? 'I' : first(this.def(cs.witness).name), when: hhmm(cs.t) }), L(a, cs.response, {}, cs.response === 'apologise' ? `feel:${a}:shame:0.2` : `feel:${a}:anger:0.2`), L(h, 'verdict_' + vd.sanction, { fix: o.fix }, 'verdict:' + cs.id), L(a, 'verdictOk')); dismiss();
    } else if (kind === 'interview' || kind === 'hrround') {
      const x = this.co.candidates.find(q => q.id === a)!; const v = this.co.vacancies.find(q => q.id === x.vac)!; const rounds = kind === 'interview' ? 6 : 4; let right = 0; const integ = x.def.persona.facets.integrity; out.push(L(a, 'greet'));
      for (let i = 0; i < rounds; i++) { if (kind === 'interview') { const sk = v.skills[i % Math.max(1, v.skills.length)] ?? 'testing'; const ok = C.knows(x.def.skills[sk] ?? 50, 46 + i * 5, this.rng); if (ok) right++; out.push(L(h, 'itvQ', { skill: sk }), L(a, ok ? 'itvGood' : integ > 60 ? 'itvHonest' : 'itvPartial')); } else out.push(L(h, 'oneOnOne'), L(a, 'oneBack')); }
      x.tech = kind === 'interview' ? clamp(1.6 + right * 0.55 + (x.def.persona.traits.C - 50) * 0.012, 1, 5) : x.tech; if (kind === 'hrround') x.hr = round(clamp(2.6 + (x.def.persona.traits.A - 50) * 0.02 + (x.def.persona.traits.E - 50) * 0.01 + (integ - 50) * 0.012, 1, 5), 1);
      if (kind === 'interview' && this.rng.chance(x.def.persona.params.shortcut * 0.35)) { const det = this.rng.chance(detectChance(this.def(h).persona.facets.diligence)); x.flagged = det; x.notes.push(det ? 'Proctoring noticed a second screen' : 'No irregularities noticed'); if (det) out.push({ by: h, text: 'I noticed you reading from a second screen. I have to note that.', fx: `feel:${a}:shame:0.6` }); }
      out.push(L(h, 'itvClose', {}, `itv:${a}:${kind === 'interview' ? 'tech' : 'hr'}`), L(a, 'thanksIn'));
    } else if (kind === 'status') { out.push({ by: a, text: `${this.topic(a)} is moving; budget and schedule are in the report.` }, L(h, 'think'), L(a, 'smallBack')); dismiss(); }
    else out.push(L(a, 'small', { topic: task }), L(h, 'smallBack'));
    return out;
  }
  private runHost(a: Agent, act: Act) { // wait in a room for a planned visitor
    const t = this.s.t; if (act.ph === 0) { act.ph = 1; a.lab = act.lab ?? 'Waiting for a visitor'; } const other = act.data ? this.s.agents[act.data] : null;
    const cs = act.id ? this.co.cases.find(c => c.id === act.id) : null; const fin = cs ? cs.status === 'closed' : !!other && a.cd['met' + act.data!] > 0; if ((fin && !a.conv && !this.occupants(a.room, a.id).some(o => o.visit?.host === a.id)) || t > act.until! || !other || other.st !== 'in') a.q.shift();
  }
  /* ------------------------------------------------------------------ meetings */
  private nextMeeting(a: Agent): Meeting | null { const t = this.s.t; for (const m of this.s.meetings) { if (m.st === 'done' || (m.chair !== a.id && !m.att.includes(a.id)) || a.cd['skip' + m.id]) continue; const lead = m.chair === a.id ? 200 : 60 + Math.round(this.def(a.id).persona.facets.punctuality * 1.1); if (t >= m.t0 - lead && t < m.t1 - 60) return m; } return null; }
  private meetSeat(a: Agent, m: Meeting): string | null { const all = SEATS.filter(s => s.room === m.room && s.tag !== 'npc' && s.kind !== 'hidden'); const chairSeat = m.kind === 'townhall' ? 'lobby.stage' : all.find(s => s.tag === 'chair')?.id ?? all[0]?.id; if (a.id === m.chair && chairSeat && (!this.s.res[chairSeat] || this.s.res[chairSeat] === a.id)) return chairSeat; const list = (m.kind === 'townhall' ? seatsIn('lobby', 'townhall') : all).filter(s => s.id !== chairSeat); const free = list.filter(s => !this.s.res[s.id] || this.s.res[s.id] === a.id); const i = Math.max(0, m.att.indexOf(a.id)); return free.length ? free[i % free.length].id : null; }
  private runMeet(a: Agent, act: Act) { const m = this.s.meetings.find(x => x.id === act.id)!; a.lab = m.st === 'live' ? `In ${m.title}` : `Waiting for ${m.title}`; if (m.st === 'done') { a.q.shift(); return; } if (a.need.bladder < 10 && !a.cd.wcm && m.st === 'live' && m.chair !== a.id) { a.cd.wcm = 1; this.goWc(a, true); } }
  private stepMeeting(m: Meeting) {
    const t = this.s.t; if (m.st === 'done') return; const here = (id: string) => { const a = this.s.agents[id]; return !!a && a.st === 'in' && a.room === m.room && !a.leg && !!a.seat; };
    if (m.st === 'sched') {
      if (t < m.t0) return; if (!here(m.chair)) { if (t > m.t0 + 300) { const alt = m.att.filter(here).sort((x, y) => this.def(y).level - this.def(x).level)[0]; if (alt) { m.att = m.att.filter(x => x !== alt).concat(m.chair); m.chair = alt; } else if (t > m.t1) m.st = 'done'; } return; }
      const inn = m.att.filter(id => this.s.agents[id]?.st === 'in'), got = inn.filter(here).length; if (!got || (got < inn.length * 0.8 && t < m.t0 + 150)) { if (t > m.t1) m.st = 'done'; return; } m.st = 'live'; m.opened = t; if (!m.scripted) m.lines = this.meetingLines(m); m.lines.unshift({ by: m.chair, text: this.line('chairOpen', m.chair, null, { title: m.title }) }); m.tn = t + 2; this.feed('meeting.started', m.chair, `${m.title} started in ${getRoom(m.room).name}`, { room: m.room, ref: m.id }); return;
    }
    if (t < m.tn) return; if (!here(m.chair)) { m.tn = t + 5; if (t > m.t1 + 120) this.closeMeeting(m); return; }
    if (m.i >= m.lines.length && t < m.t1 - 20 && m.kind !== 'standup' && m.lines.length < 60) m.lines.push(...this.filler(m));
    const l = m.lines[m.i]; if (!l || t >= m.t1 + 240) { if (t < Math.min(m.t1, (m.opened ?? m.t0) + (m.kind === 'standup' ? 0 : 420))) { m.tn = t + 8; return; } const tx = this.line('chairClose', m.chair, null, { title: m.title }); m.said.push({ t, by: m.chair, text: tx }); this.speak(m.chair, tx); this.closeMeeting(m); return; }
    m.i++; if (l.by !== 'guest' && !here(l.by)) { m.tn = t + 1; return; } const dur = l.by === 'guest' ? speakSec(l.text) : this.speak(l.by, l.text, l.to, this.s.agents[l.by].sit ? 'sitTalk' : l.clip); m.said.push({ t, by: l.by, text: l.text }); if (m.said.length > 80) m.said.shift(); if (l.fx) this.fx(l.fx, { id: '', mem: [], lines: [], i: 0, tn: 0, room: m.room, kind: 'meeting' });
    for (const id of [m.chair, ...m.att]) if (id !== l.by && here(id)) { const x = this.s.agents[id]; x.look = l.by === 'guest' ? null : l.by; if (!x.sit && this.rng.chance(0.15)) this.pose(x, 'nod'); } m.tn = t + dur + 3;
  }
  private closeMeeting(m: Meeting) { m.st = 'done'; this.feed('meeting.minutes.published', m.chair, `${m.title} finished. Minutes are published.`, { room: m.room, ref: m.id }); for (const id of [m.chair, ...m.att]) { const a = this.s.agents[id]; if (a) { a.look = null; if (a.room === m.room) a.need.social = clamp(a.need.social + 15, 0, 100); } this.remember(id, `Attended ${m.title}`); } this.meetingDone(m); }
  private filler(m: Meeting): Line[] { const pool = [m.chair, ...m.att].filter(id => this.s.agents[id]?.room === m.room && this.s.agents[id].st === 'in'); if (pool.length < 2) return []; const w = pool.map(id => this.def(id).persona.params.voice); const pick = () => { let x = this.rng.f() * w.reduce((s, v) => s + v, 0); for (let i = 0; i < pool.length; i++) { x -= w[i]; if (x <= 0) return pool[i]; } return pool[0]; }; const a = pick(); let b = pick(); if (b === a) b = pool.find(x => x !== a)!; return [{ by: a, text: this.line('small', a, b, { topic: this.topic(b) }), to: b }, { by: b, text: this.line('smallBack', b, a), to: a }]; }
  private meetingLines(m: Meeting): Line[] {
    const out: Line[] = []; const p = C.activeProject(this.co)[0]; const here = m.att.filter(id => this.s.agents[id]?.st === 'in');
    if (m.kind === 'standup') { for (const id of here) { const t = this.topic(id); const done = p?.stories.find(s => s.who === id && s.status === 'done')?.title ?? 'the last review'; out.push({ by: id, text: this.rng.chance(0.1) ? this.line('standupBlock', id, null, { task: t }) : this.line('standup', id, null, { task: t, done }) }); const nx = here[here.indexOf(id) + 1]; if (nx) out.push({ by: m.chair, text: this.line('chairNext', m.chair, nx), to: nx }); } }
    else if (m.kind === 'kickoff' || m.kind === 'client') { const q = this.co.projects.find(x => x.id === m.data)!; out.push({ by: m.chair, text: `${q.name} is for ${q.client}. ${q.brief}` }); for (const id of here.slice(0, 5)) out.push({ by: m.chair, text: this.line('chairNext', m.chair, id), to: id }, { by: id, text: this.line('smallBack', id, m.chair) }); }
    else if (m.kind === 'leadership' || m.kind === 'status' || m.kind === 'boardmeet') { out.push({ by: m.chair, text: this.line('think', m.chair, null) }); for (const id of here) out.push({ by: m.chair, text: this.line('chairNext', m.chair, id), to: id }, { by: id, text: p ? `${p.name}: ${p.stories.filter(s => s.status === 'done').length} of ${p.stories.length} stories done, ${p.bugs.filter(b => b.status === 'open').length} open bugs.` : 'Pipeline is clear; we are ready for a new project.' }); const star = this.star(); if (star) out.push({ by: m.chair, text: this.line('kudos', m.chair, star, { task: this.topic(star) }), fx: `kudos:${m.chair}:${star}` }); }
    else if (m.kind === 'townhall') { out.push({ by: m.chair, text: 'Thank you all. This company runs because each of you does your part, and does it honestly.' }, { by: m.chair, text: 'This month we shipped with care. Next month: fewer bugs and kinder reviews.' }); for (const id of here.slice(0, 3)) out.push({ by: id, text: this.line('oneBack', id, m.chair) }); out.push({ by: m.chair, text: 'Please enjoy the snacks at the terrace.' }); }
    else for (const id of here) out.push({ by: id, text: this.line(this.rng.chance(0.5) ? 'small' : 'critic', id, m.chair, { topic: this.topic(id), task: this.topic(id) }) }, { by: m.chair, text: this.line('smallBack', m.chair, id), to: id });
    return out;
  }
  private meetingDone(m: Meeting) {
    if (m.kind === 'kickoff') { const p = this.co.projects.find(x => x.id === m.data); if (p?.status === 'approved') { p.status = 'delivery'; p.started = this.s.date; p.stories = C.makeStories(p, sprintOf(this.s.date).sprint); const al = C.allocate(this.co, p); this.feed('project.kicked.off', 'karthik', `${p.name} kicked off: ${p.stories.length} stories, ${al.length} allocated by skill score`, { ref: p.id }); for (const id of Object.keys(this.co.bench)) this.feed('work.employee.benched', 'farhan', `${this.def(id).name} is on the bench to learn ${this.co.bench[id].topic}`, { why: 'Best fit score is below 0.55' }); } }
    if (m.kind === 'client') { const p = this.co.projects.find(x => x.id === m.data); if (p?.status === 'uat') { p.status = 'closed'; this.co.revenue = round(this.co.revenue + (p.budget?.price ?? 0), 2); this.feed('project.closed', 'ananya', `${p.name} accepted by ${p.client}. Revenue ₹v ${p.budget?.price} L`, { ref: p.id }); this.s.pending.push({ id: 'ap' + this.s.cid++, type: 'publish', text: `Case study: how we delivered ${p.name} for ${p.client}`, by: 'sneha', t: this.s.t, ref: p.id }); for (const e of C.employees(this.co)) this.feel(e.id, 'joy', 0.35); } }
  }
  private star(): string | null { let best: string | null = null, n = 0; for (const p of C.activeProject(this.co)) { const m = new Map<string, number>(); for (const s of p.stories) if (s.status === 'done' && s.who && s.bounces === 0) m.set(s.who, (m.get(s.who) ?? 0) + 1); const recent = this.co.kudos.slice(-3).map(k => k.to); for (const [k, v] of m) if (v > n && !recent.includes(k)) { n = v; best = k; } } return best; }

  /* ------------------------------------------------------------------ deciding what to do next */
  private summons(a: Agent): Case | null { return this.co.cases.find(c => c.status === 'scheduled' && c.at! <= this.s.t + 200 && (c.offender === a.id || c.authority === a.id) && !a.q.some(q => q.id === c.id)) ?? null; }
  private goDo(a: Agent, seat: string, kind: string, lab: string, pose: string, sec: number, data?: string): boolean { if (!this.reserve(a, seat)) return false; a.q.push({ k: 'go', ph: 0, seat, lab: 'Walking: ' + lab.toLowerCase() }, { k: 'do', ph: 0, kind, lab, pose, n: sec, data }); return true; }
  private goWc(a: Agent, urgent = false) { const id = a.f === 0 ? 'wc0' : a.f === 1 ? 'wc1' : 'wc2'; const s = this.freeSeat(seatsIn(id, 'wc')); if (!s) return; if (urgent) { const back = a.seat!; a.q.unshift({ k: 'go', ph: 0, seat: s, lab: 'Stepping out', urgent: false }, { k: 'do', ph: 0, kind: 'wc', lab: 'Away for a moment', pose: 'idle', n: 100 }, { k: 'go', ph: 0, seat: back, lab: 'Returning to the meeting' }); } else this.goDo(a, s, 'wc', 'Away for a moment', 'idle', this.rng.int(80, 150)); }
  private think(a: Agent) {
    const t = this.s.t, d = this.def(a.id), p = d.persona, n = a.need, r = this.rng;
    if (d.kind === 'npc') return this.thinkNpc(a, d); if (d.kind === 'cand') return this.thinkCand(a);
    const cs = this.summons(a); if (cs) return this.goHearing(a, cs);
    const m = this.nextMeeting(a); if (m) { const seat = this.meetSeat(a, m); if (seat && this.reserve(a, seat)) { a.why = `${m.title} at ${hhmm(m.t0)}`; a.q.push({ k: 'go', ph: 0, seat, lab: `Walking to ${getRoom(m.room).name}` }, { k: 'meet', ph: 0, id: m.id }); return; } a.cd['skip' + m.id] = 1; }
    const itv = this.interviewDuty(a); if (itv) return;
    if (t >= a.dep) { a.lab = 'Leaving for home'; a.why = 'End of the day'; if (r.chance(0.5)) a.sp = { text: this.line('bye', a.id, null), t0: t, dur: 3 }; this.reserve(a, 'yard.gate'); delete this.s.res['yard.gate']; a.q.push({ k: 'go', ph: 0, seat: 'yard.gate', lab: 'Leaving for home' }, { k: 'out', ph: 0 }); return; }
    if (n.bladder < 24) { a.why = 'Needed a short break'; return this.goWc(a); }
    const lt = H(13) + (hash32(a.id + this.s.date) % 900) - 300; if (t > lt && t < H(14, 20) && !a.used.lunch) return this.goLunch(a);
    if (t > H(14, 20) && n.hunger < 12 && !a.used.lunch) return this.goLunch(a);
    if (p.gym && !a.used.gym && t > H(12, 20) && t < H(12, 50) && r.chance(0.35)) { const s = this.freeSeat(seatsIn('gym', 'gym')); if (s) { a.used.gym = 1; a.why = 'Exercise before lunch'; const g = getSeat(s); this.goDo(a, s, 'gym', 'Working out', g.id.includes('run') ? 'walkFast' : 'stretch', r.int(1100, 1700)); return; } }
    if (n.stress > 72 && !a.cd.calm) { a.cd.calm = 1; const s = this.freeSeat(seatsIn('meditation', 'calm')); if (s) { a.why = 'Stress was high, so chose a quiet room'; this.goDo(a, s, 'calm', 'Calming down', 'idle', r.int(400, 700)); return; } }
    if (n.energy < 26 && t > H(13, 40) && t < H(16) && !a.used.nap) { const s = this.freeSeat(seatsIn('nap', 'nap')); if (s) { a.used.nap = 1; a.why = 'Energy was low after lunch'; this.goDo(a, s, 'nap', 'Power nap', 'sleep', r.int(900, 1300)); return; } }
    if (p.caffeine !== 'none' && n.caf < 22 && t < H(16, 40)) return this.goCoffee(a);
    if (t > H(15, 25) && t < H(15, 50) && !a.used.tea && p.facets.sociability > 40 && r.chance(0.5)) { const s = this.freeSeat(SEATS.filter(x => x.room === 'terrace' && x.kind === 'stool')); if (s) { a.used.tea = 1; a.why = 'Tea with colleagues'; this.goDo(a, s, 'tea', 'Tea on the terrace', 'sitIdle', r.int(600, 900)); return; } }
    if (n.fun < 45 && p.facets.sociability > 62 && t > H(11) && t < H(16, 30) && (a.cd.play ?? 0) < t && r.chance(0.5)) { a.cd.play = t + 6000; const tt = this.freeSeat(seatsIn('play', 'tt')) ?? this.freeSeat(seatsIn('play', 'play')); if (tt) { const over = d.level <= 5 && r.chance(0.25 * p.params.shortcut); a.why = 'Wanted some fun'; this.goDo(a, tt, 'tt', tt.includes('tt') ? 'Table tennis' : 'Foosball', 'play', over ? r.int(2000, 2600) : r.int(600, 1000), over ? 'overstay' : undefined); return; } }
    if (this.ownVisits(a, d)) return;
    // default: work
    const b = this.co.bench[a.id]; if (b) { const s = this.freeSeat(seatsIn('learning').filter(x => x.kind === 'desk')) ?? (this.s.res['learning.l1'] === a.id ? 'learning.l1' : null); if (s && a.room !== 'learning') { a.why = `On the bench, learning ${b.skill}`; this.goDo(a, s, 'learn', `Studying ${b.topic}`, 'deskIdle', 2400); return; } if (a.room === 'learning') { a.q.push({ k: 'do', ph: 0, kind: 'learn', lab: `Studying ${b.topic}`, pose: 'deskIdle', n: 1800 }); this.learn(a.id); return; } }
    if (a.seat !== d.desk) { a.why = 'Back to work'; this.reserve(a, d.desk); a.q.push({ k: 'go', ph: 0, seat: d.desk, lab: 'Walking to their desk' }); }
    if (!a.task || this.story(a.task)?.status === 'done') this.pickTask(a);
    const st = a.task ? this.story(a.task) : null; a.why = st ? `Assigned ${st.id} by skill fit` : 'Role responsibilities'; a.q.push({ k: 'do', ph: 0, kind: 'work', lab: this.workLabel(a, d, st ?? undefined), pose: 'deskIdle', n: Math.round(p.params.focusMin * 60 * (0.35 + r.f() * 0.4)) });
  }
  private workLabel(a: Agent, d: PersonDef, s?: C.Story): string { if (s) return s.status === 'review' ? `Reviewing ${s.id}` : d.team === 'QA' ? `Testing ${s.id}: ${s.title}` : `Deep work on ${s.id}: ${s.title}`; const dev = ['Improving test coverage', 'Reviewing a pull request', 'Updating documentation', 'Fixing small bugs', 'Preparing the next story']; if (d.level <= 3 && ['Frontend', 'Backend', 'DevOps', 'AI/ML'].includes(d.team)) return dev[(Math.floor(this.s.t / 2400) + hash32(d.id)) % dev.length];
    const L: Record<string, string[]> = { Board: ['Reading the risk register', 'Writing the vision memo', 'Reviewing quarterly numbers'], Executive: ['Reviewing project margins', 'Writing a decision memo'], Delivery: ['Updating the sprint board', 'Preparing the status report', 'Estimating the backlog'], People: ['Screening applications', 'Preparing onboarding', 'Reviewing attendance'], Marketing: ['Drafting a case study', 'Editing a launch video'], Design: ['Sketching wireframes', 'Refining the design system'], QA: ['Writing a test plan', 'Triaging bugs'], Engineering: ['Writing a design document', 'Reviewing architecture'], DevOps: ['Watching the dashboards', 'Tuning the pipeline'] }; return (L[d.team] ?? ['Reviewing pull requests', 'Refining the team backlog'])[Math.floor(this.s.t / 2400) % (L[d.team] ?? [1, 2]).length]; }
  private thinkNpc(a: Agent, d: PersonDef) {
    const t = this.s.t, r = this.rng; if (t >= a.dep) { a.q.push({ k: 'go', ph: 0, seat: 'yard.gate', lab: 'Leaving' }, { k: 'out', ph: 0 }); return; }
    if (a.id === 'gopal') { const g = r.pick(['yard.garden1', 'yard.garden2', 'yard.garden3']); a.q.push({ k: 'go', ph: 0, seat: g, lab: 'Tending the garden' }, { k: 'do', ph: 0, kind: 'npc', lab: 'Watering plants', pose: 'work', n: r.int(240, 600) }); return; }
    if (a.id === 'joshi' && r.chance(0.5)) { const rm = r.pick(['clounge', 'breakout', 'xlounge', 'lobby']); const s = this.freeSeat(SEATS.filter(x => x.room === rm && x.kind !== 'hidden' && x.tag !== 'npc')); if (s) { this.reserve(a, s); a.q.push({ k: 'go', ph: 0, seat: s, lab: 'Inspecting the campus' }, { k: 'do', ph: 0, kind: 'npc', lab: 'Checking facilities', pose: getSeat(s).kind === 'stand' ? 'think' : 'sitIdle', n: 120 }); return; } }
    if (a.seat !== d.desk) a.q.push({ k: 'go', ph: 0, seat: d.desk, lab: 'Going to their post' }); a.q.push({ k: 'do', ph: 0, kind: 'npc', lab: d.role, pose: getSeat(d.desk).kind === 'stand' ? (a.id === 'anjali' || a.id === 'joseph' ? 'work' : 'idle') : 'deskIdle', n: r.int(300, 900) });
  }
  private thinkCand(a: Agent) {
    const t = this.s.t, x = this.co.candidates.find(q => q.id === a.id)!; const v = this.co.vacancies.find(q => q.id === x.vac)!; const slot = a.cd.slot;
    if (a.cd.itvdone && a.cd.hrdone || t > slot + 5400) { a.q.push({ k: 'go', ph: 0, seat: 'yard.gate', lab: 'Leaving' }, { k: 'out', ph: 0 }); return; }
    if (!a.cd.lounge) { a.cd.lounge = 1; const s = this.freeSeat(SEATS.filter(q => q.room === 'clounge')); if (s) { this.reserve(a, s); a.q.push({ k: 'go', ph: 0, seat: s, lab: 'Waiting in the lounge' }); } this.feel(a.id, 'fear', 0.3 + x.def.persona.traits.N / 220); return; }
    if (t >= slot - 60 && !a.cd.itvdone && !a.cd.itvtry) { a.cd.itvtry = 1; x.status = 'interview'; a.q.push({ k: 'visit', ph: 0, host: this.interviewer(v), room: 'int1', kind: 'interview', expected: true }); return; }
    if (a.cd.itvdone && a.room !== 'clounge' && !a.cd.hrtry) { const s = this.freeSeat(SEATS.filter(q => q.room === 'clounge')); if (s) { this.reserve(a, s); a.q.push({ k: 'go', ph: 0, seat: s, lab: 'Back to the lounge' }); return; } }
    if (a.cd.itvdone && !a.cd.hrtry) { a.cd.hrtry = 1; a.q.push({ k: 'visit', ph: 0, host: 'lakshmi', room: 'int2', kind: 'hrround', expected: true }); return; }
    if (a.cd.itvtry && !a.cd.itvdone && t > slot + 3000) { a.cd.itvdone = a.cd.hrdone = 1; return; } if (a.cd.hrtry && !a.cd.hrdone && t > slot + 4800) a.cd.hrdone = 1;
    a.q.push({ k: 'do', ph: 0, kind: 'wait', lab: 'Waiting for the interview', pose: 'sitIdle', n: 20 });
  }
  private interviewer(v: C.Vacancy): string { const m = this.s.agents[v.manager]; return m?.st === 'in' || m?.st === 'home' ? v.manager : 'farhan'; }
  private interviewDue(a: Agent): { x: C.Candidate; round: 1 | 2 } | null {
    const t = this.s.t; const d = this.def(a.id); if (d.level < 5) return null;
    for (const x of this.co.candidates) {
      const ca = this.s.agents[x.id]; if (!ca || ca.st !== 'in' || !ca.cd.slot) continue; const v = this.co.vacancies.find(q => q.id === x.vac); if (!v) continue;
      if (!ca.cd.itvdone && this.interviewer(v) === a.id && t > ca.cd.slot - 300 && t < ca.cd.slot + 2400) return { x, round: 1 };
      if (a.id === 'lakshmi' && ca.cd.itvdone && !ca.cd.hrdone && t < ca.cd.slot + 4600) return { x, round: 2 };
    }
    return null;
  }
  private interviewDuty(a: Agent): boolean {
    const due = this.interviewDue(a); if (!due) return false; const t = this.s.t, rm = due.round === 1 ? 'int1' : 'int2'; this.reserve(a, rm + '.host1'); a.why = `Interviewing ${due.x.def.name}`; a.cd['met' + due.x.id] = 0;
    a.q.push({ k: 'go', ph: 0, seat: rm + '.host1', lab: `Going to ${getRoom(rm).name}` }, { k: 'host', ph: 0, data: due.x.id, until: t + 2000, lab: `${due.round === 1 ? 'Interviewing' : 'HR round with'} ${due.x.def.name}` }); return true;
  }
  private scoreInterview(cand: string, round: 'tech' | 'hr') { const ca = this.s.agents[cand], x = this.co.candidates.find(q => q.id === cand)!; const v = this.co.vacancies.find(q => q.id === x.vac)!; const host = round === 'tech' ? this.interviewer(v) : 'lakshmi'; if (ca) ca.cd[round === 'tech' ? 'itvdone' : 'hrdone'] = 1; const h = this.s.agents[host]; if (h) h.cd['met' + cand] = this.s.t; this.feed('hr.interview.completed', host, `${round === 'tech' ? 'Technical' : 'HR'} round with ${x.def.name} finished`, { vis: x.synthetic ? 'public' : 'owner', ref: x.id }); }
  private hiringDecision() {
    for (const v of this.co.vacancies.filter(q => q.status === 'open')) { const done = this.co.candidates.filter(x => x.vac === v.id && x.status === 'interview' && x.tech && x.hr); for (const x of done) { const integ = x.flagged ? 1 : 3 + x.def.persona.facets.integrity / 50; const sc = C.scorecard(x.tech!, x.hr!, Math.min(5, integ)); x.score = sc.total; x.notes.push(`Scorecard ${sc.total} of 5 (bar 3.5)`); x.status = sc.pass ? 'offered' : 'rejected'; this.feed('hr.decision', 'lakshmi', `${x.def.name}: ${sc.pass ? 'cleared the hire bar' : 'not selected this time'}`, { why: `Score ${sc.total}; hire bar is 3.5 with no competency at 1`, vis: x.synthetic ? 'public' : 'owner', ref: x.id }); }
      const top = this.co.candidates.filter(x => x.vac === v.id && x.status === 'offered').sort((a, b) => b.score! - a.score! || Number(a.synthetic) - Number(b.synthetic))[0]; if (top) { const desk = this.freeDesk(v.team); try { if (!desk) throw new Error('NO_DESK'); C.hire(this.co, top, v, desk); this.feed('hr.employee.hired', 'lakshmi', `${top.def.name} accepted the offer and joins as ${v.title}`, { ref: top.id }); } catch (e) { this.feed('hr.blocked', 'lakshmi', `Offer blocked: ${(e as Error).message}`); } for (const o of this.co.candidates) if (o.vac === v.id && o.status !== 'hired' && v.status === 'filled') o.status = o.status === 'offered' ? 'declined' : o.status === 'rejected' ? 'rejected' : 'rejected'; } }
  }
  freeDesk(team: string): string | null { const used = new Set(Object.values(this.co.people).map(p => p.desk)); const pref = team === 'QA' ? ['qa.d3'] : team === 'Design' ? ['design.d3'] : team === 'Marketing' ? ['marketing.d2', 'marketing.d3'] : []; const pods = SEATS.filter(s => s.room === 'work' && s.kind === 'desk').map(s => s.id); return [...pref, ...pods].find(s => !used.has(s)) ?? null; }
  private goCoffee(a: Agent) { const opts = seatsIn(a.f === 0 ? 'coffee' : a.f === 1 ? (this.rng.chance(0.6) ? 'pantry' : 'coffee') : 'coffee', 'coffee'); const s = this.freeSeat(opts); if (!s) { a.need.caf += 8; a.q.push({ k: 'do', ph: 0, kind: 'work', lab: 'Finishing a thought', pose: 'deskIdle', n: 120 }); return; } const p = this.def(a.id).persona; a.why = 'Coffee break'; this.goDo(a, s, 'coffee', p.caffeine === 'tea' ? 'Getting tea' : 'Getting coffee', 'idle', 40); const st = this.freeSeat(seatsIn(getSeat(s).room, 'coffeestand')); if (st && p.facets.sociability > 40) { a.q.push({ k: 'go', ph: 0, seat: st, lab: 'Walking with coffee' }, { k: 'do', ph: 0, kind: 'tea', lab: 'Coffee break', pose: 'drink', n: this.rng.int(150, 420) }); } }
  private goLunch(a: Agent) { a.used.lunch = 1; const p = this.def(a.id).persona; const tables = SEATS.filter(s => s.room === 'cafe' && s.kind === 'stool' && !this.s.res[s.id]); if (!tables.length) return; let seat = this.rng.pick(tables).id; if (p.lunch !== 'alone') { let best = -999; for (const s of tables) { const pre = s.id.slice(0, -1); let v = this.rng.f() * 5; for (const [k, who] of Object.entries(this.s.res)) if (k.startsWith(pre) && who !== a.id) v += p.lunch === 'group' ? 12 + this.aff(a.id, who) * 0.6 : this.aff(a.id, who) * 0.7; if (v > best) { best = v; seat = s.id; } } } else { const lonely = tables.filter(s => !Object.keys(this.s.res).some(k => k.startsWith(s.id.slice(0, -1)))); if (lonely.length) seat = this.rng.pick(lonely).id; }
    a.why = p.lunch === 'alone' ? 'Prefers a quiet lunch' : 'Lunch with people they like'; const sv = this.freeSeat(seatsIn('cafe', 'serve')); if (sv) { this.goDo(a, sv, 'serve', 'Choosing lunch', 'idle', 25); } a.q.push({ k: 'go', ph: 0, seat, lab: 'Carrying lunch to a table' }, { k: 'do', ph: 0, kind: 'lunch', lab: 'Having lunch', pose: 'sitIdle', n: this.rng.int(1300, 1900) }); this.s.res[seat] = a.id; }
  /** Meetings people choose themselves: approvals, reviews, one-to-ones, recognition. */
  private ownVisits(a: Agent, d: PersonDef): boolean {
    const t = this.s.t; if (t < H(10) || t > H(16, 40)) return false; const push = (host: string, kind: string, data?: string, o: Partial<Act> = {}) => { const h = this.s.agents[host]; if (!h || h.st !== 'in' || (a.cd['v' + host] ?? 0) > t) return false; a.cd['v' + host] = t + 600; a.q.push({ k: 'visit', ph: 0, host, kind, data, ...o }); return true; };
    if (a.id === 'ananya') { const p = this.co.projects.find(x => x.status === 'review' || x.status === 'board'); if (p && (a.cd.approval ?? 0) < t) { const host = p.status === 'review' ? 'vikram' : C.approverFor(p.budget!.price) === 'board' && p.stage === 'director' ? 'founder' : 'meera'; if (this.s.agents[host]?.room === this.def(host).office && !this.s.agents[host].conv) { a.cd.approval = t + 1200; a.why = `${p.name} needs a decision`; return push(host, 'approval', p.id); } } }
    if (d.level >= 5) { const rv = this.co.projects.flatMap(p => p.stories).find(s => s.status === 'review' && (s.ready ?? 0) <= t && this.reviewer(s) === a.id && s.who && this.s.agents[s.who]?.st === 'in' && this.s.agents[s.who].q[0]?.k === 'do' && this.s.agents[s.who].q[0]?.kind === 'work' && this.s.agents[s.who].sit); if (rv && (a.cd['r' + rv.id] ?? 0) < t) { a.cd['r' + rv.id] = t + 900; a.why = `Review of ${rv.id} is waiting`; return push(rv.who!, 'review', rv.id); }
      const old = this.co.projects.flatMap(p => p.stories).find(s => s.status === 'review' && (s.ready ?? 0) + 2400 <= t && this.reviewer(s) === a.id); if (old && a.seat === d.desk) { const ok = this.reviewOk(old, a.id); this.feed('work.review.submitted', a.id, `${first(d.name)} reviewed PR #${old.pr} in writing`, { ref: old.id }); if (old.who) this.feel(old.who, ok ? 'joy' : 'stress', 0.2); this.finishReview(old.id, ok); a.q.push({ k: 'do', ph: 0, kind: 'work', lab: `Reviewing PR #${old.pr}`, pose: 'deskThink', n: 300 }); return true; } }
    const pv = a.plan[0]; if (pv && t >= pv.t) { if (t > pv.t + 5400) { a.plan.shift(); return false; } const h = this.s.agents[pv.host]; const off = this.officeOf(pv.host); if (h?.st === 'in' && !h.conv && !h.leg && h.sit && (off ? h.room === off : h.seat === this.def(pv.host).desk)) { a.plan.shift(); a.why = pv.kind === 'help' ? `Wanted help from ${first(this.def(pv.host).name)}` : pv.kind === 'complain' ? 'Something has been bothering them' : `Needed a word with ${first(this.def(pv.host).name)}`; return push(pv.host, pv.kind); } }
    if ((a.emo.anger ?? 0) > 0.5 && !a.used.vent && d.level <= 5 && d.persona.facets.assertiveness > 45) { a.used.vent = 1; a.why = 'Upset, and went to HR about it'; return push('lakshmi', 'complain'); }
    if (d.level === 3 && !a.used.one && t > H(14, 45) && t < H(16, 20) && hash32(a.id + this.s.date) % 4 === 0) { a.used.one = 1; a.why = 'One-to-one with HR'; return push('lakshmi', 'one'); }
    if (d.level === 5 && !a.used.one && t > H(15) && hash32('b' + a.id + this.s.date) % 5 === 0) { a.used.one = 1; a.why = 'Catch-up with the CEO'; return push('vikram', 'status'); }
    if (d.level === 3 && !a.used.kud && t > H(15, 30) && this.star() === a.id && hash32('k' + this.s.date) % 2 === 0) { a.used.kud = 1; a.why = 'Called in for recognition'; return push('vikram', 'kudos'); }
    return false;
  }
  /* ------------------------------------------------------------------ work */
  private reviewer(s: C.Story): string { const lead = C.employees(this.co).find(p => p.team === s.team && p.level === 5)?.id; return s.who === lead || !lead ? 'farhan' : lead; }
  private pickTask(a: Agent) { const d = this.def(a.id); a.task = null; if (d.team === 'QA') { const q = this.co.projects.filter(p => p.status === 'delivery').flatMap(p => p.stories).find(s => s.status === 'qa'); if (q) { a.task = q.id; return; } } const mine = this.co.projects.filter(p => p.status === 'delivery').flatMap(p => p.stories).filter(s => s.who === a.id && (s.status === 'progress' || s.status === 'ready')); const s = mine.find(x => x.status === 'progress') ?? mine[0]; if (s) { if (s.status === 'ready') { s.status = 'progress'; this.feed('work.task.started', a.id, `${first(d.name)} started ${s.id} ${s.title}`, { ref: s.id }); } a.task = s.id; } else if (!this.co.bench[a.id]) { const p = C.activeProject(this.co)[0]; if (p) C.allocate(this.co, p); } }
  private productivity(a: Agent): number { const p = this.def(a.id).persona, e = a.emo; const peak = p.facets.chronotype === 'morning' ? this.s.t < H(12) : p.facets.chronotype === 'evening' ? this.s.t > H(15) : true; return clamp(1 + (peak ? 0.08 : -0.04) + 0.1 * ((e.joy ?? 0) + (e.pride ?? 0)) - 0.15 * ((e.anger ?? 0) + (e.stress ?? 0) + (e.sad ?? 0)) - (a.need.energy < 25 ? 0.12 : 0), 0.7, 1.2) * (this.co.pip[a.id] ? 1.05 : 1); }
  private workTick(a: Agent) {
    if (!a.task || !a.sit || this.s.power) return; const s = this.story(a.task); if (!s) { a.task = null; return; } const d = this.def(a.id); const pr = this.productivity(a);
    if (d.team === 'QA' && s.status === 'qa') { s.progress += pr / 1500; if (s.progress >= 2) this.qaDone(a, s); return; }
    if (s.who !== a.id || s.status !== 'progress') { if (s.status !== 'progress') a.task = null; return; }
    const skill = C.fit(d, s); s.progress += (pr * (0.55 + 0.5 * skill)) / (s.pts * 12500); if (s.progress >= 1) this.openPr(a, s);
    else if (this.rng.chance(1 / 4200)) { this.s.stats.commits++; this.co.commits++; this.feed('work.commit', a.id, `${first(d.name)} pushed a commit to ${s.id}`, { ref: s.id, data: s.file }); }
  }
  private openPr(a: Agent, s: C.Story) {
    const d = this.def(a.id); s.progress = 1; s.status = 'review'; s.pr = ++this.co.prNo; s.ready = this.s.t + 300; this.s.stats.commits++; this.co.commits++; a.task = null; this.feed('work.pr.opened', a.id, `${first(d.name)} opened PR #${s.pr}: ${s.title}`, { ref: s.id }); this.feel(a.id, 'pride', 0.15);
    const pressure = clamp(0.2 + a.need.stress / 110 + (this.s.t > H(16) ? 0.2 : 0), 0, 1); if (this.rng.chance(0.4 * d.persona.params.shortcut * pressure)) { s.skipped = true; this.offence(a.id, 'skipped_tests', `PR #${s.pr}`, this.reviewer(s), detectChance(this.def(this.reviewer(s)).persona.facets.diligence)); }
    this.s.reqs.push({ id: 'rq' + this.s.cid++, kind: 'artifact', ref: s.id, by: a.id }); if (this.s.reqs.length > 12) this.s.reqs.shift();
  }
  private reviewOk(s: C.Story, rv: string): boolean { const w = s.who ? this.def(s.who) : null; const q = w ? 0.45 + 0.5 * C.fit(w, s) * w.persona.params.edgeCases - (s.skipped ? 0.4 : 0) + s.bounces * 0.25 : 0.8; return this.rng.f() < q + (this.def(rv).persona.traits.A - 55) * 0.002 + 0.12; }
  private finishReview(id: string, ok: boolean) { const s = this.story(id); if (!s || s.status !== 'review') return; if (ok) { s.status = 'qa'; s.progress = 1; this.feed('ci.run.finished', 'system', `CI passed for PR #${s.pr} (${s.id})`, { ref: s.id, data: 'pass' }); } else { s.status = 'progress'; s.progress = 0.78; s.bounces++; s.skipped = false; this.feed('work.review.submitted', this.reviewer(s), `Changes requested on PR #${s.pr}`, { ref: s.id }); } }
  private qaDone(a: Agent, s: C.Story) { a.task = null; const w = s.who ? this.def(s.who) : null; const bugP = clamp(0.34 - 0.28 * (w?.persona.params.edgeCases ?? 0.7) + (s.skipped ? 0.4 : 0) - s.bounces * 0.1, 0.03, 0.7); if (this.rng.chance(bugP)) { const b: C.Bug = { id: 'BUG-' + ++this.co.bugNo, story: s.id, sev: this.rng.int(2, 4), title: `Edge case fails in ${s.title}`, status: 'open', by: a.id }; const p = this.projectOf(s.id); p?.bugs.push(b); s.status = 'progress'; s.progress = 0.82; s.bounces++; this.feed('work.bug.filed', a.id, `${first(this.def(a.id).name)} filed ${b.id} (S${b.sev}) on ${s.id}`, { ref: s.id }); if (s.who) { this.feel(s.who, 'stress', 0.2); C.bumpRel(this.co, a.id, s.who, -1, -1); } }
    else { s.status = 'done'; s.progress = 1; const p = this.projectOf(s.id); p?.bugs.filter(b => b.story === s.id).forEach(b => (b.status = 'fixed')); if (p) p.spent = round(p.spent + s.pts * 0.12, 2); this.feed('work.story.done', a.id, `${s.id} ${s.title} passed QA and is done`, { ref: s.id }); if (s.who) { this.feel(s.who, 'joy', 0.4); this.feel(s.who, 'pride', 0.3); C.bumpRel(this.co, a.id, s.who, 1, 3); this.remember(s.who, `Delivered ${s.title}`); } } }
  private learn(id: string) { const b = this.co.bench[id]; if (!b) return; const d = this.def(id); const gain = d.persona.params.learnRate * 0.5 * (1 - (d.skills[b.skill] ?? 0) / 100); d.skills[b.skill] = round(clamp((d.skills[b.skill] ?? 0) + gain, 0, 95), 1); if (b.hours > 6 && this.rng.chance(0.4)) { delete this.co.bench[id]; this.feed('work.learning.passed', id, `${first(d.name)} passed the skill check and left the bench`); this.feel(id, 'pride', 0.5); } }
  /** Every five minutes: pipeline, proposals, QA and shortages. */
  private company5() {
    const c = this.co, t = this.s.t; if (t < H(9, 45) || t > H(16, 45)) return;
    for (const p of c.projects) {
      if (p.status === 'requested' && this.s.agents.ananya?.st === 'in') { p.status = 'drafting'; p.draft = t + this.rng.int(1800, 3000); this.feed('project.brief.assigned', 'ananya', `Ananya started the proposal for ${p.name}`, { ref: p.id }); this.s.reqs.push({ id: 'rq' + this.s.cid++, kind: 'proposal', ref: p.id, by: 'ananya' }); }
      else if (p.status === 'drafting' && t >= p.draft) { if (p.version === 0) { p.version = 1; p.budget = C.computeBudget(p); } else C.reviseProposal(p); p.status = 'review'; this.feed('project.proposal.submitted', 'ananya', `${p.name} proposal v${p.version}: ₹v ${p.budget!.price} L, margin ${Math.round(p.budget!.margin * 100)}%`, { ref: p.id }); }
      else if (p.status === 'delivery' && p.stories.length && p.stories.every(s => s.status === 'done')) { p.status = 'uat'; this.feed('project.uat', 'ananya', `${p.name} is complete and ready for the client demo`, { ref: p.id }); }
      else if (p.status === 'delivery') { const un = p.stories.filter(s => !s.who && s.status === 'ready'); if (un.length) C.allocate(c, p); if (t % 1800 === 0) this.shortage(p); }
    }
    const live = c.projects.filter(p => !['closed', 'rejected'].includes(p.status)).length; if (live < 2 && t > H(10)) { const b = C.BRIEFS[c.briefNo++ % C.BRIEFS.length]; const p = C.addProject(c, { ...b, name: c.projects.some(x => x.name === b.name) ? b.name + ' ' + (2 + Math.floor(c.briefNo / C.BRIEFS.length)) : b.name }, 'generator'); this.feed('project.brief.submitted', 'system', `New request from ${p.client}: ${p.name}. ${p.brief}`, { ref: p.id }); }
  }
  private shortage(p: C.Project) { for (const team of Object.keys(C.SKILL_OF_TEAM)) { const need = p.stories.filter(s => s.team === team && s.status !== 'done').reduce((s, x) => s + x.pts, 0), have = C.staff(this.co).filter(e => e.team === team).length * 10; if (need > 0 && need / Math.max(1, have) > 1.2 && C.headcount(this.co) < C.CONFIG.headcountMax && !this.co.vacancies.some(v => v.team === team && v.status === 'open') && this.rng.chance(0.2)) { try { const v = C.openVacancy(this.co, team, this.s.date, `${p.name} needs more ${team} capacity.`); this.feed('hr.vacancy.posted', 'lakshmi', `HR posted: ${v.title}`, { ref: v.id, why: 'Demand is above 120% of supply' }); } catch { /* cap reached */ } } } }
  private decide(pid: string) {
    const p = this.co.projects.find(x => x.id === pid); if (!p?.budget) return; const by = p.status === 'review' ? 'vikram' : C.approverFor(p.budget.price) === 'board' && p.stage === 'director' ? 'founder' : 'meera'; const lvl = by === 'vikram' ? 'ceo' : by === 'meera' ? 'director' : 'board'; const dec = C.decideProposal(p); let oc = dec.outcome; if (lvl !== 'ceo' && oc === 'route') { oc = 'approve'; if (lvl === 'director' && C.approverFor(p.budget.price) === 'board') { p.stage = 'director'; oc = 'route'; } }
    if (oc === 'approve') C.assertAuthority(lvl, p.budget.price); p.decisions.push({ by, date: this.s.date, t: this.s.t, outcome: oc, why: dec.why, checks: dec.checks });
    if (oc === 'approve') { p.status = 'approved'; const t0 = Math.max(this.s.t + 1500, H(14, 15)); if (t0 < H(16)) { const leads = C.employees(this.co).filter(q => q.level === 5 && q.team !== 'Marketing' && q.team !== 'Delivery').map(q => q.id); this.s.meetings.push({ id: 'm' + this.s.cid++, title: `${p.name} kickoff`, kind: 'kickoff', room: 'sprint', t0, t1: t0 + 1300, chair: 'karthik', att: ['ananya', 'farhan', ...leads].filter(x => this.s.agents[x]?.st === 'in'), st: 'sched', lines: [], i: 0, tn: 0, said: [], data: p.id }); } }
    else if (oc === 'revise') { p.status = 'drafting'; p.draft = this.s.t + 2000; } else if (oc === 'route') p.status = 'board'; else p.status = 'rejected';
    this.feed('project.decision.recorded', by, `${this.def(by).name}: ${oc} on ${p.name} v${p.version}`, { ref: p.id, why: dec.why });
  }
  /* ------------------------------------------------------------------ conduct */
  offence(id: string, off: OffenceId, where: string, witness: string, chance: number) {
    const o = OFFENCES[off], d = this.def(id); if (d.kind !== 'emp' || d.level >= 9 || this.co.cases.some(c => c.offender === id && c.offence === off && c.date === this.s.date)) return; if (!this.rng.chance(clamp(chance, 0, 1))) return; const w = this.def(witness); if (witness === id || (w.level < d.level && !this.rng.chance(reportChance(w.persona, this.aff(witness, id), o.sev))) || (w.level === d.level && !this.rng.chance(reportChance(w.persona, this.aff(witness, id), o.sev)))) return;
    // seniors let a small first slip go with a word
    if (o.sev === 1 && C.history90(this.co, id, this.s.date).length === 0 && this.rng.chance(0.4)) { this.feed('people.note', witness, `${first(w.name)} noticed: ${first(d.name)}, ${o.label.toLowerCase()}. First time, so a friendly reminder.`); this.feel(id, 'shame', 0.12); this.co.records[id] = [...(this.co.records[id] ?? []), { date: this.s.date, offence: off, sanction: 'none', by: witness }]; return; }
    const auth = this.co.people[authorityFor(o.sev, d.level, d.lead ?? '', id)] ? authorityFor(o.sev, d.level, d.lead ?? '', id) : 'lakshmi'; const c: Case = { id: 'cs' + this.s.cid++ + this.s.date.replace(/-/g, ''), offender: id, offence: off, date: this.s.date, t: this.s.t, room: where, witness, notes: '', authority: auth, status: 'open' }; this.co.cases.push(c); if (this.co.cases.length > 80) this.co.cases.splice(0, this.co.cases.length - 80); this.s.stats.cases++;
    this.feed('people.case.opened', witness, `${first(w.name)} reported ${first(d.name)}: ${o.label.toLowerCase()} (${where})`, { ref: c.id, why: `Severity ${o.sev}; decided by ${this.def(auth).name}`, vis: d.owner ? 'owner' : 'public' }); this.feel(id, 'fear', 0.1);
  }
  private scheduleHearings() {
    const t = this.s.t; if (t < H(10) || t > H(16, 25)) return; for (const c of this.co.cases) { if (c.status !== 'open') { if (c.status === 'scheduled' && t > c.at! + 2400) { c.status = 'open'; c.at = undefined; } continue; } const o = this.s.agents[c.offender], a = this.s.agents[c.authority]; if (!o || !a || o.st !== 'in' || a.st !== 'in') continue; if (this.co.cases.some(x => x.status === 'scheduled' || x.status === 'hearing')) return; if (t < c.t + 600 && c.date === this.s.date) continue;
      const clash = this.s.meetings.some(m => m.st !== 'done' && m.t0 < t + 1900 && m.t1 > t + 200 && [m.chair, ...m.att].some(x => x === c.offender || x === c.authority)); if (clash || a.conv || a.q.some(q => q.k === 'meet' || q.k === 'host')) continue; c.status = 'scheduled'; c.at = t + 300; c.place = this.def(c.authority).office ?? 'hudA'; this.feed('people.case.scheduled', c.authority, `${first(this.def(c.authority).name)} called ${first(this.def(c.offender).name)} to ${getRoom(c.place).name}`, { ref: c.id, vis: this.def(c.offender).owner ? 'owner' : 'public' }); this.feel(c.offender, 'fear', 0.25); return; }
  }
  private goHearing(a: Agent, c: Case) { const place = c.place ?? 'hr'; if (c.authority === a.id) { const seat = place === 'hudA' ? 'hudA.c1' : this.def(a.id).desk; this.reserve(a, seat); a.why = 'A conduct conversation'; a.q.push({ k: 'go', ph: 0, seat, lab: `Going to ${getRoom(place).name}` }, { k: 'host', ph: 0, id: c.id, data: c.offender, until: this.s.t + 1500, lab: 'Waiting for a conversation' }); } else { a.why = `Called by ${first(this.def(c.authority).name)}`; a.q.push({ k: 'visit', ph: 0, id: c.id, host: c.authority, room: place, kind: 'hearing', data: c.id, expected: true }); } }
  private closeCase(id: string) {
    const c = this.co.cases.find(x => x.id === id); if (!c || c.status === 'closed') return; const s: Sanction = c.sanction ?? 'coach'; c.status = 'closed'; const d = this.def(c.offender); if (s !== 'none') (this.co.records[c.offender] ??= []).push({ date: this.s.date, offence: c.offence, sanction: s, by: c.authority });
    this.feed('people.case.closed', c.authority, `${first(this.def(c.authority).name)} decided: ${SANCTION_LABEL[s].toLowerCase()} for ${first(d.name)}`, { ref: c.id, why: c.rationale, vis: d.owner ? 'owner' : 'public' }); this.remember(c.offender, `${SANCTION_LABEL[s]} from ${this.def(c.authority).name} for ${OFFENCES[c.offence].label.toLowerCase()}`);
    this.feel(c.offender, s === 'coach' ? 'calm' : 'sad', s === 'coach' ? 0.15 : 0.35); if (c.response !== 'apologise') this.feel(c.offender, 'anger', 0.2); C.bumpRel(this.co, c.offender, c.authority, s === 'coach' ? 1 : -4);
    if (s === 'pip') this.co.pip[c.offender] = this.s.date; if (s === 'suspend') { this.co.suspended[c.offender] = nextWorkday(this.s.date); const a = this.s.agents[c.offender]; if (a) a.dep = this.s.t; } if (s === 'exit') { const a = this.s.agents[c.offender]; if (a) a.dep = this.s.t; a.cd.exit = 1; this.s.pending.push({ id: 'ap' + this.s.cid++, type: 'exit', text: `${d.name} will leave the company. Override before the end of the day to keep them.`, by: c.authority, t: this.s.t, ref: c.offender }); }
  }
  /** Runs when the day rolls over: exits take effect unless the owner overrode them. */
  applyExits() { for (const p of this.s.pending.filter(x => x.type === 'exit')) { C.exitPerson(this.co, p.ref!, this.s.date, 'Conduct'); this.feed('hr.employee.exited', 'lakshmi', 'An employee left the company after a documented process'); } }

  /* ------------------------------------------------------------------ commands from people and models */
  apply(cmd: Command) {
    const p = cmd.payload as Record<string, any>; const s = this.s; // eslint-disable-line
    switch (cmd.kind) {
      case 'pause': s.paused = !!p.on; this.feed('console.override', 'owner', p.on ? 'The owner paused the world' : 'The owner resumed the world'); break;
      case 'stop': s.stopped = !!p.on; this.feed('console.override', 'owner', p.on ? 'Emergency stop: all agents halted' : 'Emergency stop released'); break;
      case 'agent': { const a = s.agents[p.id]; if (a) { if (p.on && a.st === 'in') a.st = 'paused'; else if (!p.on && a.st === 'paused') a.st = 'in'; this.feed('console.override', 'owner', `The owner ${p.on ? 'paused' : 'resumed'} ${this.def(p.id).name}`); } break; }
      case 'script': { const m = s.meetings.find(x => x.id === p.meeting); if (m && m.st === 'sched' && Array.isArray(p.lines)) { m.lines = p.lines.filter((l: Line) => l.by === m.chair || m.att.includes(l.by)).slice(0, 40).map((l: Line) => ({ by: l.by, text: String(l.text).slice(0, 240) })); m.scripted = m.lines.length > 2; } break; }
      case 'artifact': { const st = this.story(p.ref); if (st) st.artifact = String(p.text).slice(0, 6000); break; }
      case 'proposal': { const q = this.co.projects.find(x => x.id === p.ref); if (q) q.prose = String(p.text).slice(0, 1200); break; }
      case 'guest': { const m = s.meetings.find(x => x.id === p.meeting && x.st === 'live'); if (m) { m.said.push({ t: s.t, by: 'guest', text: `${p.name}: ${p.text}` }); m.lines.splice(m.i, 0, { by: m.chair, text: this.line('guestAns', m.chair, null, { ans: String(p.answer).slice(0, 220) }) }); m.tn = Math.max(m.tn, s.t + 3); this.feed('meeting.guest', 'guest', `${p.name} asked a question in ${m.title}`, { room: m.room, ref: m.id }); } break; }
      case 'brief': { const b: C.Brief = { name: String(p.name).slice(0, 40), client: String(p.client).slice(0, 40), text: String(p.text).slice(0, 400), size: clamp(Number(p.size) || 1, 0.4, 2.4), teams: ['Frontend', 'Backend', 'QA', 'Design'], modules: [] }; const q = C.addProject(this.co, b, p.source === 'owner' ? 'owner' : 'client'); this.feed('project.brief.submitted', 'system', `New request from ${q.client}: ${q.name}`, { ref: q.id }); break; }
      case 'candidate': { const v = this.co.vacancies.find(x => x.id === p.vac && x.status === 'open'); if (v && !this.co.candidates.some(x => x.id === p.def.id && ['applied', 'shortlisted', 'interview'].includes(x.status))) { this.co.candidates = this.co.candidates.filter(x => x.id !== p.def.id); this.co.candidates.push({ id: p.def.id, def: p.def as PersonDef, vac: v.id, status: 'applied', synthetic: false, notes: [], userId: p.userId }); this.feed('hr.application.received', 'lakshmi', `A persona agent applied for ${v.title}`, { ref: v.id }); } break; }
      case 'forget': { const id = String(p.id); this.co.candidates = this.co.candidates.filter(x => x.id !== id); if (this.co.people[id]?.owner) { C.exitPerson(this.co, id, s.date, 'Owner request'); const e = this.co.exited[this.co.exited.length - 1]; e.name = 'Former employee'; } delete s.agents[id]; s.order = s.order.filter(x => x !== id); for (const c of Object.values(s.convs)) if (c.mem.includes(id)) c.lines = []; for (const k of Object.keys(s.res)) if (s.res[k] === id) delete s.res[k]; delete this.co.memory[id]; break; }
      case 'resolve': { const i = s.pending.findIndex(x => x.id === p.id); if (i >= 0) { const it = s.pending[i]; s.pending.splice(i, 1); this.feed('console.approval', 'owner', `The owner ${p.ok ? 'approved' : 'declined'}: ${it.text}`); if (it.type === 'exit' && p.ok === false) { const a = s.agents[it.ref!]; if (a) a.cd.exit = 0; } if (it.type === 'exit' && p.ok) s.pending.push({ ...it, id: it.id + 'x' }); } break; }
      case 'override': { const q = this.co.projects.find(x => x.id === p.ref); if (q) { q.status = p.to === 'approve' ? 'approved' : 'rejected'; q.decisions.push({ by: 'owner', date: s.date, t: s.t, outcome: String(p.to), why: String(p.reason).slice(0, 200), checks: [] }); this.feed('console.override', 'owner', `Founder's decision on ${q.name}: ${p.to}`, { why: String(p.reason) }); } break; }
      case 'inject': if (p.event === 'power') { s.power = s.t + 600; this.feed('world.power', 'joshi', 'Power cut: work pauses for ten minutes'); for (const e of C.employees(this.co)) this.feel(e.id, 'stress', 0.15); } else if (p.event === 'escalation') { this.feed('project.escalated', 'ananya', 'A client escalation came in'); for (const id of ['ananya', 'vikram', 'farhan']) this.feel(id, 'stress', 0.5); } else if (p.event === 'celebrate') { this.feed('world.celebration', 'sneha', 'Celebration on the terrace!'); for (const e of C.employees(this.co)) this.feel(e.id, 'joy', 0.5); } else if (p.event === 'festival') s.fest = String(p.name ?? 'Diwali'); break;
      case 'founder': this.co.founderName = String(p.name).slice(0, 30); if (this.co.people.founder) this.co.people.founder.name = this.co.founderName; break;
    }
  }
  /** Cheap fingerprint to compare browser and server. */
  hash(): number { let h = ''; for (const id of this.s.order) { const a = this.s.agents[id]; h += `${id}${a.st}${a.f}${Math.round(a.x * 10)}${Math.round(a.z * 10)}${a.pose}`; } return hash32(h + this.s.t + this.rng.s); }
}
const t0 = (w: World) => w.s.t;
export const DAY = { start: DAY_START, end: DAY_END };
export { ROOMS };
