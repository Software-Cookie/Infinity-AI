/**
 * The whole campus as data: 3 floors, rooms, doors, furniture and seats.
 * 1 unit = 1 metre. x: west(-) to east(+), z: north(-) to south(+). The main gate is far south.
 * Direction r: 0 = +z (south), 1 = +x (east), 2 = -z (north), 3 = -x (west).
 * Both the pathfinder (server and browser) and the 3D renderer read this file, so they can never disagree.
 */
export const FLOOR_H = 3.8, X0 = -22, X1 = 22, Z0 = -13, Z1 = 13, YARD_Z = 34;
export type Side = 'n' | 's' | 'e' | 'w';
export type Wall = 'glass' | 'solid' | 'rail' | 'none';
export type Privacy = 'open' | 'knock' | 'quiet' | 'hidden';
export interface Door { id: string; room: string; floor: number; x: number; z: number; axis: 'x' | 'z'; w: number; style: 'glass' | 'wood' | 'open' }
export interface Room { id: string; name: string; floor: number; rect: [number, number, number, number]; cat: Cat; privacy: Privacy; cap: number; walls: Partial<Record<Side, Wall>>; purpose: string; owner?: string; doors: Door[]; carpet?: string }
export type Cat = 'work' | 'meet' | 'lead' | 'people' | 'food' | 'well' | 'util' | 'lobby' | 'learn' | 'yard';
/** Wayfinding colours: one per kind of room, used on floors, signs and lists. */
export const CAT_COLOR: Record<Cat, string> = { work: '#4F7DF3', meet: '#7C5CFC', lead: '#C2852B', people: '#E26D8A', food: '#EF8E3C', well: '#2FA98C', util: '#7B8794', lobby: '#1FA3C4', learn: '#5BA34A', yard: '#5C9E4A' };
export interface Seat { id: string; room: string; floor: number; x: number; z: number; r: number; kind: 'desk' | 'chair' | 'sofa' | 'stool' | 'stand' | 'nap' | 'hidden'; tag?: string }
export interface Furn { t: string; f: number; x: number; z: number; r: number; w?: number; d?: number; h?: number; c?: string; s?: string; room: string; nb?: boolean }
export interface Stair { from: number; bx: number; bz: number; tx: number; tz: number; w: number }
export const DIR: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

export const ROOMS: Room[] = []; export const SEATS: Seat[] = []; export const FURN: Furn[] = []; export const DOORS: Door[] = [];
export const STAIRS: Stair[] = [{ from: 0, bx: -12.5, bz: -11.5, tx: -6.5, tz: -11.5, w: 1.5 }, { from: 1, bx: -12.5, bz: -9, tx: -6.5, tz: -9, w: 1.5 }];
const roomById = new Map<string, Room>(), seatById = new Map<string, Seat>(), doorById = new Map<string, Door>();
export const getRoom = (id: string) => roomById.get(id)!; export const getSeat = (id: string) => seatById.get(id)!; export const getDoor = (id: string) => doorById.get(id)!;

let cur: Room;
function room(id: string, name: string, floor: number, rect: [number, number, number, number], cat: Cat, privacy: Privacy, cap: number, walls: Partial<Record<Side, Wall>>, purpose: string, doors: [Side, number, ('glass' | 'wood' | 'open')?, number?][] = [], extra: Partial<Room> = {}) {
  cur = { id, name, floor, rect, cat, privacy, cap, walls, purpose, doors: [], ...extra }; ROOMS.push(cur); roomById.set(id, cur);
  doors.forEach(([side, at, style = 'glass', w = 1.2], k) => {
    const ax = side === 'n' || side === 's' ? 'x' : 'z';
    const dr: Door = { id: id + (k ? '.door' + k : '.door'), room: id, floor, x: ax === 'x' ? at : side === 'w' ? rect[0] : rect[2], z: ax === 'x' ? (side === 'n' ? rect[1] : rect[3]) : at, axis: ax, w, style };
    cur.doors.push(dr); DOORS.push(dr); doorById.set(dr.id, dr);
  });
}
function seat(name: string, x: number, z: number, r: number, kind: Seat['kind'], tag?: string) { const s: Seat = { id: cur.id + '.' + name, room: cur.id, floor: cur.floor, x, z, r, kind, tag }; SEATS.push(s); seatById.set(s.id, s); return s; }
function f(t: string, x: number, z: number, r = 0, o: Partial<Furn> = {}) { FURN.push({ t, f: cur.floor, x, z, r, room: cur.id, ...o }); }
const off = (x: number, z: number, r: number, fwd: number, side = 0): [number, number] => [x + DIR[r][0] * fwd + DIR[(r + 1) % 4][0] * side, z + DIR[r][1] * fwd + DIR[(r + 1) % 4][1] * side];
/** A desk with a monitor; the person sits behind it facing r. */
function desk(name: string, x: number, z: number, r: number, o: Partial<Furn> = {}) { const along = r % 2 === 0; f('desk', x, z, r, { w: along ? 1.6 : 0.75, d: along ? 0.75 : 1.6, s: cur.id + '.' + name, ...o }); const [sx, sz] = off(x, z, r, -0.82); f('officechair', sx, sz, r, { nb: true }); seat(name, sx, sz, r, 'desk'); }
function chair(name: string, x: number, z: number, r: number, tag?: string, t = 'chair') { f(t, x, z, r, { nb: true }); seat(name, x, z, r, 'chair', tag); }
/** Meeting table along x with chairs on both sides and optional heads. */
function table(prefix: string, x: number, z: number, w: number, d: number, n: number, heads = 0) {
  f('table', x, z, 0, { w, d }); let k = 1;
  if (heads > 0) chair(prefix + k++, x - w / 2 - 0.55, z, 1);
  for (let i = 0; i < n; i++) { const cx = x - w / 2 + (w / n) * (i + 0.5); chair(prefix + k++, cx, z - d / 2 - 0.55, 0); chair(prefix + k++, cx, z + d / 2 + 0.55, 2); }
  if (heads > 1) chair(prefix + k++, x + w / 2 + 0.55, z, 3);
}
function sofa(name: string, x: number, z: number, r: number, n = 2, c?: string) { const along = r % 2 === 0, w = n * 0.8 + 0.3; f('sofa', x, z, r, { w: along ? w : 0.9, d: along ? 0.9 : w, c }); for (let i = 0; i < n; i++) { const [sx, sz] = off(x, z, r, 0.05, (i - (n - 1) / 2) * 0.8); seat(name + (n > 1 ? i + 1 : ''), sx, sz, r, 'sofa'); } }
function round(prefix: string, x: number, z: number, n = 4, c = '#e9b872') { f('round', x, z, 0, { w: 0.9, d: 0.9, c }); for (let i = 0; i < n; i++) { const [dx, dz] = DIR[i]; f('stool', x + dx * 0.85, z + dz * 0.85, (i + 2) % 4, { nb: true, c }); seat(`${prefix}${i + 1}`, x + dx * 0.85, z + dz * 0.85, (i + 2) % 4, 'stool'); } }
const stand = (name: string, x: number, z: number, r: number, tag?: string) => seat(name, x, z, r, 'stand', tag);
const plant = (x: number, z: number, big = false) => f(big ? 'tree' : 'plant', x, z, 0, { w: 0.5, d: 0.5 });
function pod(id: string, cx: number, cz: number) { // 4 desks, two facing two. .1 NW .2 NE .3 SW .4 SE
  const keep = cur; cur = { ...cur, id }; desk('1', cx - 0.85, cz - 0.42, 0); desk('2', cx + 0.85, cz - 0.42, 0); desk('3', cx - 0.85, cz + 0.42, 2); desk('4', cx + 0.85, cz + 0.42, 2);
  for (const s of SEATS) if (s.room === id) s.room = keep.id; for (const x of FURN) if (x.room === id) x.room = keep.id; cur = keep; f('podscreen', cx, cz, 0, { w: 3.4, d: 0.06, nb: true });
}

/* ------------------------------------------------ outside */
room('yard', 'Campus grounds', 0, [X0, Z1, X1, YARD_Z], 'yard', 'open', 200, {}, 'Gate, garden, parking and the walk to work');
stand('gate', 0, 33.2, 2, 'gate'); stand('guard', 3.2, 29.6, 0, 'npc'); stand('garden1', -12, 22, 1, 'npc'); stand('garden2', -15, 18, 3, 'npc'); stand('garden3', 12.5, 24, 0, 'npc');
sofa('bench1_', -7, 22.5, 1, 2, '#a87b4f'); sofa('bench2_', 7, 22.5, 3, 2, '#a87b4f'); f('booth', 4.6, 30, 3, { w: 1.8, d: 1.8 }); f('fountain', 0, 22, 0, { w: 4.6, d: 4.6 });
/* ------------------------------------------------ ground floor */
room('lobby', 'Lobby & reception', 0, [-14, -4.5, 6, 13], 'lobby', 'open', 80, {}, 'Reception, logo wall and town-hall steps');
f('reception', -4, 2.2, 0, { w: 4, d: 0.8 }); seat('reception', -4, 1.35, 0, 'chair', 'npc'); f('officechair', -4, 1.35, 0, { nb: true }); f('logo', -4, -0.4, 0, { w: 6, d: 0.3 });
stand('desk1', -4, 3.6, 2, 'visitor'); stand('desk2', -3, 3.7, 2, 'visitor'); f('turnstile', -4, 10.4, 0, { nb: true }); f('rug', -4, 6.2, 0, { w: 6, d: 4, nb: true, c: '#4f9fb5' });
f('steps', 3.4, 3.6, 3, { w: 3.6, d: 6.4 }); for (let i = 0; i < 8; i++) stand('hall' + (i + 1), -2.5 + (i % 4) * 1.1, 4.6 + Math.floor(i / 4) * 1.3, 1, 'townhall'); stand('stage', 0.8, 1.2, 0, 'stage');
for (let i = 0; i < 18; i++) stand('crowd' + (i + 1), -9 + (i % 6) * 1.05, 5.2 + Math.floor(i / 6) * 1.2, 2, 'townhall');
sofa('sofa1_', -11.5, 3, 1, 3, '#2f8fa3'); plant(-13.2, 12, true); plant(4.9, 12, true); plant(-8.2, 0.2); plant(0.2, 0.2); plant(-13.2, -3.6);
room('gym', 'Gym & lockers', 0, [-22, -13, -14, -7], 'well', 'open', 10, { s: 'glass', e: 'solid' }, 'Workouts at lunch or after four', [['s', -18]]);
for (let i = 0; i < 3; i++) { f('treadmill', -20.6 + i * 1.5, -11.9, 2, { w: 0.8, d: 1.7 }); stand('run' + (i + 1), -20.6 + i * 1.5, -11.6, 2, 'gym'); }
f('weights', -14.7, -10.5, 3, { w: 0.6, d: 2.6 }); stand('lift1', -15.6, -11, 1, 'gym'); stand('lift2', -15.6, -9.8, 1, 'gym'); for (let i = 0; i < 2; i++) { f('mat', -20.4 + i * 2, -8.6, 0, { nb: true, c: i ? '#e26d8a' : '#2fa98c' }); stand('mat' + (i + 1), -20.4 + i * 2, -8.6, 0, 'gym'); } stand('trainer', -17, -9, 0, 'npc');
room('core0', 'Stairs & lift', 0, [-14, -13, -4, -7], 'util', 'open', 20, { w: 'solid', e: 'solid' }, 'Stairs to Floor 1'); f('lift', -5, -8.6, 3, { w: 1.6, d: 2 });
room('wc0', 'Washrooms', 0, [-4, -13, 1, -7], 'util', 'hidden', 6, { s: 'solid', w: 'solid', e: 'solid' }, 'Private. Never shown.', [['s', -1.5, 'wood']]); for (let i = 0; i < 6; i++) seat('wc' + (i + 1), -3 + i * 0.6, -10, 0, 'hidden', 'wc');
room('it', 'IT helpdesk', 0, [1, -13, 6, -7], 'util', 'open', 3, { s: 'glass', e: 'solid', w: 'solid' }, 'Laptops and ID cards', [['s', 4.5]]); desk('desk', 3, -10.6, 0); f('shelf', 3.5, -12.6, 0, { w: 3, d: 0.5 }); stand('v1', 3, -9.4, 2, 'visitor');
room('play', 'Play zone', 0, [6, -13, 17, -7], 'well', 'open', 10, { w: 'solid', e: 'solid' }, 'Table tennis, foosball, carrom and games');
f('tt', 9, -10.4, 0, { w: 2.74, d: 1.52 }); stand('tt1', 6.9, -10.4, 1, 'tt'); stand('tt2', 11.1, -10.4, 3, 'tt'); f('foosball', 13.6, -11.6, 0, { w: 1.4, d: 0.8 }); stand('foos1', 13.6, -10.7, 2, 'play'); stand('foos2', 13.6, -12.5, 0, 'play'); round('carrom', 13.2, -8.7, 4, '#c98b4a'); sofa('ps', 16, -9, 2, 2, '#7c5cfc'); f('tv', 16, -12.8, 0, { w: 1.6, d: 0.1, nb: true });
room('firstaid', 'First aid', 0, [17, -13, 22, -7], 'well', 'quiet', 2, { s: 'solid', w: 'solid' }, 'Rest before going home', [['s', 19.5, 'wood']]); f('bed', 20.8, -11, 0, { w: 1, d: 2.2 }); chair('c1', 18.4, -11, 1);
room('hr', 'HR office', 0, [-22, -4.5, -14, 0.5], 'people', 'knock', 5, { n: 'solid', e: 'glass', s: 'solid' }, 'People matters, offers and hearings', [['e', -1]], { owner: 'lakshmi' });
desk('desk', -19, -2, 1); chair('guest1', -17.1, -2.6, 3, 'guest'); chair('guest2', -17.1, -1.4, 3, 'guest'); f('shelf', -18, -4.15, 0, { w: 3, d: 0.45 }); plant(-21.4, -3.8); plant(-21.4, -0.2); desk('d2', -16.2, -3.6, 0, { nb: false }); f('art', -21.85, -2, 1, { nb: true, c: '#e26d8a' });
room('int1', 'Interview room 1', 0, [-22, 0.5, -14, 4.2], 'people', 'knock', 4, { e: 'glass', n: 'solid', s: 'solid' }, 'Technical rounds', [['e', 2.4]]);
f('table', -18, 2.35, 1, { w: 1, d: 1.8 }); chair('host1', -19.2, 1.9, 1, 'host'); chair('host2', -19.2, 2.9, 1, 'host'); chair('guest1', -16.8, 2.4, 3, 'guest'); plant(-21.4, 3.6); f('tv', -21.85, 2.35, 1, { w: 1.6, d: 0.1, nb: true });
room('int2', 'Interview room 2', 0, [-22, 4.2, -14, 7.9], 'people', 'knock', 4, { e: 'glass', n: 'solid', s: 'solid' }, 'HR and culture rounds', [['e', 6.1]]);
f('table', -18, 6.05, 1, { w: 1, d: 1.8 }); chair('host1', -19.2, 5.6, 1, 'host'); chair('host2', -19.2, 6.6, 1, 'host'); chair('guest1', -16.8, 6.1, 3, 'guest'); plant(-21.4, 7.3); f('art', -21.85, 6, 1, { nb: true, c: '#1fa3c4' });
room('clounge', 'Candidate lounge', 0, [-22, 7.9, -14, 13], 'people', 'open', 8, { n: 'solid' }, 'Candidates wait here'); sofa('s1_', -19, 8.7, 0, 3, '#e26d8a'); sofa('s2_', -21.2, 11, 1, 2, '#f2b5a0'); f('coffeetable', -19, 10.8, 0, { w: 1.4, d: 0.7 }); plant(-14.8, 12.3, true); chair('a1', -16.2, 11.2, 3, undefined, 'armchair');
room('coffee', 'Coffee bar', 0, [6, -4.5, 22, -0.5], 'food', 'open', 12, {}, 'Espresso, chai and chance meetings');
f('counter', 13, -2.9, 0, { w: 6, d: 0.8, s: 'bar' }); stand('barista', 13, -3.75, 0, 'npc'); stand('q1', 11.4, -1.9, 2, 'coffee'); stand('q2', 13, -1.9, 2, 'coffee'); stand('q3', 14.6, -1.9, 2, 'coffee');
for (const [n, x] of [['h1', 8], ['h2', 18.4], ['h3', 20.8]] as const) { f('hightable', x, -2.4, 0, { w: 0.8, d: 0.8 }); stand(n + 'a', x - 0.75, -2.4, 1, 'coffeestand'); stand(n + 'b', x + 0.75, -2.4, 3, 'coffeestand'); stand(n + 'c', x, -1.6, 2, 'coffeestand'); } f('menu', 13, -4.35, 0, { w: 3.6, d: 0.1, nb: true });
room('cafe', 'Cafeteria', 0, [6, -0.5, 16, 13], 'food', 'open', 60, {}, 'Lunch at one, 48 seats');
{ let k = 1; const cs = ['#f4a259', '#5fb49c', '#e26d8a', '#6c8cf5']; for (const z of [1.8, 5, 8.2, 11.3]) for (const x of [7.8, 10.4, 13]) round('t' + k++ + '_', x, z, 4, cs[k % 4]); } f('counter', 15.2, 5, 1, { w: 0.7, d: 5, s: 'food' }); stand('server', 15.8, 5, 3, 'npc'); for (let i = 0; i < 4; i++) stand('serve' + (i + 1), 14.4, 3.2 + i * 1.1, 1, 'serve');
room('kitchen', 'Kitchen', 0, [16, 4, 22, 13], 'util', 'open', 6, { w: 'solid', n: 'solid' }, 'Prep and dish wash', [['w', 11, 'wood']]); f('fridge', 21.4, 12, 3, { w: 0.8, d: 1.6 }); f('counter', 21.3, 7, 1, { w: 0.8, d: 5 }); f('counter', 18.5, 8.5, 0, { w: 2.4, d: 1 }); stand('cook', 19, 7, 1, 'npc');
room('hk', 'Facilities', 0, [16, -0.5, 22, 4], 'util', 'open', 4, { w: 'solid', n: 'solid' }, 'Supplies and facility staff', [['w', 2, 'wood']]); desk('desk', 20, 1.6, 3); f('shelf', 19, -0.1, 0, { w: 4, d: 0.5 });
room('hall0', 'Ground corridor', 0, [-22, -7, 22, -4.5], 'lobby', 'open', 40, {}, 'Corridor'); f('art', -10, -4.55, 2, { nb: true }); plant(-13.4, -5); plant(21.4, -5.8);
/* ------------------------------------------------ floor 1: engineering */
room('work', 'Open workspace', 1, [-14, -4.5, 14, 13], 'work', 'open', 32, {}, 'Engineering pods');
[['pod1', -9.6, 0.6], ['pod2', -3.2, 0.6], ['pod3', 3.2, 0.6], ['pod4', 9.6, 0.6], ['pod5', -9.6, 6.6], ['pod6', -3.2, 6.6], ['pod7', 3.2, 6.6], ['pod8', 9.6, 6.6]].forEach(([id, x, z]) => pod(id as string, x as number, z as number));
round('collab', -6.4, 11.2, 4, '#7c5cfc'); round('collab2_', 0, 11.2, 4, '#4f7df3'); sofa('lounge', 7, 11.8, 2, 3, '#4f7df3'); f('coffeetable', 7, 10.3, 0, { w: 1.4, d: 0.6 }); plant(-13.3, 12.2, true); plant(13.2, 12.2, true); plant(-6.4, 3.4); plant(0, 3.4); plant(6.4, 3.4); plant(-12.9, -3.4); plant(12.9, -3.4); f('printer', 12.6, 3.6, 3, { w: 0.6, d: 0.6 }); stand('printer', 11.8, 3.6, 1, 'printer');
f('rug', -9.6, 0.6, 0, { w: 5, d: 4.2, nb: true, c: '#7fb2f5' }); f('rug', -3.2, 0.6, 0, { w: 5, d: 4.2, nb: true, c: '#86d3a8' }); f('rug', 3.2, 0.6, 0, { w: 5, d: 4.2, nb: true, c: '#f5c179' }); f('rug', 9.6, 0.6, 0, { w: 5, d: 4.2, nb: true, c: '#b79cf0' });
room('noc', 'Server room / NOC', 1, [-22, -13, -14, -7], 'util', 'open', 3, { s: 'glass', e: 'solid' }, 'Live platform health wall', [['s', -15.5]]); for (let i = 0; i < 4; i++) f('rack', -21 + i * 1.1, -12.3, 0, { w: 0.8, d: 1 }); desk('n1', -19.5, -9.2, 2); desk('n2', -17.4, -9.2, 2); f('wallscreens', -17.6, -12.85, 0, { w: 4, d: 0.1, nb: true });
room('core1', 'Stairs & lift', 1, [-14, -13, -4, -7], 'util', 'open', 20, { w: 'solid', e: 'solid' }, 'Stairs'); f('lift', -5, -8.2, 3, { w: 1.6, d: 1.6 });
room('wc1', 'Washrooms', 1, [-4, -13, 1, -7], 'util', 'hidden', 6, { s: 'solid', w: 'solid', e: 'solid' }, 'Private. Never shown.', [['s', -1.5, 'wood']]); for (let i = 0; i < 6; i++) seat('wc' + (i + 1), -3 + i * 0.6, -10, 0, 'hidden', 'wc');
room('sprint', 'Sprint room', 1, [1, -13, 10, -7], 'meet', 'knock', 16, { s: 'glass', e: 'glass', w: 'solid' }, 'Stand-ups, kickoffs and retros', [['s', 8.5]]); f('kanban', 5.5, -12.85, 0, { w: 6, d: 0.1, nb: true });
for (let i = 0; i < 18; i++) { const row = Math.floor(i / 6), c = i % 6; stand('s' + (i + 1), 2.6 + c * 1.1, -11 + row * 1.15, 2, 'meet'); } stand('chair', 8.9, -11.4, 3, 'chair'); plant(1.6, -7.6); plant(9.5, -12.4);
room('orion', 'Orion', 1, [10, -13, 16, -7], 'meet', 'knock', 10, { s: 'glass', e: 'glass' }, 'Planning and reviews', [['s', 14.5]]); table('c', 13, -10.2, 3.2, 1.1, 3, 2); f('tv', 13, -12.85, 0, { w: 2.4, d: 0.1, nb: true });
room('hudA', 'Huddle A', 1, [16, -13, 19, -7], 'meet', 'knock', 4, { s: 'glass', e: 'glass' }, 'One-to-ones', [['s', 17.5]]); f('table', 17.5, -10.4, 1, { w: 0.8, d: 1.2 }); chair('c1', 17.5, -11.6, 0, 'host'); chair('c2', 17.5, -9.2, 2, 'guest'); plant(16.5, -12.4);
room('hudB', 'Huddle B', 1, [19, -13, 22, -7], 'meet', 'knock', 4, { s: 'glass' }, 'One-to-ones', [['s', 20.5]]); f('table', 20.5, -10.4, 1, { w: 0.8, d: 1.2 }); chair('c1', 20.5, -11.6, 0, 'host'); chair('c2', 20.5, -9.2, 2, 'guest'); plant(21.5, -12.4);
room('learning', 'Learning center', 1, [-22, -4.5, -14, 2], 'learn', 'quiet', 12, { n: 'solid', e: 'glass', s: 'solid' }, 'Bench zone: study and skill checks', [['e', 0.2]]); desk('l1', -20.6, -2.6, 2); desk('l2', -18.6, -2.6, 2); desk('l3', -16.6, -2.6, 2); desk('l4', -20.6, 0.2, 0, {}); f('shelf', -18, -4.15, 0, { w: 6, d: 0.45 }); sofa('read', -17.4, 1.2, 2, 2, '#5ba34a');
room('nap', 'Nap pods', 1, [-22, 2, -14, 7], 'well', 'quiet', 4, { n: 'solid', e: 'solid', s: 'solid' }, '20-minute power naps', [['e', 4.5, 'wood']]); for (let i = 0; i < 4; i++) { f('nappod', -20.9 + i * 1.75, 3.2, 0, { w: 1.1, d: 1.6 }); seat('n' + (i + 1), -20.9 + i * 1.75, 3.4, 0, 'nap', 'nap'); }
room('pantry', 'Pantry', 1, [-19.6, 7, -14, 13], 'food', 'open', 6, { n: 'solid' }, 'Coffee machine, water and snacks'); f('counter', -16.6, 12.4, 2, { w: 4.4, d: 0.7, s: 'pantry' }); stand('p1', -17.6, 11.5, 0, 'coffee'); stand('p2', -15.6, 11.5, 0, 'coffee'); f('hightable', -16.6, 9.2, 0, { w: 0.8, d: 0.8 }); stand('h1', -17.4, 9.2, 1, 'coffeestand'); stand('h2', -15.8, 9.2, 3, 'coffeestand');
for (let i = 0; i < 4; i++) { const z0 = 7 + i * 1.5; room('booth' + (i + 1), 'Phone booth ' + (i + 1), 1, [-22, z0, -20, z0 + 1.5], 'meet', 'quiet', 1, { e: 'glass', n: 'solid', s: 'solid' }, 'Private calls', [['e', z0 + 0.75, 'glass', 0.9]]); stand('in', -21.2, z0 + 0.75, 1, 'booth'); }
room('nova', 'Nova', 1, [14, -4.5, 22, -0.5], 'meet', 'knock', 6, { n: 'glass', w: 'glass', s: 'solid' }, 'Design and code reviews', [['w', -1.4]]); table('c', 18.4, -2.6, 2.6, 1, 2, 2); f('whiteboard', 21.85, -2.5, 3, { w: 0.1, d: 2.4, nb: true });
room('qa', 'QA lab', 1, [14, -0.5, 22, 6], 'work', 'open', 10, { w: 'glass', s: 'glass' }, 'Device wall and bug triage', [['w', 3, 'open', 2]]); desk('d1', 17.4, 1.2, 0); desk('d2', 19.6, 1.2, 0); desk('d3', 18.5, 4.4, 2); f('devicewall', 21.85, 3, 3, { w: 0.1, d: 4, nb: true }); plant(14.7, 5.3);
room('design', 'Design studio', 1, [14, 6, 22, 13], 'work', 'open', 8, { w: 'glass' }, 'Moodboards and prototypes', [['w', 9.5, 'open', 2]]); desk('d1', 17.4, 8, 0); desk('d2', 19.6, 8, 0); desk('d3', 18.5, 11.2, 2); f('moodboard', 21.85, 9.5, 3, { w: 0.1, d: 4.4, nb: true }); plant(14.7, 12.3, true);
room('hall1', 'Floor 1 corridor', 1, [-22, -7, 22, -4.5], 'lobby', 'open', 40, {}, 'Corridor'); plant(-21.4, -5.8); plant(21.4, -5.8);
room('spare1', 'West nook', 1, [-20, 7, -19.6, 13], 'lobby', 'open', 2, {}, 'Nook');
/* ------------------------------------------------ floor 2: leadership */
room('founder', "Founder's office", 2, [-22, -13, -14, -7], 'lead', 'knock', 4, { s: 'glass', e: 'solid' }, 'Vision and big decisions', [['s', -15.5, 'wood']], { owner: 'founder', carpet: '#c99a5b' }); desk('desk', -19.4, -10.4, 1, { c: 'exec' }); chair('guest1', -17.4, -11, 3, 'guest'); chair('guest2', -17.4, -9.8, 3, 'guest'); f('vision', -18, -12.85, 0, { w: 4, d: 0.1, nb: true }); sofa('so', -19.5, -7.7, 2, 2, '#b9772f'); plant(-21.4, -12.3, true);
room('core2', 'Stairs & lift', 2, [-14, -13, -4, -7], 'util', 'open', 20, { w: 'solid', e: 'solid' }, 'Stairs'); f('lift', -5, -11.6, 3, { w: 1.6, d: 1.6 });
room('wc2', 'Washrooms', 2, [-4, -13, 1, -7], 'util', 'hidden', 6, { s: 'solid', w: 'solid', e: 'solid' }, 'Private. Never shown.', [['s', -1.5, 'wood']]); for (let i = 0; i < 6; i++) seat('wc' + (i + 1), -3 + i * 0.6, -10, 0, 'hidden', 'wc');
room('board', 'Boardroom Infinity', 2, [1, -13, 11, -7], 'lead', 'knock', 14, { s: 'glass', w: 'solid', e: 'solid' }, 'Leadership sync and board approvals', [['s', 9.5, 'wood']], { carpet: '#7478b4' }); table('c', 6, -10.2, 6, 1.5, 6, 2); f('tv', 6, -12.85, 0, { w: 3, d: 0.1, nb: true });
room('finance', 'Finance & admin', 2, [11, -13, 17, -7], 'util', 'open', 12, { s: 'glass', e: 'solid' }, 'Budgets and payroll', [['s', 15.5]]); desk('d1', 13, -10.2, 0); desk('d2', 15.2, -10.2, 0); f('shelf', 14, -12.65, 0, { w: 5, d: 0.5 });
room('content', 'Content studio', 2, [17, -13, 22, -7], 'work', 'open', 6, { s: 'glass' }, 'Podcasts and launch videos', [['s', 18.4]]); f('table', 19.6, -10.6, 0, { w: 1.8, d: 0.9, c: '#2b2f45' }); chair('c1', 19.1, -11.6, 0); chair('c2', 20.2, -9.6, 2); f('camera', 17.6, -9.4, 1, { w: 0.4, d: 0.4 });
room('ceo', 'CEO cabin', 2, [-22, -4.5, -14, 0.5], 'lead', 'knock', 5, { n: 'solid', e: 'glass', s: 'solid' }, 'Approvals, reviews and serious conversations', [['e', -0.7, 'wood']], { owner: 'vikram', carpet: '#8aa6cc' }); desk('desk', -19.2, -2.2, 1, { c: 'exec' }); chair('guest1', -17.2, -2.8, 3, 'guest'); chair('guest2', -17.2, -1.6, 3, 'guest'); f('shelf', -18, -4.15, 0, { w: 4, d: 0.45 }); plant(-21.4, -3.8, true); f('art', -21.85, -1.4, 1, { nb: true, c: '#c2852b' });
room('director', "Director's cabin", 2, [-22, 0.5, -14, 5], 'lead', 'knock', 3, { n: 'solid', e: 'glass', s: 'solid' }, 'Governance and large approvals', [['e', 3.8, 'wood']], { owner: 'meera', carpet: '#b58bb0' }); desk('desk', -19.2, 2.4, 1, { c: 'exec' }); chair('guest1', -17.2, 1.8, 3, 'guest'); chair('guest2', -17.2, 3, 3, 'guest'); f('shelf', -18, 0.85, 0, { w: 4, d: 0.45 }); plant(-21.4, 4.4);
room('xlounge', 'Executive lounge', 2, [-22, 5, -14, 13], 'lead', 'open', 6, { n: 'solid' }, 'Visitors wait here'); sofa('s1_', -19, 6, 0, 3, '#8a5a2b'); sofa('s2_', -21.2, 9, 1, 2, '#c2852b'); sofa('s3_', -19, 12.2, 2, 3, '#8a5a2b'); f('coffeetable', -18.6, 9, 0, { w: 1.4, d: 1 }); plant(-14.8, 12.3, true); plant(-14.8, 5.8);
room('pmo', 'PMO office', 2, [-10, -4.5, -1, 1.5], 'work', 'knock', 6, { n: 'glass', e: 'glass', s: 'glass', w: 'glass' }, 'Project portfolio and plans', [['n', -2.5]], { owner: 'ananya' }); desk('d1', -7.4, -1.6, 1); chair('guest1', -5.4, -2.2, 3, 'guest'); chair('guest2', -5.4, -1, 3, 'guest'); desk('d2', -3.2, 0.2, 0); f('kanban', -9.85, -1.5, 1, { w: 0.1, d: 3.4, nb: true });
room('andromeda', 'Andromeda', 2, [-10, 4, -1, 13], 'meet', 'knock', 14, { n: 'glass', e: 'glass', w: 'glass' }, 'Client demos and reviews', [['e', 5.4]]); table('c', -5.5, 8.4, 5, 1.5, 5, 2); f('tv', -5.5, 12.7, 2, { w: 3, d: 0.1, nb: true }); plant(-9.4, 12.2, true);
room('breakout', 'Breakout lounge', 2, [-1, -4.5, 9, 6.5], 'well', 'open', 10, {}, 'Sofas and board games'); sofa('s1_', 2, -3.4, 0, 3, '#2fa98c'); sofa('s2_', 2, 0.2, 2, 3, '#e9b872'); f('coffeetable', 2, -1.6, 0, { w: 1.6, d: 0.8 }); round('game', 6.6, -1.2, 4, '#7c5cfc'); f('beanbag', 5.6, 3.4, 0, { w: 0.9, d: 0.9, c: '#e26d8a' }); f('beanbag', 7.2, 4.2, 0, { w: 0.9, d: 0.9, c: '#4f7df3' }); plant(8.4, -3.8, true); f('rug', 2, -1.6, 0, { w: 4.4, d: 4.2, nb: true, c: '#7fd0b5' });
room('meditation', 'Meditation room', 2, [14, -4.5, 22, 0], 'well', 'quiet', 5, { n: 'solid', w: 'solid', s: 'solid' }, 'Quiet time for stress relief', [['w', -2, 'wood']], { carpet: '#86c3a0' }); for (let i = 0; i < 5; i++) { f('mat', 16 + i * 1.2, -2.2, 2, { nb: true, c: '#8fbfa8' }); stand('m' + (i + 1), 16 + i * 1.2, -2.2, 2, 'calm'); } f('lantern', 21.2, -3.8, 0, { w: 0.4, d: 0.4 });
room('marketing', 'Marketing bay', 2, [10, 0, 22, 6.5], 'work', 'open', 14, { n: 'solid' }, 'Campaigns and launch copy'); desk('d1', 14, 2, 0); desk('d2', 16.4, 2, 0); desk('d3', 18.8, 2, 0); f('moodboard', 21.85, 3.5, 3, { w: 0.1, d: 4, nb: true }); sofa('so', 12.4, 5.4, 2, 2, '#e26d8a'); plant(21.3, 5.8);
room('terrace', 'Terrace garden', 2, [2, 6.5, 22, 13], 'food', 'open', 40, { n: 'glass', w: 'rail' }, 'Open-air tea and celebrations', [['n', 5.5, 'open', 2.4]]); { let k = 1; for (const x of [7, 11, 15, 19]) { round('t' + k++ + '_', x, 9.6, 4, '#8fbf7f'); f('umbrella', x, 9.6, 0, { nb: true, c: k % 2 ? '#f4a259' : '#1fa3c4' }); } } for (let i = 0; i < 6; i++) f('planter', 4 + i * 3.2, 12.5, 0, { w: 2, d: 0.6 });
room('hall2', 'Floor 2 corridor', 2, [-22, -7, 22, -4.5], 'lobby', 'open', 40, {}, 'Corridor'); plant(21.4, -5.8); plant(-21.4, -5.8);
room('mid2', 'Floor 2 hall', 2, [-14, -4.5, 14, 13], 'lobby', 'open', 40, {}, 'Open hall'); plant(-12.8, 12, true); plant(12.8, -3.8);

/** Fixed things on the grounds that people walk around. The pathfinder and the 3D view read the same list. */
export interface Ground { t: 'palm' | 'tree' | 'hedge' | 'bed' | 'lamp' | 'flag' | 'bollard' | 'sign'; x: number; z: number; w: number; d: number; k?: string }
export const GROUNDS: Ground[] = [];
const gr = (t: Ground['t'], x: number, z: number, w: number, d: number, k?: string) => GROUNDS.push({ t, x, z, w, d, k });
for (const z of [18.6, 26.2, 30]) for (const s of [-1, 1]) gr('palm', s * 6.4, z, 0.5, 0.5);
gr('hedge', -17, 17.1, 9, 0.8); gr('hedge', 14.2, 17.1, 13.6, 0.8); gr('hedge', -5, 29, 0.8, 6); gr('hedge', 5, 26, 0.8, 3.2);
gr('bed', -13.2, 26, 3.2, 3.2, 'rose'); gr('bed', 13.4, 28, 3.2, 3.2, 'gold'); gr('bed', -17.4, 30.2, 2.8, 2.8, 'lilac'); gr('bed', 17.6, 21.4, 3, 3, 'rose');
for (const [x, z] of [[-4.4, 32.6], [4.4, 20], [-4.4, 25], [4.2, 33], [-9.2, 17.4], [9.4, 17.4], [-20.6, 17.6], [20.6, 17.6]] as const) gr('lamp', x, z, 0.3, 0.3);
for (const x of [-9, -10.5, -12]) gr('flag', x, 20.2, 0.3, 0.3);
gr('tree', -19.2, 22, 0.8, 0.8, 'gulmohar'); gr('tree', 19.6, 27, 0.8, 0.8, 'jacaranda'); gr('tree', -10.4, 30.6, 0.8, 0.8, 'neem'); gr('tree', 10.6, 21.2, 0.8, 0.8, 'tabebuia'); gr('tree', 18.8, 31.6, 0.8, 0.8, 'peepal'); gr('tree', -20.4, 27.2, 0.8, 0.8, 'mango');
/** The main entrance (automatic glass doors). */
export const ENTRANCE: Door = { id: 'entrance', room: 'lobby', floor: 0, x: -4, z: Z1, axis: 'x', w: 3, style: 'glass' }; DOORS.push(ENTRANCE); doorById.set('entrance', ENTRANCE);

/** Smallest room that contains the point. */
export function roomAt(floor: number, x: number, z: number): Room {
  let best: Room | null = null, area = 1e9;
  for (const r of ROOMS) if (r.floor === floor && x >= r.rect[0] && x < r.rect[2] && z >= r.rect[1] && z < r.rect[3]) { const a = (r.rect[2] - r.rect[0]) * (r.rect[3] - r.rect[1]); if (a < area) { area = a; best = r; } }
  return best ?? getRoom(floor === 0 ? 'hall0' : floor === 1 ? 'hall1' : 'hall2');
}
export const seatsIn = (roomId: string, tag?: string) => SEATS.filter(s => s.room === roomId && (!tag || s.tag === tag));
export const roomCenter = (r: Room): [number, number] => [(r.rect[0] + r.rect[2]) / 2, (r.rect[1] + r.rect[3]) / 2];
