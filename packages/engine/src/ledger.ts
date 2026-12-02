/** Company ledger: append-only events with a SHA-256 hash chain, so tampering is detectable. */
export interface LedgerRow { seq: number; date: string; t: number; type: string; actor: string; text: string; why?: string; room?: string; ref?: string; vis: string; prev: string; hash: string; redacted?: number }
export type LedgerBody = Omit<LedgerRow, 'prev' | 'hash' | 'redacted'>;
const canon = (b: LedgerBody) => JSON.stringify([b.seq, b.date, b.t, b.type, b.actor, b.text, b.why ?? '', b.room ?? '', b.ref ?? '', b.vis]);
export async function sha256(s: string): Promise<string> { const d = await (globalThis as any).crypto.subtle.digest('SHA-256', new (globalThis as any).TextEncoder().encode(s)); return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join(''); }
export async function chain(prev: string, b: LedgerBody): Promise<LedgerRow> { return { ...b, prev, hash: await sha256(prev + canon(b)) }; }
/** Returns the sequence number of the first broken row, or null when the chain is intact. A redacted row (a person asked to be deleted) is checked by its link only. */
export async function verify(rows: LedgerRow[], start?: string): Promise<number | null> { let prev = start ?? rows[0]?.prev ?? ''; for (const r of rows) { if (r.prev !== prev || (!r.redacted && r.hash !== (await sha256(prev + canon(r))))) return r.seq; prev = r.hash; } return null; }
