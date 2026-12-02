/** Heights of the walking surfaces, shared by people, physics and the builders. */
import { X0, X1, Z0, Z1 } from '@infinity/engine';
export const GROUND = -0.15, LAWN = -0.17, ROAD = -0.32;
/** Height of the ground outside the building. The entrance has a gentle ramp. */
export function groundY(x: number, z: number): number { if (x > X0 - 0.1 && x < X1 + 0.1 && z > Z0 - 0.1 && z < Z1 + 0.1) return 0; if (x > -7.2 && x < -0.8 && z >= Z1 && z < 15.2) return GROUND * Math.min(1, (z - Z1) / 2.1); if (z > 37.15 && z < 46.85) return ROAD; return GROUND; }
