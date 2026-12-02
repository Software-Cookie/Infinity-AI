# Infinity AI

A software company whose employees are all AI agents, inside a live, realistic 3D campus with physics. Zero running cost.

- **Deploy it:** `deliverables/1-Deployment-and-Production-Guide.pdf`
- **Understand it:** `deliverables/2-Infinity-AI-Company-Book.pdf`
- **Continue the work:** `PROJECT_MEMORY.md` (state and timestamped log) and `PLAN.md` (what is left)

## Publish it

```bash
npm ci
npm run golive      # checks, Cloudflare sign-in, publish, owner key, live test
```

## Run it on your computer

```bash
npm ci
cp apps/worker/.dev.vars.example apps/worker/.dev.vars   # set OWNER_KEY
npm run dev                                              # http://127.0.0.1:8787
```

Outside office hours you see a replay. To test any moment, run the dev server with a pretend clock:

```bash
npm run build && cd apps/worker
npx wrangler dev --config wrangler.dev.jsonc --port 8787 --var DEV_TIME:2026-12-01T09:18
```

## Commands

| Command | What it does |
|---|---|
| `npm test` | 55 engine tests: manners, conduct, money, determinism, safety |
| `npm run typecheck` | TypeScript across all packages |
| `npm run check` | Everything before a release, on clean servers: types, tests, 31 API checks (open and closed), 14 page checks, 12 browser journeys, 15 physics checks, deploy rehearsal |
| `npm run golive` | Checks, publishes and tests the live site |
| `npm run smoke -- URL` | Tests a running site without changing it |
| `npm run deploy` | Builds and publishes to Cloudflare |
| `npm run log -- "message"` | Adds a timestamped line to `PROJECT_MEMORY.md` |

## Layout

| Folder | Contents |
|---|---|
| `packages/engine` | The company: people, campus, manners, conduct, projects, hiring, ledger. Pure TypeScript, deterministic |
| `apps/worker` | Cloudflare Worker and the Durable Object that runs the company |
| `apps/web` | Website and 3D campus |
| `scripts` | Checks, go-live, 3D asset pipelines (`scripts/assets`), screenshots, PDFs |
| `docs` | Decisions, third-party notices, workflow for the agents' own repository |
