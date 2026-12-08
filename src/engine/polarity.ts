// Bond dipoles, net dipole and partial charges, using the AP model: a bond dipole points
// toward the more electronegative atom with a size proportional to the electronegativity
// difference, and the molecule's polarity is the vector sum.
import { en } from './elements';
import type { Graph } from './lewis';
import type { Vec3 } from './types';
import { add, length, normalize, scale, sub } from './vec';

/**
 * AP convention: C–H bonds (ΔEN 0.35) and anything less polar count as nonpolar covalent,
 * so hydrocarbons are nonpolar, while S–H (0.38) still makes H₂S polar.
 */
export const POLAR_BOND_CUTOFF = 0.36;
/** Net dipole (in electronegativity units) below which the molecule is called nonpolar. */
export const NET_DIPOLE_CUTOFF = 0.15;
/** Formal-charge separation (charge x angstrom) that makes an otherwise nonpolar molecule slightly polar (O3). */
export const CHARGE_SEPARATION_CUTOFF = 0.3;
/** Partial charge shifted per unit electronegativity difference, for the heat map only. */
const PARTIAL_PER_EN = 0.15;

export type BondDipole = { edge: number; from: number; to: number; deltaEN: number; polar: boolean; vector: Vec3 };

export type Polarity = {
  bondDipoles: BondDipole[];
  net: Vec3;
  netMagnitude: number;
  verdict: 'polar' | 'nonpolar' | 'slightly polar' | 'n/a';
  explanation: string;
  partialCharges: number[];
};

export function polarity(g: Graph, positions: Vec3[], averageFormalCharge: number[], shapeName: string | null): Polarity {
  const bondDipoles: BondDipole[] = g.edges.map(([i, j], edge) => {
    const ei = en(g.elements[i]);
    const ej = en(g.elements[j]);
    const [from, to] = ei <= ej ? [i, j] : [j, i];
    const deltaEN = Math.abs(ei - ej);
    const polar = deltaEN >= POLAR_BOND_CUTOFF - 1e-9;
    const vector = polar ? scale(normalize(sub(positions[to], positions[from])), deltaEN) : ([0, 0, 0] as Vec3);
    return { edge, from, to, deltaEN, polar, vector };
  });
  const net = bondDipoles.reduce<Vec3>((s, b) => add(s, b.vector), [0, 0, 0]);
  const netMagnitude = length(net);

  const partialCharges = averageFormalCharge.map((f) => f);
  for (const b of bondDipoles) {
    partialCharges[b.to] -= PARTIAL_PER_EN * b.deltaEN;
    partialCharges[b.from] += PARTIAL_PER_EN * b.deltaEN;
  }

  const n = g.elements.length;
  if (n < 2) {
    return { bondDipoles, net, netMagnitude, verdict: 'n/a', explanation: 'A single atom has no bonds, so there is no molecular dipole.', partialCharges };
  }

  // Charge separation from formal charges (pointing toward the negative end).
  const centroid = scale(positions.reduce<Vec3>((s, p) => add(s, p), [0, 0, 0]), 1 / n);
  const fcDipole = averageFormalCharge.reduce<Vec3>((s, q, i) => add(s, scale(sub(positions[i], centroid), -q)), [0, 0, 0]);

  const polarBonds = bondDipoles.filter((b) => b.polar);
  const shape = shapeName ? ` ${shapeName}` : '';
  let verdict: Polarity['verdict'];
  let explanation: string;
  if (netMagnitude >= NET_DIPOLE_CUTOFF) {
    verdict = 'polar';
    explanation =
      polarBonds.length === 1 && g.edges.length === 1
        ? 'The single bond is polar, so the molecule is polar.'
        : `The bond dipoles do not cancel in this${shape} shape, so there is a net dipole: the molecule is polar.`;
  } else if (polarBonds.length > 0) {
    verdict = 'nonpolar';
    explanation = `Each bond is polar, but the${shape} shape is symmetric, so the bond dipoles cancel: the molecule is nonpolar.`;
  } else if (g.charge === 0 && length(fcDipole) >= CHARGE_SEPARATION_CUTOFF) {
    verdict = 'slightly polar';
    explanation = 'The bonds are nonpolar, but the formal charges are spread unevenly over this bent shape, so there is a small dipole (as in O₃).';
  } else {
    verdict = 'nonpolar';
    explanation = 'Every bond is nonpolar or close to it (ΔEN of 0.35 or less, like C–H), so the molecule is nonpolar.';
  }
  if (g.charge !== 0) explanation += ' (This is an ion: its overall charge matters more than its dipole for intermolecular forces.)';
  return { bondDipoles, net, netMagnitude, verdict, explanation, partialCharges };
}
