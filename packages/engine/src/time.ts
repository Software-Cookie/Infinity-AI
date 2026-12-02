/** Times are integer seconds since midnight IST. Dates are YYYY-MM-DD in IST. */
export const H = (h: number, m = 0, s = 0) => h * 3600 + m * 60 + s;
export const OPEN = H(9), CLOSE = H(17), DAY_START = H(8, 25), DAY_END = H(18);
export function ist(ms: number): { date: string; sec: number; dow: number } {
  const d = new Date(ms + 19800000);
  return { date: d.toISOString().slice(0, 10), sec: d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds(), dow: d.getUTCDay() };
}
export const istFrac = (ms: number) => ((ms + 19800000) % 86400000) / 1000;
export const dow = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay();
export const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const hhmm = (sec: number) => `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}`;
/** Office holidays. Lunar dates move every year: edit this list each January. */
export const HOLIDAYS: Record<string, string> = {
  '2026-12-25': 'Christmas', '2027-01-14': 'Sankranti', '2027-01-26': 'Republic Day', '2027-03-10': 'Eid al-Fitr', '2027-03-22': 'Holi', '2027-03-26': 'Good Friday',
  '2027-04-07': 'Ugadi', '2027-04-14': 'Ambedkar Jayanti', '2027-08-15': 'Independence Day', '2027-10-29': 'Diwali'
};
export const isWorkday = (date: string) => { const d = dow(date); return d >= 1 && d <= 5 && !HOLIDAYS[date]; };
export const prevWorkday = (date: string) => { let d = addDays(date, -1); while (!isWorkday(d)) d = addDays(d, -1); return d; };
export const nextWorkday = (date: string) => { let d = addDays(date, 1); while (!isWorkday(d)) d = addDays(d, 1); return d; };
/** Working days since a fixed Monday; used for sprint day. */
export const EPOCH = '2026-11-16';
export function workIndex(date: string): number { let n = 0; for (let d = EPOCH; d < date; d = addDays(d, 1)) if (isWorkday(d)) n++; return n; }
export const sprintOf = (date: string) => { const i = workIndex(date); return { sprint: 1 + Math.floor(i / 10), day: 1 + (i % 10) }; };
export function festival(date: string): string | null { for (let i = 0; i <= 3; i++) { const h = HOLIDAYS[addDays(date, i)]; if (h) return h; } return null; }
export const isMonthEnd = (date: string) => nextWorkday(date).slice(5, 7) !== date.slice(5, 7);
