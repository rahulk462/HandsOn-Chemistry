import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze';
import { PRESETS } from '../src/engine/presets';
import { crossCheck, type RDKitLike } from '../src/engine/rdkit';

let R: RDKitLike;
beforeAll(async () => {
  const require = createRequire(import.meta.url);
  const init = require('../node_modules/@rdkit/rdkit/dist/RDKit_minimal.js');
  R = await init();
});

describe('RDKit cross-check of every preset', () => {
  for (const p of PRESETS) {
    it(p.key, () => {
      const a = analyze(p.build());
      const c = crossCheck(R, a.graph, a.assignment);
      expect(c.canonical, c.smiles).toBeTruthy();
      expect(c.agrees, `${c.smiles}: ${c.messages.join(' ')}`).toBe(true);
    });
  }
  it('writes readable SMILES', () => {
    const a = analyze(PRESETS.find((p) => p.key === 'CH3COOH')!.build());
    expect(crossCheck(R, a.graph, a.assignment).canonical).toBe('CC(=O)O');
  });
});
