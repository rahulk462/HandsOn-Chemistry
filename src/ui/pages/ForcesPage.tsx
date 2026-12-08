import { useMemo, useState } from 'react';
import { analyze } from '../../engine/analyze';
import { explainPair, forcesBetween, imfProfile, interactionLayout, rankByBoilingPoint, RANKING_SETS, type IMFProfile } from '../../engine/imf';
import { PRESETS, preset } from '../../engine/presets';
import { Hidden, Predict, Section, useReveal } from '../common';
import { record } from '../progress';
import { Scene, type SceneMol } from '../Scene';

const CHOICES = PRESETS.filter((p) => !['Unit 2: resonance and formal charge'].includes(p.group) || ['O3', 'CO'].includes(p.key));

function useProfile(key: string) {
  return useMemo(() => {
    const mol = preset(key).build();
    const a = analyze(mol);
    return { mol, a, profile: imfProfile(a), p: preset(key) };
  }, [key]);
}

const CHIP: Record<string, string> = { london: 'London dispersion', dipole: 'Dipole–dipole', hbond: 'Hydrogen bonding', 'ion-dipole': 'Ion–dipole', ionic: 'Ion charge' };

function ForceList({ profile }: { profile: IMFProfile }) {
  return (
    <ul className="forces">
      {profile.forces.map((f) => (
        <li key={f.kind} className={`force ${f.kind}`}>
          <b>{f.label}</b>
          <span>{f.detail}</span>
        </li>
      ))}
    </ul>
  );
}

export function ForcesPage() {
  const [aKey, setA] = useState('C2H5OH');
  const [bKey, setB] = useState('CH3OCH3');
  const A = useProfile(aKey);
  const B = useProfile(bKey);
  const [view, setView] = useState<'a' | 'b'>('a');
  const [hidden, reveal] = useReveal(`${aKey}|${bKey}`);
  const shown = view === 'a' ? A : B;
  const layout = useMemo(() => interactionLayout(shown.a, 3), [shown]);
  const mols: SceneMol[] = layout
    ? layout.copies.map((cp) => ({
        atoms: cp.map((pos, i) => ({ el: shown.mol.atoms[i].element, pos })),
        bonds: shown.a.graph.edges.map(([a, b], k) => ({ a, b, order: shown.a.molecule.bonds[k].averageOrder })),
      }))
    : [];
  const ions = A.profile.charge !== 0 || B.profile.charge !== 0;
  const hi = A.profile.index >= B.profile.index ? A : B;
  const lo = hi === A ? B : A;
  const between = forcesBetween(A.profile, B.profile);

  return (
    <div className="page">
      <Section title="Which forces hold the molecules together?" lead="Pick two substances. The app tags the intermolecular forces in each from its structure, then explains which one boils higher.">
        <div className="pick-row">
          <label>
            Substance A
            <select value={aKey} onChange={(e) => setA(e.target.value)}>
              {CHOICES.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.display} {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Substance B
            <select value={bKey} onChange={(e) => setB(e.target.value)}>
              {CHOICES.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.display} {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="two">
          {[A, B].map((x, i) => (
            <article key={i} className="card">
              <h3>{i === 0 ? 'A' : 'B'}: {x.p.name}</h3>
              <p className="big">{x.p.display}</p>
              <p className="sum">
                {x.profile.electrons} electrons · {x.a.polarity?.verdict ?? '—'}
                {x.profile.donors ? ` · ${x.profile.donors} H on N/O/F` : ''}
              </p>
              {hidden ? <p className="note">Forces hidden until revealed.</p> : <ForceList profile={x.profile} />}
            </article>
          ))}
        </div>
        {ions ? (
          <article className="card wide">
            <h3>Forces between A and B</h3>
            {hidden ? <Hidden onReveal={reveal} /> : <p>{between.map((f) => f.label).join(', ')}. {between.find((f) => f.kind === 'ion-dipole')?.detail ?? ''}</p>}
          </article>
        ) : (
          <article className="card wide verdict-card">
            <h3>Which boils higher?</h3>
            {aKey === bKey ? (
              <p>Pick two different substances.</p>
            ) : (
              <Predict
                itemKey={`${aKey}|${bKey}`}
                question={`Which has the higher boiling point, ${A.p.display} or ${B.p.display}?`}
                choices={[
                  { value: aKey, label: A.p.display },
                  { value: bKey, label: B.p.display },
                ]}
                correct={hi.p.key}
                explain={explainPair(hi.p.display, hi.profile, lo.p.display, lo.profile)}
                onAnswer={(right) => {
                  record('forces', `${aKey}|${bKey}`, right);
                  reveal();
                }}
              />
            )}
          </article>
        )}
      </Section>

      <Section title="See the attraction" lead="Three molecules placed the way they attract each other. Green dashes are hydrogen bonds; pink dashes line up the δ+ end of one molecule with the δ− end of the next.">
        <div className="seg-row">
          <div className="seg" role="radiogroup" aria-label="Which substance">
            <button className={view === 'a' ? 'on' : ''} onClick={() => setView('a')}>{A.p.display}</button>
            <button className={view === 'b' ? 'on' : ''} onClick={() => setView('b')}>{B.p.display}</button>
          </div>
          <span className="note">
            {layout?.mode === 'hbond' ? 'Hydrogen bonds form between molecules, not inside one: no covalent bond breaks when the liquid boils.' : layout?.mode === 'dipole' ? 'Dipole–dipole: opposite partial charges line up.' : 'Only London dispersion: momentary dipoles in the electron clouds.'}
          </span>
        </div>
        <div className="stage-box">{layout && <Scene mols={mols} links={layout.links} height={380} />}</div>
      </Section>

      <MisconceptionHbond />
      <Ranking />
    </div>
  );
}

function MisconceptionHbond() {
  return (
    <Section title="Check: what breaks when water boils?">
      <Predict
        itemKey="hbond-boil"
        question="When liquid water boils, which attractions are overcome?"
        choices={[
          { value: 'covalent', label: 'O–H covalent bonds inside each molecule' },
          { value: 'imf', label: 'Hydrogen bonds between molecules' },
        ]}
        correct="imf"
        wrongHints={{ covalent: 'Steam is still H₂O: the O–H bonds stay intact.' }}
        explain="Boiling separates whole molecules. Hydrogen bonds are attractions between an H on one molecule and a lone pair on another, about 20 times weaker than the O–H covalent bond."
        onAnswer={(r) => record('misconceptions', 'hbond-inside', r)}
      />
    </Section>
  );
}

function Ranking() {
  const [setIndex, setSet] = useState(0);
  const set = RANKING_SETS[setIndex];
  const scrambled = useMemo(() => {
    const k = [...set.keys];
    // a fixed shuffle that is never already in order
    return [k[2] ?? k[0], k[0], ...k.slice(3), k[1]].filter((x, i, arr) => arr.indexOf(x) === i);
  }, [set]);
  const [order, setOrder] = useState<string[]>(scrambled);
  const [checked, setChecked] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [last, setLast] = useState(setIndex);
  if (last !== setIndex) {
    setLast(setIndex);
    setOrder(scrambled);
    setChecked(false);
  }
  const profiles = useMemo(() => Object.fromEntries(set.keys.map((k) => [k, imfProfile(analyze(preset(k).build()))])), [set]);
  const truth = rankByBoilingPoint(set.keys.map((key) => ({ key, profile: profiles[key] }))).map((x) => x.key);
  const move = (i: number, j: number) => {
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    const [x] = next.splice(i, 1);
    next.splice(j, 0, x);
    setOrder(next);
    setChecked(false);
  };
  const right = order.every((k, i) => k === truth[i]);
  return (
    <Section title="Ranking mode: boiling points" lead="Drag (or use the arrows) to put the substances in order from lowest to highest boiling point, then check. The app ranks using the forces it detected; it does not predict exact temperatures.">
      <div className="seg-row wrap">
        {RANKING_SETS.map((s, i) => (
          <button key={s.title} className={`chip${i === setIndex ? ' on' : ''}`} onClick={() => setSet(i)}>
            {s.title}
          </button>
        ))}
      </div>
      <ol className="rank">
        {order.map((k, i) => (
          <li
            key={k}
            draggable
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drag != null && (move(drag, i), setDrag(null))}
            className={checked ? (k === truth[i] ? 'right' : 'wrong') : ''}
          >
            <span className="pos">{i === 0 ? 'Lowest' : i === order.length - 1 ? 'Highest' : `${i + 1}`}</span>
            <b>{preset(k).display}</b>
            <span className="nm">{preset(k).name}</span>
            {checked && <span className="bp">{set.bp[k]} °C</span>}
            <span className="arrows">
              <button aria-label={`Move ${preset(k).name} toward lowest`} onClick={() => move(i, i - 1)} disabled={i === 0}>↑</button>
              <button aria-label={`Move ${preset(k).name} toward highest`} onClick={() => move(i, i + 1)} disabled={i === order.length - 1}>↓</button>
            </span>
          </li>
        ))}
      </ol>
      <button
        className="primary"
        onClick={() => {
          setChecked(true);
          record('ranking', set.title, right);
        }}
      >
        Check my order
      </button>
      {checked && (
        <div className={`answer ${right ? 'right' : 'wrong'}`}>
          <p>
            <b>{right ? 'Correct order.' : 'Not quite. The correct order is'}</b> {!right && truth.map((k) => preset(k).display).join(' < ')}
          </p>
          <ul>
            {truth.slice(1).map((k, i) => (
              <li key={k}>{explainPair(preset(k).display, profiles[k], preset(truth[i]).display, profiles[truth[i]])}</li>
            ))}
          </ul>
          <p className="note">Measured boiling points are shown next to each substance.</p>
        </div>
      )}
      <p className="note">Forces key: {Object.values(CHIP).join(' · ')}</p>
    </Section>
  );
}
