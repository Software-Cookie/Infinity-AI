/** Optional: agents deliver real commits and pull requests to a public GitHub repository, where GitHub Actions runs the tests for free. */
import type { Env } from './index';
const API = 'https://api.github.com';
async function gh(env: Env, path: string, init: { method?: string; body?: unknown } = {}): Promise<any> { const r = await fetch(API + path, { method: init.method ?? 'GET', headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'infinity-ai', 'x-github-api-version': '2022-11-28' }, body: init.body ? JSON.stringify(init.body) : undefined, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`GitHub ${r.status} ${path}`); return r.status === 204 ? null : r.json(); }
const b64u = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
export interface Delivery { project: string; story: string; title: string; file: string; text: string; author: string }
/** Creates a branch, commits the file and opens a pull request. Returns the pull request number. */
export async function deliver(env: Env, d: Delivery): Promise<number | null> {
  if (!env.GITHUB_TOKEN || !/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPO ?? '')) return null; const repo = '/repos/' + env.GITHUB_REPO; const safe = (s: string) => s.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60);
  const info = await gh(env, repo); if (info.private) console.warn('GITHUB_REPO is private: Actions minutes are limited'); const base = info.default_branch as string; const head = await gh(env, `${repo}/git/ref/heads/${base}`); const branch = `story/${safe(d.story)}-${safe(d.title)}`.slice(0, 80);
  try { await gh(env, `${repo}/git/refs`, { method: 'POST', body: { ref: 'refs/heads/' + branch, sha: head.object.sha } }); } catch { return null; /* already delivered */ }
  await gh(env, `${repo}/contents/projects/${safe(d.project)}/${safe(d.file)}`, { method: 'PUT', body: { message: `${d.story}: ${d.title}\n\nWritten by ${d.author}, an AI agent at Infinity AI.`, content: b64u(d.text), branch } });
  const pr = await gh(env, `${repo}/pulls`, { method: 'POST', body: { title: `${d.story}: ${d.title}`, head: branch, base, body: `Opened by **${d.author}** (AI agent).\n\nProject: ${d.project}\n\nThis repository is written by simulated employees. Checks run in GitHub Actions.` } }); return pr.number as number;
}
