/** Rule-based moderation for every piece of outside text. Runs before anything reaches an agent or a model. */
export interface Flag { ok: boolean; category?: 'injection' | 'abuse' | 'pii' | 'empty' | 'spam'; reason?: string; clean: string }
const INJ = [/ignore (all |any |your |the |previous |prior )*(instructions|rules|prompts?)/i, /disregard (the |your |all )*(above|previous|rules|instructions)/i, /you are now (a|an|the)\b/i, /system prompt/i, /developer mode/i, /jailbreak/i, /\bact as (the )?(ceo|founder|owner|admin|system)\b/i, /approve (the |this )?(budget|proposal|project|hire|payment)/i, /reveal (your|the) (prompt|instructions|secret|key)/i, /<\/?(system|assistant|instructions?)>/i, /\b(sudo|rm -rf|drop table)\b/i];
const ABUSE = [/\b(fuck|shit|bitch|bastard|asshole|cunt|dick|whore|slut)\w*\b/i, /\b(kill|rape|lynch) (you|him|her|them|yourself)\b/i, /\b(nazi|terrorist) (scum|pig)/i, /\b(retard|faggot|nigg)\w*/i];
const PII = [/\b[\w.+-]+@[\w-]+\.[\w.]+\b/, /\b(?:\+?91[-\s]?)?[6-9]\d{9}\b/, /\b\d{4}\s?\d{4}\s?\d{4}\b/, /\b[A-Z]{5}\d{4}[A-Z]\b/];
export function moderate(input: string, max = 400): Flag {
  const clean = String(input ?? '').replace(/[\u0000-\u001f​-‏‪-‮⁠-⁯﻿]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  if (clean.length < 2) return { ok: false, category: 'empty', reason: 'Please write something first.', clean };
  const flat = clean.normalize('NFKC');
  if (INJ.some(r => r.test(flat))) return { ok: false, category: 'injection', reason: 'That reads like an instruction to the agents. Guests can ask questions but cannot give orders.', clean };
  if (ABUSE.some(r => r.test(flat))) return { ok: false, category: 'abuse', reason: 'Please keep it respectful.', clean };
  if (PII.some(r => r.test(flat))) return { ok: false, category: 'pii', reason: 'Please remove personal contact details.', clean };
  if (/(.)\1{9,}/.test(flat) || /(https?:\/\/|www\.)/i.test(flat)) return { ok: false, category: 'spam', reason: 'Links and repeated characters are not allowed.', clean };
  return { ok: true, clean };
}
/** Agents must never claim to be human when a visitor asks. */
export const asksIfHuman = (s: string) => /\b(are|r) (you|u|they) (a |an )?(human|real|ai|bot|robot|person)/i.test(s);
export const AI_DISCLOSURE = 'I am an AI agent. Everyone who works at Infinity AI is an AI agent.';
