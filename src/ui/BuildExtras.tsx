// Extra Build-page actions: take off an H⁺ (Phase 4) and ask RDKit for a second opinion.
import { useState } from 'react';
import { acidicHydrogens, conjugateBase } from '../engine/acids';
import type { Analysis } from '../engine/analyze';
import { crossCheck, type CrossCheck, type RDKitLike } from '../engine/rdkit';
import { useStore } from './store';

const RDKIT_VERSION = '2026.9.3';
const CDN = `https://cdn.jsdelivr.net/npm/@rdkit/rdkit@${RDKIT_VERSION}/dist/`;

let rdkit: Promise<RDKitLike> | null = null;
function loadRDKit(): Promise<RDKitLike> {
  if (rdkit) return rdkit;
  rdkit = new Promise<RDKitLike>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${CDN}RDKit_minimal.js`;
    s.async = true;
    s.onload = () => {
      const init = (window as unknown as { initRDKitModule?: (o: { locateFile: () => string }) => Promise<RDKitLike> }).initRDKitModule;
      if (!init) return reject(new Error('RDKit did not load'));
      init({ locateFile: () => `${CDN}RDKit_minimal.wasm` }).then(resolve, reject);
    };
    s.onerror = () => reject(new Error('RDKit could not be downloaded'));
    document.head.appendChild(s);
  });
  rdkit.catch(() => (rdkit = null));
  return rdkit;
}

export function BuildExtras({ analysis }: { analysis: Analysis | null }) {
  const s = useStore();
  const [check, setCheck] = useState<{ state: 'idle' | 'loading' | 'done' | 'error'; result?: CrossCheck; error?: string; key?: string }>({ state: 'idle' });
  const hs = s.molecule.atoms.some((a) => a.element === 'H') && analysis?.ok ? acidicHydrogens(s.molecule) : [];
  const molKey = JSON.stringify([s.molecule.charge, s.molecule.bonds]);
  const stale = check.key !== molKey;
  return (
    <span className="extras">
      <button
        disabled={!hs.length}
        title="Take the most acidic H⁺ off and draw the conjugate base"
        onClick={() => {
          const base = conjugateBase(s.molecule, hs[0]);
          s.setMolecule(base);
        }}
      >
        Remove H⁺
      </button>
      <button
        disabled={!analysis?.ok || check.state === 'loading'}
        title="Compare this Lewis structure with RDKit, a standard chemistry library (downloads about 7 MB the first time)"
        onClick={async () => {
          if (!analysis) return;
          setCheck({ state: 'loading' });
          try {
            const R = await loadRDKit();
            setCheck({ state: 'done', result: crossCheck(R, analysis.graph, analysis.assignment), key: molKey });
          } catch (e) {
            setCheck({ state: 'error', error: e instanceof Error ? e.message : String(e), key: molKey });
          }
        }}
      >
        {check.state === 'loading' ? 'Checking…' : 'Check with RDKit'}
      </button>
      {!stale && check.state === 'done' && check.result && (
        <span className={`rdkit ${check.result.agrees ? 'ok' : 'bad'}`} role="status">
          {check.result.agrees ? 'RDKit agrees' : 'RDKit disagrees'}: {check.result.canonical ?? check.result.smiles}
          {check.result.messages.length ? ` · ${check.result.messages.join(' ')}` : ''}
        </span>
      )}
      {!stale && check.state === 'error' && (
        <span className="rdkit bad" role="status">
          {check.error}. The check needs an internet connection; everything else works offline.
        </span>
      )}
    </span>
  );
}
