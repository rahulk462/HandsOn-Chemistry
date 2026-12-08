import { describe, expect, it } from 'vitest';
import { buildCell } from '../src/engine/electrochem';
import { arrheniusRatio, fractionAbove } from '../src/engine/kinetics';
import { configuration, pesPeaks, valenceElectrons } from '../src/engine/pes';

describe('Phase 5: galvanic cells', () => {
  it('Zn/Cu cell: Zn is the anode, E° = 1.10 V, ΔG° = −212 kJ', () => {
    const c = buildCell('Cu2+', 'Zn2+');
    expect(c.anode.key).toBe('Zn2+');
    expect(c.cathode.key).toBe('Cu2+');
    expect(c.Ecell).toBeCloseTo(1.1, 2);
    expect(c.n).toBe(2);
    expect(c.dG).toBeCloseTo(-212.3, 0);
    expect(c.K).toBeGreaterThan(1e36);
  });
  it('Ag/Cu cell uses n = 2 and doubles the silver half-reaction', () => {
    const c = buildCell('Ag+', 'Cu2+');
    expect(c.Ecell).toBeCloseTo(0.46, 2);
    expect(c.n).toBe(2);
    expect(c.overall).toBe('2Ag⁺ + Cu → 2Ag + Cu²⁺');
  });
  it('Al/Cu needs 6 electrons', () => {
    expect(buildCell('Al3+', 'Cu2+').n).toBe(6);
  });
});

describe('Phase 5: PES', () => {
  it('neon has three peaks with 2:2:6 electrons and 1s far left', () => {
    const p = pesPeaks('Ne');
    expect(p.map((x) => x.electrons)).toEqual([2, 2, 6]);
    expect(p[0].energy).toBeGreaterThan(p[1].energy);
    expect(configuration('Ne')).toBe('1s² 2s² 2p⁶');
  });
  it('1s binding energy rises with nuclear charge across period 2 and 3', () => {
    const els = ['Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca'];
    const e = els.map((s) => pesPeaks(s)[0].energy);
    for (let i = 1; i < e.length; i++) expect(e[i]).toBeGreaterThan(e[i - 1]);
  });
  it('counts valence electrons', () => {
    expect(valenceElectrons('Cl')).toBe(7);
    expect(valenceElectrons('Ca')).toBe(2);
  });
});

describe('Phase 5: kinetics', () => {
  it('more molecules clear Ea at higher temperature, fewer at higher Ea', () => {
    expect(fractionAbove(50, 350)).toBeGreaterThan(fractionAbove(50, 300));
    expect(fractionAbove(80, 300)).toBeLessThan(fractionAbove(50, 300));
  });
  it('a 10 K rise near room temperature roughly doubles the rate for Ea ≈ 50 kJ/mol', () => {
    const r = arrheniusRatio(50, 308, 298);
    expect(r).toBeGreaterThan(1.8);
    expect(r).toBeLessThan(2.1);
  });
});
