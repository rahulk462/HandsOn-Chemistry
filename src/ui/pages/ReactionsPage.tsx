import { useEffect, useMemo, useState } from 'react';
import {
  atomBalance,
  balance,
  bondEnthalpyEstimate,
  crossoverT,
  deltaG,
  entropySign,
  equationText,
  equilibriumK,
  isBalanced,
  REACTION_PRESETS,
  SPECIES,
  species,
  standardDH,
  standardDS,
  type Reaction,
  type Term,
} from '../../engine/reactions';
import { fmt, Hidden, Predict, Section, useReveal, useSize } from '../common';
import { record } from '../progress';

export function ReactionsPage() {
  const [presetKey, setPresetKey] = useState('ch4');
  const p = REACTION_PRESETS.find((x) => x.key === presetKey)!;
  const [rx, setRx] = useState<Reaction>(() => balance(p.reactants, p.products)!);
  const [addKey, setAddKey] = useState('O2(g)');
  const [hidden, reveal] = useReveal(equationText(rx));

  const load = (key: string) => {
    setPresetKey(key);
    const q = REACTION_PRESETS.find((x) => x.key === key)!;
    setRx(balance(q.reactants, q.products)!);
  };
  const balanced = isBalanced(rx) && rx.reactants.length > 0 && rx.products.length > 0;
  const est = useMemo(() => (balanced ? bondEnthalpyEstimate(rx) : null), [rx, balanced]);
  const dH = balanced ? standardDH(rx) : NaN;
  const dS = balanced ? standardDS(rx) : NaN;

  const setCoeff = (side: 'reactants' | 'products', i: number, c: number) =>
    setRx({ ...rx, [side]: rx[side].map((t, k) => (k === i ? { ...t, coeff: Math.max(1, c) } : t)) });
  const remove = (side: 'reactants' | 'products', i: number) => setRx({ ...rx, [side]: rx[side].filter((_, k) => k !== i) });
  const add = (side: 'reactants' | 'products') => {
    if (rx.reactants.concat(rx.products).some((t) => t.key === addKey)) return;
    setRx({ ...rx, [side]: [...rx[side], { key: addKey, coeff: 1 }] });
    setPresetKey('');
  };
  const autoBalance = () => {
    const b = balance(
      rx.reactants.map((t) => t.key),
      rx.products.map((t) => t.key),
    );
    if (b) setRx(b);
  };

  return (
    <div className="page">
      <Section title="Build a reaction" lead="Pick a reaction or build your own from the species list. The app checks that atoms balance and can find the coefficients for you.">
        <div className="pick-row">
          <label>
            Reaction
            <select value={presetKey} onChange={(e) => e.target.value && load(e.target.value)}>
              <option value="">Your own reaction</option>
              {REACTION_PRESETS.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Species
            <select value={addKey} onChange={(e) => setAddKey(e.target.value)}>
              {SPECIES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.formula}({s.state}) {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="btns">
            <button onClick={() => add('reactants')}>Add as reactant</button>
            <button onClick={() => add('products')}>Add as product</button>
            <button onClick={autoBalance}>Balance</button>
          </div>
        </div>
        <div className="equation" aria-label="Reaction equation">
          <Side terms={rx.reactants} onCoeff={(i, c) => setCoeff('reactants', i, c)} onRemove={(i) => remove('reactants', i)} />
          <span className="arrow">→</span>
          <Side terms={rx.products} onCoeff={(i, c) => setCoeff('products', i, c)} onRemove={(i) => remove('products', i)} />
        </div>
        <div className="balance-row">
          {atomBalance(rx).map((x) => (
            <span key={x.element} className={`chip ${x.left === x.right ? 'ok' : 'bad'}`}>
              {x.element}: {x.left} → {x.right}
            </span>
          ))}
          <span className={balanced ? 'ok' : 'bad'}>{balanced ? 'Balanced' : 'Not balanced yet'}</span>
        </div>
        {p?.note && <p className="note">{p.note}</p>}
      </Section>

      {balanced && est && (
        <>
          <Section title="Break bonds, then make bonds" lead="Every reactant bond breaks (energy in, bar goes up), then every product bond forms (energy out, bar goes down).">
            <Predict
              itemKey={`sign-${equationText(rx)}`}
              question="Before you play it: is this reaction exothermic or endothermic?"
              choices={[
                { value: 'exo', label: 'Exothermic (ΔH < 0)' },
                { value: 'endo', label: 'Endothermic (ΔH > 0)' },
              ]}
              correct={dH < 0 ? 'exo' : 'endo'}
              explain={`ΔH° = ${dH > 0 ? '+' : ''}${dH} kJ. ${dH < 0 ? 'The bonds formed release more energy than the bonds broken absorb.' : 'The bonds broken absorb more energy than the bonds formed release.'}`}
              onAnswer={(r) => {
                record('reactions', equationText(rx), r);
                reveal();
              }}
            />
            {est.unavailable ? <p className="problem warn">{est.unavailable}</p> : <EnergyAnimation est={est} hidden={hidden} onReveal={reveal} />}
          </Section>
          <Section title="ΔH, ΔS and ΔG">
            <div className="cards3">
              <article className="card">
                <h3>Enthalpy change</h3>
                {hidden ? (
                  <Hidden onReveal={reveal} />
                ) : (
                  <>
                    <p className="big">
                      {dH > 0 ? '+' : ''}
                      {dH} <span>kJ (ΔH° from ΔHf°)</span>
                    </p>
                    {!est.unavailable && (
                      <>
                        <p>
                          Estimate from average bond enthalpies: <b>{est.dH > 0 ? '+' : ''}{Math.round(est.dH)} kJ</b> = {Math.round(est.sumBroken)} broken − {Math.round(est.sumFormed)} formed.
                        </p>
                        <p className="note">
                          Off by {Math.round((Math.abs(est.dH - dH) / Math.abs(dH)) * 100)}%. Bond enthalpies are averages over many compounds, so this is an estimate.
                          {est.nonGas.length ? ` Bond enthalpies are for gases; ${est.nonGas.join(', ')} is not a gas here, which adds error.` : ''}
                        </p>
                      </>
                    )}
                  </>
                )}
              </article>
              <article className="card">
                <h3>Entropy change</h3>
                {hidden ? (
                  <Hidden onReveal={reveal} />
                ) : (
                  <>
                    <p className="big">
                      {dS > 0 ? '+' : ''}
                      {dS} <span>J/K (ΔS°)</span>
                    </p>
                    <p>
                      Predicted sign: <b>{entropySign(rx).sign}</b>. {entropySign(rx).reason}
                    </p>
                  </>
                )}
              </article>
              <GibbsCard dH={dH} dS={dS} hidden={hidden} onReveal={reveal} />
            </div>
          </Section>
        </>
      )}

      <Section title="Check: breaking bonds">
        <Predict
          itemKey="bond-breaking"
          question="When a chemical bond breaks, energy is…"
          choices={[
            { value: 'released', label: 'released' },
            { value: 'absorbed', label: 'absorbed' },
          ]}
          correct="absorbed"
          wrongHints={{ released: 'This is one of the most common mix-ups.' }}
          explain="Breaking a bond always takes energy (the bar goes up in the animation). Energy is released only when new bonds form. A reaction is exothermic when the bonds formed are stronger overall than the bonds broken."
          onAnswer={(r) => record('misconceptions', 'bond-breaking', r)}
        />
      </Section>
    </div>
  );
}

function Side({ terms, onCoeff, onRemove }: { terms: Term[]; onCoeff: (i: number, c: number) => void; onRemove: (i: number) => void }) {
  if (!terms.length) return <span className="note">add species</span>;
  return (
    <span className="side">
      {terms.map((t, i) => (
        <span key={t.key} className="term">
          {i > 0 && <span className="plus">+</span>}
          <span className="coeff">
            <button aria-label="Decrease coefficient" onClick={() => onCoeff(i, t.coeff - 1)}>−</button>
            <b>{t.coeff}</b>
            <button aria-label="Increase coefficient" onClick={() => onCoeff(i, t.coeff + 1)}>+</button>
          </span>
          <span className="sp">
            {species(t.key).formula}
            <small>({species(t.key).state})</small>
          </span>
          <button className="x" aria-label={`Remove ${species(t.key).formula}`} onClick={() => onRemove(i)}>
            ×
          </button>
        </span>
      ))}
    </span>
  );
}

function EnergyAnimation({ est, hidden, onReveal }: { est: ReturnType<typeof bondEnthalpyEstimate>; hidden: boolean; onReveal: () => void }) {
  const steps = [
    ...est.broken.map((s) => ({ ...s, sign: 1 })),
    ...est.formed.map((s) => ({ ...s, sign: -1 })),
  ];
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => (setK(0), setPlaying(false)), [est]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing) return;
    if (k >= steps.length) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setK(k + 1), 700);
    return () => clearTimeout(t);
  }, [playing, k, steps.length]);
  const levels = [0];
  steps.forEach((s) => levels.push(levels[levels.length - 1] + s.sign * s.total));
  const [ref, W] = useSize<HTMLDivElement>();
  const H = 300;
  const maxE = Math.max(...levels);
  const minE = Math.min(...levels);
  const padT = 28;
  const padB = 34;
  const y = (e: number) => padT + ((maxE - e) / (maxE - minE || 1)) * (H - padT - padB);
  const n = steps.length;
  const colW = (W - 120) / Math.max(1, n + 1);
  const x = (i: number) => 60 + i * colW;
  const cur = steps[k - 1];
  return (
    <div className="energy">
      <div className="btns">
        <button
          className="primary"
          onClick={() => {
            setK(0);
            setPlaying(true);
          }}
        >
          Play
        </button>
        <button onClick={() => setK(Math.max(0, k - 1))} disabled={k === 0}>Step back</button>
        <button onClick={() => setK(Math.min(n, k + 1))} disabled={k === n}>Step</button>
        <span className="step-text">
          {k === 0 ? 'Reactants' : cur.sign > 0 ? `Break ${cur.count} ${cur.bond} (${cur.each} kJ each): +${cur.total} kJ` : `Form ${cur.count} ${cur.bond} (${cur.each} kJ each): −${cur.total} kJ`}
        </span>
      </div>
      <div ref={ref} className="energy-fig">
        <svg width={W} height={H} role="img" aria-label="Energy diagram of bonds breaking and forming">
          <line x1={40} x2={W - 10} y1={y(0)} y2={y(0)} className="zero" />
          <text x={8} y={y(0) + 4} className="axis">0</text>
          {steps.map((s, i) => {
            const on = i < k;
            const from = levels[i];
            const to = levels[i + 1];
            return (
              <g key={i} opacity={on ? 1 : 0.15}>
                <rect x={x(i + 0.5) - colW * 0.32} width={colW * 0.64} y={Math.min(y(from), y(to))} height={Math.abs(y(from) - y(to))} className={s.sign > 0 ? 'up' : 'down'} />
                {colW > 54 && (
                  <text x={x(i + 0.5)} y={H - 12} className="axis" textAnchor="middle">
                    {s.sign > 0 ? '↑' : '↓'} {s.bond}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={x(0)} x2={x(0.5) - colW * 0.32} y1={y(0)} y2={y(0)} className="lvl" />
          <text x={x(0)} y={y(0) - 6} className="lbl">Reactants</text>
          {k === n && !hidden && (
            <>
              <line x1={x(n + 0.5) - colW * 0.32} x2={W - 12} y1={y(levels[n])} y2={y(levels[n])} className="lvl" />
              <text x={W - 12} y={y(levels[n]) - 6} className="lbl" textAnchor="end">
                Products: ΔH ≈ {levels[n] > 0 ? '+' : ''}
                {Math.round(levels[n])} kJ
              </text>
            </>
          )}
          <text x={x(steps.filter((s) => s.sign > 0).length) + 4} y={y(maxE) - 8} className="lbl">Separated atoms</text>
        </svg>
      </div>
      {hidden && k === n && <Hidden onReveal={onReveal} what="ΔH" />}
    </div>
  );
}

function GibbsCard({ dH, dS, hidden, onReveal }: { dH: number; dS: number; hidden: boolean; onReveal: () => void }) {
  const [T, setT] = useState(298);
  const G = deltaG(dH, dS, T);
  const cross = crossoverT(dH, dS);
  const [ref, W] = useSize<HTMLDivElement>();
  const H = 180;
  const Tmin = 100;
  const Tmax = 1500;
  const g1 = deltaG(dH, dS, Tmin);
  const g2 = deltaG(dH, dS, Tmax);
  const gmax = Math.max(g1, g2, 0) + 1;
  const gmin = Math.min(g1, g2, 0) - 1;
  const px = (t: number) => 34 + ((t - Tmin) / (Tmax - Tmin)) * (W - 44);
  const py = (g: number) => 10 + ((gmax - g) / (gmax - gmin)) * (H - 36);
  return (
    <article className="card">
      <h3>Gibbs free energy</h3>
      {hidden ? (
        <Hidden onReveal={onReveal} />
      ) : (
        <>
          <p className="big">
            {G > 0 ? '+' : ''}
            {G.toFixed(1)} <span>kJ at {T} K</span>
          </p>
          <p className={G < 0 ? 'ok' : 'bad'}>{G < 0 ? 'Thermodynamically favored (K > 1).' : 'Not favored (K < 1).'} K ≈ {fmt(equilibriumK(G, T), 2)}</p>
          <label className="slider">
            Temperature: {T} K
            <input type="range" min={Tmin} max={Tmax} step={1} value={T} onChange={(e) => setT(+e.target.value)} />
          </label>
          <div ref={ref} className="g-fig">
            <svg width={W} height={H} role="img" aria-label="ΔG against temperature">
              <line x1={34} x2={W - 10} y1={py(0)} y2={py(0)} className="zero" />
              <line x1={px(Tmin)} y1={py(g1)} x2={px(Tmax)} y2={py(g2)} className="gline" />
              {cross && cross > Tmin && cross < Tmax && (
                <>
                  <circle cx={px(cross)} cy={py(0)} r={5} className="cross" />
                  <text x={px(cross)} y={py(0) - 10} className="lbl" textAnchor="middle">{Math.round(cross)} K</text>
                </>
              )}
              <circle cx={px(T)} cy={py(G)} r={6} className="now" />
              <text x={34} y={H - 6} className="axis">{Tmin} K</text>
              <text x={W - 10} y={H - 6} className="axis" textAnchor="end">{Tmax} K</text>
              <text x={4} y={py(0) + 4} className="axis">0</text>
            </svg>
          </div>
          <p className="note">
            ΔG = ΔH − TΔS = {dH} − T × {(dS / 1000).toFixed(4)} kJ/K.{' '}
            {cross && cross > 5000 ? 'ΔS is so small that ΔG keeps the sign of ΔH at any realistic temperature.' : cross ? `ΔG changes sign at T = ΔH/ΔS ≈ ${Math.round(cross)} K.` : dH < 0 && dS > 0 ? 'Favored at every temperature.' : dH > 0 && dS < 0 ? 'Never favored at any temperature.' : ''}
          </p>
        </>
      )}
    </article>
  );
}
