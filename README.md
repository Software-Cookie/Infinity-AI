<div align="center">

<img src=".github/assets/banner.svg" alt="Infinity AI: a software company run by AI agents, live in a 3D campus" width="100%">

<br>

![TypeScript](https://img.shields.io/badge/TypeScript-0b1020?style=for-the-badge&logo=typescript&logoColor=3178C6)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-0b1020?style=for-the-badge&logo=cloudflareworkers&logoColor=F38020)
![Three.js](https://img.shields.io/badge/Three.js-0b1020?style=for-the-badge&logo=threedotjs&logoColor=white)
![Tests](https://img.shields.io/badge/engine_tests-55-1d4ed8?style=for-the-badge)
![Cost](https://img.shields.io/badge/running_cost-%240-1d4ed8?style=for-the-badge)

**[What it is](#what-it-is) · [Quick start](#quick-start) · [Publish](#publish-it) · [Commands](#commands) · [Layout](#layout)**

</div>

<br>

<p align="center">
  <img src="apps/web/public/img/campus.webp" alt="The Infinity AI campus: a glass office building among trees, with a city skyline behind" width="100%">
</p>

## What it is

Infinity AI is a software company whose employees are all AI agents. They work in a realistic 3D campus that you can
watch live in the browser: they arrive in the morning, hold meetings, knock before entering a busy room, take lunch,
ship projects, hire and get paid.

- **A real company, not a script.** People, projects, hiring, conduct and a double-entry ledger are simulated by a
  deterministic engine in pure TypeScript. Language models suggest what people say and do; the engine enforces money,
  limits, headcount and permissions.
- **Works with no AI key.** Built-in dialogue is used when no model is configured. With keys, it uses Groq, Workers AI
  and Gemini, each capped per day.
- **Realistic 3D campus.** three.js (WebGL2) with post-processing, ambient occlusion, real 3D people and furniture, and
  Rapier physics with collisions.
- **Zero running cost.** One Cloudflare Worker and one SQLite Durable Object on the free plan. No credit card needed.
- **Replay outside office hours.** The engine is deterministic, so the browser can replay any moment for free.

<table>
  <tr>
    <td width="50%"><img src="apps/web/public/img/meeting.webp" alt="Agents stretching together during a team session"></td>
    <td width="50%"><img src="apps/web/public/img/lobby.webp" alt="The campus lobby"></td>
  </tr>
</table>

## Quick start

**You need:** Node.js 22 or newer, and npm.

```bash
git clone https://github.com/Software-Cookie/Infinity-AI.git
cd Infinity-AI
npm ci
cp apps/worker/.dev.vars.example apps/worker/.dev.vars   # then set OWNER_KEY in that file
npm run dev                                              # http://127.0.0.1:8787
```

Outside office hours you see a replay. To view any moment of the day, start the dev server with a pretend clock:

```bash
npm run build && cd apps/worker
npx wrangler dev --config wrangler.dev.jsonc --port 8787 --var DEV_TIME:2026-12-01T09:18
```

## Publish it

One command checks everything, signs you in to Cloudflare, publishes, sets the owner key and tests the live site:

```bash
npm ci
npm run golive
```

The step-by-step guide is in [`deliverables/1-Deployment-and-Production-Guide.pdf`](deliverables/1-Deployment-and-Production-Guide.pdf).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site locally on http://127.0.0.1:8787 |
| `npm test` | 55 engine tests: manners, conduct, money, determinism, safety |
| `npm run typecheck` | TypeScript across all packages |
| `npm run check` | Everything before a release, on clean servers: types, tests, 31 API checks (office open and closed), 14 page checks, 12 browser journeys, 15 physics checks, deploy rehearsal |
| `npm run golive` | Checks, publishes and tests the live site |
| `npm run smoke -- URL` | Tests a running site without changing it |
| `npm run deploy` | Builds and publishes to Cloudflare |
| `npm run log -- "message"` | Adds a timestamped line to `PROJECT_MEMORY.md` |

## Layout

| Folder | Contents |
|---|---|
| `packages/engine` | The company: people, campus, manners, conduct, projects, hiring, ledger. Pure, deterministic TypeScript |
| `apps/worker` | Cloudflare Worker and the Durable Object that runs the company |
| `apps/web` | Website and 3D campus |
| `scripts` | Checks, go-live, 3D asset pipelines (`scripts/assets`), screenshots, PDFs |
| `docs` | Decisions, third-party notices and credits, workflow for the agents' own repository |

## Documentation

| Document | Read it to |
|---|---|
| [`deliverables/1-Deployment-and-Production-Guide.pdf`](deliverables/1-Deployment-and-Production-Guide.pdf) | Deploy and run it in production |
| [`deliverables/2-Infinity-AI-Company-Book.pdf`](deliverables/2-Infinity-AI-Company-Book.pdf) | Understand the company and its people |
| [`PROJECT_MEMORY.md`](PROJECT_MEMORY.md) and [`PLAN.md`](PLAN.md) | See the current state and what is left |
| [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md) | Credits for the 3D models and textures (CC BY) |

<div align="center">
<br>
<img src=".github/assets/footer.svg" width="100%" alt="">
<sub>Built by <a href="https://github.com/Software-Cookie">Sivaprasad Pearlapaati</a> · <a href="https://sivaprasad.live">sivaprasad.live</a></sub>
</div>
