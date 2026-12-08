import { useState } from 'react';
import { buildCell, HALVES, type Half } from '../../engine/electrochem';
import { fmt, Hidden, Predict, Section, useReveal } from '../common';
import { record } from '../progress';

const ELECTRODE: Record<string, string> = { Au: '#d4a72c', Ag: '#c7ccd4', Cu: '#c8733a', Pb: '#6d7480', Sn: '#a9b0ba', Ni: '#8c939c', Fe: '#7d6e63', Zn: '#9aa6b2', Al: '#cfd6dd', Mg: '#e4e8ec', Na: '#e9e2c9', Li: '#ddd6c4', Pt: '#b9bec6' };

export function CellsPage() {
  const [a, setA] = useState('Zn2+');
  const [b, setB] = useState('Cu2+');
  const cell = a === b ? null : buildCell(a, b);
  const pairKey = [a, b].sort().join('|');
  const [hidden, reveal] = useReveal(`cell-${pairKey}`);
  const [answered, setAnswered] = useState<string | null>(null);
  const done = answered === pairKey;
  const show = !hidden && done;
  const A = HALVES.find((h) => h.key === a)!;
  const B = HALVES.find((h) => h.key === b)!;
  return (
    <div className="page">
      <Section title="Build a galvanic cell" lead="Pick two half-cells. Predict which electrode is the anode, then watch electrons flow through the wire and ions move through the salt bridge.">
        <div className="pick-row">
          {[
            [a, setA, 'Left half-cell'] as const,
            [b, setB, 'Right half-cell'] as const,
          ].map(([v, set, label]) => (
            <label key={label}>
              {label}
              <select value={v} onChange={(e) => set(e.target.value)}>
                {HALVES.map((h) => (
                  <option key={h.key} value={h.key}>
                    {h.equation} E° = {h.E.toFixed(2)} V
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {!cell ? (
          <p className="note">Pick two different half-cells.</p>
        ) : (
          <>
            <Predict
              itemKey={pairKey}
              question={`Which electrode is the anode (where oxidation happens)?`}
              choices={[
                { value: A.key, label: `Left: ${electrodeName(A)} in ${A.ox}` },
                { value: B.key, label: `Right: ${electrodeName(B)} in ${B.ox}` },
              ]}
              correct={cell.anode.key}
              explain={`${cell.anode.ox}/${cell.anode.red} has the lower reduction potential (${cell.anode.E.toFixed(2)} V vs ${cell.cathode.E.toFixed(2)} V), so it runs backwards as an oxidation: “An Ox, Red Cat.”`}
              onAnswer={(r) => {
                record('cells', pairKey, r);
                setAnswered(pairKey);
                reveal();
              }}
            />
            <CellDiagram left={A} right={B} anodeKey={cell.anode.key} running={show} Ecell={cell.Ecell} />
            {hidden && done ? (
              <Hidden onReveal={reveal} />
            ) : show ? (
              <div className="cards3">
                <div className="stat">
                  <span>E°cell = E°cathode − E°anode</span>
                  <b>{cell.Ecell.toFixed(2)} V</b>
                  <small>
                    {cell.cathode.E.toFixed(2)} − ({cell.anode.E.toFixed(2)})
                  </small>
                </div>
                <div className="stat">
                  <span>ΔG° = −nFE°</span>
                  <b>{fmt(cell.dG, 3)} kJ/mol</b>
                  <small>n = {cell.n} mol e⁻, F = 96 485 C/mol</small>
                </div>
                <div className="stat">
                  <span>K = e^(nFE°/RT)</span>
                  <b>{fmt(cell.K, 2)}</b>
                  <small>{cell.K > 1 ? 'Products favored' : 'Reactants favored'}</small>
                </div>
                <div className="stat wide">
                  <span>Overall reaction</span>
                  <b className="eqn">{cell.overall}</b>
                  <small>Cell notation: {cell.notation}</small>
                </div>
              </div>
            ) : null}
          </>
        )}
      </Section>
      <Section title="Check: the salt bridge">
        <Predict
          itemKey="salt-bridge"
          question="What moves through the salt bridge?"
          choices={[
            { value: 'e', label: 'Electrons, completing the circuit' },
            { value: 'ions', label: 'Ions, keeping each beaker neutral' },
          ]}
          correct="ions"
          wrongHints={{ e: 'Electrons only travel through the wire and electrodes; they cannot move freely through water.' }}
          explain="Anions drift toward the anode (which is making positive ions) and cations drift toward the cathode (which is using them up). Without the bridge, charge builds up and the current stops."
          onAnswer={(r) => record('misconceptions', 'salt-bridge', r)}
        />
      </Section>
    </div>
  );
}

const electrodeName = (h: Half) => (h.metal ? h.red : 'Pt');

function CellDiagram({ left, right, anodeKey, running, Ecell }: { left: Half; right: Half; anodeKey: string; running: boolean; Ecell: number }) {
  const leftIsAnode = left.key === anodeKey;
  const wire = 'M110 120 L110 40 L450 40 L450 120';
  const wireRev = 'M450 120 L450 40 L110 40 L110 120';
  const half = (h: Half, x: number, isAnode: boolean) => (
    <g>
      <path d={`M${x - 70} 110 L${x - 70} 280 Q${x - 70} 290 ${x - 60} 290 L${x + 60} 290 Q${x + 70} 290 ${x + 70} 280 L${x + 70} 110`} className="glass" />
      <rect x={x - 68} y={150} width={136} height={138} className="liquid" />
      <rect x={x - 12} y={120} width={24} height={140} rx={3} fill={ELECTRODE[electrodeName(h)] ?? '#bbb'} stroke="var(--ink)" strokeWidth={1} />
      <text className="cell-lbl" x={x} y={312}>
        {electrodeName(h)} in {h.ox}
        {h.metal ? '' : `/${h.red}`}
      </text>
      {running && (
        <text className={`cell-role ${isAnode ? 'anode' : 'cathode'}`} x={x} y={334}>
          {isAnode ? 'Anode (−): oxidation' : 'Cathode (+): reduction'}
        </text>
      )}
      {running && (
        <text className="cell-half" x={x} y={354}>
          {isAnode ? `${h.red} → ${h.ox} + ${h.n}e⁻` : `${h.ox} + ${h.n}e⁻ → ${h.red}`}
        </text>
      )}
    </g>
  );
  return (
    <svg className="cell-fig" viewBox="0 0 560 365" role="img" aria-label="Galvanic cell diagram">
      <path d={wire} className="wire" />
      <rect x={240} y={22} width={80} height={36} rx={6} className="meter" />
      <text x={280} y={46} className="meter-txt">
        {running ? `${Ecell.toFixed(2)} V` : '? V'}
      </text>
      <path d="M160 175 L160 135 Q160 120 175 120 L385 120 Q400 120 400 135 L400 175" className="bridge" />
      <text x={280} y={102} className="bridge-lbl">salt bridge (KNO₃)</text>
      {half(left, 110, leftIsAnode)}
      {half(right, 450, !leftIsAnode)}
      {running &&
        [0, 1, 2, 3].map((k) => (
          <g key={k}>
            <circle r={6} className="electron">
              <animateMotion dur="2.4s" repeatCount="indefinite" begin={`${k * 0.6}s`} path={leftIsAnode ? wire : wireRev} />
            </circle>
          </g>
        ))}
      {running && (
        <>
          <text x={280} y={16} className="flow">
            e⁻ flow {leftIsAnode ? '→' : '←'}
          </text>
          <text x={leftIsAnode ? 205 : 355} y={150} className="ion-flow">
            {leftIsAnode ? '← NO₃⁻' : 'NO₃⁻ →'}
          </text>
          <text x={leftIsAnode ? 355 : 205} y={150} className="ion-flow">
            {leftIsAnode ? 'K⁺ →' : '← K⁺'}
          </text>
        </>
      )}
    </svg>
  );
}
