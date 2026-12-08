import { describe, expect, it } from 'vitest';
import enthalpies from '../src/data/bondEnthalpies.json';
import { analyze, formula } from '../src/engine/analyze';
import { ELEMENTS } from '../src/engine/elements';
import { assignElectrons, toGraph, totalValenceElectrons } from '../src/engine/lewis';
import { preset } from '../src/engine/presets';
import type { MoleculeInput } from '../src/engine/types';

function mol(elements: string[], bonds: [number, number, (1 | 2 | 3)?][], charge = 0): MoleculeInput {
  return {
    charge,
    atoms: elements.map((element, i) => ({ id: `a${i}`, element, pos2d: [0, 0] })),
    bonds: bonds.map(([a, b, o], i) => ({ id: `b${i}`, a: `a${a}`, b: `a${b}`, order: o ?? 1 })),
  };
}

describe('Phase 0', () => {
  it('water has 8 valence electrons', () => {
    expect(totalValenceElectrons(toGraph(preset('H2O').build()))).toBe(8);
  });
  it('elements.json covers periods 1-5 and greys out transition metals', () => {
    expect(ELEMENTS.length).toBe(54);
    expect(ELEMENTS.filter((e) => e.group >= 3 && e.group <= 12).every((e) => !e.inScope)).toBe(true);
    expect(ELEMENTS.filter((e) => [1, 2, 13, 14, 15, 16, 17].includes(e.group)).every((e) => e.inScope && e.en != null)).toBe(true);
  });
});

describe('Lewis bookkeeping', () => {
  it('fills lone pairs from valence minus bonding electrons', () => {
    const a = analyze(mol(['N', 'H', 'H', 'H'], [[0, 1], [0, 2], [0, 3]]));
    expect(a.molecule.atoms[0].lonePairs).toBe(1);
    expect(a.molecule.atoms.slice(1).every((x) => x.lonePairs === 0)).toBe(true);
  });

  it('computes FC = V - N - B/2', () => {
    // hydronium: O has 6 valence, 2 nonbonding, 6 bonding electrons -> +1
    const a = analyze(mol(['O', 'H', 'H', 'H'], [[0, 1], [0, 2], [0, 3]], 1));
    expect(a.assignment.formalCharge).toEqual([1, 0, 0, 0]);
  });

  it('flags an expanded octet on a period-2 atom', () => {
    // carbon with five bonds
    const a = analyze(mol(['C', 'H', 'H', 'H', 'H', 'H'], [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5]]));
    expect(a.ok).toBe(false);
    expect(a.problems.some((p) => p.level === 'error' && /period 2/.test(p.message))).toBe(true);
  });

  it('allows an expanded octet for period 3 (PCl5) but warns', () => {
    const a = analyze(preset('PCl5').build());
    expect(a.ok).toBe(true);
    expect(a.problems.some((p) => p.level === 'warning' && /expanded octet/.test(p.message))).toBe(true);
  });

  it('flags an incomplete octet on oxygen when CO2 is drawn with single bonds', () => {
    const a = analyze(mol(['C', 'O', 'O'], [[0, 1], [0, 2]]));
    expect(a.ok).toBe(false);
    expect(a.currentForm).toBe(-1);
    expect(a.lewis?.forms[0].orders).toEqual([2, 2]);
    expect(a.embedding).toBeNull();
  });

  it('allows the incomplete octet on boron in BF3', () => {
    const a = analyze(preset('BF3').build());
    expect(a.ok).toBe(true);
    expect(a.problems.find((p) => /incomplete octet/.test(p.message))?.level).toBe('warning');
  });

  it('says when the bonds use more electrons than exist', () => {
    const a = analyze(mol(['H', 'H'], [[0, 1, 2]]));
    expect(a.ok).toBe(false);
  });

  it('places the odd electron of NO2 on nitrogen', () => {
    const g = toGraph(preset('NO2').build());
    const a = assignElectrons(g, [1, 2]);
    expect(a.unpaired).toEqual([1, 0, 0]);
  });

  it('averages bond orders over resonance forms (nitrate 4/3, acetate 1.5)', () => {
    const n = analyze(preset('NO3-').build());
    expect(n.molecule.bonds.every((b) => Math.abs(b.averageOrder - 4 / 3) < 1e-9)).toBe(true);
    const ac = analyze(preset('CH3COO-').build());
    const co = ac.molecule.bonds.filter((b) => b.a === 'a1' && (b.b === 'a2' || b.b === 'a3'));
    expect(co.map((b) => b.averageOrder)).toEqual([1.5, 1.5]);
  });
});

describe('formulas', () => {
  it('writes Hill formulas with charges', () => {
    expect(formula(preset('CO3-2').build())).toBe('CO₃²⁻');
    expect(formula(preset('C2H5OH').build())).toBe('C₂H₆O');
  });
});

describe('bond enthalpy table', () => {
  const t = enthalpies.enthalpies as Record<string, number>;
  it('has the bonds of the common AP thermochemistry reactions', () => {
    for (const k of ['C-H', 'O=O', 'H-O', 'H-H', 'N#N', 'H-N', 'C-C', 'C=O', 'Cl-Cl', 'Cl-H', 'C-O']) expect(t[k], k).toBeGreaterThan(0);
  });
  it('estimates CH4 combustion within 10% of the tabulated -802 kJ/mol', () => {
    // CH4 + 2 O2 -> CO2 + 2 H2O(g); the C=O bonds in CO2 use their own average (799)
    const broken = 4 * t['C-H'] + 2 * t['O=O'];
    const formed = 2 * enthalpies.special['C=O(CO2)'] + 4 * t['H-O'];
    const dH = broken - formed;
    expect(Math.abs(dH - -802) / 802).toBeLessThan(0.1);
  });
});
