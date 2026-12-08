// One call that derives everything the views need from the editable molecule graph.
import { element, isKnownElement } from './elements';
import { embed, type Embedding } from './geometry';
import {
  assignElectrons,
  bestLewis,
  toGraph,
  totalValenceElectrons,
  validate,
  type ElectronAssignment,
  type Graph,
  type LewisResult,
  type Problem,
} from './lewis';
import { polarity, type Polarity } from './polarity';
import type { BondOrder, Molecule, MoleculeInput } from './types';
import { bondAngles, shapeInfo, type ShapeInfo } from './vsepr';

export type CenterReport = ShapeInfo & {
  atom: number;
  /** Distinct bond angles found by the repulsion solver, rounded to 0.1 degree. */
  modelAngles: number[];
};

export type Analysis = {
  graph: Graph;
  totalElectrons: number;
  assignment: ElectronAssignment;
  problems: Problem[];
  lewis: LewisResult | null;
  /** Index of the current drawing among the best resonance forms, or -1. */
  currentForm: number;
  centers: CenterReport[];
  /** Shape of the molecule as a whole when it has one central atom (or is diatomic). */
  overallShape: string | null;
  embedding: Embedding | null;
  polarity: Polarity | null;
  molecule: Molecule;
  formula: string;
  ok: boolean;
};

export function analyze(input: MoleculeInput): Analysis {
  const unknown = input.atoms.find((a) => !isKnownElement(a.element) || !element(a.element).inScope);
  const graph = toGraph(input);
  if (unknown) throw new Error(`${unknown.element} is outside the app's scope`);
  const orders = input.bonds.map((b) => b.order);
  const assignment = assignElectrons(graph, orders);
  const problems = validate(graph, assignment);
  const lewis = input.atoms.length > 0 ? bestLewis(graph) : null;
  const currentForm = lewis ? lewis.forms.findIndex((f) => f.orders.every((o, i) => o === orders[i])) : -1;
  const ok = !problems.some((p) => p.level === 'error') && input.atoms.length > 0;

  let embedding: Embedding | null = null;
  const centers: CenterReport[] = [];
  let overallShape: string | null = null;
  const tooManyDomains = graph.elements.some((_, i) => degree(graph, i) + Math.ceil(assignment.nonbonding[i] / 2) > 6);
  // Resonance-averaged bond orders when the drawing is one of the equivalent best forms.
  const avgFC = lewis && currentForm >= 0 ? lewis.averageFormalCharge : assignment.formalCharge;
  const avgOrders = lewis && currentForm >= 0 ? lewis.averageOrders : orders;
  // Shapes and dipoles are only shown for a valid Lewis structure, so a wrong drawing
  // never produces a confident-looking (and wrong) 3D answer.
  if (ok && !tooManyDomains && assignment.leftover <= 0) {
    embedding = embed(graph, assignment, avgOrders);
    embedding.domains.forEach((ds, i) => {
      const bonding = ds.filter((d) => d.domain.kind === 'bond').length;
      const nonbonding = ds.length - bonding;
      if (bonding < 2) return;
      const local = embedding!.localDirs[i];
      const angles = bondAngles(
        ds.map((d) => d.domain),
        embedding!.hasRing ? ds.map((d) => d.dir) : local,
      ).map((x) => Math.round(x.angle * 10) / 10);
      const distinct = [...new Set(angles)].sort((p, q) => p - q);
      centers.push({ ...shapeInfo(bonding, nonbonding), atom: i, modelAngles: mergeClose(distinct) });
    });
    if (centers.length === 1) overallShape = centers[0].shape;
    else if (input.atoms.length === 2 && graph.edges.length === 1) overallShape = 'linear';
  }

  const pol = embedding ? polarity(graph, embedding.positions, avgFC, overallShape) : null;

  const molecule: Molecule = {
    charge: input.charge,
    atoms: input.atoms.map((a, i) => ({
      id: a.id,
      element: a.element,
      position: embedding ? embedding.positions[i] : [0, 0, 0],
      lonePairs: Math.floor((assignment.nonbonding[i] - assignment.unpaired[i]) / 2),
      unpaired: assignment.unpaired[i],
      formalCharge: assignment.formalCharge[i],
      partialCharge: pol ? pol.partialCharges[i] : assignment.formalCharge[i],
    })),
    bonds: input.bonds.map((b, k) => ({
      id: b.id,
      a: b.a,
      b: b.b,
      order: b.order,
      averageOrder: avgOrders[k],
      dipole: pol ? pol.bondDipoles[k].vector : [0, 0, 0],
      deltaEN: pol ? pol.bondDipoles[k].deltaEN : 0,
    })),
  };

  return {
    graph,
    totalElectrons: input.atoms.length ? totalValenceElectrons(graph) : 0,
    assignment,
    problems,
    lewis,
    currentForm,
    centers,
    overallShape,
    embedding,
    polarity: pol,
    molecule,
    formula: formula(input),
    ok,
  };
}

function degree(g: Graph, i: number): number {
  return g.edges.filter(([a, b]) => a === i || b === i).length;
}

function mergeClose(xs: number[]): number[] {
  const out: number[] = [];
  for (const x of xs) if (!out.length || Math.abs(x - out[out.length - 1]) > 0.3) out.push(x);
  return out;
}

/** Apply the best Lewis structure's bond orders to the molecule (form index picks a resonance form). */
export function withBestOrders(input: MoleculeInput, form = 0): MoleculeInput {
  const lewis = bestLewis(toGraph(input));
  if (!lewis) return input;
  const f = lewis.forms[Math.min(form, lewis.forms.length - 1)];
  return { ...input, bonds: input.bonds.map((b, i) => ({ ...b, order: f.orders[i] as BondOrder })) };
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻' };

export function subscript(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUB[+d])
    .join('');
}

export function chargeLabel(charge: number): string {
  if (charge === 0) return '';
  const mag = Math.abs(charge) === 1 ? '' : String(Math.abs(charge));
  return (mag + (charge > 0 ? '+' : '-'))
    .split('')
    .map((c) => SUP[c])
    .join('');
}

/** Hill-order formula with Unicode subscripts and charge, e.g. CH₄, NO₃⁻. */
export function formula(input: MoleculeInput): string {
  if (!input.atoms.length) return '';
  const counts = new Map<string, number>();
  for (const a of input.atoms) counts.set(a.element, (counts.get(a.element) ?? 0) + 1);
  const keys = [...counts.keys()];
  let order: string[];
  if (counts.has('C')) order = ['C', ...(counts.has('H') ? ['H'] : []), ...keys.filter((k) => k !== 'C' && k !== 'H').sort()];
  else order = keys.sort();
  return order.map((k) => k + (counts.get(k)! > 1 ? subscript(counts.get(k)!) : '')).join('') + chargeLabel(input.charge);
}
