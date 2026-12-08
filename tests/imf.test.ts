import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze';
import { imfProfile, interactionLayout, rankByBoilingPoint, RANKING_SETS, TEST_PAIRS } from '../src/engine/imf';
import { preset } from '../src/engine/presets';
import { length, sub } from '../src/engine/vec';

const prof = (k: string) => imfProfile(analyze(preset(k).build()));

describe('Phase 2: IMF detector', () => {
  it('tags the right forces', () => {
    const kinds = (k: string) => prof(k).forces.map((f) => f.kind);
    expect(kinds('CH4')).toEqual(['london']);
    expect(kinds('CH3OCH3')).toEqual(['london', 'dipole']);
    expect(kinds('C2H5OH')).toEqual(['london', 'dipole', 'hbond']);
    expect(kinds('HF')).toContain('hbond');
    expect(kinds('HCl')).not.toContain('hbond');
    expect(kinds('CO2')).toEqual(['london']);
    expect(kinds('H2S')).toEqual(['london', 'dipole']);
    expect(kinds('CH3COCH3')).toEqual(['london', 'dipole']);
  });
  it('orders the roadmap test pairs correctly', () => {
    for (const [hi, lo] of TEST_PAIRS) expect(prof(hi).index, `${hi} > ${lo}`).toBeGreaterThan(prof(lo).index);
  });
  for (const set of RANKING_SETS) {
    it(`ranks "${set.title}" in true boiling-point order`, () => {
      const ranked = rankByBoilingPoint(set.keys.map((key) => ({ key, profile: prof(key) }))).map((r) => r.key);
      const truth = [...set.keys].sort((a, b) => set.bp[a] - set.bp[b]);
      expect(ranked).toEqual(truth);
    });
  }
  it('lays out water copies with a 1.85 Å hydrogen bond', () => {
    const lay = interactionLayout(analyze(preset('H2O').build()))!;
    expect(lay.mode).toBe('hbond');
    expect(lay.links).toHaveLength(2);
    expect(length(sub(lay.links[0].a, lay.links[0].b))).toBeCloseTo(1.85, 2);
  });
  it('uses dipole alignment for acetone and plain spacing for methane', () => {
    expect(interactionLayout(analyze(preset('CH3COCH3').build()))!.mode).toBe('dipole');
    expect(interactionLayout(analyze(preset('CH4').build()))!.mode).toBe('london');
  });
});
