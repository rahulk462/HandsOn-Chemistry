import { describe, expect, it } from 'vitest';
import { balance, bondEnthalpyEstimate, crossoverT, deltaG, entropySign, isBalanced, REACTION_PRESETS, standardDH, standardDS } from '../src/engine/reactions';

const rx = (key: string) => {
  const p = REACTION_PRESETS.find((x) => x.key === key)!;
  return balance(p.reactants, p.products)!;
};

describe('Phase 3: thermodynamics', () => {
  it('balances every preset reaction', () => {
    for (const p of REACTION_PRESETS) {
      const r = balance(p.reactants, p.products);
      expect(r, p.key).not.toBeNull();
      expect(isBalanced(r!)).toBe(true);
    }
    const c = rx('c3h8');
    expect(c.reactants.map((t) => t.coeff)).toEqual([1, 5]);
    expect(c.products.map((t) => t.coeff)).toEqual([3, 4]);
    expect(rx('nh3').reactants.map((t) => t.coeff)).toEqual([1, 3]);
  });
  it('refuses an impossible balance', () => {
    expect(balance(['H2(g)'], ['O2(g)'])).toBeNull();
  });
  it('estimates CH4 combustion within 10% of the tabulated ΔH°', () => {
    const r = rx('ch4');
    const est = bondEnthalpyEstimate(r).dH;
    const tab = standardDH(r);
    expect(tab).toBeCloseTo(-802.3, 0);
    expect(Math.abs(est - tab) / Math.abs(tab)).toBeLessThan(0.1);
  });
  it('estimates NH3 formation with the expected error from average bond enthalpies', () => {
    // Documented: with the OpenStax/Huheey table the estimate is -109 kJ vs -91.8 tabulated (about 19%).
    const r = rx('nh3');
    expect(bondEnthalpyEstimate(r).dH).toBe(-109);
    expect(standardDH(r)).toBeCloseTo(-91.8, 1);
  });
  it('estimates H2 + Cl2 and H2 + O2 within 5%', () => {
    for (const k of ['hcl', 'h2o']) {
      const r = rx(k);
      expect(Math.abs(bondEnthalpyEstimate(r).dH - standardDH(r)) / Math.abs(standardDH(r))).toBeLessThan(0.05);
    }
  });
  it('shows ΔG of N2O4 -> 2NO2 flipping sign as T rises', () => {
    const r = rx('n2o4');
    const dH = standardDH(r);
    const dS = standardDS(r);
    expect(dH).toBeCloseTo(57.2, 1);
    expect(dS).toBeCloseTo(175.9, 0);
    expect(deltaG(dH, dS, 298)).toBeGreaterThan(0);
    expect(deltaG(dH, dS, 400)).toBeLessThan(0);
    expect(crossoverT(dH, dS)!).toBeCloseTo(325, -1);
    expect(entropySign(r).sign).toBe('+');
  });
  it('says bond enthalpies do not apply to ionic CaCO3', () => {
    expect(bondEnthalpyEstimate(rx('caco3')).unavailable).toMatch(/ionic/);
    expect(standardDH(rx('caco3'))).toBeCloseTo(179.2, 1);
  });
});
