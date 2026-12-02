import { clamp, round, Rng, hash32 } from './rng';
/** Core traits 0-100: Big Five plus HEXACO honesty (blueprint 5.1). */
export interface Traits { O: number; C: number; E: number; A: number; N: number; H: number }
export interface Facets { punctuality: number; formality: number; sociability: number; humour: number; assertiveness: number; diligence: number; integrity: number; volatility: number; angerThreshold: number; ambition: number; learning: number; focus: number; chronotype: 'morning' | 'neutral' | 'evening' }
export interface Params { arrivalMin: number; arrivalSd: number; chat: number; turnsMax: number; coffeeMin: number; focusMin: number; edgeCases: number; voice: number; emoGain: number; emoHalf: number; shortcut: number; learnRate: number; dress: 'formal' | 'smart' | 'casual'; walk: number }
export type Style = 'formal' | 'warm' | 'casual' | 'timid' | 'blunt' | 'witty';
export type Hon = 'sir' | "ma'am";
export interface Persona { traits: Traits; facets: Facets; params: Params; style: Style; caffeine: 'coffee' | 'tea' | 'none'; lunch: 'group' | 'few' | 'alone'; gym: boolean; bio: string; quirks: string[] }
export interface PersonaInput extends Traits { chrono?: Facets['chronotype']; formality?: number; humour?: number; over?: Partial<Facets>; caffeine?: Persona['caffeine']; lunch?: Persona['lunch']; gym?: boolean; bio?: string; quirks?: string[] }
const i = (v: number) => Math.round(clamp(v, 0, 100));

/** Traits to facets to tunable behaviour parameters (blueprint 5.1 and 5.2). */
export function makePersona(p: PersonaInput): Persona {
  const { O, C, E, A, N, H } = p; const chrono = p.chrono ?? 'neutral';
  const f: Facets = {
    punctuality: i(0.75 * C + 0.25 * (chrono === 'morning' ? 85 : chrono === 'neutral' ? 55 : 30)), formality: i(p.formality ?? 0.6 * C + 0.4 * (100 - O)),
    sociability: i(0.7 * E + 0.3 * A), humour: i(p.humour ?? 0.5 * E + 0.3 * O + 0.2 * A), assertiveness: i(0.6 * E + 0.4 * (100 - A)), diligence: i(0.85 * C + 0.15 * H),
    integrity: i(0.85 * H + 0.15 * C), volatility: i(N), angerThreshold: round(clamp(0.7 - 0.004 * (N - 50) + 0.003 * (A - 50), 0.35, 0.95), 2), ambition: i(0.5 * C + 0.3 * E + 0.2 * (100 - A)),
    learning: i(0.6 * O + 0.4 * C), focus: i(0.7 * C + 0.3 * (100 - E)), chronotype: chrono, ...p.over
  };
  const params: Params = {
    arrivalMin: round(clamp((50 - f.punctuality) * 0.42, -22, 38), 1), arrivalSd: round(3 + f.volatility / 12, 1),
    chat: round(clamp(0.05 + (0.009 * (E - 30) + 0.004 * (A - 30)), 0.04, 0.85), 2), turnsMax: 2 + Math.round(f.sociability / 25), coffeeMin: Math.round(150 - 0.8 * f.sociability),
    focusMin: Math.round(35 + 0.6 * f.focus), edgeCases: round(0.4 + 0.5 * f.diligence / 100, 2), voice: round(0.5 + f.assertiveness / 100, 2), emoGain: round(0.5 + f.volatility / 100, 2), emoHalf: Math.round(20 + 0.8 * N),
    shortcut: round((100 - f.integrity) / 100, 2), learnRate: round(1.2 * (0.5 + f.learning / 100), 2), dress: f.formality >= 70 ? 'formal' : f.formality >= 40 ? 'smart' : 'casual', walk: round(1.02 + 0.0035 * C + 0.0012 * E, 2)
  };
  const style: Style = N >= 62 && E < 48 ? (A < 45 ? 'blunt' : 'timid') : A < 45 && f.assertiveness >= 40 ? 'blunt' : f.humour >= 74 ? 'witty' : f.formality >= 72 ? 'formal' : A >= 70 ? 'warm' : f.formality < 45 ? 'casual' : 'formal';
  return { traits: { O, C, E, A, N, H }, facets: f, params, style, caffeine: p.caffeine ?? 'coffee', lunch: p.lunch ?? (E > 65 ? 'group' : E > 38 ? 'few' : 'alone'), gym: p.gym ?? C > 70, bio: p.bio ?? '', quirks: p.quirks ?? [] };
}

export type Skills = Record<string, number>;
export interface PersonDef { id: string; name: string; hon: Hon; role: string; team: string; level: number; lead?: string; model: string; tint?: string; persona: Persona; skills: Skills; salaryL: number; desk: string; office?: string; kind: 'emp' | 'npc' | 'cand'; owner?: boolean }
const P = makePersona;
const D = (id: string, name: string, hon: Hon, role: string, team: string, level: number, lead: string, model: string, desk: string, salaryL: number, skills: Skills, persona: Persona, office?: string): PersonDef => ({ id, name, hon, role, team, level, lead, model, desk, salaryL, skills, persona, office, kind: 'emp' });

/** Level: 9 founder, 8 director, 7 CEO, 6 tech lead / PM / HR, 5 scrum master and team leads, 3 employees. */
export const CAST: PersonDef[] = [
  D('founder', 'Founder', 'sir', 'Founder & Chairman', 'Board', 9, '', 'Business_Male_02', 'founder.desk', 0, { strategy: 95 }, P({ O: 92, C: 78, E: 70, A: 62, N: 30, H: 82, formality: 78, humour: 58, bio: 'Visionary. Sets the company constitution and the yearly goals. Asks "why" before "how".', quirks: ['walks while thinking', 'writes goals on the vision wall'] }), 'founder'),
  D('meera', 'Meera Raghunathan', "ma'am", 'Board Director', 'Board', 8, 'founder', 'Business_Female_03', 'director.desk', 60, { governance: 93 }, P({ O: 55, C: 92, E: 42, A: 55, N: 22, H: 94, chrono: 'morning', formality: 94, bio: 'Measured and governance-first. Reads every clause.', quirks: ['never raises her voice'] }), 'director'),
  D('vikram', 'Vikram Rao', 'sir', 'Chief Executive Officer', 'Executive', 7, 'meera', 'Business_Male_05', 'ceo.desk', 55, { leadership: 92, finance: 80 }, P({ O: 62, C: 90, E: 66, A: 47, N: 28, H: 80, chrono: 'morning', formality: 92, humour: 40, bio: 'Decisive, formal and data-driven. Says no quickly and explains it clearly.', quirks: ['taps the table when numbers are wrong'] }), 'ceo'),
  D('ananya', 'Ananya Iyer', "ma'am", 'Project Manager', 'Delivery', 6, 'vikram', 'Business_Female_01', 'pmo.d1', 32, { planning: 90, writing: 84 }, P({ O: 60, C: 88, E: 60, A: 72, N: 32, H: 84, formality: 74, humour: 50, bio: 'Organised and calm under pressure.', quirks: ['colour-codes everything'] }), 'pmo'),
  D('farhan', 'Farhan Siddiqui', 'sir', 'Tech Lead', 'Engineering', 6, 'vikram', 'Business_Male_04', 'pod4.1', 40, { java: 90, react: 74, architecture: 93, security: 82 }, P({ O: 84, C: 86, E: 38, A: 50, N: 30, H: 90, formality: 62, bio: 'Deep thinker with high standards. Dislikes hand-waving.', quirks: ['draws boxes on every whiteboard'] })),
  D('lakshmi', 'Lakshmi Prasanna', "ma'am", 'HR Manager', 'People', 6, 'vikram', 'Business_Female_02', 'hr.desk', 26, { hr: 92 }, P({ O: 64, C: 80, E: 66, A: 82, N: 30, H: 90, formality: 68, humour: 55, bio: 'Warm, perceptive and firm. Listens first, then decides.', quirks: ['remembers every birthday'] }), 'hr'),
  D('karthik', 'Karthik Reddy', 'sir', 'Scrum Master', 'Delivery', 5, 'ananya', 'Male_Adult_08', 'pod4.2', 24, { agile: 88 }, P({ O: 68, C: 74, E: 82, A: 80, N: 28, H: 80, formality: 52, humour: 70, bio: 'Upbeat facilitator who keeps meetings short and fair.', quirks: ['timeboxes lunch'] })),
  D('neha', 'Neha Joshi', "ma'am", 'Frontend Lead', 'Frontend', 5, 'farhan', 'Female_Adult_05', 'pod1.1', 28, { react: 92, typescript: 90, testing: 76 }, P({ O: 78, C: 76, E: 62, A: 70, N: 40, H: 78, formality: 48, humour: 62, bio: 'Cares about speed, polish and kind code review.', quirks: ['counts milliseconds'] })),
  D('harish', 'Harish Babu', 'sir', 'Backend Lead', 'Backend', 5, 'farhan', 'Business_Male_07', 'pod2.1', 29, { java: 92, sql: 90, rest: 91 }, P({ O: 52, C: 88, E: 34, A: 40, N: 38, H: 86, formality: 66, bio: 'Precise, a little stern, always right about indexes.', quirks: ['sighs at N+1 queries'] })),
  D('imran', 'Imran Shaikh', 'sir', 'DevOps Lead', 'DevOps', 5, 'farhan', 'Male_Adult_07', 'pod3.1', 28, { docker: 92, cicd: 93, linux: 90 }, P({ O: 66, C: 82, E: 44, A: 58, N: 26, H: 82, formality: 44, bio: 'Calm in an outage. Automates anything done twice.', quirks: ['keeps a wall of dashboards'] })),
  D('aditi', 'Aditi Menon', "ma'am", 'AI/ML Lead', 'AI/ML', 5, 'farhan', 'Female_Adult_14', 'pod3.2', 32, { python: 93, rag: 90, ml: 92 }, P({ O: 92, C: 74, E: 54, A: 66, N: 42, H: 84, formality: 50, bio: 'Curious researcher who insists on evaluation sets.', quirks: ['reads papers at lunch'] })),
  D('divya', 'Divya Naidu', "ma'am", 'QA Lead', 'QA', 5, 'farhan', 'Business_Female_04', 'qa.d1', 26, { testing: 95, playwright: 90, api: 88 }, P({ O: 50, C: 94, E: 46, A: 42, N: 36, H: 92, chrono: 'morning', formality: 70, bio: 'Sceptical and meticulous. Finds the edge case you hoped nobody would.', quirks: ['keeps a bug hall of fame'] })),
  D('zoya', 'Zoya Khan', "ma'am", 'UI/UX Design Lead', 'Design', 5, 'ananya', 'Female_Adult_11', 'design.d1', 27, { design: 94, research: 86 }, P({ O: 94, C: 66, E: 76, A: 60, N: 46, H: 76, formality: 36, humour: 80, bio: 'Creative, opinionated and playful.', quirks: ['rearranges the plants'] })),
  D('sneha', 'Sneha Kulkarni', "ma'am", 'Marketing Lead', 'Marketing', 5, 'vikram', 'Female_Adult_15', 'marketing.d1', 24, { copy: 90, brand: 88 }, P({ O: 82, C: 70, E: 88, A: 72, N: 38, H: 70, formality: 58, humour: 70, bio: 'Storyteller who turns releases into launches.', quirks: ['films everything'] })),
  D('arjun', 'Arjun Mehta', 'sir', 'Backend Developer', 'Backend', 3, 'harish', 'Business_Male_06', 'pod2.2', 14, { java: 84, sql: 76, rest: 80, testing: 78 }, P({ O: 54, C: 94, E: 32, A: 62, N: 24, H: 92, chrono: 'morning', formality: 90, lunch: 'few', bio: 'The Professional. Punctual, formal and focused.', quirks: ['tests first'] })),
  D('priya', 'Priya Sharma', "ma'am", 'Backend Developer', 'Backend', 3, 'harish', 'Female_Adult_02', 'pod2.3', 13, { java: 80, sql: 80, rest: 78, testing: 70 }, P({ O: 70, C: 80, E: 56, A: 76, N: 48, H: 84, formality: 60, caffeine: 'tea', bio: 'Steady, thoughtful and quick to help.', quirks: ['tea at 3:30 sharp'] })),
  D('manoj', 'Manoj Kumar', 'sir', 'Backend Developer', 'Backend', 3, 'harish', 'Male_Adult_13', 'pod2.4', 9, { java: 48, sql: 52, rest: 46, testing: 50 }, P({ O: 58, C: 52, E: 34, A: 70, N: 74, H: 72, chrono: 'evening', formality: 46, bio: 'Anxious but hardworking; still learning Spring Security.', quirks: ['apologises to the printer'] })),
  D('rohit', 'Rohit Varma', 'sir', 'Frontend Developer', 'Frontend', 3, 'neha', 'Male_Adult_17', 'pod1.2', 12, { react: 74, typescript: 68, css: 82, testing: 51 }, P({ O: 74, C: 36, E: 92, A: 76, N: 48, H: 34, chrono: 'evening', formality: 16, humour: 95, bio: 'The Entertainer. Warm, funny and allergic to edge-case tests.', quirks: ['table-tennis champion'] })),
  D('kiran', 'Kiran Desai', 'sir', 'Frontend Developer', 'Frontend', 3, 'neha', 'Male_Adult_06', 'pod1.3', 11, { react: 72, typescript: 74, css: 70, testing: 64 }, P({ O: 60, C: 64, E: 46, A: 30, N: 64, H: 60, formality: 34, bio: 'Talented and competitive; takes criticism hard and can be sharp.', quirks: ['headphones on'] })),
  D('dev', 'Dev Nair', 'sir', 'DevOps Engineer', 'DevOps', 3, 'imran', 'Male_Adult_12', 'pod3.3', 13, { docker: 78, cicd: 76, linux: 80 }, P({ O: 64, C: 66, E: 60, A: 66, N: 34, H: 66, formality: 22, gym: true, bio: 'Relaxed problem solver who lives in the terminal.', quirks: ['gym at lunch'] })),
  D('ishaan', 'Ishaan Bose', 'sir', 'AI Engineer', 'AI/ML', 3, 'aditi', 'Male_Adult_02', 'pod3.4', 15, { python: 82, rag: 76, ml: 74 }, P({ O: 90, C: 56, E: 40, A: 58, N: 56, H: 78, chrono: 'evening', formality: 40, bio: 'Curious and absent-minded; brilliant after 3 pm.', quirks: ['forgets lunch'] })),
  D('fatima', 'Fatima Begum', "ma'am", 'QA Engineer', 'QA', 3, 'divya', 'Female_Adult_06', 'qa.d2', 11, { testing: 84, playwright: 78, api: 74 }, P({ O: 56, C: 86, E: 36, A: 78, N: 46, H: 94, formality: 72, caffeine: 'tea', bio: 'Quietly thorough. Will not sign off what she has not tested.', quirks: ['perfect bug reports'] })),
  D('tara', 'Tara Pillai', "ma'am", 'Product Designer', 'Design', 3, 'zoya', 'Female_Adult_17', 'design.d2', 12, { design: 82, research: 70 }, P({ O: 88, C: 62, E: 64, A: 82, N: 52, H: 80, formality: 30, bio: 'Empathetic designer who sketches through meetings.', quirks: ['sticky notes everywhere'] }))
];
const NP = (id: string, name: string, hon: Hon, role: string, model: string, desk: string, pi: PersonaInput): PersonDef => ({ id, name, hon, role, team: 'Campus', level: 1, model, desk, salaryL: 4, skills: {}, persona: makePersona(pi), kind: 'npc' });
/** Scripted support staff: never counted in headcount, never use an LLM. */
export const NPCS: PersonDef[] = [
  NP('kavya', 'Kavya', "ma'am", 'Receptionist', 'Female_Adult_08', 'lobby.reception', { O: 60, C: 88, E: 80, A: 88, N: 22, H: 86, chrono: 'morning', formality: 80 }),
  NP('ramesh', 'Ramesh', 'sir', 'Security Guard', 'Security_Male_01', 'yard.guard', { O: 40, C: 90, E: 50, A: 60, N: 20, H: 92, chrono: 'morning', formality: 85 }),
  NP('joseph', 'Joseph', 'sir', 'Barista', 'Male_Adult_10', 'coffee.barista', { O: 66, C: 78, E: 86, A: 82, N: 20, H: 80, chrono: 'morning', formality: 40 }),
  NP('anjali', 'Anjali', "ma'am", 'Canteen Chef', 'Chef_Female_01', 'cafe.server', { O: 55, C: 84, E: 62, A: 80, N: 25, H: 84, chrono: 'morning', formality: 60 }),
  NP('gopal', 'Gopal', 'sir', 'Gardener & Housekeeping', 'Gardener_Male_01', 'yard.garden1', { O: 45, C: 82, E: 40, A: 80, N: 24, H: 90, chrono: 'morning', formality: 40 }),
  NP('sameer', 'Sameer', 'sir', 'IT Helpdesk', 'Male_Adult_11', 'it.desk', { O: 60, C: 70, E: 52, A: 66, N: 30, H: 78, chrono: 'morning', formality: 40 }),
  NP('joshi', 'Mr Joshi', 'sir', 'Facility Manager', 'Male_Adult_03', 'hk.desk', { O: 45, C: 86, E: 50, A: 60, N: 30, H: 84, chrono: 'morning', formality: 70 }),
  NP('pallavi', 'Pallavi', "ma'am", 'Fitness Trainer', 'Female_Adult_01', 'gym.trainer', { O: 60, C: 80, E: 88, A: 74, N: 20, H: 80, chrono: 'morning', formality: 25 })
];
const FIRST: [string, Hon][] = [['Aarav', 'sir'], ['Nikhil', 'sir'], ['Sanjana', "ma'am"], ['Meghana', "ma'am"], ['Yusuf', 'sir'], ['Leela', "ma'am"], ['Bharat', 'sir'], ['Ritika', "ma'am"], ['Naveen', 'sir'], ['Swathi', "ma'am"], ['Omkar', 'sir'], ['Jaya', "ma'am"], ['Tejas', 'sir'], ['Hema', "ma'am"], ['Varun', 'sir'], ['Nandini', "ma'am"]];
const LASTI = 'BCDGHJKLMNPRSTV';
const CM = ['Male_Adult_04', 'Male_Adult_09', 'Male_Adult_14'], CF = ['Female_Adult_09'];
export const SKILL_SETS: Record<string, string[]> = { QA: ['testing', 'playwright', 'api'], Frontend: ['react', 'typescript', 'css'], Backend: ['java', 'sql', 'rest'], DevOps: ['docker', 'cicd', 'linux'], 'AI/ML': ['python', 'rag', 'ml'], Design: ['design', 'research'], Marketing: ['copy', 'brand'] };
/** Synthetic candidates (blueprint 11.7): correlated traits, plausible skills, always labelled synthetic. */
export function syntheticCandidate(seed: string, team: string): PersonDef {
  const r = new Rng(hash32('cand' + seed)); const [first, hon] = r.pick(FIRST); const t = () => Math.round(clamp(r.norm(58, 16), 15, 96)); const C = t();
  const skills: Skills = {}; const base = clamp(r.norm(68, 13), 35, 92); for (const s of SKILL_SETS[team] ?? ['testing']) skills[s] = Math.round(clamp(base + r.int(-9, 9), 25, 96)); skills.testing = skills.testing ?? Math.round(clamp(base - 8, 25, 90));
  const traits = { O: t(), C, E: t(), A: t(), N: t(), H: Math.round(clamp(0.4 * C + r.norm(38, 14), 12, 96)) };
  return { id: 'c' + hash32('cid' + seed).toString(36), name: `${first} ${LASTI[r.int(0, LASTI.length - 1)]}.`, hon, role: team + ' candidate', team, level: 2, model: hon === 'sir' ? r.pick(CM) : r.pick(CF), persona: makePersona({ ...traits, bio: 'Synthetic candidate from the talent pool.' }), skills, salaryL: r.int(7, 12), desk: '', kind: 'cand' };
}
