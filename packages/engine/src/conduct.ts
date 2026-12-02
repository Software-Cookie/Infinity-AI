/** Conduct: what counts as wrong, who may act on it, and what the rules allow them to decide. */
import { clamp, type Rng } from './rng';
import type { Persona } from './persona';
export type OffenceId = 'late' | 'late_meeting' | 'no_knock' | 'walkout' | 'harsh' | 'long_break' | 'skipped_tests' | 'false_hours' | 'credit' | 'cheat' | 'leak';
export interface Offence { id: OffenceId; label: string; sev: 1 | 2 | 3 | 4 | 5; what: string; fix: string }
export const OFFENCES: Record<OffenceId, Offence> = {
  late: { id: 'late', label: 'Late arrival', sev: 1, what: 'arriving after 9:30', fix: 'arrive on time or message your lead' },
  late_meeting: { id: 'late_meeting', label: 'Late to a meeting', sev: 1, what: 'joining the meeting late', fix: 'be there before it starts' },
  no_knock: { id: 'no_knock', label: 'Entered without permission', sev: 2, what: 'walking in without knocking', fix: 'knock and wait for an answer' },
  walkout: { id: 'walkout', label: 'Left without permission', sev: 2, what: 'walking out of the room without leave', fix: 'ask, and wait for the answer' },
  harsh: { id: 'harsh', label: 'Disrespectful words', sev: 3, what: 'disrespectful words to a colleague', fix: 'criticise the work, never the person' },
  long_break: { id: 'long_break', label: 'Very long break', sev: 1, what: 'an unusually long break', fix: 'keep breaks to twenty minutes' },
  skipped_tests: { id: 'skipped_tests', label: 'Skipped required tests', sev: 2, what: 'opening a pull request without the required tests', fix: 'follow the definition of done' },
  false_hours: { id: 'false_hours', label: 'False timesheet', sev: 4, what: 'hours that do not match the record', fix: 'log only the hours you worked' },
  credit: { id: 'credit', label: 'Took credit for others', sev: 3, what: 'presenting a colleague\'s work as your own', fix: 'name the people who did the work' },
  cheat: { id: 'cheat', label: 'Interview shortcut', sev: 4, what: 'using a second screen in the interview', fix: 'answer honestly' },
  leak: { id: 'leak', label: 'Shared confidential data', sev: 5, what: 'sharing confidential client data', fix: 'protect client data' }
};
export type Sanction = 'none' | 'coach' | 'verbal' | 'written' | 'pip' | 'suspend' | 'exit';
export const LADDER: Sanction[] = ['none', 'coach', 'verbal', 'written', 'pip', 'suspend', 'exit'];
export const SANCTION_LABEL: Record<Sanction, string> = { none: 'No action', coach: 'Coaching', verbal: 'Verbal warning', written: 'Written warning', pip: 'Improvement plan', suspend: 'One-day suspension', exit: 'Exit' };
export interface ConductRecord { date: string; offence: OffenceId; sanction: Sanction; by: string }
export interface Case { id: string; offender: string; offence: OffenceId; date: string; t: number; room: string; witness: string; notes: string; authority: string; status: 'open' | 'scheduled' | 'hearing' | 'closed'; at?: number; sanction?: Sanction; response?: 'apologise' | 'justify' | 'deny'; rationale?: string; place?: string }
/** Who decides: team lead for minor matters, HR for serious ones, CEO for the gravest. Nobody judges themselves or their seniors. */
export function authorityFor(sev: number, offenderLevel: number, lead: string, offender: string): string {
  if (offenderLevel >= 8) return 'founder'; if (offenderLevel >= 7) return 'meera'; if (offenderLevel >= 6) return 'vikram';
  if (offenderLevel >= 5) return sev >= 4 ? 'vikram' : lead === offender || !lead ? 'lakshmi' : lead;
  return sev >= 4 ? 'vikram' : sev >= 3 ? 'lakshmi' : lead || 'lakshmi';
}
/** Chance that an authority in the room notices (blueprint 7.5). */
export const detectChance = (diligence: number) => 0.5 + 0.4 * (diligence / 100);
/** Chance that a peer who saw it reports it: honest people do, close friends hesitate. */
export const reportChance = (w: Persona, affinity: number, sev: number) => clamp(0.1 + 0.005 * w.facets.integrity + 0.1 * sev - 0.004 * Math.max(0, affinity) - (w.style === 'timid' ? 0.15 : 0), 0.02, 0.95);
/** The band of sanctions code allows, from severity and the last 90 days. Termination needs documented history or severity 5. */
export function band(sev: number, history: ConductRecord[]): [Sanction, Sanction] {
  const points = history.reduce((s, h) => s + OFFENCES[h.offence].sev, 0), worst = history.reduce((m, h) => Math.max(m, LADDER.indexOf(h.sanction)), 0);
  let lo = sev <= 1 ? 1 : sev === 2 ? 1 : sev === 3 ? 2 : sev === 4 ? 3 : 5, hi = sev <= 1 ? 2 : sev === 2 ? 3 : sev === 3 ? 3 : sev === 4 ? 5 : 6;
  if (points >= 4) { lo++; hi++; } if (points >= 8) { lo++; hi++; }
  const mayExit = sev >= 5 || (worst >= LADDER.indexOf('written') && points + sev >= 10); if (!mayExit) hi = Math.min(hi, 5); if (sev <= 2) { hi = Math.min(hi, mayExit ? 6 : 4); }
  lo = Math.min(lo, hi); return [LADDER[clamp(lo, 1, 6)], LADDER[clamp(hi, 1, 6)]];
}
export function respond(p: Persona, guilty: boolean, shame: number, r: Rng): 'apologise' | 'justify' | 'deny' {
  if (!guilty) return 'deny'; const own = p.facets.integrity * 0.006 + p.traits.A * 0.003 + shame * 0.3, deny = Math.max(0, (55 - p.facets.integrity) * 0.009); const x = r.f() * (own + deny + 0.3);
  return x < own ? 'apologise' : x < own + 0.3 ? 'justify' : 'deny';
}
/** The authority's character may move the result inside the band, never outside it. */
export function verdict(auth: Persona, b: [Sanction, Sanction], response: 'apologise' | 'justify' | 'deny', anger: number, affinity: number): { sanction: Sanction; why: string } {
  const lo = LADDER.indexOf(b[0]), hi = LADDER.indexOf(b[1]); let x = 0.5; x += (50 - auth.traits.A) * 0.006 + anger * 0.2 - affinity * 0.001; x += response === 'apologise' ? -0.35 : response === 'deny' ? 0.3 : 0.05; x = clamp(x, 0, 1);
  const k = lo + Math.round((hi - lo) * x); const why = response === 'apologise' ? 'owned the mistake and apologised' : response === 'deny' ? 'denied it against the evidence' : 'explained but did not take full responsibility';
  return { sanction: LADDER[k], why };
}
