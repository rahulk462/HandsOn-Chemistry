// Preset molecules: skeletons only. Bond orders and lone pairs come from the engine,
// so presets exercise the same code path as a student's own drawing.
import { withBestOrders } from './analyze';
import { layout2d } from './layout2d';
import type { MoleculeInput } from './types';

export type Preset = {
  key: string;
  name: string;
  /** Formula as written in AP materials, e.g. NO₃⁻. */
  display: string;
  group: string;
  build: () => MoleculeInput;
};

type Spec = { atoms: string[]; bonds: [number, number][]; charge?: number; h?: [number, number][] };

/** Build a skeleton. `h` adds [atomIndex, count] hydrogens. */
function skeleton(spec: Spec, name: string): MoleculeInput {
  const atoms = [...spec.atoms];
  const bonds = [...spec.bonds];
  for (const [at, count] of spec.h ?? []) {
    for (let k = 0; k < count; k++) {
      atoms.push('H');
      bonds.push([at, atoms.length - 1]);
    }
  }
  const mol: MoleculeInput = {
    name,
    charge: spec.charge ?? 0,
    atoms: atoms.map((element, i) => ({ id: `a${i}`, element, pos2d: [0, 0] })),
    bonds: bonds.map(([a, b], i) => ({ id: `b${i}`, a: `a${a}`, b: `a${b}`, order: 1 })),
  };
  return withBestOrders(layout2d(mol));
}

const star = (center: string, outer: string, n: number, charge = 0): Spec => ({
  atoms: [center, ...Array(n).fill(outer)],
  bonds: [...Array(n).keys()].map((i) => [0, i + 1] as [number, number]),
  charge,
});

const SHAPES = 'Unit 2: shapes (VSEPR test set)';
const RESONANCE = 'Unit 2: resonance and formal charge';
const MORE = 'Unit 2: more shapes and ions';
const ORGANIC = 'Units 3 and 8: molecules to compare';

const defs: [string, string, string, string, Spec][] = [
  ['H2O', 'Water', 'H₂O', SHAPES, { atoms: ['O'], bonds: [], h: [[0, 2]] }],
  ['NH3', 'Ammonia', 'NH₃', SHAPES, { atoms: ['N'], bonds: [], h: [[0, 3]] }],
  ['CH4', 'Methane', 'CH₄', SHAPES, { atoms: ['C'], bonds: [], h: [[0, 4]] }],
  ['CO2', 'Carbon dioxide', 'CO₂', SHAPES, star('C', 'O', 2)],
  ['BF3', 'Boron trifluoride', 'BF₃', SHAPES, star('B', 'F', 3)],
  ['SO2', 'Sulfur dioxide', 'SO₂', SHAPES, star('S', 'O', 2)],
  ['SO3', 'Sulfur trioxide', 'SO₃', SHAPES, star('S', 'O', 3)],
  ['NO3-', 'Nitrate ion', 'NO₃⁻', SHAPES, star('N', 'O', 3, -1)],
  ['CO3-2', 'Carbonate ion', 'CO₃²⁻', SHAPES, star('C', 'O', 3, -2)],
  ['PCl5', 'Phosphorus pentachloride', 'PCl₅', SHAPES, star('P', 'Cl', 5)],
  ['SF4', 'Sulfur tetrafluoride', 'SF₄', SHAPES, star('S', 'F', 4)],
  ['ClF3', 'Chlorine trifluoride', 'ClF₃', SHAPES, star('Cl', 'F', 3)],
  ['XeF2', 'Xenon difluoride', 'XeF₂', SHAPES, star('Xe', 'F', 2)],
  ['SF6', 'Sulfur hexafluoride', 'SF₆', SHAPES, star('S', 'F', 6)],
  ['XeF4', 'Xenon tetrafluoride', 'XeF₄', SHAPES, star('Xe', 'F', 4)],

  ['O3', 'Ozone', 'O₃', RESONANCE, { atoms: ['O', 'O', 'O'], bonds: [[0, 1], [0, 2]] }],
  ['CO', 'Carbon monoxide', 'CO', RESONANCE, { atoms: ['C', 'O'], bonds: [[0, 1]] }],
  ['OCN-', 'Cyanate ion', 'OCN⁻', RESONANCE, { atoms: ['C', 'O', 'N'], bonds: [[0, 1], [0, 2]], charge: -1 }],
  ['NO2', 'Nitrogen dioxide (radical)', 'NO₂', RESONANCE, star('N', 'O', 2)],
  ['HNO3', 'Nitric acid', 'HNO₃', RESONANCE, { atoms: ['N', 'O', 'O', 'O'], bonds: [[0, 1], [0, 2], [0, 3]], h: [[3, 1]] }],
  ['SO4-2', 'Sulfate ion', 'SO₄²⁻', RESONANCE, star('S', 'O', 4, -2)],
  ['PO4-3', 'Phosphate ion', 'PO₄³⁻', RESONANCE, star('P', 'O', 4, -3)],
  ['CH3COO-', 'Acetate ion', 'CH₃COO⁻', RESONANCE, { atoms: ['C', 'C', 'O', 'O'], bonds: [[0, 1], [1, 2], [1, 3]], h: [[0, 3]], charge: -1 }],

  ['HCN', 'Hydrogen cyanide', 'HCN', MORE, { atoms: ['C', 'N'], bonds: [[0, 1]], h: [[0, 1]] }],
  ['CH2O', 'Formaldehyde', 'CH₂O', MORE, { atoms: ['C', 'O'], bonds: [[0, 1]], h: [[0, 2]] }],
  ['BeCl2', 'Beryllium chloride', 'BeCl₂', MORE, star('Be', 'Cl', 2)],
  ['CCl4', 'Carbon tetrachloride', 'CCl₄', MORE, star('C', 'Cl', 4)],
  ['CHCl3', 'Chloroform', 'CHCl₃', MORE, { atoms: ['C', 'Cl', 'Cl', 'Cl'], bonds: [[0, 1], [0, 2], [0, 3]], h: [[0, 1]] }],
  ['NH4+', 'Ammonium ion', 'NH₄⁺', MORE, { atoms: ['N'], bonds: [], h: [[0, 4]], charge: 1 }],
  ['H3O+', 'Hydronium ion', 'H₃O⁺', MORE, { atoms: ['O'], bonds: [], h: [[0, 3]], charge: 1 }],
  ['I3-', 'Triiodide ion', 'I₃⁻', MORE, { atoms: ['I', 'I', 'I'], bonds: [[0, 1], [0, 2]], charge: -1 }],
  ['BrF5', 'Bromine pentafluoride', 'BrF₅', MORE, star('Br', 'F', 5)],
  ['N2', 'Nitrogen', 'N₂', MORE, { atoms: ['N', 'N'], bonds: [[0, 1]] }],
  ['HF', 'Hydrogen fluoride', 'HF', MORE, { atoms: ['F'], bonds: [], h: [[0, 1]] }],
  ['HCl', 'Hydrogen chloride', 'HCl', MORE, { atoms: ['Cl'], bonds: [], h: [[0, 1]] }],
  ['HBr', 'Hydrogen bromide', 'HBr', MORE, { atoms: ['Br'], bonds: [], h: [[0, 1]] }],
  ['HI', 'Hydrogen iodide', 'HI', MORE, { atoms: ['I'], bonds: [], h: [[0, 1]] }],
  ['H2S', 'Hydrogen sulfide', 'H₂S', MORE, { atoms: ['S'], bonds: [], h: [[0, 2]] }],
  ['H2O2', 'Hydrogen peroxide', 'H₂O₂', MORE, { atoms: ['O', 'O'], bonds: [[0, 1]], h: [[0, 1], [1, 1]] }],
  ['O2', 'Oxygen', 'O₂', MORE, { atoms: ['O', 'O'], bonds: [[0, 1]] }],
  ['H2', 'Hydrogen', 'H₂', MORE, { atoms: ['H', 'H'], bonds: [[0, 1]] }],
  ['F2', 'Fluorine', 'F₂', MORE, { atoms: ['F', 'F'], bonds: [[0, 1]] }],
  ['Cl2', 'Chlorine', 'Cl₂', MORE, { atoms: ['Cl', 'Cl'], bonds: [[0, 1]] }],
  ['Br2', 'Bromine', 'Br₂', MORE, { atoms: ['Br', 'Br'], bonds: [[0, 1]] }],
  ['I2', 'Iodine', 'I₂', MORE, { atoms: ['I', 'I'], bonds: [[0, 1]] }],
  ['OH-', 'Hydroxide ion', 'OH⁻', MORE, { atoms: ['O'], bonds: [], h: [[0, 1]], charge: -1 }],
  ['F-', 'Fluoride ion', 'F⁻', MORE, { atoms: ['F'], bonds: [], charge: -1 }],
  ['Cl-', 'Chloride ion', 'Cl⁻', MORE, { atoms: ['Cl'], bonds: [], charge: -1 }],
  ['Na+', 'Sodium ion', 'Na⁺', MORE, { atoms: ['Na'], bonds: [], charge: 1 }],

  ['CH3COOH', 'Acetic acid', 'CH₃COOH', ORGANIC, { atoms: ['C', 'C', 'O', 'O'], bonds: [[0, 1], [1, 2], [1, 3]], h: [[0, 3], [3, 1]] }],
  ['C2H5OH', 'Ethanol', 'C₂H₅OH', ORGANIC, { atoms: ['C', 'C', 'O'], bonds: [[0, 1], [1, 2]], h: [[0, 3], [1, 2], [2, 1]] }],
  ['CH3OCH3', 'Dimethyl ether', 'CH₃OCH₃', ORGANIC, { atoms: ['C', 'O', 'C'], bonds: [[0, 1], [1, 2]], h: [[0, 3], [2, 3]] }],
  ['CH3OH', 'Methanol', 'CH₃OH', ORGANIC, { atoms: ['C', 'O'], bonds: [[0, 1]], h: [[0, 3], [1, 1]] }],
  ['C3H8', 'Propane', 'C₃H₈', ORGANIC, { atoms: ['C', 'C', 'C'], bonds: [[0, 1], [1, 2]], h: [[0, 3], [1, 2], [2, 3]] }],
  ['CH3COCH3', 'Acetone', 'CH₃COCH₃', ORGANIC, { atoms: ['C', 'C', 'C', 'O'], bonds: [[0, 1], [1, 2], [1, 3]], h: [[0, 3], [2, 3]] }],
  ['C2H4', 'Ethene', 'C₂H₄', ORGANIC, { atoms: ['C', 'C'], bonds: [[0, 1]], h: [[0, 2], [1, 2]] }],
  ['C2H6', 'Ethane', 'C₂H₆', ORGANIC, { atoms: ['C', 'C'], bonds: [[0, 1]], h: [[0, 3], [1, 3]] }],
  ['C4H10', 'Butane', 'C₄H₁₀', ORGANIC, { atoms: ['C', 'C', 'C', 'C'], bonds: [[0, 1], [1, 2], [2, 3]], h: [[0, 3], [1, 2], [2, 2], [3, 3]] }],
  ['CH3Cl', 'Chloromethane', 'CH₃Cl', ORGANIC, { atoms: ['C', 'Cl'], bonds: [[0, 1]], h: [[0, 3]] }],
  ['CH3NH2', 'Methylamine', 'CH₃NH₂', ORGANIC, { atoms: ['C', 'N'], bonds: [[0, 1]], h: [[0, 3], [1, 2]] }],
  ['CH3CHO', 'Acetaldehyde', 'CH₃CHO', ORGANIC, { atoms: ['C', 'C', 'O'], bonds: [[0, 1], [1, 2]], h: [[0, 3], [1, 1]] }],
  ['CCl3COOH', 'Trichloroacetic acid', 'CCl₃COOH', ORGANIC, { atoms: ['C', 'C', 'O', 'O', 'Cl', 'Cl', 'Cl'], bonds: [[0, 1], [1, 2], [1, 3], [0, 4], [0, 5], [0, 6]], h: [[3, 1]] }],
  ['HCOOH', 'Formic acid', 'HCOOH', ORGANIC, { atoms: ['C', 'O', 'O'], bonds: [[0, 1], [0, 2]], h: [[0, 1], [2, 1]] }],
  ['C2H2', 'Ethyne', 'C₂H₂', ORGANIC, { atoms: ['C', 'C'], bonds: [[0, 1]], h: [[0, 1], [1, 1]] }],
];

export const PRESETS: Preset[] = defs.map(([key, name, display, group, spec]) => ({
  key,
  name,
  display,
  group,
  build: () => skeleton(spec, name),
}));

export const PRESET_GROUPS = [...new Set(PRESETS.map((p) => p.group))];

export function preset(key: string): Preset {
  const p = PRESETS.find((x) => x.key === key);
  if (!p) throw new Error(`No preset ${key}`);
  return p;
}

/** The Unit 2 guided lesson path from the roadmap. */
export const LESSON_UNIT2 = ['CH4', 'NH3', 'H2O', 'CO2', 'SF4', 'XeF4'];
