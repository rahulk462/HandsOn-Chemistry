import { useMemo, useState } from 'react';
import { configuration, PES_ELEMENTS, pesPeaks, type Peak } from '../../engine/pes';
import { Predict, Section, useSize } from '../common';
import { record } from '../progress';

const SUB_COLOR: Record<string, string> = { s: 'var(--blue)', p: 'var(--red)', d: 'var(--ok)' };

/** Binding-energy axis: log scale, high energy on the left (as on the AP exam). */
function Spectrum({ series, height = 260, labels = true }: { series: { el: string; peaks: Peak[]; ghost?: boolean }[]; height?: number; labels?: boolean }) {
  const [ref, w] = useSize<HTMLDivElement>();
  const pad = { l: 16, r: 16, t: 26, b: 40 };
  const lo = Math.log10(0.3);
  const hi = Math.log10(500);
  const X = (e: number) => pad.l + ((w - pad.l - pad.r) * (hi - Math.log10(e))) / (hi - lo);
  const maxN = 6;
  const Y = (n: number) => height - pad.b - ((height - pad.t - pad.b) * n) / maxN;
  const ticks = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
  return (
    <div ref={ref} className="chart">
      <svg viewBox={`0 0 ${w} ${height}`} style={{ height }} role="img" aria-label={`Photoelectron spectrum of ${series.map((s) => s.el).join(' and ')}`}>
        <line className="gline" x1={pad.l} x2={w - pad.r} y1={Y(0)} y2={Y(0)} />
        {ticks.map((t) => (
          <g key={t}>
            <line className="gline faint" x1={X(t)} x2={X(t)} y1={pad.t} y2={Y(0)} />
            <text className="axis" x={X(t)} y={Y(0) + 16} textAnchor="middle">
              {t}
            </text>
          </g>
        ))}
        <text className="axis" x={w / 2} y={height - 4} textAnchor="middle">
          Binding energy (MJ/mol), log scale, increasing to the left
        </text>
        {series.map((s, k) =>
          s.peaks.map((p) => {
            const x = X(p.energy) + (series.length > 1 ? (k === 0 ? -4 : 4) : 0);
            const col = SUB_COLOR[p.subshell.slice(-1)];
            return (
              <g key={`${k}${p.subshell}`} className={s.ghost ? 'peak ghost' : 'peak'}>
                <rect x={x - 4} y={Y(p.electrons)} width={8} height={Y(0) - Y(p.electrons)} fill={col} opacity={s.ghost ? 0.35 : 0.9} rx={2} />
                {labels && !s.ghost && (
                  <text className="pk" x={x} y={Y(p.electrons) - 6} textAnchor="middle">
                    {p.subshell} · {p.energy}
                  </text>
                )}
              </g>
            );
          }),
        )}
        <text className="axis" x={pad.l} y={14}>
          Relative number of electrons
        </text>
      </svg>
    </div>
  );
}

export function PesPage() {
  const [el, setEl] = useState('Na');
  const [cmp, setCmp] = useState('');
  const peaks = pesPeaks(el);
  return (
    <div className="page">
      <Section title="Photoelectron spectroscopy" lead="Each peak is a subshell. Its position is how hard those electrons are held (binding energy); its height is how many electrons are in it.">
        <div className="pick-row">
          <label>
            Element
            <select value={el} onChange={(e) => setEl(e.target.value)}>
              {PES_ELEMENTS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Compare with
            <select value={cmp} onChange={(e) => setCmp(e.target.value)}>
              <option value="">none</option>
              {PES_ELEMENTS.filter((x) => x !== el).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <span className="config">
            {el}: {configuration(el)}
          </span>
        </div>
        <Spectrum series={[{ el, peaks }, ...(cmp ? [{ el: cmp, peaks: pesPeaks(cmp), ghost: true }] : [])]} />
        {cmp && (
          <p className="note">
            Faded bars are {cmp} ({configuration(cmp)}). The element with more protons holds every matching subshell more tightly, so its peaks sit further left.
          </p>
        )}
        <p className="note">Values are approximate binding energies used in AP materials; blue = s, red = p.</p>
      </Section>
      <Mystery />
      <Section title="Check: comparing spectra">
        <Predict
          itemKey="pes-1s"
          question="Which has the larger 1s binding energy, oxygen or fluorine?"
          choices={[
            { value: 'O', label: 'Oxygen' },
            { value: 'F', label: 'Fluorine' },
          ]}
          correct="F"
          explain={`F has 9 protons to O's 8, and the 1s electrons feel almost the full nuclear charge: ${pesPeaks('F')[0].energy} vs ${pesPeaks('O')[0].energy} MJ/mol.`}
          onAnswer={(r) => record('pes', 'pes-1s', r)}
        />
      </Section>
    </div>
  );
}

const MYSTERY = ['C', 'Mg', 'P', 'Ne', 'Al', 'K', 'O', 'Cl'];

function Mystery() {
  const [round, setRound] = useState(0);
  const el = MYSTERY[round % MYSTERY.length];
  const choices = useMemo(() => {
    const i = PES_ELEMENTS.indexOf(el);
    const near = [PES_ELEMENTS[i - 1], PES_ELEMENTS[i + 1], PES_ELEMENTS[i + 8] ?? PES_ELEMENTS[i - 8]].filter(Boolean) as string[];
    const all = [el, ...near].slice(0, 4);
    return all.sort();
  }, [el]);
  return (
    <Section title="Mystery spectrum" lead="Identify the element from its spectrum. Count the electrons in each peak and find the highest occupied subshell.">
      <Spectrum series={[{ el: 'mystery', peaks: pesPeaks(el) }]} height={220} />
      <Predict
        itemKey={`mystery-${round}`}
        question="Which element made this spectrum?"
        choices={choices.map((c) => ({ value: c, label: c }))}
        correct={el}
        explain={`${el}: ${configuration(el)}, ${pesPeaks(el).reduce((s, p) => s + p.electrons, 0)} electrons in all.`}
        onAnswer={(r) => record('pes', `mystery-${el}`, r)}
      />
      <button onClick={() => setRound(round + 1)}>Next spectrum</button>
    </Section>
  );
}
