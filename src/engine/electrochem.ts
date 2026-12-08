// Phase 5: galvanic cells. Pick two half-cells; the one with the higher reduction
// potential is the cathode. E°cell = E°cathode − E°anode, ΔG° = −nFE°, K = e^(nFE°/RT).
import data from '../data/reductionPotentials.json';

export type Half = { key: string; ox: string; red: string; equation: string; n: number; E: number; metal: boolean };
export const HALVES: Half[] = data.halves as Half[];
export const half = (k: string) => HALVES.find((h) => h.key === k)!;

export const FARADAY = 96485;
const R = 8.314;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export type Cell = {
  cathode: Half;
  anode: Half;
  n: number;
  Ecell: number;
  dG: number; // kJ/mol
  K: number;
  overall: string;
  notation: string;
};

export function buildCell(aKey: string, bKey: string, T = 298.15): Cell {
  const a = half(aKey);
  const b = half(bKey);
  const [cathode, anode] = a.E >= b.E ? [a, b] : [b, a];
  const n = (cathode.n * anode.n) / gcd(cathode.n, anode.n);
  const Ecell = Math.round((cathode.E - anode.E) * 100) / 100;
  const dG = (-n * FARADAY * Ecell) / 1000;
  const K = Math.exp((n * FARADAY * Ecell) / (R * T));
  const mc = n / cathode.n;
  const ma = n / anode.n;
  const c = (k: number) => (k === 1 ? '' : `${k}`);
  const overall = `${c(mc)}${cathode.ox} + ${c(ma)}${anode.red} → ${c(mc)}${cathode.red} + ${c(ma)}${anode.ox}`;
  const electrode = (h: Half) => (h.metal ? h.red : 'Pt');
  const notation = `${electrode(anode)} | ${anode.metal ? anode.ox : `${anode.red}, ${anode.ox}`} ‖ ${cathode.metal ? cathode.ox : `${cathode.ox}, ${cathode.red}`} | ${electrode(cathode)}`;
  return { cathode, anode, n, Ecell, dG, K, overall, notation };
}
