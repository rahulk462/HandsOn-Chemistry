// VSEPR: count electron domains around each atom, name the shape, and find the
// domain directions with a small repulsion solver on a unit sphere. Lone pairs push
// harder than bonding pairs, so H2O relaxes to about 104.5 degrees without hard-coding it.
import type { Vec3 } from './types';
import { add, angleDeg, dot, normalize, scale, sub } from './vec';

export type DomainKind = 'bond' | 'lone' | 'radical';
export type Domain = { kind: DomainKind; neighbor?: number; order?: number };

export type RepulsionParams = {
  lone: number;
  radical: number;
  bond: number;
  /** Extra strength per extra bond order (double bonds hold more electron density). */
  multiple: number;
  /** Distance exponent for bond-bond repulsion. */
  exponent: number;
  /** Distance exponent for any pair involving a lone pair (longer-ranged). */
  loneExponent: number;
};

/**
 * Repulsion parameters, one set per family of parent geometries. They are tuned once
 * against textbook angles (tests/vsepr.test.ts): up to 4 domains so that H2O is about
 * 104.5 and NH3 about 107 degrees; 5-6 domains so that SF4, ClF3 and BrF5 bend the
 * way the textbook says (axial bonds lean away from the lone pairs, angles below 90).
 */
export const REPULSION: { small: RepulsionParams; large: RepulsionParams } = {
  small: { lone: 1.03, radical: 0.35, bond: 1, multiple: 0.3, exponent: 4, loneExponent: 1.5 },
  large: { lone: 1.6, radical: 0.6, bond: 1, multiple: 0.08, exponent: 6, loneExponent: 1 },
};

export function paramsFor(domainCount: number): RepulsionParams {
  return domainCount >= 5 ? REPULSION.large : REPULSION.small;
}

export function strength(d: Domain, P: RepulsionParams = REPULSION.small): number {
  if (d.kind === 'lone') return P.lone;
  if (d.kind === 'radical') return P.radical;
  return P.bond + P.multiple * ((d.order ?? 1) - 1);
}

const T = Math.sqrt(1 / 3);
const TEMPLATES: Record<number, { dirs: Vec3[]; loneFirst: number[] }> = {
  1: { dirs: [[1, 0, 0]], loneFirst: [0] },
  2: { dirs: [[1, 0, 0], [-1, 0, 0]], loneFirst: [0, 1] },
  3: {
    dirs: [[0, 1, 0], [-Math.sqrt(3) / 2, -0.5, 0], [Math.sqrt(3) / 2, -0.5, 0]],
    loneFirst: [0, 1, 2],
  },
  4: {
    dirs: [[T, T, T], [T, -T, -T], [-T, T, -T], [-T, -T, T]],
    loneFirst: [0, 1, 2, 3],
  },
  5: {
    // axial 0,1; equatorial 2,3,4. Lone pairs go equatorial first (less 90-degree crowding).
    dirs: [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [-0.5, -Math.sqrt(3) / 2, 0]],
    loneFirst: [2, 3, 4, 0, 1],
  },
  6: {
    // Two lone pairs go trans to each other (square planar XeF4).
    dirs: [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]],
    loneFirst: [0, 1, 2, 4, 3, 5],
  },
};

/** Ideal (parent geometry) directions, with lone pairs placed in their preferred slots. */
export function idealDirections(domains: Domain[]): Vec3[] {
  const n = domains.length;
  if (n === 0) return [];
  const t = TEMPLATES[Math.min(n, 6)];
  if (!t || n > 6) throw new Error(`VSEPR supports up to 6 electron domains, got ${n}`);
  const out: Vec3[] = new Array(n);
  const used = new Set<number>();
  const lone = domains.map((d, i) => (d.kind === 'bond' ? -1 : i)).filter((i) => i >= 0);
  // Stronger non-bonding domains get the best slots first.
  lone.sort((i, j) => strength(domains[j], paramsFor(n)) - strength(domains[i], paramsFor(n)));
  let slot = 0;
  for (const i of lone) {
    while (used.has(t.loneFirst[slot])) slot++;
    out[i] = t.dirs[t.loneFirst[slot]];
    used.add(t.loneFirst[slot]);
  }
  // Bonds fill the remaining slots; multiple bonds take equatorial slots before single bonds.
  const bonds = domains.map((d, i) => (d.kind === 'bond' ? i : -1)).filter((i) => i >= 0);
  bonds.sort((i, j) => (domains[j].order ?? 1) - (domains[i].order ?? 1));
  const free = t.loneFirst.filter((s) => !used.has(s));
  bonds.forEach((i, k) => (out[i] = t.dirs[free[k]]));
  return out.map((v) => [...v] as Vec3);
}

/** Relax domain directions on the unit sphere under pairwise repulsion. */
export function relaxDirections(domains: Domain[], iterations = 600): Vec3[] {
  let dirs = idealDirections(domains);
  const n = dirs.length;
  if (n <= 2) return dirs;
  const P = paramsFor(n);
  const s = domains.map((d) => strength(d, P));
  const isLone = domains.map((d) => d.kind !== 'bond');
  for (let it = 0; it < iterations; it++) {
    const forces: Vec3[] = dirs.map(() => [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = sub(dirs[i], dirs[j]);
        const r2 = Math.max(dot(d, d), 1e-6);
        const p = isLone[i] || isLone[j] ? P.loneExponent : P.exponent;
        const f = (s[i] * s[j] * p) / Math.pow(r2, p / 2 + 1);
        forces[i] = add(forces[i], scale(d, f));
        forces[j] = add(forces[j], scale(d, -f));
      }
    }
    const step = 0.02;
    dirs = dirs.map((v, i) => {
      const f = forces[i];
      const tangential = sub(f, scale(v, dot(f, v)));
      return normalize(add(v, scale(tangential, step)));
    });
  }
  return dirs;
}

export type ShapeInfo = {
  bonding: number;
  nonbonding: number;
  domains: number;
  electronGeometry: string;
  shape: string;
  /** Textbook angle(s) for the parent geometry. */
  idealAngles: string;
  hybridization: string | null;
};

const ELECTRON_GEOMETRY: Record<number, string> = {
  1: 'linear',
  2: 'linear',
  3: 'trigonal planar',
  4: 'tetrahedral',
  5: 'trigonal bipyramidal',
  6: 'octahedral',
};

const SHAPES: Record<string, string> = {
  '1,0': 'linear',
  '1,1': 'linear',
  '1,2': 'linear',
  '1,3': 'linear',
  '2,0': 'linear',
  '3,0': 'trigonal planar',
  '2,1': 'bent',
  '4,0': 'tetrahedral',
  '3,1': 'trigonal pyramidal',
  '2,2': 'bent',
  '5,0': 'trigonal bipyramidal',
  '4,1': 'seesaw',
  '3,2': 'T-shaped',
  '2,3': 'linear',
  '6,0': 'octahedral',
  '5,1': 'square pyramidal',
  '4,2': 'square planar',
  '0,1': 'single atom',
  '0,0': 'single atom',
};

const IDEAL: Record<number, string> = {
  2: '180°',
  3: '120°',
  4: '109.5°',
  5: '90° and 120°',
  6: '90°',
};

export function shapeInfo(bonding: number, nonbonding: number): ShapeInfo {
  const domains = bonding + nonbonding;
  const shape = SHAPES[`${bonding},${nonbonding}`] ?? (bonding === 0 ? 'single atom' : 'unknown');
  return {
    bonding,
    nonbonding,
    domains,
    electronGeometry: ELECTRON_GEOMETRY[domains] ?? '—',
    shape,
    idealAngles: bonding >= 2 ? IDEAL[domains] ?? '—' : '—',
    // The roadmap keeps hybridization to sp/sp2/sp3 labels.
    hybridization: bonding >= 1 && domains >= 2 && domains <= 4 ? ['sp', 'sp²', 'sp³'][domains - 2] : null,
  };
}

/** All bond-bond angles at a center, from its domain directions. */
export function bondAngles(domains: Domain[], dirs: Vec3[]): { i: number; j: number; angle: number }[] {
  const out: { i: number; j: number; angle: number }[] = [];
  for (let a = 0; a < domains.length; a++) {
    for (let b = a + 1; b < domains.length; b++) {
      if (domains[a].kind === 'bond' && domains[b].kind === 'bond') {
        out.push({ i: domains[a].neighbor!, j: domains[b].neighbor!, angle: angleDeg(dirs[a], dirs[b]) });
      }
    }
  }
  return out;
}
