import { describe, expect, test } from 'vitest';
import { CAST, Rng, entryNeed, exitNeed, hostDecision, leaveDecision, walksOut, bargesIn, makePersona, type ExitCtx, type Party } from '../src/index';
const P = (id: string, over: Partial<Party> = {}): Party => { const d = CAST.find(c => c.id === id)!; return { id, level: d.level, persona: d.persona, anger: 0, stress: 0, joy: 0, ...over }; };
const entry = { privacy: 'knock', others: 1, isOwner: false, meeting: null, invited: false };
const exit: ExitCtx = { privacy: 'knock', others: 1, topOther: 7, level: 3, isOwner: false, isChair: false, meetingLive: false, visitLive: true, dismissed: false };
describe('entering', () => {
  test('knocks on an occupied private room', () => expect(entryNeed(entry)).toBe('knock'));
  test('does not knock on an empty room', () => expect(entryNeed({ ...entry, others: 0 })).toBe('free'));
  test('does not knock on an open room', () => expect(entryNeed({ ...entry, privacy: 'open' })).toBe('free'));
  test('never knocks on your own office', () => expect(entryNeed({ ...entry, isOwner: true })).toBe('free'));
  test('walks in freely while a meeting is gathering, asks when late', () => { expect(entryNeed({ ...entry, meeting: { started: false, attendee: true, chair: false } })).toBe('free'); expect(entryNeed({ ...entry, meeting: { started: true, attendee: true, chair: false } })).toBe('late'); expect(entryNeed({ ...entry, meeting: { started: true, attendee: false, chair: false } })).toBe('knock'); });
  test('the host decides by character, mood and relationship', () => {
    const run = (h: Party, aff: number, busy = 0.3) => { let g = 0; for (let i = 0; i < 400; i++) if (hostDecision(h, P('priya'), { affinity: aff, expected: false, busy, waited: 0, urgent: false }, new Rng(i * 77 + 1)).reply === 'grant') g++; return g / 400; };
    expect(run(P('lakshmi'), 20)).toBeGreaterThan(run(P('lakshmi', { anger: 0.8 }), 20)); expect(run(P('lakshmi'), 60)).toBeGreaterThan(run(P('lakshmi'), -60)); expect(run(P('karthik'), 0)).toBeGreaterThan(run(P('harish'), 0)); expect(run(P('vikram'), 0, 0)).toBeGreaterThan(run(P('vikram'), 0, 1));
  });
  test('someone who was called in is always admitted', () => { for (let i = 0; i < 50; i++) expect(hostDecision(P('vikram', { anger: 1, stress: 1 }), P('manoj'), { affinity: -90, expected: true, busy: 1, waited: 0, urgent: false }, new Rng(i)).reply).toBe('grant'); });
  test('formal and timid people never barge in', () => { for (let i = 0; i < 500; i++) { expect(bargesIn(P('arjun', { anger: 1 }), 7, new Rng(i))).toBe(false); expect(bargesIn(P('manoj', { anger: 1 }), 7, new Rng(i))).toBe(false); } });
});
describe('leaving', () => {
  test('a guest asks the host for permission', () => expect(exitNeed(exit)).toBe('ask'));
  test('if the host already said you may go, you just go', () => expect(exitNeed({ ...exit, dismissed: true })).toBe('free'));
  test('alone in the room, you just go', () => expect(exitNeed({ ...exit, others: 0 })).toBe('free'));
  test('after the meeting is over, everyone just goes', () => expect(exitNeed({ ...exit, visitLive: false })).toBe('free'));
  test('leaving a live meeting asks the chair', () => expect(exitNeed({ ...exit, visitLive: false, meetingLive: true })).toBe('ask'));
  test('the owner, the chair and the most senior announce instead', () => { expect(exitNeed({ ...exit, isOwner: true })).toBe('announce'); expect(exitNeed({ ...exit, isChair: true, meetingLive: true })).toBe('announce'); expect(exitNeed({ ...exit, level: 9 })).toBe('announce'); });
  test('nobody is held more than twice', () => { for (let i = 0; i < 100; i++) expect(leaveDecision(P('vikram', { anger: 1 }), P('kiran'), { affinity: -100, reason: 'personal', holds: 2, needed: true }, new Rng(i)).ok).toBe(true); });
  test('a considerate, calm host lets people go more often than an angry, strict one', () => { const run = (h: Party) => { let n = 0; for (let i = 0; i < 300; i++) if (leaveDecision(h, P('priya'), { affinity: 0, reason: 'personal', holds: 0, needed: false }, new Rng(i * 31)).ok) n++; return n; }; expect(run(P('lakshmi'))).toBeGreaterThan(run(P('harish', { anger: 0.7 }))); });
  test('only disagreeable characters walk out, and more often when angry', () => {
    const rate = (p: Party) => { let n = 0; for (let i = 0; i < 400; i++) if (walksOut(p, new Rng(i * 13))) n++; return n; };
    for (const id of ['arjun', 'manoj', 'lakshmi', 'priya', 'fatima']) expect(rate(P(id, { anger: 1 }))).toBe(0);
    expect(rate(P('kiran', { anger: 0.9 }))).toBeGreaterThan(rate(P('kiran')));
  });
  test('there is no knocking state in the leaving rules at all', () => { for (const m of [true, false]) for (const v of [true, false]) for (const o of [0, 1, 5]) expect(['free', 'announce', 'ask']).toContain(exitNeed({ ...exit, meetingLive: m, visitLive: v, others: o })); });
});
test('two people with the same job but different characters differ in every visible way', () => { const a = CAST.find(c => c.id === 'arjun')!.persona, r = CAST.find(c => c.id === 'rohit')!.persona; expect(a.params.arrivalMin).toBeLessThan(r.params.arrivalMin); expect(a.params.dress).toBe('formal'); expect(r.params.dress).toBe('casual'); expect(r.params.chat).toBeGreaterThan(a.params.chat); expect(r.params.shortcut).toBeGreaterThan(a.params.shortcut); expect(makePersona(a.traits as any).traits).toEqual(a.traits); });
