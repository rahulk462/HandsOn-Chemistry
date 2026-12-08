import { useEffect, useRef, useState } from 'react';
import { arrheniusRatio, energyDensity, fractionAbove, rng, sampleVelocity, stepParticles, type Particle } from '../../engine/kinetics';
import { fmt, Predict, Section, useSize } from '../common';
import { record } from '../progress';

const W = 520;
const H = 300;
const N = 44;
const T0 = 300;

function makeParticles(T: number, seed = 3): Particle[] {
  const r = rng(seed);
  return Array.from({ length: N }, (_, i) => {
    const [vx, vy] = sampleVelocity(T, r);
    return { x: 10 + r() * (W - 20), y: 10 + r() * (H - 20), vx, vy, kind: i % 2 ? 'A' : 'B' };
  });
}

export function KineticsPage() {
  const [T, setT] = useState(300);
  const [Ea, setEa] = useState(6);
  const [catalyst, setCatalyst] = useState(false);
  const [running, setRunning] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [reacted, setReacted] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const EaEff = catalyst ? Ea * 0.6 : Ea;
  const canvas = useRef<HTMLCanvasElement>(null);
  const ps = useRef<Particle[]>(makeParticles(T));
  const lastT = useRef(T);
  const stats = useRef({ reacted: 0, time: 0 });
  const params = useRef({ Ea: EaEff, running });
  params.current = { Ea: EaEff, running };

  // rescale speeds when the temperature changes: average kinetic energy is proportional to T
  useEffect(() => {
    const f = Math.sqrt(T / lastT.current);
    ps.current.forEach((p) => ((p.vx *= f), (p.vy *= f)));
    lastT.current = T;
  }, [T]);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const draw = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (params.current.running) {
        for (let k = 0; k < 4; k++) stats.current.reacted += stepParticles(ps.current, dt / 4, W, H, params.current.Ea);
        stats.current.time += dt;
      }
      const ctx = canvas.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, W, H);
        for (const p of ps.current) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = p.kind === 'A' ? '#4c6ef5' : p.kind === 'B' ? '#fa5252' : '#adb5bd';
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const iv = setInterval(() => {
      setReacted(stats.current.reacted);
      setElapsed(stats.current.time);
    }, 250);
    return () => (cancelAnimationFrame(raf), clearInterval(iv));
  }, []);

  const reset = () => {
    ps.current = makeParticles(T, Math.floor(Math.random() * 1000) + 1);
    lastT.current = T;
    stats.current = { reacted: 0, time: 0 };
    setReacted(0);
    setElapsed(0);
  };

  const frac = fractionAbove(EaEff, T);
  const ratio = arrheniusRatio(EaEff, T, T0) * (catalyst ? Math.exp(((Ea - EaEff) * 1000) / (8.314 * T0)) : 1);
  return (
    <div className="page">
      <Section
        title="Kinetics sandbox"
        lead="Blue A and red B particles move with a spread of speeds. A collision makes product (grey) only when it carries at least the activation energy Ea."
      >
        <div className="pick-row">
          <label className="slider">
            Temperature: <b>{T} K</b>
            <input type="range" min={200} max={700} step={10} value={T} onChange={(e) => setT(+e.target.value)} aria-label="Temperature" />
          </label>
          <label className="slider">
            Activation energy: <b>{Ea} kJ/mol</b>
            <input type="range" min={2} max={16} step={0.5} value={Ea} onChange={(e) => setEa(+e.target.value)} aria-label="Activation energy" />
          </label>
          <label className="chk switch">
            <input type="checkbox" checked={catalyst} onChange={(e) => setCatalyst(e.target.checked)} /> Catalyst (Ea × 0.6)
          </label>
        </div>
        <div className="two wide-left">
          <div className="sim">
            <canvas ref={canvas} width={W} height={H} aria-label="Particle simulation" />
            <div className="seg-row">
              <button onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Play'}</button>
              <button onClick={reset}>Reset</button>
              <span className="note">
                Reactions: <b>{reacted}</b> of {N / 2} possible in {elapsed.toFixed(0)} s
              </span>
            </div>
          </div>
          <div className="cards3 tight">
            <div className="stat">
              <span>Fraction of collisions with E ≥ Ea</span>
              <b>{(frac * 100).toPrecision(2)}%</b>
              <small>e^(−Ea/RT) for this 2D model</small>
            </div>
            <div className="stat">
              <span>Rate constant compared with {T0} K, no catalyst</span>
              <b>× {fmt(ratio, 3)}</b>
              <small>Arrhenius: k = A·e^(−Ea/RT)</small>
            </div>
          </div>
        </div>
        <Distribution T={T} Ea={EaEff} />
      </Section>
      <Section title="Check: why does heating speed a reaction up?">
        <Predict
          itemKey="kin-T"
          question="Raising the temperature makes a reaction faster mainly because…"
          choices={[
            { value: 'more', label: 'particles collide more often' },
            { value: 'energy', label: 'a larger fraction of collisions have at least Ea' },
            { value: 'ea', label: 'the activation energy gets lower' },
          ]}
          correct="energy"
          wrongHints={{
            more: 'Collisions do get a little more frequent (speed grows with √T, about 2% for 300 → 310 K), but that is far too small to explain the rate doubling.',
            ea: 'Ea is a property of the pathway. Only a catalyst (a new pathway) lowers it.',
          }}
          explain={`From 300 K to 310 K with Ea = 50 kJ/mol, the fraction above Ea rises by a factor of ${arrheniusRatio(50, 310, 300).toFixed(2)}. Watch the shaded tail grow on the distribution as you drag the temperature.`}
          onAnswer={(r) => record('kinetics', 'kin-T', r)}
        />
      </Section>
    </div>
  );
}

function Distribution({ T, Ea }: { T: number; Ea: number }) {
  const [ref, w] = useSize<HTMLDivElement>();
  const h = 220;
  const pad = { l: 40, r: 12, t: 12, b: 34 };
  const Emax = 20;
  const X = (e: number) => pad.l + ((w - pad.l - pad.r) * e) / Emax;
  const yMax = energyDensity(0, 200);
  const Y = (p: number) => h - pad.b - ((h - pad.t - pad.b) * p) / yMax;
  const pts = (TT: number) => Array.from({ length: 121 }, (_, i) => (i * Emax) / 120).map((e) => [X(e), Y(energyDensity(e, TT))] as const);
  const line = (TT: number) => pts(TT).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const tail = pts(T).filter((_, i) => (i * Emax) / 120 >= Ea);
  const area = tail.length ? `M${X(Ea)} ${Y(0)} L${X(Ea)} ${Y(energyDensity(Ea, T))} ${tail.map(([x, y]) => `L${x} ${y}`).join(' ')} L${X(Emax)} ${Y(0)} Z` : '';
  return (
    <div ref={ref} className="chart">
      <svg viewBox={`0 0 ${w} ${h}`} style={{ height: h }} role="img" aria-label="Distribution of collision energies">
        <line className="gline" x1={pad.l} x2={w - pad.r} y1={Y(0)} y2={Y(0)} />
        {[0, 5, 10, 15, 20].map((e) => (
          <text key={e} className="axis" x={X(e)} y={h - 18} textAnchor="middle">
            {e}
          </text>
        ))}
        <text className="axis" x={(w + pad.l) / 2} y={h - 2} textAnchor="middle">
          Kinetic energy (kJ/mol)
        </text>
        <text className="axis" x={pad.l} y={pad.t + 4}>
          Fraction of particles
        </text>
        {area && <path d={area} className="tail" />}
        {T !== T0 && <path d={line(T0)} className="curve ghost" />}
        <path d={line(T)} className="curve" />
        <line className="ea" x1={X(Ea)} x2={X(Ea)} y1={pad.t} y2={Y(0)} />
        <text className="ea-lbl" x={X(Ea) + 5} y={pad.t + 14}>
          Ea
        </text>
        {T !== T0 && (
          <text className="axis" x={w - pad.r} y={pad.t + 14} textAnchor="end">
            dashed: {T0} K
          </text>
        )}
      </svg>
    </div>
  );
}
