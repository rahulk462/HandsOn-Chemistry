// A simple 2D layout for Lewis drawings: the most connected atom in the middle,
// its neighbors spread evenly around it, and chains fanned out away from their parent.
import type { MoleculeInput, Vec2 } from './types';

export const BOND_2D = 74;

export function layout2d(mol: MoleculeInput, center: Vec2 = [0, 0]): MoleculeInput {
  const n = mol.atoms.length;
  if (!n) return mol;
  const idx = new Map(mol.atoms.map((a, i) => [a.id, i]));
  const nbrs: number[][] = mol.atoms.map(() => []);
  for (const b of mol.bonds) {
    const i = idx.get(b.a)!;
    const j = idx.get(b.b)!;
    nbrs[i].push(j);
    nbrs[j].push(i);
  }
  // Heavy atoms before hydrogens so chains run through the skeleton.
  const heavyDeg = (i: number) => nbrs[i].filter((j) => mol.atoms[j].element !== 'H').length;
  const pos: (Vec2 | null)[] = new Array(n).fill(null);
  let offset = 0;
  for (let s = 0; s < n; s++) {
    if (pos[s]) continue;
    const comp = collect(s, nbrs);
    const rank = (i: number) => (mol.atoms[i].element !== 'H' ? 1000 : 0) + heavyDeg(i) * 10 + nbrs[i].length;
    const root = comp.reduce((b, i) => (rank(i) > rank(b) ? i : b), comp[0]);
    pos[root] = [offset, 0];
    const kids = order(nbrs[root], mol, heavyDeg);
    const k = kids.length;
    const startAngle = k === 2 ? Math.PI : k === 3 ? -Math.PI / 2 : k === 4 ? Math.PI : -Math.PI / 2;
    const queue: { atom: number; from: number; angle: number; flip: number }[] = [];
    kids.forEach((c, i) => {
      const ang = startAngle + (2 * Math.PI * i) / k;
      pos[c] = [offset + Math.cos(ang) * BOND_2D, Math.sin(ang) * BOND_2D];
      queue.push({ atom: c, from: root, angle: ang, flip: i % 2 ? 1 : -1 });
    });
    while (queue.length) {
      const { atom, from, angle, flip } = queue.shift()!;
      const rest = order(nbrs[atom].filter((j) => j !== from && !pos[j]), mol, heavyDeg);
      const m = rest.length;
      const spreads = m === 1 ? [flip * (Math.PI / 3)] : m === 2 ? [-Math.PI / 3, Math.PI / 3] : [...Array(m).keys()].map((i) => -Math.PI / 2 + (Math.PI * i) / (m - 1));
      // In a zigzag chain the next heavy atom continues at +-60 degrees.
      rest.forEach((c, i) => {
        const ang = angle + spreads[i];
        const p = pos[atom]!;
        pos[c] = [p[0] + Math.cos(ang) * BOND_2D, p[1] + Math.sin(ang) * BOND_2D];
        queue.push({ atom: c, from: atom, angle: ang, flip: -flip });
      });
    }
    offset = Math.max(...comp.map((i) => pos[i]![0])) + BOND_2D * 2;
  }
  // centre on `center`
  const xs = pos.map((p) => p![0]);
  const ys = pos.map((p) => p![1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return {
    ...mol,
    atoms: mol.atoms.map((a, i) => ({ ...a, pos2d: [Math.round(pos[i]![0] - cx + center[0]), Math.round(pos[i]![1] - cy + center[1])] })),
  };
}

function order(list: number[], mol: MoleculeInput, heavyDeg: (i: number) => number): number[] {
  // Keep the drawing order stable, but put heavy atoms (chain continuations) first.
  return [...list].sort((a, b) => (mol.atoms[a].element === 'H' ? 1 : 0) - (mol.atoms[b].element === 'H' ? 1 : 0) || heavyDeg(b) - heavyDeg(a) || a - b);
}

function collect(s: number, nbrs: number[][]): number[] {
  const seen = new Set([s]);
  const st = [s];
  while (st.length) for (const j of nbrs[st.pop()!]) if (!seen.has(j)) (seen.add(j), st.push(j));
  return [...seen];
}
