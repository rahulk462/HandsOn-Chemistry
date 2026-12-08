// Phase 3: thermodynamics. Balance a reaction, estimate ΔH from average bond enthalpies
// (bonds broken minus bonds formed), compare with ΔH° from tabulated ΔHf°, and get ΔS° and
// ΔG = ΔH − TΔS at any temperature.
import bondData from '../data/bondEnthalpies.json';
import thermo from '../data/thermo.json';
import { analyze } from './analyze';
import { preset } from './presets';

export type Species = {
  key: string;
  name: string;
  formula: string;
  state: 'g' | 'l' | 's' | 'aq';
  preset: string | null;
  Hf: number;
  S: number;
  atoms: Record<string, number>;
};

export const SPECIES: Species[] = thermo.species as Species[];
export const species = (key: string): Species => {
  const s = SPECIES.find((x) => x.key === key);
  if (!s) throw new Error(`No species ${key}`);
  return s;
};

export type Term = { key: string; coeff: number };
export type Reaction = { reactants: Term[]; products: Term[] };

const R_GAS = 8.314;

// ---------- balancing ----------
type Frac = { n: number; d: number };
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const fr = (n: number, d = 1): Frac => {
  if (d < 0) (n = -n), (d = -d);
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
};
const fsub = (a: Frac, b: Frac) => fr(a.n * b.d - b.n * a.d, a.d * b.d);
const fmul = (a: Frac, b: Frac) => fr(a.n * b.n, a.d * b.d);
const fdiv = (a: Frac, b: Frac) => fr(a.n * b.d, a.d * b.n);

/**
 * Smallest whole-number coefficients that balance every element, or null when the
 * species given cannot be balanced in exactly one way.
 */
export function balance(reactants: string[], products: string[]): Reaction | null {
  const keys = [...reactants, ...products];
  const els = [...new Set(keys.flatMap((k) => Object.keys(species(k).atoms)))];
  const m = keys.length;
  // matrix rows = elements, columns = species (products negative)
  const A: Frac[][] = els.map((el) => keys.map((k, j) => fr((species(k).atoms[el] ?? 0) * (j < reactants.length ? 1 : -1))));
  // reduced row echelon form
  let row = 0;
  const pivots: number[] = [];
  for (let col = 0; col < m && row < A.length; col++) {
    const p = A.findIndex((r, i) => i >= row && r[col].n !== 0);
    if (p < 0) continue;
    [A[row], A[p]] = [A[p], A[row]];
    const pv = A[row][col];
    A[row] = A[row].map((x) => fdiv(x, pv));
    for (let i = 0; i < A.length; i++) {
      if (i === row || A[i][col].n === 0) continue;
      const f = A[i][col];
      A[i] = A[i].map((x, j) => fsub(x, fmul(f, A[row][j])));
    }
    pivots.push(col);
    row++;
  }
  const free = [...Array(m).keys()].filter((c) => !pivots.includes(c));
  if (free.length !== 1) return null;
  const f = free[0];
  const x: Frac[] = new Array(m).fill(fr(0));
  x[f] = fr(1);
  pivots.forEach((c, r) => (x[c] = fr(-A[r][f].n, A[r][f].d)));
  const lcm = x.reduce((l, v) => (l * v.d) / gcd(l, v.d), 1);
  const ints = x.map((v) => (v.n * lcm) / v.d);
  if (ints.some((v) => v <= 0) && ints.some((v) => v >= 0)) return null;
  const sign = ints[0] < 0 ? -1 : 1;
  const g = ints.reduce((a, b) => gcd(a, b), 0) || 1;
  const c = ints.map((v) => (sign * v) / g);
  return {
    reactants: reactants.map((key, i) => ({ key, coeff: c[i] })),
    products: products.map((key, i) => ({ key, coeff: c[reactants.length + i] })),
  };
}

export function atomBalance(r: Reaction): { element: string; left: number; right: number }[] {
  const count = (terms: Term[], el: string) => terms.reduce((s, t) => s + t.coeff * (species(t.key).atoms[el] ?? 0), 0);
  const els = [...new Set([...r.reactants, ...r.products].flatMap((t) => Object.keys(species(t.key).atoms)))];
  return els.map((element) => ({ element, left: count(r.reactants, element), right: count(r.products, element) }));
}

export const isBalanced = (r: Reaction) => atomBalance(r).every((x) => x.left === x.right);

// ---------- bond enthalpies ----------
export type BondStep = { species: string; bond: string; count: number; each: number; total: number };

const TABLE = bondData.enthalpies as Record<string, number>;

function bondKey(a: string, b: string, order: number) {
  return [a, b].sort().join(['', '-', '=', '#'][order]);
}

/** Bonds in one molecule of a species, grouped by type, with average enthalpies. */
export function bondsOf(key: string): { bond: string; count: number; each: number }[] | null {
  const s = species(key);
  if (!s.preset) return null;
  const mol = preset(s.preset).build();
  const els = new Map(mol.atoms.map((a) => [a.id, a.element]));
  const groups = new Map<string, number>();
  for (const b of mol.bonds) {
    const k = bondKey(els.get(b.a)!, els.get(b.b)!, b.order);
    groups.set(k, (groups.get(k) ?? 0) + 1);
  }
  const out: { bond: string; count: number; each: number }[] = [];
  for (const [bond, count] of groups) {
    const each = key === 'CO2(g)' && bond === 'C=O' ? bondData.special['C=O(CO2)'] : TABLE[bond];
    if (each == null) return null;
    out.push({ bond: pretty(bond), count, each });
  }
  return out;
}

const pretty = (k: string) => k.replace('-', '–').replace('#', '≡');

export type BondEstimate = {
  broken: BondStep[];
  formed: BondStep[];
  sumBroken: number;
  sumFormed: number;
  dH: number;
  /** Why the estimate is not available, if it isn't. */
  unavailable?: string;
  /** Species not in the gas phase, where bond enthalpies are less accurate. */
  nonGas: string[];
};

export function bondEnthalpyEstimate(r: Reaction): BondEstimate {
  let unavailable: string | undefined;
  const steps = (terms: Term[]): BondStep[] =>
    terms.flatMap((t) => {
      const bonds = bondsOf(t.key);
      if (!bonds) {
        unavailable ??= `${species(t.key).formula} has no average bond enthalpies (it is ionic or not in the bond table), so only tabulated ΔHf° values work here.`;
        return [];
      }
      return bonds.map((b) => ({ species: t.key, bond: b.bond, count: b.count * t.coeff, each: b.each, total: b.count * t.coeff * b.each }));
    });
  const broken = steps(r.reactants);
  const formed = steps(r.products);
  const nonGas = [...r.reactants, ...r.products].filter((t) => species(t.key).state !== 'g').map((t) => species(t.key).formula);
  if (unavailable) return { broken: [], formed: [], sumBroken: 0, sumFormed: 0, dH: NaN, unavailable, nonGas };
  const sumBroken = broken.reduce((s, x) => s + x.total, 0);
  const sumFormed = formed.reduce((s, x) => s + x.total, 0);
  return { broken, formed, sumBroken, sumFormed, dH: sumBroken - sumFormed, nonGas };
}

// ---------- tabulated values ----------
export function standardDH(r: Reaction): number {
  const sum = (ts: Term[]) => ts.reduce((s, t) => s + t.coeff * species(t.key).Hf, 0);
  return round1(sum(r.products) - sum(r.reactants));
}

/** ΔS° in J/K. */
export function standardDS(r: Reaction): number {
  const sum = (ts: Term[]) => ts.reduce((s, t) => s + t.coeff * species(t.key).S, 0);
  return round1(sum(r.products) - sum(r.reactants));
}

export function gasMolesChange(r: Reaction): number {
  const n = (ts: Term[]) => ts.reduce((s, t) => s + (species(t.key).state === 'g' ? t.coeff : 0), 0);
  return n(r.products) - n(r.reactants);
}

/** Qualitative sign of ΔS from moles of gas and phase. */
export function entropySign(r: Reaction): { sign: '+' | '−' | '≈ 0'; reason: string } {
  const dn = gasMolesChange(r);
  if (dn > 0) return { sign: '+', reason: `Moles of gas increase (Δn gas = +${dn}), so the particles have more ways to arrange themselves.` };
  if (dn < 0) return { sign: '−', reason: `Moles of gas decrease (Δn gas = ${dn}), so the system becomes more ordered.` };
  return { sign: '≈ 0', reason: 'Moles of gas do not change, so ΔS is small; use tabulated S° values to decide its sign.' };
}

/** ΔG in kJ at temperature T (K), using ΔH in kJ and ΔS in J/K. */
export const deltaG = (dH: number, dS: number, T: number) => dH - (T * dS) / 1000;

/** Temperature (K) where ΔG changes sign, or null when it never does. */
export function crossoverT(dH: number, dS: number): number | null {
  if (dS === 0 || Math.sign(dH) !== Math.sign(dS)) return null;
  return (dH * 1000) / dS;
}

export const equilibriumK = (dG_kJ: number, T: number) => Math.exp((-dG_kJ * 1000) / (R_GAS * T));

const round1 = (x: number) => Math.round(x * 10) / 10;

export function equationText(r: Reaction): string {
  const side = (ts: Term[]) => ts.map((t) => `${t.coeff === 1 ? '' : t.coeff}${species(t.key).formula}(${species(t.key).state})`).join(' + ');
  return `${side(r.reactants)} → ${side(r.products)}`;
}

export type ReactionPreset = { key: string; title: string; reactants: string[]; products: string[]; note?: string };

export const REACTION_PRESETS: ReactionPreset[] = [
  { key: 'ch4', title: 'Methane combustion', reactants: ['CH4(g)', 'O2(g)'], products: ['CO2(g)', 'H2O(g)'] },
  { key: 'nh3', title: 'Ammonia synthesis (Haber process)', reactants: ['N2(g)', 'H2(g)'], products: ['NH3(g)'] },
  { key: 'n2o4', title: 'N₂O₄ ⇌ 2NO₂', reactants: ['N2O4(g)'], products: ['NO2(g)'] },
  { key: 'hcl', title: 'Hydrogen + chlorine', reactants: ['H2(g)', 'Cl2(g)'], products: ['HCl(g)'] },
  { key: 'h2o', title: 'Hydrogen + oxygen', reactants: ['H2(g)', 'O2(g)'], products: ['H2O(g)'] },
  { key: 'c2h4', title: 'Hydrogenation of ethene', reactants: ['C2H4(g)', 'H2(g)'], products: ['C2H6(g)'] },
  { key: 'c3h8', title: 'Propane combustion', reactants: ['C3H8(g)', 'O2(g)'], products: ['CO2(g)', 'H2O(g)'] },
  { key: 'caco3', title: 'Decomposing limestone', reactants: ['CaCO3(s)'], products: ['CaO(s)', 'CO2(g)'], note: 'CaCO₃ and CaO are ionic, so bond enthalpies do not apply; only tabulated ΔHf° values work here.' },
  { key: 'h2o2', title: 'Hydrogen peroxide decomposition', reactants: ['H2O2(l)'], products: ['H2O(l)', 'O2(g)'] },
];
