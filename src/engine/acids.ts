// Phase 4: acids, bases and equilibrium. Structure-based acid strength (conjugate-base
// stability), Ka/pH with an ICE table, buffers and a simulated titration curve.
import acidData from '../data/acids.json';
import { analyze, withBestOrders, type Analysis } from './analyze';
import { element, en } from './elements';
import type { MoleculeInput } from './types';

export type AcidEntry = { key: string; name: string; formula: string; Ka: number | 'strong'; preset: string | null; base: string };
export const ACIDS: AcidEntry[] = acidData.acids as AcidEntry[];
export const acid = (key: string) => {
  const a = ACIDS.find((x) => x.key === key);
  if (!a) throw new Error(`No acid ${key}`);
  return a;
};

export const KW = 1.0e-14;

// ---------- deprotonation ----------
const HETERO = new Set(['N', 'O', 'F', 'S', 'Cl', 'Br', 'I', 'P', 'Se', 'Te']);

/** Ids of H atoms, most acidic first: H on heteroatoms before H on carbon, then by conjugate-base stability. */
export function acidicHydrogens(mol: MoleculeInput): string[] {
  const hs = mol.atoms.filter((a) => a.element === 'H');
  const partner = (h: string) => {
    const b = mol.bonds.find((x) => x.a === h || x.b === h);
    if (!b) return null;
    return mol.atoms.find((a) => a.id === (b.a === h ? b.b : b.a)) ?? null;
  };
  const scored = hs
    .map((h) => {
      const p = partner(h.id);
      if (!p) return null;
      let stability = -Infinity;
      try {
        stability = -baseStability(analyze(conjugateBase(mol, h.id))).maxNegative;
      } catch {
        /* skip */
      }
      return { id: h.id, hetero: HETERO.has(p.element) ? 1 : 0, period: element(p.element).period, en: en(p.element), stability };
    })
    .filter((x): x is NonNullable<typeof x> => !!x && Number.isFinite(x.stability));
  scored.sort((a, b) => b.hetero - a.hetero || b.period - a.period || b.en - a.en || b.stability - a.stability);
  return scored.map((s) => s.id);
}

/** Remove one H⁺: drop the H atom, lower the charge by 1, and redraw the best Lewis structure. */
export function conjugateBase(mol: MoleculeInput, hId: string): MoleculeInput {
  return withBestOrders({
    ...mol,
    name: mol.name ? `${mol.name} (conjugate base)` : undefined,
    charge: mol.charge - 1,
    atoms: mol.atoms.filter((a) => a.id !== hId),
    bonds: mol.bonds.filter((b) => b.a !== hId && b.b !== hId),
  });
}

// ---------- charge distribution (Gasteiger–Marsili, seeded with resonance-averaged formal charges) ----------
type Params = [number, number, number];
const GASTEIGER: Record<string, Params | Record<number, Params>> = {
  H: [7.17, 6.24, -0.56],
  C: { 4: [7.98, 9.18, 1.88], 3: [8.79, 9.32, 1.51], 2: [10.39, 9.45, 0.73] },
  N: { 4: [11.54, 10.82, 1.36], 3: [12.87, 11.15, 0.85], 2: [15.68, 11.7, -0.27] },
  O: { 4: [14.18, 12.92, 1.39], 3: [17.07, 13.79, 0.47], 2: [17.07, 13.79, 0.47] },
  F: [14.66, 13.85, 2.31],
  Cl: [11.0, 9.69, 1.35],
  Br: [10.08, 8.47, 1.16],
  I: [9.9, 7.96, 0.96],
  S: [10.14, 9.13, 1.38],
  P: [8.9, 8.24, 0.96],
};

function params(el: string, domains: number, piBonded: boolean): Params {
  const g = GASTEIGER[el];
  if (!g) {
    const x = en(el) * 4;
    return [x, x, 0];
  }
  if (Array.isArray(g)) return g;
  const key = piBonded ? Math.min(3, Math.max(2, domains)) : Math.max(2, Math.min(4, domains));
  return g[key] ?? g[4];
}

/** Partial charges that show where a negative charge sits and how electronegative neighbours pull on it. */
export function chargeDistribution(a: Analysis): number[] {
  const g = a.graph;
  const avgFC = a.lewis && a.currentForm >= 0 ? a.lewis.averageFormalCharge : a.assignment.formalCharge;
  const avgOrders = a.lewis && a.currentForm >= 0 ? a.lewis.averageOrders : a.assignment.orders;
  const n = g.elements.length;
  const doms = g.elements.map((_, i) => {
    const deg = g.edges.filter(([x, y]) => x === i || y === i).length;
    return deg + Math.ceil(a.assignment.nonbonding[i] / 2);
  });
  const pi = g.elements.map((_, i) => g.edges.some(([x, y], k) => (x === i || y === i) && avgOrders[k] > 1.01));
  const P = g.elements.map((el, i) => params(el, doms[i], pi[i]));
  const q = avgFC.map((f) => f);
  for (let k = 1; k <= 6; k++) {
    const chi = q.map((qi, i) => P[i][0] + P[i][1] * qi + P[i][2] * qi * qi);
    const dq = new Array(n).fill(0);
    for (const [i, j] of g.edges) {
      const [lo, hi] = chi[i] <= chi[j] ? [i, j] : [j, i];
      const plus = g.elements[lo] === 'H' ? 20.02 : P[lo][0] + P[lo][1] + P[lo][2];
      const t = ((chi[hi] - chi[lo]) / plus) * Math.pow(0.5, k);
      dq[lo] += t;
      dq[hi] -= t;
    }
    for (let i = 0; i < n; i++) q[i] += dq[i];
  }
  return q;
}

export type BaseStability = {
  /** Size of the most negative partial charge on any atom (smaller = charge more spread out = more stable). */
  maxNegative: number;
  atom: number;
  resonanceForms: number;
  charges: number[];
};

export function baseStability(a: Analysis): BaseStability {
  const charges = chargeDistribution(a);
  let atom = 0;
  charges.forEach((q, i) => q < charges[atom] && (atom = i));
  return { maxNegative: -charges[atom], atom, resonanceForms: a.lewis?.forms.length ?? 1, charges };
}

// ---------- comparing two acids ----------
export type AcidComparison = {
  stronger: 0 | 1;
  factor: 'size' | 'electronegativity' | 'resonance' | 'inductive';
  explanation: string;
  bases: { mol: MoleculeInput; analysis: Analysis; stability: BaseStability; acidicAtom: string }[];
};

export function compareAcids(molA: MoleculeInput, molB: MoleculeInput, names: [string, string]): AcidComparison {
  const bases = [molA, molB].map((m) => {
    const h = acidicHydrogens(m)[0];
    const b = m.bonds.find((x) => x.a === h || x.b === h)!;
    const acidicAtom = m.atoms.find((x) => x.id === (b.a === h ? b.b : b.a))!.element;
    const mol = conjugateBase(m, h);
    const analysis = analyze(mol);
    return { mol, analysis, stability: baseStability(analysis), acidicAtom, name: '' };
  });
  const [x, y] = bases;
  const ex = element(x.acidicAtom);
  const ey = element(y.acidicAtom);
  let stronger: 0 | 1;
  let factor: AcidComparison['factor'];
  let explanation: string;
  if (x.acidicAtom !== y.acidicAtom && ex.group === ey.group) {
    stronger = ex.period > ey.period ? 0 : 1;
    const big = stronger === 0 ? x : y;
    const small = stronger === 0 ? y : x;
    factor = 'size';
    explanation = `The H is bonded to ${big.acidicAtom} in ${names[stronger]} and to ${small.acidicAtom} in ${names[1 - stronger]}. ${big.acidicAtom} is a larger atom, so its bond to H is longer and weaker, and the negative charge of its conjugate base is spread over a larger volume. ${names[stronger]} is the stronger acid.`;
  } else if (x.acidicAtom !== y.acidicAtom) {
    stronger = en(x.acidicAtom) > en(y.acidicAtom) ? 0 : 1;
    const hi = stronger === 0 ? x : y;
    const lo = stronger === 0 ? y : x;
    factor = 'electronegativity';
    explanation = `${hi.acidicAtom} is more electronegative than ${lo.acidicAtom} (and in the same period), so it holds the negative charge of the conjugate base more comfortably. ${names[stronger]} is the stronger acid.`;
  } else if (x.stability.resonanceForms !== y.stability.resonanceForms) {
    stronger = x.stability.resonanceForms > y.stability.resonanceForms ? 0 : 1;
    const r = stronger === 0 ? x : y;
    factor = 'resonance';
    explanation = `The conjugate base of ${names[stronger]} has ${r.stability.resonanceForms} resonance structures, so its negative charge is shared over several atoms (about ${r.stability.maxNegative.toFixed(2)} on each oxygen instead of a full charge on one). A more spread-out charge means a more stable base and a stronger acid.`;
  } else {
    stronger = x.stability.maxNegative < y.stability.maxNegative ? 0 : 1;
    factor = 'inductive';
    explanation = `Both conjugate bases have the same resonance, but electronegative atoms near the charged end of ${names[stronger]} pull electron density toward themselves (the inductive effect). The most negative atom carries ${Math.min(x.stability.maxNegative, y.stability.maxNegative).toFixed(2)} instead of ${Math.max(x.stability.maxNegative, y.stability.maxNegative).toFixed(2)}, so the base is more stable and the acid is stronger.`;
  }
  return { stronger, factor, explanation, bases: bases.map(({ mol, analysis, stability, acidicAtom }) => ({ mol, analysis, stability, acidicAtom })) };
}

export const FACTOR_PRESETS: { factor: AcidComparison['factor']; title: string; pair: [string, string] }[] = [
  { factor: 'size', title: 'Bond strength and atom size', pair: ['HF', 'HI'] },
  { factor: 'electronegativity', title: 'Electronegativity', pair: ['H2O', 'HF'] },
  { factor: 'resonance', title: 'Resonance', pair: ['C2H5OH', 'CH3COOH'] },
  { factor: 'inductive', title: 'Inductive effect', pair: ['CH3COOH', 'CCl3COOH'] },
];

// ---------- Ka and pH ----------
export const pKa = (Ka: number) => -Math.log10(Ka);

export type ICE = {
  initial: { HA: number; H: number; A: number };
  change: string;
  equilibrium: { HA: number; H: number; A: number };
  x: number;
  xApprox: number;
  approxOk: boolean;
  percentIonized: number;
  pH: number;
};

/** Weak acid HA at concentration C: solve Ka = x²/(C − x) exactly (water's H⁺ is included when it matters). */
export function weakAcidICE(Ka: number, C: number): ICE {
  // exact: [H+] from charge balance h = Ka*C/(Ka+h) + Kw/h, solved by bisection in log space
  const h = solveH((hh) => hh - (Ka * C) / (Ka + hh) - KW / hh);
  const x = (Ka * C) / (Ka + h); // [A-]
  const xApprox = Math.sqrt(Ka * C);
  return {
    initial: { HA: C, H: 0, A: 0 },
    change: '−x, +x, +x',
    equilibrium: { HA: C - x, H: h, A: x },
    x,
    xApprox,
    approxOk: xApprox / C < 0.05,
    percentIonized: (100 * x) / C,
    pH: -Math.log10(h),
  };
}

export function strongAcidPH(C: number): number {
  const h = solveH((hh) => hh - C - KW / hh);
  return -Math.log10(h);
}

/** Find [H+] where f changes sign (f increasing in h), between 1e-15 and 10 M. */
export function solveH(f: (h: number) => number): number {
  let lo = -15;
  let hi = 1;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (f(Math.pow(10, mid)) > 0) hi = mid;
    else lo = mid;
  }
  return Math.pow(10, (lo + hi) / 2);
}

// ---------- buffers ----------
export type BufferState = { HA: number; A: number; volumeL: number };

/** pH of a buffer (or any HA/A⁻ mixture) from the exact charge balance. */
export function mixturePH(Ka: number, HA: number, A: number, volumeL: number, extraStrongAcid = 0, extraStrongBase = 0): number {
  const Ct = (HA + A) / volumeL;
  const Na = (A + extraStrongBase) / volumeL; // spectator cation from the salt and added base
  const Cl = extraStrongAcid / volumeL;
  const h = solveH((hh) => hh + Na - (Ct * Ka) / (Ka + hh) - KW / hh - Cl);
  return -Math.log10(h);
}

/** Add strong acid (mol, positive) or strong base (mol, negative) to a buffer: the stoichiometric step first. */
export function addToBuffer(s: BufferState, molH: number): { state: BufferState; excessH: number; excessOH: number } {
  if (molH >= 0) {
    const used = Math.min(molH, s.A);
    return { state: { ...s, HA: s.HA + used, A: s.A - used }, excessH: molH - used, excessOH: 0 };
  }
  const oh = -molH;
  const used = Math.min(oh, s.HA);
  return { state: { ...s, HA: s.HA - used, A: s.A + used }, excessH: 0, excessOH: oh - used };
}

export const hendersonPH = (Ka: number, HA: number, A: number) => pKa(Ka) + Math.log10(A / HA);

// ---------- titration ----------
export type TitrationPoint = { v: number; pH: number };

/** Titrate Va mL of acid (Ka or strong) at Ca M with NaOH at Cb M. */
export function titrationCurve(Ka: number | 'strong', Ca: number, Va: number, Cb: number, maxV = 2): { points: TitrationPoint[]; veq: number; halfPH: number | null; eqPH: number } {
  const veq = (Ca * Va) / Cb;
  const pHAt = (v: number) => {
    const V = (Va + v) / 1000;
    const Ct = (Ca * Va) / 1000 / V;
    const Na = (Cb * v) / 1000 / V;
    const h = solveH((hh) => hh + Na - (Ka === 'strong' ? Ct : (Ct * Ka) / (Ka + hh)) - KW / hh);
    return -Math.log10(h);
  };
  const vmax = veq * maxV;
  const points: TitrationPoint[] = [];
  for (let i = 0; i <= 240; i++) {
    const v = (vmax * i) / 240;
    points.push({ v, pH: pHAt(v) });
  }
  return { points, veq, halfPH: Ka === 'strong' ? null : pHAt(veq / 2), eqPH: pHAt(veq) };
}

export function titrationPH(Ka: number | 'strong', Ca: number, Va: number, Cb: number, v: number): number {
  const V = (Va + v) / 1000;
  const Ct = (Ca * Va) / 1000 / V;
  const Na = (Cb * v) / 1000 / V;
  const h = solveH((hh) => hh + Na - (Ka === 'strong' ? Ct : (Ct * Ka) / (Ka + hh)) - KW / hh);
  return -Math.log10(h);
}
