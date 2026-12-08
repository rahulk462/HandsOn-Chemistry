import { describe, expect, it } from 'vitest';
import golden from './golden.json';
import { analyze } from '../src/engine/analyze';
import { preset } from '../src/engine/presets';

type Entry = {
  key: string;
  electrons: number;
  center?: string;
  eg?: string;
  shape?: string;
  angles?: [number, number][];
  polar: string;
  resonance: number;
  fc?: Record<string, number>;
  orders?: number[];
};

describe('golden set: textbook Lewis structure, shape, angles and polarity', () => {
  for (const g of golden.molecules as Entry[]) {
    it(g.key, () => {
      const mol = preset(g.key).build();
      const a = analyze(mol);
      expect(a.ok, a.problems.map((p) => p.message).join('; ')).toBe(true);
      expect(a.totalElectrons).toBe(g.electrons);
      expect(a.lewis?.forms.length).toBe(g.resonance);
      expect(a.currentForm).toBeGreaterThanOrEqual(0);
      expect(a.polarity?.verdict).toBe(g.polar);
      if (g.orders) expect(mol.bonds.map((b) => b.order)).toEqual(g.orders);
      if (g.fc) {
        const nonzero: Record<string, number> = {};
        a.assignment.formalCharge.forEach((f, i) => f !== 0 && (nonzero[String(i)] = f));
        expect(nonzero).toEqual(g.fc);
      }
      if (g.center) {
        const c = a.centers.find((x) => mol.atoms[x.atom].element === g.center);
        expect(c, `no central ${g.center}`).toBeTruthy();
        expect(c!.electronGeometry).toBe(g.eg);
        expect(c!.shape).toBe(g.shape);
        if (g.angles) {
          // every model angle falls in one of the textbook ranges, and every range is used
          for (const ang of c!.modelAngles) {
            expect(g.angles.some(([lo, hi]) => ang >= lo && ang <= hi), `${ang} not in ${JSON.stringify(g.angles)}`).toBe(true);
          }
          for (const [lo, hi] of g.angles) {
            expect(c!.modelAngles.some((ang) => ang >= lo && ang <= hi), `no angle in [${lo}, ${hi}]: ${c!.modelAngles}`).toBe(true);
          }
        }
      }
    });
  }
});
