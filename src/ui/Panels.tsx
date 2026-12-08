import { useState } from 'react';
import type { Analysis } from '../engine/analyze';
import { ELEMENTS, element, valence } from '../engine/elements';
import { useStore } from './store';

const QUICK = ['H', 'B', 'C', 'N', 'O', 'F', 'P', 'S', 'Cl', 'Br', 'I', 'Xe'];

export function Toolbar() {
  const s = useStore();
  const [table, setTable] = useState(false);
  return (
    <div className="toolbar" role="toolbar" aria-label="Molecule editor tools">
      <div className="group elements">
        {QUICK.map((el) => (
          <button key={el} className={`el${s.element === el && s.tool === 'draw' ? ' on' : ''}`} onClick={() => s.setElement(el)} title={element(el).name}>
            {el}
          </button>
        ))}
        <button className={`more${table ? ' on' : ''}`} onClick={() => setTable(!table)} aria-expanded={table}>
          {QUICK.includes(s.element) ? 'More' : s.element}
        </button>
        {table && <PeriodicTable onPick={(el) => (s.setElement(el), setTable(false))} onClose={() => setTable(false)} />}
      </div>
      <div className="group">
        <Seg value={s.tool} onChange={(t) => s.setTool(t)} options={[['draw', 'Draw'], ['move', 'Move'], ['erase', 'Erase']]} label="Tool" />
      </div>
      <div className="group charge" aria-label="Overall charge">
        <span>Charge</span>
        <button onClick={() => s.setCharge(s.molecule.charge - 1)} aria-label="Decrease charge">−</button>
        <output>{s.molecule.charge > 0 ? `+${s.molecule.charge}` : s.molecule.charge}</output>
        <button onClick={() => s.setCharge(s.molecule.charge + 1)} aria-label="Increase charge">+</button>
      </div>
      <div className="group actions">
        <button onClick={s.undo} disabled={!s.past.length} title="Undo (Ctrl+Z)">Undo</button>
        <button onClick={s.redo} disabled={!s.future.length} title="Redo (Ctrl+Shift+Z)">Redo</button>
        <button onClick={s.fillHydrogens} title="Add hydrogens to reach each atom's usual number of bonds">Add H</button>
        <button onClick={() => s.bestStructure()} title="Choose bond orders by the AP rules (octets, then fewest formal charges)">Best Lewis structure</button>
        <button onClick={s.tidy}>Tidy</button>
        <button onClick={s.clear}>Clear</button>
      </div>
    </div>
  );
}

function PeriodicTable({ onPick, onClose }: { onPick: (el: string) => void; onClose: () => void }) {
  return (
    <div className="ptable" role="dialog" aria-label="Periodic table">
      <div className="ptable-head">
        <strong>Periodic table</strong>
        <span>Greyed-out elements are outside the AP main-group scope.</span>
        <button onClick={onClose} aria-label="Close">×</button>
      </div>
      <div className="ptable-grid">
        {ELEMENTS.map((e) => (
          <button
            key={e.symbol}
            style={{ gridColumn: e.group, gridRow: e.period }}
            disabled={!e.inScope}
            title={e.inScope ? `${e.name}: ${e.valence} valence electrons, EN ${e.en ?? '—'}` : `${e.name}: ${e.outOfScopeReason}`}
            onClick={() => onPick(e.symbol)}
          >
            <b>{e.symbol}</b>
            <small>{e.en ?? ''}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function ViewToggles() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const t = (k: keyof typeof view, label: string) => (
    <label className="chk">
      <input type="checkbox" checked={view[k]} onChange={(e) => setView({ [k]: e.target.checked })} />
      {label}
    </label>
  );
  return (
    <div className="view-toggles">
      <Seg value={view.spaceFill ? 'sf' : 'bs'} onChange={(v) => setView({ spaceFill: v === 'sf' })} options={[['bs', 'Ball and stick'], ['sf', 'Space filling']]} label="Model style" />
      {t('lonePairs', 'Lone pairs')}
      {t('bondDipoles', 'Bond dipoles')}
      {t('netDipole', 'Net dipole')}
      {t('chargeColors', 'Partial charges')}
      {t('labels', 'Labels')}
    </div>
  );
}

function fcText(f: number) {
  return f > 0 ? `+${f}` : `−${-f}`;
}

export function AnalysisPanel({ analysis, hidden, name }: { analysis: Analysis; hidden: boolean; name: string }) {
  const s = useStore();
  const mol = s.molecule;
  const a = analysis;
  if (!mol.atoms.length) return null;

  // valence electron sum, e.g. "N 5 + O 6 × 3 + 1 (charge) = 24"
  const counts = new Map<string, number>();
  mol.atoms.forEach((x) => counts.set(x.element, (counts.get(x.element) ?? 0) + 1));
  const sum = [...counts].map(([el, n]) => `${el} ${valence(el)}${n > 1 ? ` × ${n}` : ''}`).join(' + ') + (mol.charge ? ` ${mol.charge < 0 ? '+' : '−'} ${Math.abs(mol.charge)} for the ${mol.charge < 0 ? 'negative' : 'positive'} charge` : '');

  const fcs = a.assignment.formalCharge.map((f, i) => ({ f, el: mol.atoms[i].element })).filter((x) => x.f !== 0);
  const errors = a.problems.filter((p) => p.level === 'error');
  const warnings = a.problems.filter((p) => p.level === 'warning');
  const forms = a.lewis?.forms.length ?? 0;
  const better = a.lewis && a.currentForm < 0;

  return (
    <section className="analysis" aria-label="Analysis">
      <article className="card">
        <h3>Lewis structure</h3>
        <p className="big">
          {a.totalElectrons} <span>valence electrons</span>
        </p>
        <p className="sum">{sum}</p>
        {errors.length === 0 && !better && <p className="ok">Valid Lewis structure.</p>}
        {errors.map((p, i) => (
          <p key={i} className="problem error">{p.message}</p>
        ))}
        {better && (
          <p className="problem hint">
            A structure with {errors.length ? 'complete octets' : 'fewer formal charges'} exists.{' '}
            <button className="link" onClick={() => s.bestStructure()}>Show it</button>
          </p>
        )}
        {warnings.map((p, i) => (
          <p key={i} className="problem warn">{p.message}</p>
        ))}
        <p className="fc">
          <b>Formal charges:</b> {fcs.length ? fcs.map((x, i) => <span key={i}>{x.el} {fcText(x.f)}</span>) : 'all zero'}
        </p>
      </article>

      <article className="card">
        <h3>Resonance</h3>
        {forms > 1 ? (
          <>
            <p className="big">
              {forms} <span>equivalent structures</span>
            </p>
            <p>
              {a.currentForm >= 0 ? `You are looking at form ${a.currentForm + 1}.` : 'Your drawing is not one of them.'} The real molecule is an average (a resonance hybrid), so equivalent bonds are the same length.
            </p>
            <div className="forms">
              {a.lewis!.forms.slice(0, 8).map((_, i) => (
                <button key={i} className={i === a.currentForm ? 'on' : ''} onClick={() => s.bestStructure(i)}>
                  Form {i + 1}
                </button>
              ))}
            </div>
            <p className="note">Thin translucent sticks in the 3D view show the partial bonds of the hybrid.</p>
          </>
        ) : (
          <>
            <p className="big">
              1 <span>best structure</span>
            </p>
            <p>{forms === 1 ? 'No resonance: only one arrangement of bonds gives the best formal charges.' : 'No valid structure for this skeleton yet.'}</p>
          </>
        )}
      </article>

      <article className={`card${hidden ? ' locked' : ''}`}>
        <h3>Shape (VSEPR)</h3>
        {hidden ? (
          <Locked />
        ) : !a.ok ? (
          <p>Fix the Lewis structure first: the shape depends on how many bonding and lone-pair domains each atom has.</p>
        ) : a.centers.length === 0 ? (
          <p>{mol.atoms.length === 2 ? 'Two atoms are always linear.' : 'Shapes appear for atoms bonded to two or more others.'}</p>
        ) : (
          a.centers.slice(0, 4).map((c) => (
            <div key={c.atom} className="center">
              {a.centers.length > 1 && <h4>Around {mol.atoms[c.atom].element}<sub>{c.atom + 1}</sub></h4>}
              <p className="big shape">{c.shape}</p>
              <dl>
                <dt>Electron domains</dt>
                <dd>
                  {c.domains} ({c.bonding} bonding, {c.nonbonding} nonbonding)
                </dd>
                <dt>Electron geometry</dt>
                <dd>{c.electronGeometry}</dd>
                <dt>Textbook angle</dt>
                <dd>{c.idealAngles}</dd>
                <dt>Model angles</dt>
                <dd>{c.modelAngles.map((x) => `${x}°`).join(', ')}</dd>
                {c.hybridization && (
                  <>
                    <dt>Hybridization</dt>
                    <dd>{c.hybridization}</dd>
                  </>
                )}
              </dl>
              {c.nonbonding > 0 && c.domains <= 4 && <p className="note">Lone pairs push harder than bonding pairs, so the angle closes below {c.idealAngles}.</p>}
            </div>
          ))
        )}
        {!hidden && a.centers.length > 4 && <p className="note">Showing 4 of {a.centers.length} central atoms. Click any atom in 3D to measure its angles.</p>}
      </article>

      <article className={`card${hidden ? ' locked' : ''}`}>
        <h3>Polarity</h3>
        {hidden ? (
          <Locked />
        ) : a.polarity ? (
          <>
            <p className={`big verdict ${a.polarity.verdict.replace(' ', '-')}`}>{a.polarity.verdict}</p>
            <p>{a.polarity.explanation}</p>
            <BondTable analysis={a} />
          </>
        ) : (
          <p>Fix the structure to see its polarity.</p>
        )}
      </article>
      <span className="sr-only">{name}</span>
    </section>
  );
}

function BondTable({ analysis }: { analysis: Analysis }) {
  const rows = new Map<string, { dEN: number; polar: boolean; n: number }>();
  analysis.polarity!.bondDipoles.forEach((b) => {
    const [x, y] = [analysis.graph.elements[b.from], analysis.graph.elements[b.to]];
    const k = `${x}–${y}`;
    const r = rows.get(k);
    if (r) r.n++;
    else rows.set(k, { dEN: b.deltaEN, polar: b.polar, n: 1 });
  });
  return (
    <table className="bonds">
      <thead>
        <tr>
          <th>Bond</th>
          <th className="num">ΔEN</th>
          <th>Type</th>
        </tr>
      </thead>
      <tbody>
        {[...rows].map(([k, r]) => (
          <tr key={k}>
            <td>
              {k}
              {r.n > 1 ? ` × ${r.n}` : ''}
            </td>
            <td className="num">{r.dEN.toFixed(2)}</td>
            <td>{r.dEN >= 1.7 ? 'very polar' : r.polar ? 'polar covalent' : 'nonpolar covalent'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Locked() {
  const reveal = useStore((s) => s.reveal);
  const predict = useStore((s) => s.predictFirst);
  return (
    <div className="locked-body">
      <p>{predict ? 'Answer the prediction first.' : 'Hidden until the teacher reveals it.'}</p>
      {!predict && <button onClick={reveal}>Reveal</button>}
    </div>
  );
}
