// Phase 5: photoelectron spectroscopy. Peaks from approximate binding energies, with
// height proportional to the number of electrons in each subshell.
import data from '../data/pes.json';

export type Peak = { subshell: string; energy: number; electrons: number };

export const PES_ELEMENTS = Object.keys(data.elements);

export function pesPeaks(symbol: string): Peak[] {
  const rows = (data.elements as unknown as Record<string, [string, number, number][]>)[symbol];
  if (!rows) return [];
  return rows.map(([subshell, energy, electrons]) => ({ subshell, energy, electrons }));
}

const SUP: Record<string, string> = { '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶' };

export function configuration(symbol: string): string {
  return pesPeaks(symbol)
    .map((p) => p.subshell + String(p.electrons).split('').map((d) => SUP[d]).join(''))
    .join(' ');
}

export function valenceElectrons(symbol: string): number {
  const peaks = pesPeaks(symbol);
  const n = Math.max(...peaks.map((p) => +p.subshell[0]));
  return peaks.filter((p) => +p.subshell[0] === n).reduce((s, p) => s + p.electrons, 0);
}
