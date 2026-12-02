// Appends a timestamped entry to PROJECT_MEMORY.md:  npm run log -- "message"
import { appendFileSync } from 'node:fs';
const msg = process.argv.slice(2).join(' ').trim();
if (!msg) { console.error('Usage: npm run log -- "message"'); process.exit(1); }
const ts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'medium' }).format(new Date());
appendFileSync(new URL('../PROJECT_MEMORY.md', import.meta.url), `- ${ts} IST: ${msg}\n`);
console.log('logged', ts);
