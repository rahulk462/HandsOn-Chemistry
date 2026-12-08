// Phase 2: intermolecular forces. Detects which forces act between molecules of a
// substance (or between two different species) and ranks substances by boiling point
// with an explanation in AP terms. It ranks; it does not predict boiling points.
import type { Analysis } from './analyze';
import { element } from './elements';
import type { Vec3 } from './types';
import { add, dot, length, normalize, rotateAbout, rotationBetween, scale, sub } from './vec';

export type ForceKind = 'london' | 'dipole' | 'hbond' | 'ion-dipole' | 'ionic';

export type Force = { kind: ForceKind; label: string; detail: string };

export type IMFProfile = {
  electrons: number;
  dipole: number;
  polar: boolean;
  charge: number;
  /** H atoms bonded to N, O or F. */
  donors: number;
  /** Lone pairs on N, O or F. */
  acceptorPairs: number;
  hbond: boolean;
  forces: Force[];
  /** Relative strength index used only for ranking. */
  index: number;
};

const HB_ATOMS = new Set(['N', 'O', 'F']);

export function imfProfile(a: Analysis): IMFProfile {
  const mol = a.molecule;
  const electrons = mol.atoms.reduce((s, x) => s + element(x.element).Z, 0) - mol.charge;
  const dipole = a.polarity?.netMagnitude ?? 0;
  const polar = !!a.polarity && a.polarity.verdict !== 'nonpolar';
  let donors = 0;
  a.graph.edges.forEach(([i, j]) => {
    const ei = a.graph.elements[i];
    const ej = a.graph.elements[j];
    if ((ei === 'H' && HB_ATOMS.has(ej)) || (ej === 'H' && HB_ATOMS.has(ei))) donors++;
  });
  const acceptorPairs = mol.atoms.filter((x) => HB_ATOMS.has(x.element)).reduce((s, x) => s + x.lonePairs, 0);
  const hbond = donors > 0 && acceptorPairs > 0;
  const forces: Force[] = [];
  forces.push({
    kind: 'london',
    label: 'London dispersion',
    detail: `Always present. ${electrons} electrons: more electrons make a larger, more polarizable cloud and stronger dispersion forces.`,
  });
  if (mol.charge !== 0) {
    forces.push({ kind: 'ionic', label: 'Ion charge', detail: `This is an ion (charge ${mol.charge > 0 ? '+' : ''}${mol.charge}). With a polar solvent such as water it forms ion–dipole attractions.` });
  } else if (polar) {
    forces.push({ kind: 'dipole', label: 'Dipole–dipole', detail: `The molecule has a net dipole, so the δ+ end of one molecule attracts the δ− end of the next.` });
  }
  if (hbond) {
    forces.push({
      kind: 'hbond',
      label: 'Hydrogen bonding',
      detail: `An H bonded to ${[...new Set(a.graph.elements.filter((el, i) => HB_ATOMS.has(el) && a.graph.edges.some(([p, q]) => (p === i && a.graph.elements[q] === 'H') || (q === i && a.graph.elements[p] === 'H'))))].join('/')} on one molecule is attracted to a lone pair on N, O or F of another. These are attractions between molecules, not bonds inside one.`,
    });
  }
  const hbSites = Math.min(donors, acceptorPairs);
  const index = 36 * Math.sqrt(electrons) + 25 * (polar ? dipole : 0) + (hbond ? 120 + 12 * Math.min(hbSites, 4) : 0) + (mol.charge !== 0 ? 400 : 0);
  return { electrons, dipole, polar, charge: mol.charge, donors, acceptorPairs, hbond, forces, index };
}

/** Forces between two different species (e.g. Na⁺ in water). */
export function forcesBetween(a: IMFProfile, b: IMFProfile): Force[] {
  const out: Force[] = [{ kind: 'london', label: 'London dispersion', detail: 'Always present between any two particles.' }];
  const ion = a.charge !== 0 ? a : b.charge !== 0 ? b : null;
  const other = ion === a ? b : a;
  if (a.charge !== 0 && b.charge !== 0) out.push({ kind: 'ionic', label: 'Ion–ion', detail: 'Opposite charges attract strongly (Coulomb’s law).' });
  else if (ion && other.polar) out.push({ kind: 'ion-dipole', label: 'Ion–dipole', detail: 'The ion attracts the oppositely charged end of the polar molecule.' });
  else if (a.polar && b.polar) out.push({ kind: 'dipole', label: 'Dipole–dipole', detail: 'Both molecules are polar.' });
  if ((a.donors > 0 && b.acceptorPairs > 0) || (b.donors > 0 && a.acceptorPairs > 0)) out.push({ kind: 'hbond', label: 'Hydrogen bonding', detail: 'One has H on N, O or F and the other has a lone pair on N, O or F.' });
  return out;
}

export type Ranked = { key: string; profile: IMFProfile };

/** Sort lowest to highest boiling point. */
export function rankByBoilingPoint<T extends Ranked>(items: T[]): T[] {
  return [...items].sort((x, y) => x.profile.index - y.profile.index);
}

/** One-sentence AP-style reason that `hi` boils higher than `lo`. */
export function explainPair(hiName: string, hi: IMFProfile, loName: string, lo: IMFProfile): string {
  if (hi.hbond && !lo.hbond)
    return `${hiName} boils higher: its molecules hydrogen-bond to each other, which ${loName} cannot do${lo.polar ? ' (it has only dipole–dipole and London forces)' : ''}. More energy is needed to separate them.`;
  if (hi.hbond && lo.hbond && hi.electrons > lo.electrons) return `${hiName} boils higher: both hydrogen-bond, but ${hiName} has more electrons (${hi.electrons} vs ${lo.electrons}) and so stronger London forces too.`;
  if (hi.hbond && lo.hbond) return `${hiName} boils higher: both hydrogen-bond, but ${hiName} has a larger dipole and more hydrogen-bonding sites per molecule.`;
  if (hi.electrons >= lo.electrons * 1.4)
    return `${hiName} boils higher: it has many more electrons (${hi.electrons} vs ${lo.electrons}), so its London dispersion forces are stronger${lo.polar && !hi.polar ? ', enough to outweigh the dipole–dipole forces of ' + loName : ''}.`;
  if (hi.polar && !lo.polar) return `${hiName} boils higher: with similar electron counts (${hi.electrons} vs ${lo.electrons}), only ${hiName} is polar, so it adds dipole–dipole attractions to London forces.`;
  if (hi.polar && lo.polar && hi.dipole > lo.dipole) return `${hiName} boils higher: both are polar, but ${hiName} has the larger dipole, giving stronger dipole–dipole attractions.`;
  return `${hiName} boils higher: it has more electrons (${hi.electrons} vs ${lo.electrons}), so stronger London dispersion forces.`;
}

/** Ranking challenges: each list's true boiling points rise in this order. */
export const RANKING_SETS: { title: string; keys: string[]; bp: Record<string, number> }[] = [
  { title: 'Same formula, different forces', keys: ['C3H8', 'CH3OCH3', 'C2H5OH'], bp: { C3H8: -42, CH3OCH3: -24, C2H5OH: 78 } },
  { title: 'Hydrogen halides', keys: ['HCl', 'HBr', 'HI', 'HF'], bp: { HCl: -85, HBr: -67, HI: -35, HF: 20 } },
  { title: 'Alkanes', keys: ['CH4', 'C2H6', 'C3H8', 'C4H10'], bp: { CH4: -162, C2H6: -89, C3H8: -42, C4H10: -1 } },
  { title: 'Similar size, different polarity', keys: ['C3H8', 'CH3CHO', 'CH3COCH3', 'C2H5OH'], bp: { C3H8: -42, CH3CHO: 20, CH3COCH3: 56, C2H5OH: 78 } },
  { title: 'Halogens', keys: ['F2', 'Cl2', 'Br2', 'I2'], bp: { F2: -188, Cl2: -34, Br2: 59, I2: 184 } },
  { title: 'Group 14 to 16 hydrides', keys: ['CH4', 'H2S', 'NH3', 'H2O'], bp: { CH4: -162, H2S: -60, NH3: -33, H2O: 100 } },
];

/** The roadmap's test pairs: [higher, lower] boiling point. */
export const TEST_PAIRS: [string, string][] = [
  ['C2H5OH', 'CH3OCH3'],
  ['C3H8', 'CH4'],
  ['HF', 'HCl'],
  ['CH3COCH3', 'C3H8'],
];

// ---------- interaction view: a few copies of a molecule placed the way they attract ----------

export type InteractionLayout = {
  copies: Vec3[][];
  links: { a: Vec3; b: Vec3; kind: 'hbond' | 'dipole' }[];
  mode: 'hbond' | 'dipole' | 'london';
};

export function interactionLayout(a: Analysis, count = 3): InteractionLayout | null {
  const emb = a.embedding;
  if (!emb) return null;
  const n = emb.positions.length;
  const c = scale(emb.positions.reduce<Vec3>((s, p) => add(s, p), [0, 0, 0]), 1 / n);
  const P = emb.positions.map((p) => sub(p, c));
  const els = a.graph.elements;
  const nb = (i: number) => a.graph.edges.flatMap(([x, y]) => (x === i ? [y] : y === i ? [x] : []));
  const prof = imfProfile(a);
  type T = (v: Vec3) => Vec3;
  let step: T | null = null;
  let link: ((prev: Vec3[], next: Vec3[]) => { a: Vec3; b: Vec3 }) | null = null;
  let mode: InteractionLayout['mode'] = 'london';

  if (prof.hbond) {
    const h = els.findIndex((el, i) => el === 'H' && nb(i).some((j) => HB_ATOMS.has(els[j])));
    const x = nb(h)[0];
    // acceptor: an N/O/F lone pair, preferably on a different atom from the donor's partner
    const accs = els.map((el, i) => i).filter((i) => HB_ATOMS.has(els[i]) && emb.domains[i].some((d) => d.domain.kind === 'lone'));
    const acc = accs.find((i) => i !== x) ?? accs[0];
    const lp = emb.domains[acc].find((d) => d.domain.kind === 'lone')!.dir;
    const d = normalize(sub(P[h], P[x]));
    const R = rotationBetween(lp, scale(d, -1));
    const target = add(P[h], scale(d, 1.85));
    // twist about the H-bond axis so the next molecule points away from this one
    const twist = (v: Vec3) => rotateAbout(v, d, Math.PI * 0.6);
    const rot = (v: Vec3) => twist(R(v));
    const shift = sub(target, rot(P[acc]));
    step = (v) => add(rot(v), shift);
    link = (prev, next) => ({ a: prev[h], b: next[acc] });
    mode = 'hbond';
  } else if (prof.polar && a.polarity) {
    const u = normalize(a.polarity.net); // points toward the δ− end
    const proj = P.map((p) => dot(p, u));
    const extent = Math.max(...proj) - Math.min(...proj);
    const neg = proj.indexOf(Math.max(...proj));
    const pos = proj.indexOf(Math.min(...proj));
    const shift = scale(u, extent + 2.2);
    step = (v) => add(v, shift);
    link = (prev, next) => ({ a: prev[neg], b: next[pos] });
    mode = 'dipole';
  } else {
    const radius = Math.max(0.8, ...P.map((p) => length(p)));
    const shift: Vec3 = [2 * radius + 1.6, 0, 0];
    step = (v) => add(v, shift);
    mode = 'london';
  }
  const copies: Vec3[][] = [P];
  const links: InteractionLayout['links'] = [];
  for (let k = 1; k < count; k++) {
    const next = copies[k - 1].map((v) => step!(v));
    if (link) links.push({ ...link(copies[k - 1], next), kind: mode === 'hbond' ? 'hbond' : 'dipole' });
    copies.push(next);
  }
  // centre the whole group
  const all = copies.flat();
  const g = scale(all.reduce<Vec3>((s, p) => add(s, p), [0, 0, 0]), 1 / all.length);
  return {
    copies: copies.map((cp) => cp.map((p) => sub(p, g))),
    links: links.map((l) => ({ ...l, a: sub(l.a, g), b: sub(l.b, g) })),
    mode,
  };
}
