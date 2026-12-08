// Lewis structures: electron bookkeeping, formal charge, validation and resonance.
import { element, en, maxBondOrderSum, octetRule, valence } from './elements';
import type { BondOrder, MoleculeInput } from './types';

export type Graph = {
  elements: string[];
  /** Bonds as index pairs into `elements`. */
  edges: [number, number][];
  charge: number;
};

export type ElectronAssignment = {
  orders: BondOrder[];
  /** Nonbonding electrons on each atom (lone-pair electrons plus any unpaired one). */
  nonbonding: number[];
  unpaired: number[];
  formalCharge: number[];
  /** Electrons that could not be placed anywhere (structure is impossible). */
  leftover: number;
  /** Electrons around each atom: 2 x bond-order sum + nonbonding. */
  around: number[];
};

export type Problem = { level: 'error' | 'warning'; atom?: number; message: string };

export function toGraph(mol: MoleculeInput): Graph {
  const index = new Map(mol.atoms.map((a, i) => [a.id, i]));
  return {
    elements: mol.atoms.map((a) => a.element),
    edges: mol.bonds.map((b) => [index.get(b.a)!, index.get(b.b)!]),
    charge: mol.charge,
  };
}

export function totalValenceElectrons(g: Graph): number {
  return g.elements.reduce((s, el) => s + valence(el), 0) - g.charge;
}

function degrees(g: Graph): number[] {
  const d = g.elements.map(() => 0);
  for (const [a, b] of g.edges) {
    d[a]++;
    d[b]++;
  }
  return d;
}

/**
 * Fill in nonbonding electrons for a fixed set of bond orders, the way students are
 * taught: complete the octets of the outer atoms first (most electronegative first),
 * then the central atoms, then put any extra pairs on central atoms that can expand
 * their octet (period 3 and below). An odd electron goes to the least electronegative
 * atom still short of an octet.
 */
export function assignElectrons(g: Graph, orders: BondOrder[]): ElectronAssignment {
  const n = g.elements.length;
  const S = new Array(n).fill(0);
  g.edges.forEach(([a, b], i) => {
    S[a] += orders[i];
    S[b] += orders[i];
  });
  const deg = degrees(g);
  const rules = g.elements.map(octetRule);
  const total = totalValenceElectrons(g);
  const bonding = 2 * orders.reduce((s, o) => s + o, 0);
  let remaining = total - bonding;
  const nonbonding = new Array(n).fill(0);
  const unpaired = new Array(n).fill(0);
  let leftover = 0;

  if (remaining < 0) {
    leftover = remaining; // negative: not enough electrons for the bonds drawn
    remaining = 0;
  }
  const odd = remaining % 2 === 1;
  let pool = odd ? remaining - 1 : remaining;

  const order = [...Array(n).keys()].sort((i, j) => {
    const ti = deg[i] <= 1 ? 0 : 1;
    const tj = deg[j] <= 1 ? 0 : 1;
    if (ti !== tj) return ti - tj;
    return en(g.elements[j]) - en(g.elements[i]);
  });
  // Phase A: complete octets (or duets), outer atoms first.
  for (const i of order) {
    const need = Math.max(0, rules[i].target - 2 * S[i]);
    const give = Math.min(need - (need % 2), pool);
    nonbonding[i] += give;
    pool -= give;
  }
  // Group 13/2 atoms may still take a pair to reach 8 (e.g. never needed for BF3, but
  // keeps exotic user drawings consistent) only after everyone else is satisfied.
  // Phase B: extra pairs onto atoms that can expand, most-bonded (central) first.
  if (pool > 0) {
    const expanders = [...Array(n).keys()]
      .filter((i) => rules[i].canExpand)
      .sort((i, j) => deg[j] - deg[i] || en(g.elements[i]) - en(g.elements[j]));
    for (const i of expanders) {
      while (pool > 0 && 2 * S[i] + nonbonding[i] + 2 <= rules[i].max && deg[i] + (nonbonding[i] + 2) / 2 <= 6) {
        nonbonding[i] += 2;
        pool -= 2;
      }
    }
  }
  if (pool > 0) {
    // Groups 1/2/13 may take a pair up to an octet as a last resort.
    for (const i of order) {
      while (pool > 0 && 2 * S[i] + nonbonding[i] + 2 <= rules[i].max) {
        nonbonding[i] += 2;
        pool -= 2;
      }
    }
  }
  leftover += pool;
  if (odd) {
    const candidates = [...Array(n).keys()]
      .filter((i) => g.elements[i] !== 'H' && 2 * S[i] + nonbonding[i] + 1 <= rules[i].max)
      .sort((i, j) => {
        const si = 2 * S[i] + nonbonding[i] < rules[i].target ? 0 : 1;
        const sj = 2 * S[j] + nonbonding[j] < rules[j].target ? 0 : 1;
        return si - sj || en(g.elements[i]) - en(g.elements[j]);
      });
    if (candidates.length) {
      nonbonding[candidates[0]] += 1;
      unpaired[candidates[0]] = 1;
    } else leftover += 1;
  }
  const formalCharge = g.elements.map((el, i) => valence(el) - nonbonding[i] - S[i]);
  const around = S.map((s, i) => 2 * s + nonbonding[i]);
  return { orders, nonbonding, unpaired, formalCharge, leftover, around };
}

/**
 * AP ranking key: complete octets, then fewest formal charges, then negative charge on
 * the most electronegative atoms, then the fewest electrons beyond an octet.
 */
export function score(g: Graph, a: ElectronAssignment): [number, number, number, number] {
  let deficit = 0;
  a.around.forEach((e, i) => {
    const r = octetRule(g.elements[i]);
    if (r.mustFill) deficit += Math.max(0, r.target - e);
  });
  const fcSum = a.formalCharge.reduce((s, f) => s + Math.abs(f), 0);
  const enTerm = a.formalCharge.reduce((s, f, i) => s + f * en(g.elements[i]), 0);
  const expansion = a.around.reduce((s, e) => s + Math.max(0, e - 8), 0);
  return [deficit, fcSum, enTerm, expansion];
}

function isPossible(g: Graph, a: ElectronAssignment): boolean {
  if (a.leftover !== 0) return false;
  return a.around.every((e, i) => e <= octetRule(g.elements[i]).max);
}

export type LewisResult = {
  /** All equally good resonance forms (major contributors), best first. */
  forms: ElectronAssignment[];
  /** Average bond order over the major forms. */
  averageOrders: number[];
  /** Average formal charge over the major forms. */
  averageFormalCharge: number[];
  searched: number;
  truncated: boolean;
};

const EPS = 1e-6;
const MAX_SEARCH = 250_000;

/** Search every bond-order assignment of the skeleton and keep the best-ranked Lewis structures. */
export function bestLewis(g: Graph): LewisResult | null {
  const total = totalValenceElectrons(g);
  if (total < 2 * g.edges.length || g.elements.length === 0) return null;
  const caps = g.elements.map(maxBondOrderSum);
  const fixed = g.edges.map(([a, b]) => element(g.elements[a]).period === 1 || element(g.elements[b]).period === 1 || caps[a] === 1 || caps[b] === 1);
  const free = g.edges.map((_, i) => i).filter((i) => !fixed[i]);
  const orders: BondOrder[] = g.edges.map(() => 1);
  const S = new Array(g.elements.length).fill(0);
  for (const [a, b] of g.edges) {
    S[a]++;
    S[b]++;
  }
  if (S.some((s, i) => s > caps[i])) return null;

  let best: ElectronAssignment[] = [];
  let bestKey: number[] | null = null;
  let searched = 0;
  let truncated = false;
  let bondTotal = g.edges.length;

  const consider = () => {
    searched++;
    const a = assignElectrons(g, [...orders]);
    if (!isPossible(g, a)) return;
    const key = score(g, a);
    const cmp = bestKey ? compareKey(key, bestKey) : -1;
    if (cmp < 0) {
      bestKey = key;
      best = [a];
    } else if (cmp === 0 && best.length < 24) best.push(a);
  };

  const dfs = (k: number) => {
    if (searched >= MAX_SEARCH) {
      truncated = true;
      return;
    }
    if (k === free.length) return consider();
    const i = free[k];
    const [a, b] = g.edges[i];
    for (let o = 1 as number; o <= 3; o++) {
      const extra = o - 1;
      if (S[a] + extra > caps[a] || S[b] + extra > caps[b]) break;
      if (2 * (bondTotal + extra) > total) break;
      orders[i] = o as BondOrder;
      S[a] += extra;
      S[b] += extra;
      bondTotal += extra;
      dfs(k + 1);
      S[a] -= extra;
      S[b] -= extra;
      bondTotal -= extra;
    }
    orders[i] = 1;
  };
  dfs(0);
  if (!best.length) return null;
  const averageOrders = g.edges.map((_, i) => best.reduce((s, f) => s + f.orders[i], 0) / best.length);
  const averageFormalCharge = g.elements.map((_, i) => best.reduce((s, f) => s + f.formalCharge[i], 0) / best.length);
  return { forms: best, averageOrders, averageFormalCharge, searched, truncated };
}

function compareKey(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > EPS) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

/** Check a student-drawn structure and explain what is wrong with it, in AP terms. */
export function validate(g: Graph, a: ElectronAssignment): Problem[] {
  const problems: Problem[] = [];
  const total = totalValenceElectrons(g);
  const bonding = 2 * a.orders.reduce((s, o) => s + o, 0);
  if (bonding > total) {
    problems.push({
      level: 'error',
      message: `The bonds drawn use ${bonding} electrons, but the molecule only has ${total} valence electrons. Remove a bond or lower a bond order.`,
    });
  }
  if (a.leftover > 0) {
    problems.push({
      level: 'error',
      message: `${a.leftover} electron${a.leftover > 1 ? 's' : ''} could not be placed without breaking the octet rule. Check the skeleton or the overall charge.`,
    });
  }
  a.around.forEach((e, i) => {
    const el = g.elements[i];
    const r = octetRule(el);
    const ed = element(el);
    if (e > r.max) {
      const why =
        ed.period === 1
          ? `${el} can hold only 2 electrons (one bond).`
          : ed.period === 2
            ? `${el} is in period 2 and has no d-orbitals, so it cannot expand its octet.`
            : `${el} would need more than 6 electron domains.`;
      problems.push({ level: 'error', atom: i, message: `${el} has ${e} electrons around it. ${why}` });
    } else if (r.mustFill && e < r.target) {
      problems.push({
        level: a.unpaired[i] ? 'warning' : 'error',
        atom: i,
        message: a.unpaired[i]
          ? `${el} has ${e} electrons: an odd-electron species (free radical) cannot give every atom an octet.`
          : `${el} has only ${e} electrons around it. Try a double or triple bond to complete its octet.`,
      });
    } else if (e > 8) {
      problems.push({ level: 'warning', atom: i, message: `${el} has an expanded octet (${e} electrons). This is allowed for period 3 and below.` });
    } else if (!r.mustFill && e < 8 && e > 0 && g.elements.length > 1) {
      problems.push({ level: 'warning', atom: i, message: `${el} has an incomplete octet (${e} electrons), which is normal for ${element(el).name.toLowerCase()}.` });
    }
  });
  return problems;
}
