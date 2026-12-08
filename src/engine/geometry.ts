// 3D embedding: place each atom along the VSEPR directions of its neighbor, choose
// torsions so substituents are anti (staggered single bonds, planar double bonds),
// and, for rings, relax with a small force field so the ring closes.
import { element } from './elements';
import type { ElectronAssignment, Graph } from './lewis';
import type { Vec3 } from './types';
import { add, dot, length, normalize, rotateAbout, rotationBetween, scale, signedAngleAbout, sub } from './vec';
import { relaxDirections, type Domain } from './vsepr';

export type Embedding = {
  positions: Vec3[];
  /** Domains of each atom, with their direction in world space. */
  domains: { domain: Domain; dir: Vec3 }[][];
  /** Local (ideal-relaxed) domain directions, before any ring relaxation. */
  localDirs: Vec3[][];
  hasRing: boolean;
};

// Bond length shrinks with bond order; fractional (resonance) orders interpolate.
const ORDER_FACTOR = [1, 1, 0.87, 0.78];
const orderFactor = (o: number) => {
  const lo = Math.max(1, Math.min(3, Math.floor(o)));
  const hi = Math.min(3, lo + 1);
  const t = Math.max(0, Math.min(1, o - lo));
  return ORDER_FACTOR[lo] * (1 - t) + ORDER_FACTOR[hi] * t;
};
export const LONE_PAIR_DISTANCE = 0.55;

export function bondLength(a: string, b: string, order: number): number {
  return ((element(a).covalentRadius + element(b).covalentRadius) / 100) * orderFactor(order);
}

/**
 * Electron domains of every atom. `orders` may be resonance-averaged (e.g. 4/3 in
 * nitrate), so equivalent bonds repel equally and the shape comes out symmetric.
 */
export function domainsFor(g: Graph, a: ElectronAssignment, orders: number[] = a.orders): Domain[][] {
  const out: Domain[][] = g.elements.map(() => []);
  g.edges.forEach(([i, j], k) => {
    out[i].push({ kind: 'bond', neighbor: j, order: orders[k] });
    out[j].push({ kind: 'bond', neighbor: i, order: orders[k] });
  });
  g.elements.forEach((_, i) => {
    const pairs = Math.floor((a.nonbonding[i] - a.unpaired[i]) / 2);
    for (let p = 0; p < pairs; p++) out[i].push({ kind: 'lone' });
    if (a.unpaired[i]) out[i].push({ kind: 'radical' });
  });
  return out;
}

export function embed(g: Graph, a: ElectronAssignment, orders: number[] = a.orders): Embedding {
  const n = g.elements.length;
  const doms = domainsFor(g, a, orders);
  const local = doms.map((d) => (d.length > 6 ? fallbackDirs(d.length) : relaxDirections(d)));
  const positions: Vec3[] = new Array(n);
  const world: Vec3[][] = new Array(n);
  const placed = new Array(n).fill(false);
  let offsetX = 0;
  const orderOf = (i: number, j: number) => {
    const k = g.edges.findIndex(([x, y]) => (x === i && y === j) || (x === j && y === i));
    return k >= 0 ? orders[k] : 1;
  };

  for (let start = 0; start < n; start++) {
    if (placed[start]) continue;
    // root: the most connected atom of this fragment
    const comp = component(g, start);
    const root = comp.reduce((best, i) => (doms[i].filter((d) => d.kind === 'bond').length > doms[best].filter((d) => d.kind === 'bond').length ? i : best), comp[0]);
    positions[root] = [offsetX, 0, 0];
    world[root] = local[root].map((v) => [...v] as Vec3);
    placed[root] = true;
    const queue = [root];
    while (queue.length) {
      const p = queue.shift()!;
      doms[p].forEach((d, k) => {
        if (d.kind !== 'bond') return;
        const c = d.neighbor!;
        if (placed[c]) return;
        const u = normalize(world[p][k]);
        positions[c] = add(positions[p], scale(u, bondLength(g.elements[p], g.elements[c], orderOf(p, c))));
        const kb = doms[c].findIndex((dc) => dc.kind === 'bond' && dc.neighbor === p);
        const R1 = rotationBetween(local[c][kb], scale(u, -1));
        let dirs = local[c].map(R1);
        // Two atoms that both carry lone pairs (H2O2, N2H4) twist so a bond sits anti to a
        // lone pair, giving the skewed shape rather than a flat trans one.
        const bothLone = orderOf(p, c) === 1 && doms[p].some((x) => x.kind === 'lone') && doms[c].some((x) => x.kind === 'lone');
        const refP = bothLone ? doms[p].findIndex((x) => x.kind === 'lone') : pickReference(doms[p], k);
        const refC = pickReference(doms[c], kb);
        if (refP >= 0 && refC >= 0) {
          const ang = signedAngleAbout(dirs[refC], world[p][refP], u) + Math.PI;
          dirs = dirs.map((v) => rotateAbout(v, u, ang));
        }
        world[c] = dirs;
        placed[c] = true;
        queue.push(c);
      });
    }
    const maxX = Math.max(...comp.map((i) => positions[i][0]));
    offsetX = maxX + 3;
  }

  const hasRing = g.edges.length > n - countComponents(g);
  if (hasRing) relaxRing(g, orders, doms, local, positions, world);
  return {
    positions,
    domains: doms.map((ds, i) => ds.map((domain, k) => ({ domain, dir: world[i][k] }))),
    localDirs: local,
    hasRing,
  };
}

function pickReference(ds: Domain[], exclude: number): number {
  const bond = ds.findIndex((d, i) => i !== exclude && d.kind === 'bond');
  if (bond >= 0) return bond;
  return ds.findIndex((_, i) => i !== exclude);
}

function component(g: Graph, start: number): number[] {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const x = stack.pop()!;
    for (const [i, j] of g.edges) {
      const y = i === x ? j : j === x ? i : -1;
      if (y >= 0 && !seen.has(y)) {
        seen.add(y);
        stack.push(y);
      }
    }
  }
  return [...seen].sort((p, q) => p - q);
}

function countComponents(g: Graph): number {
  const seen = new Set<number>();
  let c = 0;
  for (let i = 0; i < g.elements.length; i++) {
    if (seen.has(i)) continue;
    c++;
    for (const x of component(g, i)) seen.add(x);
  }
  return c;
}

function fallbackDirs(k: number): Vec3[] {
  // Fibonacci sphere; only reached for drawings with more than 6 domains, which validation flags.
  return [...Array(k).keys()].map((i) => {
    const y = 1 - (2 * (i + 0.5)) / k;
    const r = Math.sqrt(1 - y * y);
    const t = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(t) * r, y, Math.sin(t) * r] as Vec3;
  });
}

/** Force-field relaxation used when the molecule has a ring, so the ring can close. */
function relaxRing(g: Graph, orders: number[], doms: Domain[][], local: Vec3[][], positions: Vec3[], world: Vec3[][]) {
  const n = g.elements.length;
  // particles: atoms, then one pseudo-particle per lone/radical domain
  const pts: Vec3[] = positions.map((p) => [...p] as Vec3);
  const domParticle: number[][] = doms.map((ds, i) =>
    ds.map((d, k) => {
      if (d.kind === 'bond') return d.neighbor!;
      pts.push(add(positions[i], scale(world[i][k], LONE_PAIR_DISTANCE)));
      return pts.length - 1;
    }),
  );
  type Spring = { i: number; j: number; d: number; k: number };
  const springs: Spring[] = [];
  const near = new Set<string>();
  const key = (i: number, j: number) => (i < j ? `${i},${j}` : `${j},${i}`);
  const len = (i: number, k: number) => {
    const d = doms[i][k];
    if (d.kind !== 'bond') return LONE_PAIR_DISTANCE;
    const e = g.edges.findIndex(([x, y]) => (x === i && y === d.neighbor) || (y === i && x === d.neighbor));
    return bondLength(g.elements[i], g.elements[d.neighbor!], orders[e]);
  };
  for (let i = 0; i < n; i++) {
    doms[i].forEach((_, k) => {
      springs.push({ i, j: domParticle[i][k], d: len(i, k), k: 4 });
      near.add(key(i, domParticle[i][k]));
    });
    for (let p = 0; p < doms[i].length; p++) {
      for (let q = p + 1; q < doms[i].length; q++) {
        const la = len(i, p);
        const lb = len(i, q);
        const c = dot(local[i][p], local[i][q]);
        const d = Math.sqrt(la * la + lb * lb - 2 * la * lb * c);
        springs.push({ i: domParticle[i][p], j: domParticle[i][q], d, k: 1.5 });
        near.add(key(domParticle[i][p], domParticle[i][q]));
      }
    }
  }
  for (let it = 0; it < 4000; it++) {
    const F: Vec3[] = pts.map(() => [0, 0, 0]);
    for (const s of springs) {
      const v = sub(pts[s.j], pts[s.i]);
      const L = Math.max(length(v), 1e-6);
      const f = s.k * (L - s.d);
      const fv = scale(v, f / L);
      F[s.i] = add(F[s.i], fv);
      F[s.j] = sub(F[s.j], fv);
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (near.has(key(i, j))) continue;
        const v = sub(pts[j], pts[i]);
        const L = Math.max(length(v), 1e-6);
        if (L < 2.4) {
          const fv = scale(v, (0.3 * (L - 2.4)) / L);
          F[i] = add(F[i], fv);
          F[j] = sub(F[j], fv);
        }
      }
    }
    const step = it < 2000 ? 0.05 : 0.02;
    for (let i = 0; i < pts.length; i++) pts[i] = add(pts[i], scale(F[i], step));
  }
  for (let i = 0; i < n; i++) {
    positions[i] = pts[i];
  }
  for (let i = 0; i < n; i++) {
    world[i] = doms[i].map((_, k) => normalize(sub(pts[domParticle[i][k]], pts[i])));
  }
}
