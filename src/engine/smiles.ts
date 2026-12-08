// SMILES writer for a Lewis structure. Every heavy atom is written in brackets with its
// hydrogen count and formal charge, so RDKit sees exactly our electron bookkeeping.
import type { ElectronAssignment, Graph } from './lewis';

const BOND = ['', '', '=', '#'];

export function toSmiles(g: Graph, a: ElectronAssignment): string {
  const n = g.elements.length;
  if (!n) return '';
  const nbrs: { j: number; o: number }[][] = g.elements.map(() => []);
  g.edges.forEach(([i, j], k) => {
    nbrs[i].push({ j, o: a.orders[k] });
    nbrs[j].push({ j: i, o: a.orders[k] });
  });
  // Hydrogens folded into their heavy neighbour unless they are the only kind of atom there.
  const folded = g.elements.map((el, i) => el === 'H' && a.formalCharge[i] === 0 && nbrs[i].length === 1 && g.elements[nbrs[i][0].j] !== 'H');
  const hCount = g.elements.map((_, i) => nbrs[i].filter((x) => folded[x.j]).length);
  const atomText = (i: number) => {
    const fc = a.formalCharge[i];
    const ch = fc === 0 ? '' : fc > 0 ? (fc === 1 ? '+' : `+${fc}`) : fc === -1 ? '-' : `-${-fc}`;
    const h = hCount[i] ? (hCount[i] === 1 ? 'H' : `H${hCount[i]}`) : 'H0';
    return `[${g.elements[i]}${h}${ch}]`;
  };
  const visited = new Array(n).fill(false);
  const ringLabels = new Map<string, number>();
  let nextRing = 1;
  const key = (i: number, j: number) => (i < j ? `${i},${j}` : `${j},${i}`);
  // first pass: find ring-closure edges with a DFS tree
  const treeParent = new Array(n).fill(-1);
  const seen = new Array(n).fill(false);
  const closures = new Set<string>();
  const dfs1 = (i: number, p: number) => {
    seen[i] = true;
    for (const { j } of nbrs[i]) {
      if (folded[j] || j === p) continue;
      if (seen[j]) closures.add(key(i, j));
      else {
        treeParent[j] = i;
        dfs1(j, i);
      }
    }
  };
  const write = (i: number, p: number): string => {
    visited[i] = true;
    let s = atomText(i);
    for (const { j, o } of nbrs[i]) {
      if (folded[j] || j === p) continue;
      const k = key(i, j);
      if (closures.has(k)) {
        if (!ringLabels.has(k)) ringLabels.set(k, nextRing++);
        s += BOND[o] + ringLabels.get(k);
      }
    }
    const kids = nbrs[i].filter(({ j }) => !folded[j] && j !== p && !closures.has(key(i, j)) && treeParent[j] === i);
    kids.forEach(({ j, o }, idx) => {
      const sub = BOND[o] + write(j, i);
      s += idx < kids.length - 1 ? `(${sub})` : sub;
    });
    return s;
  };
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    if (folded[i] || seen[i]) continue;
    dfs1(i, -1);
    parts.push(write(i, -1));
  }
  return parts.join('.');
}
