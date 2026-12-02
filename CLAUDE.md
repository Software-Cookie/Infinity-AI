# Infinity AI: instructions for any Claude session

1. Read `PROJECT_MEMORY.md` FIRST. It holds the current state, the next action and a timestamped log.
2. Read `PLAN.md` for the full plan and its checkboxes. Continue from the first unchecked item.
3. After every meaningful step run `npm run log -- "what changed"` (appends a timestamp to PROJECT_MEMORY.md),
   tick the item in `PLAN.md`, and update the "RESUME HERE" block in `PROJECT_MEMORY.md`.
4. The PDFs in the root are the owner's specification. Do not edit or delete them or `infinity-campus-motion-sample.html`.

## Hard rules

- Zero cost. No service that needs a credit card, and no Oracle. Host: Cloudflare free plan (Workers + SQLite Durable Object).
- LLMs propose, code disposes. Money, limits, headcount, permissions and discipline bands are enforced in `packages/engine`.
- Must work with no LLM key at all (template dialogue). LLM calls are capped per day in the gateway.
- `packages/engine` is deterministic: integer PRNG only; no Math.random, Date.now, sin, exp, log or pow in decisions.
- Door rule: knock only when ENTERING an occupied private room. LEAVING never knocks; ask leave only if a senior or host is
  still in session, and wait for the answer. `packages/engine/test/etiquette.test.ts` guards this.
- UI: the 3D campus is the page. Panels stay closed until the user opens them.
