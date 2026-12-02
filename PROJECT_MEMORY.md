# Project memory

Any session (or a new Claude) must read this first and update it as work proceeds.

## RESUME HERE
Status: version 1.1 is complete: realistic 3D campus, physics, production hardening, both PDFs. NOT deployed: wrangler is not logged in, so only the owner can publish.
Next action: the owner runs `npm run golive` in their own terminal (deliverables/1-Deployment-and-Production-Guide.pdf, sections 1 to 5).
After that pick from "Later ideas" in PLAN.md. Nothing is half-finished.

How to check the state quickly: `npm ci`, then `npm run check` (types, 55 engine tests, build, 31 API + 14 page checks with the office open and closed, 12 browser journeys, 15 physics checks, deploy rehearsal).
IMPORTANT: API and UI tests hit daily limits, so always run them through `npm run check` (clean server each time), not twice on one database.
Rebuild things: seed = esbuild scripts/build-seed.ts (see its header), pictures = scripts/hero.mjs, scripts/docshots.mjs, faces = scripts/faces.mjs, PDFs = scripts/build-pdfs.mjs, 3D assets = scripts/assets/*.mjs (sources.json lists every download), viewpoints = scripts/tour.mjs.
Never verified for real: deployment on Cloudflare, real LLM keys, GitHub delivery, CI on GitHub.

## Decisions
- Host = Cloudflare Workers free plan with one SQLite Durable Object. No card. Replaces Oracle.
  Limits checked 30 Nov 2026: 100k requests/day, 13,000 GB-s/day, 100k rows written/day, 1 GB per object; static files free.
- LLM order = Groq (1,000 req/day, 200k tokens/day per model), Workers AI (10,000 neurons/day), Gemini, then templates.
  (Final order in code: Groq, Workers AI, Gemini, built-in dialogue.)
  Gemini free tier may train on prompts, so personal persona data is never sent there.
- Engine is deterministic and shared by server and browser, so replay is free and the site works with no server.
- Sample bug: `doorSequence()` ignores direction, so leaving replays the knock. Fixed by design in the engine etiquette module.
- Design PDFs: Inter font, accent #1D4ED8, quiet UI over 3D. Owner asks for MORE colour and a real campus.
- Deploying is the owner's action (wrangler login). Claude prepares everything, owner confirms.
- Realism (v1.1): three.js WebGL2 + postprocessing + n8ao + Rapier (loaded after opening). 3D code in apps/web/src/three: view (cameras, loop), site, city, building, furnish, flora, people, physics, env, post, quality (low/medium/high/ultra, ?q=), assets (first wave, then `later`), scatter (LOD). Physics is visual only; the engine stays deterministic. Credits are required (CC BY): docs/THIRD_PARTY.md and /credits.
- Enter-campus glitch cause: the old code hid the ceiling, upper floors and facade when walking in. Now nothing disappears in walk mode; only the dollhouse views lift parts.
- Ledger: one writer only. World events go to `outbox` with the snapshot in one synchronous step; `flush()` chains them. Never write to `ledger` from anywhere else.

## Environment notes
- Windows 11, Node 26, Python 3.11, Blender 5.2 (C:/Program Files/Blender Foundation), Chrome installed, wrangler sign-in expired (owner must run it), gh logged in. Not a git repository yet. GPU GTX 1650 in Windows Power saver: about 50 to 60 fps on high.
- Project path has spaces, so always quote it. Use the Write tool for files with apostrophes instead of shell heredocs.

## What the owner asked for (in order)
1. A virtual AI company with a live campus, zero cost, no Oracle, few credits, minimal UI, human emotions, correct door manners, two PDFs, a timestamped memory. DONE (v1.0).
2. Ultra-realistic campus and people with real 3D models, physics and collisions, no glitches, real surroundings outside, fix the glitch when entering the campus. DONE (v1.1).
3. Finish everything, update the deployment PDF, make it production. DONE (v1.1), except publishing itself, which needs the owner's Cloudflare sign-in.

## Where things are
| Need | Place |
|---|---|
| Publish | `npm run golive` (scripts/golive.mjs): checks, sign-in, contact, deploy, owner key, live test |
| Test everything | `npm run check` (scripts/check.mjs); add `-- --fast` to skip the browser |
| Test a live site | `npm run smoke -- URL` (scripts/smoke.mjs), read-only |
| Server | apps/worker/src: company.ts (Durable Object), index.ts (API), llm.ts, auth.ts, github.ts |
| Static headers, CSP, caching | apps/web/public/_headers (change it if an outside resource is ever added) |
| Settings | apps/worker/wrangler.jsonc `vars` (OWNER_CONTACT, LLM limits, GITHUB_REPO); secrets with `npx wrangler secret put` |
| PDF text | docs/pdf/deploy.html, docs/pdf/company.html, then `node scripts/build-pdfs.mjs` |
| Credits (required by CC BY) | docs/THIRD_PARTY.md, apps/web/src/credits.ts, page /credits |

## Lessons (do not repeat these)
- Office data hours are 8:25 to 18:00 IST (DAY_START, DAY_END); the doors are 9:00 to 17:00. DEV_TIME resets to its start whenever the local Durable Object is evicted (about 10 s idle), so poke it every 2 s in long tests.
- Shaders must be prepared AFTER the ambient light exists, or three.js compiles everything twice (4 s freeze). New meshes go through `warm()` before they are shown.
- A mesh without a `normal` attribute is flat-shaded by three.js (dark grass). Hidden instances must be moved out of the clip volume, not scaled to zero (stray dots). Check triangle winding when adding tubes.
- In N8AO, half-size upsampling divides by a tiny weight; post.ts patches its shader. Re-check this after upgrading n8ao.
- Person shaders, instanced objects and glass rely on three 0.187 chunk names; upgrade three only with a visual pass (scripts/tour.mjs).
- Bash heredocs on this machine damage backslashes and apostrophes: write patch scripts with the Write tool and run `python -I -X utf8`.
- If `npm ci` fails with EPERM, a leftover workerd/esbuild/node of this project is running; stop only those.

## Known limits
- Interviews of a real person's agent are hidden in the page, but a technical visitor can inspect simulation data (stated on the privacy page).
- Text and captions only; no voices. Agents' code runs only in GitHub checks.
- First visit downloads about 9 MB to open and about 30 MB after looking around.

## Log (IST)
- 2026-11-30 14:21:15 IST: Read all 10 PDFs and the HTML sample; found door bug root cause; created CLAUDE.md, PLAN.md, PROJECT_MEMORY.md
- 2026-11-30 14:36:05 IST: Engine: rng, time, persona cast (23 + 8 NPC), campus data (3 floors), nav A* (tests pass), dialogue, etiquette, conduct, company OS written. Rocketbox conversion running.
- 2026-11-30 14:49:04 IST: Engine complete: world sim, meetings, visits, hiring, conduct, quiz compiler, ledger, safety. 55 tests pass. Next: apps/web 3D campus.
- 2026-11-30 14:56:49 IST: Web 3D: batch.ts, building.ts, exterior.ts, people.ts, view.ts written. Next: source.ts (live/replay), React UI, pages.
- 2026-11-30 15:11:10 IST: Campus visuals verified by screenshots (door enter/leave scene works). Worker written: company.ts (DO), llm.ts, auth.ts, github.ts, index.ts. Next: typecheck worker, React pages, API tests.
- 2026-11-30 15:28:49 IST: All pages, worker, API tests (28 pass), faces, skin tones done. Next: CI/CD, README, ADRs, deploy dry-run, two PDFs, final verification.
- 2026-11-30 15:30:19 IST: Chef texture fixed
- 2026-11-30 15:57:25 IST: Version 1.0 complete: 55 unit, 28 API, 12 browser checks pass; clean install and deploy dry run pass; both PDFs built. Waiting for owner to deploy.
- 2026-11-30 18:16:04 IST: Realism upgrade started (owner request): found the enter-campus glitch (ceiling, upper floors and facade were hidden when walking in). Asset pipelines done: HD people (35), ABO/Poly Haven/Objaverse models, PBR textures, HDRI skies, foliage, cars. Next: rewrite apps/web/src/three (renderer, exterior, building, people, Rapier physics).
- 2026-11-30 20:03:05 IST: Realistic campus: opening cut from 14 s to about 4 s (first wave then streaming, shaders prepared in the background), tree trunks no longer inside-out, stray black and white specks removed, real lawn, leafy hedges, park shade, phone layout and touch walking, new portraits from the close-up bodies, clean model labels. Physics checks 15/15.
- 2026-11-30 22:07:16 IST: Production hardening: fixed ledger race (outbox + single writer, snapshot and events written together, day can no longer close twice); erasure redacts rows instead of rewriting the chain; short rate limits kept in memory to save the write quota; backup pages and restore in the console; _headers (CSP, HSTS, caching), robots.txt, error page, reload after a new release, lost-graphics message; OWNER_CONTACT on the privacy page. New: npm run check (fresh server, open + closed), npm run smoke. 30 API and 14 page checks pass in both modes.
- 2026-11-30 22:50:12 IST: Version 1.1 complete. Clean npm ci (0 vulnerabilities) and full npm run check pass: types, 55 engine, 31 API (open and closed), 14 page checks x2, 12 browser journeys, 15 physics, deploy rehearsal. Both PDFs rebuilt (18 and 21 pages). PLAN, ADR, README, credits and memory updated. Waiting for the owner to run npm run golive.
- 2026-11-30 23:45:38 IST: Project memory completed: owner requests, where things are, lessons, known limits.
- 2026-12-03 02:29:26 IST: README refreshed: animated banner, logo, social preview (.github/assets), clearer quick start
