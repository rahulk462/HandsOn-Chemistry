import { useEffect, useMemo, useState } from 'react';
import { analyze } from '../../engine/analyze';
import { ACIDS, acid, acidicHydrogens, addToBuffer, baseStability, compareAcids, conjugateBase, FACTOR_PRESETS, mixturePH, pKa, strongAcidPH, titrationCurve, titrationPH, weakAcidICE } from '../../engine/acids';
import { rng } from '../../engine/kinetics';
import { preset } from '../../engine/presets';
import { fmt, Hidden, LewisView, Predict, Section, useReveal, useSize } from '../common';
import { record } from '../progress';

const WITH_PRESET = ACIDS.filter((a) => a.preset);
const WEAK = ACIDS.filter((a) => a.Ka !== 'strong' && a.Ka >= 1e-11);
const TITRATABLE = ACIDS.filter((a) => a.Ka === 'strong' || (a.Ka as number) >= 1e-10).filter((a) => a.key !== 'H2O');

export function AcidsPage() {
  return (
    <div className="page">
      <Deprotonate />
      <Factors />
      <IcePanel />
      <BufferBeaker />
      <Titration />
    </div>
  );
}

// ---------- 1. remove H+ and see where the charge goes ----------
function Deprotonate() {
  const [key, setKey] = useState('CH3COOH');
  const [removed, setRemoved] = useState(false);
  const entry = acid(key);
  const data = useMemo(() => {
    const mol = preset(entry.preset!).build();
    const a = analyze(mol);
    const h = acidicHydrogens(mol)[0];
    const base = conjugateBase(mol, h);
    const ba = analyze(base);
    const st = baseStability(ba);
    return { mol, a, h, base, ba, st };
  }, [entry]);
  const [hidden, reveal] = useReveal(`dep-${key}`);
  return (
    <Section
      title="Remove an H⁺: where does the negative charge go?"
      lead="An acid is only as strong as its conjugate base is stable. Pull off the most acidic hydrogen and the app redraws the base, shading each atom by its share of the negative charge (red is negative, blue is positive)."
    >
      <div className="pick-row">
        <label>
          Acid
          <select value={key} onChange={(e) => (setKey(e.target.value), setRemoved(false))}>
            {WITH_PRESET.map((a) => (
              <option key={a.key} value={a.key}>
                {a.formula} {a.name}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" onClick={() => setRemoved(!removed)}>
          {removed ? 'Put the H⁺ back' : 'Remove H⁺'}
        </button>
      </div>
      <div className="two">
        <article className="card">
          <h3>{entry.formula}</h3>
          <LewisView mol={data.mol} analysis={data.a} />
          <p className="sum">Ka = {entry.Ka === 'strong' ? 'very large (strong acid)' : `${fmt(entry.Ka as number)} · pKa ${pKa(entry.Ka as number).toFixed(2)}`}</p>
        </article>
        <article className="card">
          <h3>Conjugate base {removed ? entry.base : ''}</h3>
          {!removed ? (
            <p className="note">Press “Remove H⁺”.</p>
          ) : hidden ? (
            <Hidden onReveal={reveal} what="where the charge goes" />
          ) : (
            <>
              <LewisView mol={data.base} analysis={data.ba} charges={data.st.charges} />
              <p className="sum">
                {data.st.resonanceForms > 1 ? `${data.st.resonanceForms} resonance structures share the charge. ` : 'One Lewis structure: the charge stays mostly on one atom. '}
                Most negative atom: {data.ba.graph.elements[data.st.atom]} at {(-data.st.maxNegative).toFixed(2)}.
              </p>
            </>
          )}
        </article>
      </div>
    </Section>
  );
}

// ---------- 2. the four AP factors ----------
const FACTOR_NOTE: Record<string, string> = {
  size: 'Down a group, the larger atom wins: weaker H–X bond, charge spread over a bigger atom.',
  electronegativity: 'Across a period, the more electronegative atom holds the negative charge better.',
  resonance: 'Resonance spreads the charge over several atoms.',
  inductive: 'Electronegative atoms nearby pull charge away from the site that lost H⁺.',
};

function Factors() {
  const [i, setI] = useState(0);
  const f = FACTOR_PRESETS[i];
  const [ka, kb] = f.pair;
  const A = acid(ka);
  const B = acid(kb);
  const cmp = useMemo(() => compareAcids(preset(A.preset!).build(), preset(B.preset!).build(), [A.formula, B.formula]), [A, B]);
  const [answered, setAnswered] = useState<string | null>(null);
  if (answered && answered !== f.title) setAnswered(null);
  const strong = cmp.stronger === 0 ? A : B;
  const kaText = (x: typeof A) => (x.Ka === 'strong' ? 'strong' : `Ka ${fmt(x.Ka as number)}`);
  return (
    <Section title="The four factors of acid strength" lead="Each preset compares two acids that differ in one way. Predict first, then look at the two conjugate bases.">
      <div className="seg-row wrap">
        {FACTOR_PRESETS.map((p, k) => (
          <button key={p.title} className={`chip${k === i ? ' on' : ''}`} onClick={() => setI(k)}>
            {p.title}
          </button>
        ))}
      </div>
      <Predict
        itemKey={f.title}
        question={`Which is the stronger acid, ${A.formula} (${A.name}) or ${B.formula} (${B.name})?`}
        choices={[
          { value: A.key, label: A.formula },
          { value: B.key, label: B.formula },
        ]}
        correct={strong.key}
        explain={
          <>
            {cmp.explanation} <span className="note">Measured: {A.formula} {kaText(A)}, {B.formula} {kaText(B)}.</span>
          </>
        }
        wrongHints={f.factor === 'size' ? { HF: 'F is more electronegative, but down a group bond strength and size win.' } : {}}
        onAnswer={(r) => {
          record('acids', f.title, r);
          setAnswered(f.title);
        }}
      />
      {answered === f.title && (
        <div className="two">
          {cmp.bases.map((b, k) => (
            <article key={k} className={`card${k === cmp.stronger ? ' best' : ''}`}>
              <h3>
                {[A, B][k].base} {k === cmp.stronger && <span className="tag">more stable base</span>}
              </h3>
              <LewisView mol={b.mol} analysis={b.analysis} charges={b.stability.charges} height={180} />
              <p className="sum">Most negative atom: {(-b.stability.maxNegative).toFixed(2)}</p>
            </article>
          ))}
        </div>
      )}
      <p className="note">{FACTOR_NOTE[f.factor]}</p>
    </Section>
  );
}

// ---------- 3. Ka, pH and the ICE table ----------
function IcePanel() {
  const [key, setKey] = useState('CH3COOH');
  const [logC, setLogC] = useState(-1);
  const C = Math.pow(10, logC);
  const entry = acid(key);
  const Ka = entry.Ka as number;
  const ice = weakAcidICE(Ka, C);
  const strongPH = strongAcidPH(C);
  return (
    <Section title="Ka and pH: the ICE table" lead="Choose a weak acid and its starting concentration. The table solves Ka = x² / (C − x) exactly and checks the 5% shortcut.">
      <div className="pick-row">
        <label>
          Weak acid
          <select value={key} onChange={(e) => setKey(e.target.value)}>
            {WEAK.map((a) => (
              <option key={a.key} value={a.key}>
                {a.formula} {a.name} (Ka {fmt(a.Ka as number, 2)})
              </option>
            ))}
          </select>
        </label>
        <label className="slider">
          Initial concentration: <b>{fmt(C)} M</b>
          <input type="range" min={-4} max={0} step={0.05} value={logC} onChange={(e) => setLogC(+e.target.value)} aria-label="Initial concentration" />
        </label>
      </div>
      <div className="two">
        <table className="ice">
          <caption>
            {entry.formula} + H₂O ⇌ H₃O⁺ + {entry.base}
          </caption>
          <thead>
            <tr>
              <th />
              <th>{entry.formula}</th>
              <th>H₃O⁺</th>
              <th>{entry.base}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Initial</th>
              <td>{fmt(C)}</td>
              <td>≈ 0</td>
              <td>0</td>
            </tr>
            <tr>
              <th>Change</th>
              <td>−x</td>
              <td>+x</td>
              <td>+x</td>
            </tr>
            <tr>
              <th>Equilibrium</th>
              <td>{fmt(ice.equilibrium.HA)}</td>
              <td>{fmt(ice.equilibrium.H)}</td>
              <td>{fmt(ice.equilibrium.A)}</td>
            </tr>
          </tbody>
        </table>
        <div className="cards3 tight">
          <div className="stat">
            <span>pH</span>
            <b>{ice.pH.toFixed(2)}</b>
          </div>
          <div className="stat">
            <span>Percent ionized</span>
            <b>{ice.percentIonized < 0.1 ? ice.percentIonized.toFixed(3) : ice.percentIonized.toFixed(1)}%</b>
          </div>
          <div className="stat">
            <span>Shortcut x ≈ √(Ka·C)</span>
            <b>{fmt(ice.xApprox)}</b>
            <small className={ice.approxOk ? 'ok' : 'bad'}>{ice.approxOk ? 'within 5%: fine to use' : 'over 5%: solve the quadratic'}</small>
          </div>
          <div className="stat">
            <span>A strong acid at the same C</span>
            <b>pH {strongPH.toFixed(2)}</b>
          </div>
        </div>
      </div>
      <p className="note">Dilute the acid and the percent ionized goes up even though the pH rises: that is Le Châtelier on HA ⇌ H⁺ + A⁻.</p>
      <Predict
        itemKey="strong-vs-concentrated"
        question="Which solution has the lower pH: 1.0 M acetic acid (weak) or 0.010 M HCl (strong)?"
        choices={[
          { value: 'acetic', label: '1.0 M CH₃COOH' },
          { value: 'hcl', label: '0.010 M HCl' },
        ]}
        correct="hcl"
        wrongHints={{ acetic: '“Concentrated” is not “strong”: only 0.4% of the acetic acid ionizes.' }}
        explain={`0.010 M HCl ionizes completely: pH ${strongAcidPH(0.01).toFixed(2)}. 1.0 M acetic acid only gives [H₃O⁺] = ${fmt(weakAcidICE(1.8e-5, 1).equilibrium.H)} M: pH ${weakAcidICE(1.8e-5, 1).pH.toFixed(2)}. Strength is how much ionizes; concentration is how much you dissolved.`}
        onAnswer={(r) => record('misconceptions', 'strong-vs-concentrated', r)}
      />
    </Section>
  );
}

// ---------- particle beaker ----------
type Counts = { HA: number; A: number; H: number; OH: number };
const PCOLOR = { HA: 'var(--blue)', A: 'var(--red)', H: 'var(--amber)', OH: 'var(--ok)' };
const PLABEL = { HA: 'HA', A: 'A⁻', H: 'H₃O⁺', OH: 'OH⁻' };

function Beaker({ counts, height = 220, label }: { counts: Counts; height?: number; label: string }) {
  const spots = useMemo(() => {
    // a jittered 8 × 8 grid in a fixed shuffled order, so dots never pile up
    const r = rng(7);
    const cells = Array.from({ length: 64 }, (_, i) => [30 + (i % 8) * 20 + (r() - 0.5) * 6, 48 + Math.floor(i / 8) * 18 + (r() - 0.5) * 5] as const);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    return cells;
  }, []);
  const list: (keyof Counts)[] = [];
  (Object.keys(counts) as (keyof Counts)[]).forEach((k) => {
    for (let i = 0; i < Math.min(30, Math.round(counts[k])); i++) list.push(k);
  });
  return (
    <svg className="beaker" viewBox="0 0 200 200" style={{ height }} role="img" aria-label={label}>
      <path d="M14 18 L14 188 Q14 194 20 194 L180 194 Q186 194 186 188 L186 18" className="glass" />
      <rect x={16} y={34} width={168} height={158} className="liquid" />
      {list.map((k, i) => {
        const [x, y] = spots[i % spots.length];
        return (
          <g key={i} transform={`translate(${x},${y})`}>
            <circle r={k === 'HA' ? 7 : 6} fill={PCOLOR[k]} opacity={0.9} />
            <text className="ptxt" y={3}>
              {k === 'HA' ? 'HA' : k === 'A' ? '−' : k === 'H' ? '+' : 'OH'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Legend({ counts }: { counts: Counts }) {
  return (
    <ul className="legend">
      {(Object.keys(counts) as (keyof Counts)[]).map((k) => (
        <li key={k}>
          <i style={{ background: PCOLOR[k] }} /> {PLABEL[k]}: {Math.round(counts[k])}
        </li>
      ))}
    </ul>
  );
}

// ---------- 4. buffer with Q vs K ----------
const BUF_KA = 1.8e-5;
const UNIT = 0.001; // mol per particle

function BufferBeaker() {
  const [state, setState] = useState({ HA: 0.01, A: 0.01, volumeL: 0.1 });
  const [ex, setEx] = useState(0); // leftover strong acid (+) or base (−), mol, once the buffer is used up
  const [pending, setPending] = useState<{ molH: number } | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const phOf = (s: typeof state, e: number) => mixturePH(BUF_KA, s.HA, s.A, s.volumeL, Math.max(e, 0), Math.max(-e, 0));
  const pH = phOf(state, ex);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => {
      let m = pending.molH;
      let e = ex;
      if (e * m < 0) {
        const use = Math.min(Math.abs(e), Math.abs(m));
        e -= Math.sign(e) * use;
        m -= Math.sign(m) * use;
      }
      const r = addToBuffer(state, m);
      e += r.excessH - r.excessOH;
      const next = phOf(r.state, e);
      setState(r.state);
      setEx(e);
      setPending(null);
      setLog((l) => [`${pending.molH > 0 ? 'Added H₃O⁺' : 'Added OH⁻'}: pH ${pH.toFixed(2)} → ${next.toFixed(2)}${Math.abs(e) > 1e-9 ? ' (buffer capacity used up)' : ''}`, ...l].slice(0, 5));
    }, 1400);
    return () => clearTimeout(t);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts: Counts = {
    HA: state.HA / UNIT,
    A: state.A / UNIT,
    H: (Math.max(ex, 0) + (pending && pending.molH > 0 ? pending.molH : 0)) / UNIT,
    OH: (Math.max(-ex, 0) + (pending && pending.molH < 0 ? -pending.molH : 0)) / UNIT,
  };
  // Q just after adding, before anything reacts
  const conc = (n: number) => n / state.volumeL;
  const h0 = Math.pow(10, -pH);
  const Q = pending
    ? pending.molH > 0
      ? ((h0 + conc(pending.molH)) * conc(state.A)) / conc(state.HA)
      : (Math.max(1e-14 / (1e-14 / h0 + conc(-pending.molH)), 1e-14) * conc(state.A)) / conc(state.HA)
    : (h0 * conc(state.A)) / conc(state.HA);
  return (
    <Section
      title="Buffer beaker: Q versus K"
      lead="100 mL of acetic acid and sodium acetate (each dot is 1 mmol). Add a strong acid or base and watch Q jump away from K, then the buffer pull it back."
    >
      <div className="two">
        <div>
          <Beaker counts={counts} label="Buffer particles" />
          <Legend counts={counts} />
        </div>
        <div>
          <div className="cards3 tight">
            <div className="stat">
              <span>pH</span>
              <b>{pH.toFixed(2)}</b>
              <small>pKa + log([A⁻]/[HA]) = {(pKa(BUF_KA) + Math.log10(Math.max(state.A, 1e-9) / Math.max(state.HA, 1e-9))).toFixed(2)}</small>
            </div>
            <div className="stat">
              <span>Q compared with Ka</span>
              <b>{!pending && (state.HA < 1e-9 || state.A < 1e-9) ? 'No buffer left' : !pending || Math.abs(Math.log10(Q / BUF_KA)) < 0.02 ? 'Q = K' : Q > BUF_KA ? 'Q > K' : 'Q < K'}</b>
              <small>{pending ? (Q > BUF_KA ? 'Shifts left: A⁻ grabs the new H₃O⁺ to make HA.' : 'Shifts right: HA gives H⁺ to the new OH⁻.') : 'At equilibrium.'}</small>
            </div>
          </div>
          <div className="seg-row wrap">
            <button disabled={!!pending} onClick={() => setPending({ molH: 2 * UNIT })}>Add 2 mmol HCl</button>
            <button disabled={!!pending} onClick={() => setPending({ molH: -2 * UNIT })}>Add 2 mmol NaOH</button>
            <button onClick={() => (setState({ HA: 0.01, A: 0.01, volumeL: 0.1 }), setEx(0), setLog([]), setPending(null))}>Reset</button>
          </div>
          <ul className="log">
            {log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
          <p className="note">Add the same 2 mmol HCl to 100 mL of pure water and the pH drops from 7.00 to {strongAcidPH(0.02).toFixed(2)}.</p>
        </div>
      </div>
    </Section>
  );
}

// ---------- 5. titration ----------
function Titration() {
  const [key, setKey] = useState('CH3COOH');
  const entry = acid(key);
  const Ca = 0.1;
  const Va = 25;
  const Cb = 0.1;
  const curve = useMemo(() => titrationCurve(entry.Ka, Ca, Va, Cb), [entry]);
  const [v, setV] = useState(0);
  const pH = titrationPH(entry.Ka, Ca, Va, Cb, v);
  const [ref, w] = useSize<HTMLDivElement>();
  const H = 280;
  const pad = { l: 40, r: 12, t: 12, b: 34 };
  const vmax = curve.points[curve.points.length - 1].v;
  const X = (x: number) => pad.l + ((w - pad.l - pad.r) * x) / vmax;
  const Y = (p: number) => pad.t + ((H - pad.t - pad.b) * (14 - p)) / 14;
  const path = curve.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.v).toFixed(1)} ${Y(p.pH).toFixed(1)}`).join(' ');
  const molA = (Ca * Va) / 1000 / 1e-4; // particles of 0.1 mmol
  const molB = (Cb * v) / 1000 / 1e-4;
  const counts: Counts =
    entry.Ka === 'strong'
      ? { HA: 0, A: Math.min(molA, molB), H: Math.max(0, molA - molB), OH: Math.max(0, molB - molA) }
      : { HA: Math.max(0, molA - molB), A: Math.min(molA, molB), H: 0, OH: Math.max(0, molB - molA) };
  const scale = 20 / molA;
  const shown: Counts = { HA: counts.HA * scale, A: counts.A * scale, H: counts.H * scale, OH: counts.OH * scale };
  const [hidden, reveal] = useReveal(`titr-${key}`);
  const near = (x: number) => Math.abs(v - x) < vmax / 120;
  return (
    <Section title="Titration curve" lead={`25.0 mL of 0.100 M acid titrated with 0.100 M NaOH. Drag the volume slider: the beaker shows what is in the flask at that point.`}>
      <div className="pick-row">
        <label>
          Acid
          <select value={key} onChange={(e) => (setKey(e.target.value), setV(0))}>
            {TITRATABLE.map((a) => (
              <option key={a.key} value={a.key}>
                {a.formula} {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="slider">
          NaOH added: <b>{v.toFixed(1)} mL</b> · pH <b>{pH.toFixed(2)}</b>
          <input type="range" min={0} max={vmax} step={0.1} value={v} onChange={(e) => setV(+e.target.value)} aria-label="Volume of NaOH added" />
        </label>
      </div>
      <Predict
        itemKey={`eq-${key}`}
        question={`Predict the pH at the equivalence point for ${entry.formula}.`}
        choices={[
          { value: 'lt', label: 'Below 7' },
          { value: 'eq', label: 'About 7' },
          { value: 'gt', label: 'Above 7' },
        ]}
        correct={curve.eqPH > 7.3 ? 'gt' : curve.eqPH < 6.7 ? 'lt' : 'eq'}
        explain={
          entry.Ka === 'strong'
            ? `At equivalence the flask holds only NaCl-type spectator ions and water, so pH ≈ 7.`
            : `At equivalence every HA has become ${entry.base}, a weak base that pulls H⁺ from water: pH ${curve.eqPH.toFixed(2)}.`
        }
        onAnswer={(r) => (record('acids', `eq-${key}`, r), reveal())}
      />
      <div className="two wide-left">
        <div ref={ref} className="chart">
          <svg viewBox={`0 0 ${w} ${H}`} style={{ height: H }} role="img" aria-label={`Titration curve of ${entry.formula}`}>
            {[0, 2, 4, 6, 7, 8, 10, 12, 14].map((p) => (
              <g key={p}>
                <line className={p === 7 ? 'gline mid' : 'gline'} x1={pad.l} x2={w - pad.r} y1={Y(p)} y2={Y(p)} />
                <text className="axis" x={pad.l - 6} y={Y(p) + 4} textAnchor="end">
                  {p}
                </text>
              </g>
            ))}
            {[0, 10, 20, 30, 40, 50].filter((x) => x <= vmax).map((x) => (
              <text key={x} className="axis" x={X(x)} y={H - 14} textAnchor="middle">
                {x}
              </text>
            ))}
            <text className="axis" x={(w + pad.l) / 2} y={H - 1} textAnchor="middle">
              mL NaOH
            </text>
            <path d={path} className="curve" />
            {!hidden && (
              <>
                {curve.halfPH != null && (
                  <g className="mark half">
                    <circle cx={X(curve.veq / 2)} cy={Y(curve.halfPH)} r={6} />
                    <text x={X(curve.veq / 2) + 9} y={Y(curve.halfPH) - 8}>half-equivalence: pH = pKa = {curve.halfPH.toFixed(2)}</text>
                  </g>
                )}
                <g className="mark eq">
                  <circle cx={X(curve.veq)} cy={Y(curve.eqPH)} r={6} />
                  <text x={X(curve.veq) + 9} y={Y(curve.eqPH) + 16}>equivalence: {curve.veq.toFixed(1)} mL, pH {curve.eqPH.toFixed(2)}</text>
                </g>
              </>
            )}
            <line className="now" x1={X(v)} x2={X(v)} y1={pad.t} y2={H - pad.b} />
            <circle className="nowdot" cx={X(v)} cy={Y(pH)} r={5} />
          </svg>
          <div className="seg-row wrap">
            <button onClick={() => setV(0)}>Start</button>
            {curve.halfPH != null && <button onClick={() => setV(curve.veq / 2)}>Half-equivalence</button>}
            <button onClick={() => setV(curve.veq)}>Equivalence</button>
            <button onClick={() => setV(Math.min(vmax, curve.veq * 1.4))}>Past equivalence</button>
          </div>
        </div>
        <div>
          <Beaker counts={shown} height={200} label="Particles in the flask" />
          <Legend counts={shown} />
          <p className="step-text">
            {v === 0
              ? entry.Ka === 'strong'
                ? 'Only H₃O⁺ and spectator ions: the strong acid is fully ionized.'
                : 'Mostly HA molecules: a weak acid barely ionizes.'
              : near(curve.veq / 2) && entry.Ka !== 'strong'
                ? 'Half-equivalence: equal HA and A⁻, so pH = pKa. This is the best buffer.'
                : near(curve.veq)
                  ? entry.Ka === 'strong'
                    ? 'Equivalence: neither H₃O⁺ nor OH⁻ is left over.'
                    : 'Equivalence: all HA is now A⁻, a weak base, so the pH is above 7.'
                  : v > curve.veq
                    ? 'Past equivalence: excess OH⁻ controls the pH.'
                    : entry.Ka === 'strong'
                      ? 'OH⁻ neutralizes H₃O⁺; the pH barely moves until almost all of it is gone.'
                      : 'Buffer region: OH⁻ turns HA into A⁻.'}
          </p>
          {hidden && <Hidden onReveal={reveal} what="the equivalence point" />}
        </div>
      </div>
    </Section>
  );
}
