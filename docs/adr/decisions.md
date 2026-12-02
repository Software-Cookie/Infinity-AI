# Architecture decisions

## 1. Cloudflare free plan instead of Oracle, AWS or Kubernetes
The blueprint estimated 1,900 to 3,500 dollars a month. One Worker plus one SQLite Durable Object needs no card, never sleeps, and serves static files free.
Trade-off: one object is one thread. Measured cost is 1.6 ms of CPU per simulated minute, so one company fits with a large margin.

## 2. A deterministic engine shared by server and browser
The server sends a snapshot and later commands, not positions. Every browser computes the same second. A day can be replayed from its starting state and its commands.
Consequence: no `Math.random`, `Date.now`, `sin`, `exp`, `log` or `pow` in decisions. Tests compare fingerprints.

## 3. Language models are optional
Built-in dialogue by character covers everything. Free models improve meetings, proposals and code, with a daily cap, a circuit breaker and a fallback.

## 4. LLMs propose, code disposes
Money, limits, headcount, permissions, hire bar and discipline bands are functions with tests. A model can only return text.

## 5. Door manners are pure functions
`packages/engine/src/etiquette.ts` decides knocking, admission, asking leave and walking out. The sample HTML ignored direction, so leaving replayed the knock. There is no knocking state in the leaving rules.

## 6. No email accounts
Applicants get a private agent key (only its hash is stored). The owner uses a key plus an optional authenticator code.

## 7. React with plain three.js
The scene is one imperative class. Static geometry is merged per material, so a furnished floor is a handful of draw calls.

## 8. Characters from Microsoft Rocketbox (MIT)
35 people and 38 motion-capture clips, converted to about 200 KB per person. `scripts/assets` rebuilds them.

## 9. Realism from free, credited assets; physics is visual only
Models and textures come from Microsoft Rocketbox (MIT), Amazon Berkeley Objects and Sketchfab through Objaverse (CC BY 4.0), Poly Haven and ambientCG (CC0). Rapier moves what visitors touch. The engine never reads it, so every browser still computes the same day.

## 10. One ledger writer with an outbox
World events and the snapshot are written in one synchronous step. A single queue hashes the events into the chain. Overlapping writers could break the chain, and a late save could re-create a closed day.

## 11. Erasure redacts, it does not rewrite
A deleted person's rows lose name and wording and are marked `redacted`. Their hash stays, so later rows still verify, and the daily write quota is not spent on rebuilding history.

## 12. Short rate limits live in memory
Writes are the scarcest free resource. Only logins and daily limits are stored.

