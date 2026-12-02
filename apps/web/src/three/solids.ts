/** Everything that cannot be walked through. The 3D builders fill this list and the physics engine turns it into colliders. */
export interface Solid { k: 'box' | 'cyl' | 'ramp'; x: number; y: number; z: number; a: number; b: number; c: number; ry: number; tag?: string }
export class Solids {
  list: Solid[] = [];
  /** Box by centre and half sizes. */
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0, tag?: string) { this.list.push({ k: 'box', x, y, z, a: hx, b: hy, c: hz, ry, tag }); }
  /** Sloping surface along x from (x0, y0) to (x1, y1), for stairs. */
  ramp(x0: number, y0: number, x1: number, y1: number, z: number, half: number) { this.list.push({ k: 'ramp', x: x0, y: y0, z, a: x1, b: y1, c: half, ry: 0 }); }
  /** Upright cylinder by centre, radius and full height. */
  cyl(x: number, y: number, z: number, r: number, h: number, tag?: string) { this.list.push({ k: 'cyl', x, y, z, a: r, b: h / 2, c: r, ry: 0, tag }); }
}
