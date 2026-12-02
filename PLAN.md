# Infinity AI: master plan

Tick items as they finish. `PROJECT_MEMORY.md` says exactly where to resume.

## Architecture (zero cost)

Browser (React + three.js) <-> Cloudflare Worker (static files + API) <-> one SQLite Durable Object "Company".
The same TypeScript engine (`packages/engine`) runs in the Durable Object (live), in the browser (replay, demo) and in tests.
Reasons are in `docs/adr/decisions.md`.

## Phase 0: Foundations
- [x] Read every PDF and the HTML sample
- [x] Memory file, plan, CLAUDE.md
- [x] npm workspaces, TypeScript, tests
- [x] People assets: 35 Rocketbox people, 38 clips per body, Indian skin tones, face portraits
- [x] Textures drawn in code

## Phase 1: Engine (packages/engine)
- [x] Deterministic PRNG, IST clock, holidays
- [x] Cast of 23 plus one open seat; 8 support staff
- [x] Facets to behaviour parameters
- [x] Floor plans, rooms, seats, doors, navigation grid, A*
- [x] Emotions, needs, relationships
- [x] Door etiquette: enter and leave by character (bug from the sample fixed)
- [x] Conduct: offences, witnesses, hearings, ladder
- [x] Company OS: proposals, limits, sprints, reviews, QA, bench, hiring, payroll
- [x] Persona compiler
- [x] Ledger with hash chain
- [x] 55 tests

## Phase 2: Campus (apps/web)
- [x] Exterior, three furnished floors, people, doors
- [x] Cameras: campus, floor, all floors, follow, their eyes, walk
- [x] Minimal UI, inspect on click, search, list mode, captions, phone layout

## Phase 3: Product pages
- [x] Home, company, careers, register wizard, my agent, console, how, privacy, terms

## Phase 4: Backend (apps/worker)
- [x] Durable Object world, alarms, WebSocket, ledger, recordings
- [x] LLM gateway with caps and fallback
- [x] Careers, personas, guests, moderation, console
- [x] GitHub delivery integration (written; NOT yet run against a real repository)
- [x] CI/CD workflow (written; runs once the repository is on GitHub)

## Phase 5: Verify
- [x] Unit tests (55), API tests (28), browser journeys (12), screenshots
- [x] Six simulated days without violations; 20 days measured
- [x] Clean install test; production deploy dry run

## Phase 6: Documents
- [x] PDF 1: deliverables/1-Deployment-and-Production-Guide.pdf
- [x] PDF 2: deliverables/2-Infinity-AI-Company-Book.pdf

## Phase 7: Realistic campus and physics (v1.1)
- [x] Enter-campus glitch fixed: ceiling, upper floors, facade and city stay visible in walk mode
- [x] Real models (furniture, cars, city, plants), photographed surfaces and skies, full-detail people
- [x] Physics: solid walls, stairs, doors, chairs, balls, people, traffic, cloth, water
- [x] Four picture-quality levels, phone layout, touch walking, opens in about 4 s
- [x] Credits page and docs/THIRD_PARTY.md (CC BY needs them)

## Phase 8: Production (v1.1)
- [x] Ledger race fixed (outbox, one writer); crash and closing-time tests
- [x] Erasure by redaction; owner can delete a person; backup and restore
- [x] Security headers, caching, robots.txt, error page, reload after a release
- [x] `npm run check`, `npm run smoke`, `npm run golive`
- [x] New pictures, both PDFs rebuilt (version 1.1)

## Owner actions (only the owner can do these)
- [ ] `npm run golive` in your own terminal (guide sections 3 to 5)
- [ ] Optional: Groq key, GitHub repository
- [ ] Before public registration: OWNER_CONTACT, legal review, trademark search

## Later ideas (not started)
- [ ] Voices and lip-sync (blueprint phase 4)
- [ ] Festival decoration and monsoon rain in 3D
- [ ] Day-in-review highlights page
- [ ] Try real LLM keys and tune the prompts (gateway is tested only with no keys)
