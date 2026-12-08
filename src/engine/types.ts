// Core data model, as laid out in the build roadmap.
// Derived values (shape, angles, dipoles, formal charges) are never stored on the
// editable molecule: they are recomputed from the graph by `analyze()`.

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export type BondOrder = 1 | 2 | 3;

/** One atom as the student placed it. `pos2d` is its spot in the 2D Lewis editor. */
export type AtomInput = {
  id: string;
  element: string;
  pos2d: Vec2;
};

export type BondInput = {
  id: string;
  a: string;
  b: string;
  order: BondOrder;
};

/** The editable molecule graph: what the store holds and what share links encode. */
export type MoleculeInput = {
  atoms: AtomInput[];
  bonds: BondInput[];
  charge: number;
  name?: string;
};

/** Atom with every computed field filled in. */
export type Atom = {
  id: string;
  element: string;
  position: Vec3;
  lonePairs: number;
  unpaired: number;
  formalCharge: number;
  partialCharge: number;
};

export type Bond = {
  id: string;
  a: string;
  b: string;
  /** Order in the current Lewis structure. */
  order: BondOrder;
  /** Average over the equivalent resonance forms, e.g. 1.5 in acetate, 4/3 in nitrate. */
  averageOrder: number;
  /** Bond dipole, pointing toward the more electronegative atom (AP convention). */
  dipole: Vec3;
  deltaEN: number;
};

export type Molecule = {
  atoms: Atom[];
  bonds: Bond[];
  charge: number;
  resonance?: Molecule[];
};
