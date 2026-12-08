import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze';
import { acid, acidicHydrogens, addToBuffer, compareAcids, conjugateBase, FACTOR_PRESETS, hendersonPH, mixturePH, pKa, strongAcidPH, titrationCurve, weakAcidICE } from '../src/engine/acids';
import { preset } from '../src/engine/presets';

const kaNum = (k: string) => {
  const v = acid(k).Ka;
  return v === 'strong' ? 1e3 : v;
};

describe('Phase 4: structure and acid strength', () => {
  it('removes the O–H hydrogen of acetic acid, not a C–H', () => {
    const m = preset('CH3COOH').build();
    const h = acidicHydrogens(m)[0];
    const b = m.bonds.find((x) => x.a === h || x.b === h)!;
    expect(m.atoms.find((x) => x.id === (b.a === h ? b.b : b.a))!.element).toBe('O');
    const base = analyze(conjugateBase(m, h));
    expect(base.molecule.charge).toBe(-1);
    expect(base.lewis!.forms.length).toBe(2);
  });
  for (const f of FACTOR_PRESETS) {
    it(`${f.title}: picks the acid with the larger Ka (${f.pair.join(' vs ')})`, () => {
      const c = compareAcids(preset(f.pair[0]).build(), preset(f.pair[1]).build(), [f.pair[0], f.pair[1]]);
      const truth = kaNum(f.pair[0]) > kaNum(f.pair[1]) ? 0 : 1;
      expect(c.stronger).toBe(truth);
      expect(c.factor).toBe(f.factor);
    });
  }
});

describe('Phase 4: Ka, pH and buffers', () => {
  it('0.10 M acetic acid has pH 2.88', () => {
    const ice = weakAcidICE(1.8e-5, 0.1);
    expect(ice.pH).toBeCloseTo(2.88, 2);
    expect(ice.approxOk).toBe(true);
  });
  it('0.10 M HF needs the quadratic (approximation fails the 5% test)', () => {
    expect(weakAcidICE(6.8e-4, 0.01).approxOk).toBe(false);
  });
  it('a strong but dilute acid can have a higher pH than a concentrated weak acid', () => {
    expect(strongAcidPH(0.001)).toBeCloseTo(3.0, 2);
    expect(weakAcidICE(1.8e-5, 1.0).pH).toBeLessThan(strongAcidPH(0.001));
  });
  it('a 1:1 buffer sits at pH = pKa and resists added acid', () => {
    const Ka = 1.8e-5;
    expect(mixturePH(Ka, 0.1, 0.1, 1)).toBeCloseTo(pKa(Ka), 2);
    const after = addToBuffer({ HA: 0.1, A: 0.1, volumeL: 1 }, 0.01);
    expect(after.state.HA).toBeCloseTo(0.11, 10);
    expect(hendersonPH(Ka, after.state.HA, after.state.A)).toBeCloseTo(4.66, 2);
  });
  it('titration of 0.1 M acetic acid: half-equivalence pH = pKa, equivalence pH ≈ 8.7', () => {
    const t = titrationCurve(1.8e-5, 0.1, 25, 0.1);
    expect(t.veq).toBeCloseTo(25, 6);
    expect(t.halfPH!).toBeCloseTo(pKa(1.8e-5), 1);
    expect(t.eqPH).toBeGreaterThan(8.6);
    expect(t.eqPH).toBeLessThan(8.9);
  });
  it('strong acid titration has equivalence pH 7', () => {
    expect(titrationCurve('strong', 0.1, 25, 0.1).eqPH).toBeCloseTo(7, 1);
  });
});
