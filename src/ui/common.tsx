import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Analysis } from '../engine/analyze';
import { chargeLabel } from '../engine/analyze';
import { layout2d } from '../engine/layout2d';
import type { MoleculeInput, Vec2 } from '../engine/types';
import { LABEL_COLOR } from './LewisEditor';
import { freeAngle, useStore } from './store';

/** Width and height of an element, kept up to date. */
export function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, number, number] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<[number, number]>([600, 300]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth || 600, el.clientHeight || 300]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size[0], size[1]];
}

/** Answers are hidden when the teacher locks them, until revealed for this item. */
export function useReveal(itemKey: string): [boolean, () => void] {
  const hideAnswers = useStore((s) => s.hideAnswers);
  const [revealedFor, setRevealedFor] = useState<string | null>(null);
  const hidden = hideAnswers && revealedFor !== itemKey;
  return [hidden, () => setRevealedFor(itemKey)];
}

export type Choice = { value: string; label: string };

/**
 * Predict-first question: the student commits to an answer, then sees whether it was
 * right and why. `onAnswer` lets the page record progress.
 */
export function Predict({
  question,
  choices,
  correct,
  explain,
  wrongHints = {},
  itemKey,
  onAnswer,
}: {
  question: string;
  choices: Choice[];
  correct: string;
  explain: ReactNode;
  wrongHints?: Record<string, string>;
  itemKey: string;
  onAnswer?: (right: boolean) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [lastKey, setLastKey] = useState(itemKey);
  if (lastKey !== itemKey) {
    setLastKey(itemKey);
    setPicked(null);
  }
  return (
    <div className="qcard">
      <p className="q">{question}</p>
      <div className="choices light">
        {choices.map((c) => (
          <button
            key={c.value}
            className={picked === c.value ? (c.value === correct ? 'on right' : 'on wrong') : picked && c.value === correct ? 'right' : ''}
            disabled={!!picked}
            onClick={() => {
              setPicked(c.value);
              onAnswer?.(c.value === correct);
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      {picked && (
        <div className={`answer ${picked === correct ? 'right' : 'wrong'}`}>
          <b>{picked === correct ? 'Correct.' : 'Not quite.'}</b> {picked !== correct && wrongHints[picked] ? <span>{wrongHints[picked]} </span> : null}
          {explain}
        </div>
      )}
    </div>
  );
}

export function Hidden({ onReveal, what = 'the answer' }: { onReveal: () => void; what?: string }) {
  return (
    <div className="locked-body">
      <p>Hidden so the class can predict {what} first.</p>
      <button onClick={onReveal}>Reveal</button>
    </div>
  );
}

/** Read-only Lewis drawing, optionally tinting atoms by a charge value. */
export function LewisView({ mol, analysis, charges, height = 220, label }: { mol: MoleculeInput; analysis: Analysis; charges?: number[]; height?: number; label?: string }) {
  const laid = mol.atoms.every((a) => a.pos2d[0] === 0 && a.pos2d[1] === 0) && mol.atoms.length > 1 ? layout2d(mol) : mol;
  const pos = new Map(laid.atoms.map((a) => [a.id, a.pos2d]));
  const xs = laid.atoms.map((a) => a.pos2d[0]);
  const ys = laid.atoms.map((a) => a.pos2d[1]);
  const pad = 46;
  const x0 = Math.min(...xs) - pad;
  const y0 = Math.min(...ys) - pad;
  const w = Math.max(...xs) - Math.min(...xs) + 2 * pad + (mol.charge ? 26 : 0);
  const h = Math.max(...ys) - Math.min(...ys) + 2 * pad;
  const a = analysis.assignment;
  return (
    <svg className="lewis-view" viewBox={`${x0} ${y0} ${w} ${h}`} style={{ height }} role="img" aria-label={label ?? 'Lewis structure'}>
      {charges &&
        laid.atoms.map((at, i) => {
          const q = charges[i];
          if (Math.abs(q) < 0.04) return null;
          const t = Math.min(1, Math.abs(q) / 0.9);
          return <circle key={`h${at.id}`} cx={at.pos2d[0]} cy={at.pos2d[1]} r={16 + 14 * t} fill={q < 0 ? 'var(--red)' : 'var(--blue)'} opacity={0.12 + 0.45 * t} />;
        })}
      {laid.bonds.map((b) => {
        const p = pos.get(b.a)!;
        const q = pos.get(b.b)!;
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const L = Math.hypot(dx, dy) || 1;
        const ux = dx / L;
        const uy = dy / L;
        const t = Math.min(15, L / 3);
        const offs = b.order === 1 ? [0] : b.order === 2 ? [-3.5, 3.5] : [-6, 0, 6];
        return (
          <g key={b.id} className="vbond">
            {offs.map((o) => (
              <line key={o} x1={p[0] + ux * t - uy * o} y1={p[1] + uy * t + ux * o} x2={q[0] - ux * t - uy * o} y2={q[1] - uy * t + ux * o} />
            ))}
          </g>
        );
      })}
      {laid.atoms.map((at, i) => {
        const nb = laid.bonds
          .filter((b) => b.a === at.id || b.b === at.id)
          .map((b) => {
            const o = pos.get(b.a === at.id ? b.b : b.a) as Vec2;
            return Math.atan2(o[1] - at.pos2d[1], o[0] - at.pos2d[0]);
          });
        const pairs = Math.floor((a.nonbonding[i] - a.unpaired[i]) / 2);
        const taken = [...nb];
        const dots: number[] = [];
        for (let k = 0; k < pairs; k++) {
          const ang = taken.length ? freeAngle(taken) : (k * Math.PI) / 2;
          taken.push(ang);
          dots.push(ang);
        }
        const fc = a.formalCharge[i];
        const fa = freeAngle(taken.length ? taken : [Math.PI / 2]);
        return (
          <g key={at.id}>
            <text x={at.pos2d[0]} y={at.pos2d[1]} className="vsym" style={{ fill: LABEL_COLOR[at.element] ?? 'var(--ink)' }}>
              {at.element}
            </text>
            {dots.map((d, k) => {
              const cx = at.pos2d[0] + Math.cos(d) * 19;
              const cy = at.pos2d[1] + Math.sin(d) * 19;
              const px = -Math.sin(d) * 4;
              const py = Math.cos(d) * 4;
              return (
                <g key={k} className="vlp">
                  <circle cx={cx + px} cy={cy + py} r={2.4} />
                  <circle cx={cx - px} cy={cy - py} r={2.4} />
                </g>
              );
            })}
            {fc !== 0 && (
              <text className="vfc" x={at.pos2d[0] + Math.cos(fa) * 24} y={at.pos2d[1] + Math.sin(fa) * 24}>
                {fc > 0 ? '+' : '−'}
              </text>
            )}
          </g>
        );
      })}
      {mol.charge !== 0 && (
        <text className="vcharge" x={Math.max(...xs) + 34} y={Math.min(...ys) - 14}>
          {chargeLabel(mol.charge)}
        </text>
      )}
    </svg>
  );
}

export function Section({ title, lead, children, id }: { title: string; lead?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="section" id={id}>
      <h2>{title}</h2>
      {lead && <p className="lead">{lead}</p>}
      {children}
    </section>
  );
}

export const fmt = (x: number, digits = 3) => {
  if (!Number.isFinite(x)) return '—';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e4 || a < 1e-3) {
    const [m, e] = x.toExponential(digits - 1).split('e');
    return `${m} × 10${sup(+e)}`;
  }
  return Number(x.toPrecision(digits)).toString();
};

const SUPS: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (n: number) =>
  String(n)
    .split('')
    .map((c) => SUPS[c] ?? c)
    .join('');
