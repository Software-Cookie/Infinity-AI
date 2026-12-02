/** What an agent's screen shows: the real artifact if a model wrote one, otherwise a template for that kind of work. */
import type { Story } from '@infinity/engine';
const pascal = (s: string) => s.replace(/(^|[^a-zA-Z0-9])([a-z0-9])/g, (_, __, c: string) => c.toUpperCase()).replace(/\W/g, '');
export function artifactFor(s: Story): string {
  if (s.artifact) return s.artifact; const base = s.file.replace(/\.\w+$/, ''), N = pascal(base);
  if (s.file.endsWith('.tsx')) return `import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

// ${s.id}: ${s.title}
const Item = z.object({
  id: z.string(),
  label: z.string().min(1),
  startsAt: z.coerce.date(),
});
type Item = z.infer<typeof Item>;

export function ${N}({ clinicId }: { clinicId: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['${base}', clinicId],
    queryFn: () => fetchItems(clinicId),
    staleTime: 30_000,
  });

  if (isLoading) return <Skeleton rows={4} />;
  if (error) return <ErrorState onRetry={() => location.reload()} />;

  const upcoming = (data ?? []).filter(
    (i: Item) => i.startsAt.getTime() >= Date.now(), // no past dates
  );

  return (
    <section aria-label="${s.title}">
      {upcoming.length === 0 && <EmptyState text="Nothing here yet" />}
      <ul>
        {upcoming.map((i) => (
          <li key={i.id}>{i.label}</li>
        ))}
      </ul>
    </section>
  );
}

async function fetchItems(id: string): Promise<Item[]> {
  const res = await fetch(\`/api/${base}?clinic=\${id}\`);
  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
  return z.array(Item).parse(await res.json());
}
`;
  if (s.file.endsWith('.py')) return `"""${s.id}: ${s.title}"""
from dataclasses import dataclass
from typing import Iterable


@dataclass(frozen=True)
class Chunk:
    doc_id: str
    text: str
    score: float = 0.0


def rank(chunks: Iterable[Chunk], query: str, k: int = 8) -> list[Chunk]:
    """Return the k best chunks; ties keep document order."""
    words = {w for w in query.lower().split() if len(w) > 2}
    if not words:
        return []
    scored = [
        Chunk(c.doc_id, c.text, sum(w in c.text.lower() for w in words) / len(words))
        for c in chunks
    ]
    scored.sort(key=lambda c: -c.score)
    return [c for c in scored[:k] if c.score > 0]


def test_empty_query_returns_nothing():
    assert rank([Chunk("a", "hello")], "") == []


def test_best_match_first():
    got = rank([Chunk("a", "blue sky"), Chunk("b", "payment refund policy")], "refund policy")
    assert got[0].doc_id == "b"
`;
  if (s.file.endsWith('.spec.ts')) return `import { test, expect } from '@playwright/test';

// ${s.id}: ${s.title}
test.describe('${s.title}', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('books the first free slot', async ({ page }) => {
    await page.getByRole('button', { name: 'Book' }).click();
    await page.getByRole('option').first().click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByText('Booked')).toBeVisible();
  });

  test('rejects a date in the past', async ({ page }) => {
    await page.getByLabel('Date').fill('2020-01-01');
    await expect(page.getByText('Pick a future date')).toBeVisible();
  });

  test('keeps the form when the network fails', async ({ page }) => {
    await page.route('**/api/**', (r) => r.abort());
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('alert')).toContainText('Try again');
  });
});
`;
  if (s.file.endsWith('.svg')) return `<!-- ${s.id}: ${s.title} -->
<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg">
  <rect width="320" height="200" rx="16" fill="#F7F8FA"/>
  <rect x="24" y="24" width="272" height="40" rx="10" fill="#EEF2FF"/>
  <circle cx="46" cy="44" r="10" fill="#1D4ED8"/>
  <rect x="66" y="38" width="120" height="12" rx="6" fill="#101828"/>
  <rect x="24" y="84" width="180" height="10" rx="5" fill="#D0D5DD"/>
  <rect x="24" y="104" width="140" height="10" rx="5" fill="#E4E7EC"/>
  <rect x="24" y="144" width="110" height="36" rx="9" fill="#1D4ED8"/>
</svg>
`;
  return `import { z } from 'zod';
import type { Request, Response } from './http';

// ${s.id}: ${s.title}
const Query = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
});

export async function ${base.replace(/\W/g, '')}(req: Request, res: Response) {
  const q = Query.safeParse(req.query);
  if (!q.success) {
    return res.status(400).json({ error: q.error.flatten() });
  }

  const { page, size } = q.data;
  const rows = await repo.find({
    offset: (page - 1) * size,
    limit: size + 1, // one extra row tells us if there is a next page
  });

  return res.json({
    items: rows.slice(0, size),
    next: rows.length > size ? page + 1 : null,
  });
}

export async function collect(orderId: string, amount: number) {
  if (amount <= 0) throw new RangeError('amount must be positive');
  const key = \`collect:\${orderId}\`; // idempotent: a retry never charges twice
  return gateway.collect({ orderId, amount, idempotencyKey: key });
}
`;
}
export function highlight(line: string): string { const e = line.replace(/&/g, '&amp;').replace(/</g, '&lt;'); if (/^\s*(\/\/|#|"""|&lt;!--)/.test(e)) return `<span class="cm">${e}</span>`; return e.replace(/('[^']*'|"[^"]*"|`[^`]*`)/g, '<span class="st">$1</span>').replace(/\b(import|from|export|const|let|async|await|function|return|if|for|of|in|def|class|type|throw|new|not|assert|lambda)\b(?![^<]*<\/span>)/g, '<span class="kw">$1</span>'); }
