import { create } from 'zustand';
import { withBestOrders } from '../engine/analyze';
import { layout2d, BOND_2D } from '../engine/layout2d';
import { preset } from '../engine/presets';
import type { BondOrder, MoleculeInput, Vec2 } from '../engine/types';

export type Tool = 'draw' | 'erase' | 'move';

export type ViewOptions = {
  spaceFill: boolean;
  lonePairs: boolean;
  bondDipoles: boolean;
  netDipole: boolean;
  chargeColors: boolean;
  labels: boolean;
};

type State = {
  molecule: MoleculeInput;
  presetKey: string | null;
  element: string;
  tool: Tool;
  past: MoleculeInput[];
  future: MoleculeInput[];
  view: ViewOptions;
  selectedAtom: string | null;
  /** Answers hidden until revealed (predict-first or teacher lock). */
  hideAnswers: boolean;
  predictFirst: boolean;
  revealed: boolean;
  projector: boolean;
  lesson: { keys: string[]; index: number } | null;

  setElement: (el: string) => void;
  setTool: (t: Tool) => void;
  load: (key: string) => void;
  setMolecule: (m: MoleculeInput, keepPreset?: boolean) => void;
  edit: (fn: (m: MoleculeInput) => MoleculeInput) => void;
  undo: () => void;
  redo: () => void;
  addAtom: (pos: Vec2, bondTo?: string) => string;
  addBond: (a: string, b: string) => void;
  cycleBond: (id: string) => void;
  removeAtom: (id: string) => void;
  removeBond: (id: string) => void;
  setAtomElement: (id: string, el: string) => void;
  /** Push the current molecule onto the undo stack (called when a drag starts). */
  snapshot: () => void;
  moveAtom: (id: string, pos: Vec2) => void;
  setCharge: (c: number) => void;
  bestStructure: (form?: number) => void;
  tidy: () => void;
  fillHydrogens: () => void;
  clear: () => void;
  setView: (v: Partial<ViewOptions>) => void;
  selectAtom: (id: string | null) => void;
  setPredictFirst: (on: boolean) => void;
  setHideAnswers: (on: boolean) => void;
  reveal: () => void;
  setProjector: (on: boolean) => void;
  startLesson: (keys: string[]) => void;
  lessonStep: (delta: number) => void;
  endLesson: () => void;
};

let counter = 1000;
const newId = (p: string) => `${p}${counter++}`;

export const TYPICAL_VALENCE: Record<string, number> = { C: 4, Si: 4, N: 3, P: 3, O: 2, S: 2, F: 1, Cl: 1, Br: 1, I: 1, B: 3, Be: 2, Se: 2, As: 3, Ge: 4 };

export const useStore = create<State>((set, get) => ({
  molecule: preset('H2O').build(),
  presetKey: 'H2O',
  element: 'C',
  tool: 'draw',
  past: [],
  future: [],
  view: { spaceFill: false, lonePairs: true, bondDipoles: true, netDipole: true, chargeColors: false, labels: true },
  selectedAtom: null,
  hideAnswers: false,
  predictFirst: false,
  revealed: true,
  projector: false,
  lesson: null,

  setElement: (element) => set({ element, tool: 'draw' }),
  setTool: (tool) => set({ tool }),
  load: (key) => {
    const { hideAnswers } = get();
    set({ molecule: preset(key).build(), presetKey: key, past: [...get().past, get().molecule].slice(-50), future: [], selectedAtom: null, revealed: !hideAnswers });
  },
  setMolecule: (m, keepPreset = false) =>
    set({ molecule: m, presetKey: keepPreset ? get().presetKey : null, past: [...get().past, get().molecule].slice(-50), future: [], selectedAtom: null, revealed: !get().hideAnswers }),
  edit: (fn) => {
    const prev = get().molecule;
    const next = fn(prev);
    if (next === prev) return;
    set({ molecule: next, presetKey: null, past: [...get().past, prev].slice(-50), future: [] });
  },
  undo: () => {
    const { past, molecule, future } = get();
    if (!past.length) return;
    set({ molecule: past[past.length - 1], past: past.slice(0, -1), future: [molecule, ...future], presetKey: null });
  },
  redo: () => {
    const { past, molecule, future } = get();
    if (!future.length) return;
    set({ molecule: future[0], future: future.slice(1), past: [...past, molecule], presetKey: null });
  },
  addAtom: (pos, bondTo) => {
    const id = newId('a');
    const el = get().element;
    get().edit((m) => ({
      ...m,
      atoms: [...m.atoms, { id, element: el, pos2d: pos }],
      bonds: bondTo ? [...m.bonds, { id: newId('b'), a: bondTo, b: id, order: 1 }] : m.bonds,
    }));
    return id;
  },
  addBond: (a, b) =>
    get().edit((m) => {
      if (a === b) return m;
      const existing = m.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      if (existing) return { ...m, bonds: m.bonds.map((x) => (x === existing ? { ...x, order: nextOrder(x.order) } : x)) };
      return { ...m, bonds: [...m.bonds, { id: newId('b'), a, b, order: 1 }] };
    }),
  cycleBond: (id) => get().edit((m) => ({ ...m, bonds: m.bonds.map((x) => (x.id === id ? { ...x, order: nextOrder(x.order) } : x)) })),
  removeAtom: (id) =>
    get().edit((m) => ({ ...m, atoms: m.atoms.filter((a) => a.id !== id), bonds: m.bonds.filter((b) => b.a !== id && b.b !== id) })),
  removeBond: (id) => get().edit((m) => ({ ...m, bonds: m.bonds.filter((b) => b.id !== id) })),
  setAtomElement: (id, el) =>
    get().edit((m) => (m.atoms.find((a) => a.id === id)?.element === el ? m : { ...m, atoms: m.atoms.map((a) => (a.id === id ? { ...a, element: el } : a)) })),
  snapshot: () => set({ past: [...get().past, get().molecule].slice(-50), future: [] }),
  moveAtom: (id, pos) => set({ molecule: { ...get().molecule, atoms: get().molecule.atoms.map((a) => (a.id === id ? { ...a, pos2d: pos } : a)) } }),
  setCharge: (c) => get().edit((m) => ({ ...m, charge: Math.max(-3, Math.min(3, c)) })),
  bestStructure: (form = 0) => get().edit((m) => withBestOrders(m, form)),
  tidy: () => get().edit((m) => layout2d(m)),
  fillHydrogens: () =>
    get().edit((m) => {
      const atoms = [...m.atoms];
      const bonds = [...m.bonds];
      for (const a of m.atoms) {
        const want = TYPICAL_VALENCE[a.element];
        if (!want) continue;
        const mine = bonds.filter((b) => b.a === a.id || b.b === a.id);
        const have = mine.reduce((s, b) => s + b.order, 0);
        const taken = mine.map((b) => {
          const other = atoms.find((x) => x.id === (b.a === a.id ? b.b : b.a))!;
          return Math.atan2(other.pos2d[1] - a.pos2d[1], other.pos2d[0] - a.pos2d[0]);
        });
        for (let k = have; k < want; k++) {
          const ang = freeAngle(taken);
          taken.push(ang);
          const id = newId('a');
          atoms.push({ id, element: 'H', pos2d: [Math.round(a.pos2d[0] + Math.cos(ang) * BOND_2D * 0.8), Math.round(a.pos2d[1] + Math.sin(ang) * BOND_2D * 0.8)] });
          bonds.push({ id: newId('b'), a: a.id, b: id, order: 1 });
        }
      }
      return atoms.length === m.atoms.length ? m : { ...m, atoms, bonds };
    }),
  clear: () => get().setMolecule({ atoms: [], bonds: [], charge: 0 }),
  setView: (v) => set({ view: { ...get().view, ...v } }),
  selectAtom: (selectedAtom) => set({ selectedAtom }),
  setPredictFirst: (on) => set({ predictFirst: on, hideAnswers: on || get().projector, revealed: !on }),
  setHideAnswers: (on) => set({ hideAnswers: on, revealed: !on }),
  reveal: () => set({ revealed: true }),
  setProjector: (on) => set({ projector: on }),
  startLesson: (keys) => {
    set({ lesson: { keys, index: 0 }, predictFirst: true, hideAnswers: true });
    get().load(keys[0]);
  },
  lessonStep: (delta) => {
    const l = get().lesson;
    if (!l) return;
    const index = Math.max(0, Math.min(l.keys.length - 1, l.index + delta));
    set({ lesson: { ...l, index } });
    get().load(l.keys[index]);
  },
  endLesson: () => set({ lesson: null }),
}));

function nextOrder(o: BondOrder): BondOrder {
  return o === 3 ? 1 : ((o + 1) as BondOrder);
}

/** The direction (radians) farthest from the directions already used. */
export function freeAngle(taken: number[]): number {
  if (!taken.length) return 0;
  let best = 0;
  let bestGap = -1;
  for (let deg = 0; deg < 360; deg += 5) {
    const a = (deg * Math.PI) / 180;
    const gap = Math.min(...taken.map((t) => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t)))));
    if (gap > bestGap + 1e-9) {
      bestGap = gap;
      best = a;
    }
  }
  return best;
}
