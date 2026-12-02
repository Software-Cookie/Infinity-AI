/**
 * Door etiquette. Pure functions so every rule is unit-tested.
 *
 * ENTERING: knock only when the room is private, somebody else is inside, and you are not its owner and not simply
 *           arriving for a meeting that has not started. Then the person inside decides: yes, wait, or no.
 * LEAVING:  never knock. If a host or a live meeting is still in session you ask leave and wait for the answer.
 *           If you are the senior, the owner or the chair you announce it. Otherwise you just go.
 */
import { clamp, type Rng } from './rng';
import type { Persona } from './persona';
export interface Party { id: string; level: number; persona: Persona; anger: number; stress: number; joy: number }
export interface EntryCtx { privacy: string; others: number; isOwner: boolean; meeting: null | { started: boolean; attendee: boolean; chair: boolean }; invited: boolean }
export type EntryNeed = 'free' | 'knock' | 'late';
export function entryNeed(c: EntryCtx): EntryNeed {
  if (c.privacy !== 'knock' || c.others === 0 || c.isOwner) return 'free';
  if (c.meeting) { if (c.meeting.chair) return 'free'; if (c.meeting.attendee) return c.meeting.started ? 'late' : 'free'; }
  return 'knock';
}
/** Some characters, when furious or careless, walk straight in. It is an offence if a host is there to notice. */
export function bargesIn(v: Party, hostLevel: number, r: Rng): boolean {
  const t = v.persona.traits; let p = 0; if (t.C < 45) p += 0.14; if (t.A < 38) p += 0.16; if (v.anger > 0.55) p += 0.2 * v.persona.params.emoGain; if (hostLevel - v.level >= 2) p *= 0.4; if (v.persona.style === 'timid' || v.persona.facets.formality >= 75) p = 0;
  return r.chance(clamp(p, 0, 0.35));
}
export type Reply = 'grant' | 'wait' | 'refuse';
export interface HostCtx { affinity: number; expected: boolean; busy: number; waited: number; urgent: boolean }
export interface Decision { reply: Reply; score: number; why: string }
/** The person inside decides, from their own character, mood, relationship and workload. */
export function hostDecision(h: Party, v: Party, c: HostCtx, r: Rng): Decision {
  if (c.expected) return { reply: 'grant', score: 1, why: 'was expecting them' };
  const t = h.persona.traits; const parts: [number, string][] = [[0.52, 'default courtesy'], [(t.A - 50) * 0.004, t.A >= 50 ? 'is agreeable' : 'guards their time'], [c.affinity * 0.0025, c.affinity >= 0 ? 'likes them' : 'is wary of them'], [(v.level - h.level) * 0.03, v.level > h.level ? 'respects their seniority' : 'outranks them'], [-c.busy * 0.28, 'was deep in work'], [-h.anger * 0.3, 'is upset'], [-h.stress * 0.18, 'is under pressure'], [h.joy * 0.14, 'was in a good mood'], [c.waited * 0.22, 'has kept them waiting'], [c.urgent ? 0.2 : 0, 'it sounded urgent'], [(r.f() - 0.5) * 0.2, 'instinct']];
  const score = parts.reduce((s, p) => s + p[0], 0); const reply: Reply = score >= 0.46 ? 'grant' : score >= 0.31 ? 'wait' : 'refuse';
  const top = parts.slice(1, -1).filter(p => (reply === 'grant' ? p[0] > 0 : p[0] < 0)).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0];
  return { reply, score, why: top && Math.abs(top[0]) > 0.02 ? top[1] : 'default courtesy' };
}
export interface ExitCtx { privacy: string; others: number; topOther: number; level: number; isOwner: boolean; isChair: boolean; meetingLive: boolean; visitLive: boolean; dismissed: boolean }
export type ExitNeed = 'free' | 'announce' | 'ask';
export function exitNeed(c: ExitCtx): ExitNeed {
  if (c.others === 0 || c.dismissed) return 'free';
  if (!c.meetingLive && !c.visitLive) return 'free';
  if (c.isOwner || c.isChair || c.level > c.topOther) return 'announce';
  return 'ask';
}
export interface LeaveCtx { affinity: number; reason: 'done' | 'urgent' | 'personal'; holds: number; needed: boolean }
/** The host or chair answers "may I leave?". Nobody is held more than twice. */
export function leaveDecision(h: Party, v: Party, c: LeaveCtx, r: Rng): { ok: boolean; score: number; why: string } {
  if (c.holds >= 2) return { ok: true, score: 1, why: 'had already asked them to stay twice' };
  const t = h.persona.traits; const parts: [number, string][] = [[0.5, 'courtesy'], [(t.A - 50) * 0.004, t.A >= 50 ? 'is considerate' : 'is strict'], [c.affinity * 0.002, 'their relationship'], [c.reason === 'done' ? 0.18 : c.reason === 'urgent' ? 0.24 : 0.02, c.reason === 'done' ? 'the topic was finished' : c.reason === 'urgent' ? 'it was urgent' : 'it was personal'], [-h.anger * 0.3, 'is upset'], [-h.stress * 0.1, 'is under pressure'], [c.needed ? -0.28 : 0, 'still needed them'], [c.holds * 0.25, 'had already held them'], [(v.level - h.level) * 0.03, 'their seniority'], [(r.f() - 0.5) * 0.22, 'instinct']];
  const score = parts.reduce((s, p) => s + p[0], 0), ok = score >= 0.52; const top = parts.slice(1, -1).filter(p => (ok ? p[0] > 0 : p[0] < 0)).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0];
  return { ok, score, why: top?.[1] ?? 'courtesy' };
}
/** After being told to stay: does this character accept it, or walk out (an offence)? */
export function walksOut(v: Party, r: Rng): boolean {
  const t = v.persona.traits; if (v.persona.style === 'timid' || v.persona.style === 'formal' || t.A >= 60) return false;
  let p = (60 - t.A) * 0.006 + v.anger * 0.35 * v.persona.params.emoGain + (t.C < 45 ? 0.06 : 0); if (v.anger < 0.2) p *= 0.5;
  return r.chance(clamp(p, 0, 0.6));
}
