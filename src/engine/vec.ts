import type { Vec3 } from './types';

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3): number => Math.sqrt(dot(a, a));
export const normalize = (a: Vec3): Vec3 => {
  const l = length(a);
  return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l);
};
export const angleDeg = (a: Vec3, b: Vec3): number => {
  const c = dot(normalize(a), normalize(b));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
};

/** Rotate v about a unit axis by angle (radians), Rodrigues' formula. */
export function rotateAbout(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
}

/** A rotation (as a function) taking unit vector `from` onto unit vector `to`. */
export function rotationBetween(from: Vec3, to: Vec3): (v: Vec3) => Vec3 {
  const f = normalize(from);
  const t = normalize(to);
  const c = dot(f, t);
  if (c > 1 - 1e-9) return (v) => v;
  if (c < -1 + 1e-9) {
    // 180 degrees: any axis perpendicular to f
    let axis = cross(f, [1, 0, 0]);
    if (length(axis) < 1e-6) axis = cross(f, [0, 1, 0]);
    axis = normalize(axis);
    return (v) => rotateAbout(v, axis, Math.PI);
  }
  const axis = normalize(cross(f, t));
  const ang = Math.acos(c);
  return (v) => rotateAbout(v, axis, ang);
}

/** Signed angle from a to b around axis (all projected onto the plane perpendicular to axis). */
export function signedAngleAbout(a: Vec3, b: Vec3, axis: Vec3): number {
  const pa = sub(a, scale(axis, dot(a, axis)));
  const pb = sub(b, scale(axis, dot(b, axis)));
  return Math.atan2(dot(cross(pa, pb), axis), dot(pa, pb));
}
