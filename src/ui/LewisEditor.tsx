import { useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis } from '../engine/analyze';
import { chargeLabel } from '../engine/analyze';
import { BOND_2D } from '../engine/layout2d';
import type { Vec2 } from '../engine/types';
import { freeAngle, useStore } from './store';

export const LABEL_COLOR: Record<string, string> = {
  O: 'var(--el-o)',
  N: 'var(--el-n)',
  F: 'var(--el-hal)',
  Cl: 'var(--el-hal)',
  Br: 'var(--el-br)',
  I: 'var(--el-i)',
  S: 'var(--el-s)',
  P: 'var(--el-p)',
  Xe: 'var(--el-xe)',
  B: 'var(--el-b)',
};

type Drag =
  | { kind: 'bond'; from: string; start: Vec2; cur: Vec2; moved: boolean }
  | { kind: 'move'; id: string; offset: Vec2; moved: boolean }
  | { kind: 'empty'; start: Vec2; moved: boolean };

const HIT_ATOM = 18;
const HIT_BOND = 9;

export function LewisEditor({ analysis }: { analysis: Analysis }) {
  const mol = useStore((s) => s.molecule);
  const tool = useStore((s) => s.tool);
  const element = useStore((s) => s.element);
  const selected = useStore((s) => s.selectedAtom);
  const st = useStore.getState;
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>([600, 420]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth || 600, el.clientHeight || 420]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pos = useMemo(() => new Map(mol.atoms.map((a) => [a.id, a.pos2d])), [mol.atoms]);
  const idx = useMemo(() => new Map(mol.atoms.map((a, i) => [a.id, i])), [mol.atoms]);

  // Fit: 1 unit = 1px unless the drawing is larger than the box.
  const view = useMemo(() => {
    const xs = mol.atoms.map((a) => a.pos2d[0]);
    const ys = mol.atoms.map((a) => a.pos2d[1]);
    const pad = 70;
    const minX = Math.min(-size[0] / 2, ...xs.map((x) => x - pad));
    const maxX = Math.max(size[0] / 2, ...xs.map((x) => x + pad));
    const minY = Math.min(-size[1] / 2, ...ys.map((y) => y - pad));
    const maxY = Math.max(size[1] / 2, ...ys.map((y) => y + pad));
    const scale = Math.max((maxX - minX) / size[0], (maxY - minY) / size[1], 1);
    const w = size[0] * scale;
    const h = size[1] * scale;
    const cx = scale > 1 ? (minX + maxX) / 2 : 0;
    const cy = scale > 1 ? (minY + maxY) / 2 : 0;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, drag ? null : mol.atoms]);

  const toSvg = (e: React.PointerEvent): Vec2 => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };

  const hitAtom = (p: Vec2, except?: string) => {
    let best: string | null = null;
    let bd = HIT_ATOM;
    for (const a of mol.atoms) {
      if (a.id === except) continue;
      const d = Math.hypot(a.pos2d[0] - p[0], a.pos2d[1] - p[1]);
      if (d < bd) (bd = d), (best = a.id);
    }
    return best;
  };
  const hitBond = (p: Vec2) => {
    let best: string | null = null;
    let bd = HIT_BOND;
    for (const b of mol.bonds) {
      const d = segDist(p, pos.get(b.a)!, pos.get(b.b)!);
      if (d < bd) (bd = d), (best = b.id);
    }
    return best;
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toSvg(e);
    const atom = hitAtom(p);
    if (tool === 'erase') {
      if (atom) st().removeAtom(atom);
      else {
        const b = hitBond(p);
        if (b) st().removeBond(b);
      }
      return;
    }
    if (atom) {
      if (tool === 'move') {
        st().snapshot();
        const ap = pos.get(atom)!;
        setDrag({ kind: 'move', id: atom, offset: [ap[0] - p[0], ap[1] - p[1]], moved: false });
      } else setDrag({ kind: 'bond', from: atom, start: p, cur: p, moved: false });
      return;
    }
    const b = hitBond(p);
    if (b) {
      if (tool === 'draw') st().cycleBond(b);
      return;
    }
    setDrag({ kind: 'empty', start: p, moved: false });
  };

  const onMove = (e: React.PointerEvent) => {
    const p = toSvg(e);
    if (!drag) {
      setHover(hitAtom(p) ?? hitBond(p));
      return;
    }
    if (drag.kind === 'move') {
      st().moveAtom(drag.id, [Math.round(p[0] + drag.offset[0]), Math.round(p[1] + drag.offset[1])]);
      if (!drag.moved) setDrag({ ...drag, moved: true });
    } else if (drag.kind === 'bond') {
      const moved = drag.moved || Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) > 12;
      setDrag({ ...drag, cur: p, moved });
    } else if (!drag.moved && Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) > 12) setDrag({ ...drag, moved: true });
  };

  const onUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = toSvg(e);
    if (drag.kind === 'bond') {
      if (!drag.moved) {
        const a = mol.atoms.find((x) => x.id === drag.from)!;
        if (a.element !== element) st().setAtomElement(a.id, element);
        else st().selectAtom(selected === a.id ? null : a.id);
      } else {
        const target = hitAtom(p, drag.from);
        if (target) st().addBond(drag.from, target);
        else {
          // snap the new atom to a standard bond length in the dragged direction
          const from = pos.get(drag.from)!;
          const ang = Math.atan2(p[1] - from[1], p[0] - from[0]);
          const snapped = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);
          st().addAtom([Math.round(from[0] + Math.cos(snapped) * BOND_2D), Math.round(from[1] + Math.sin(snapped) * BOND_2D)], drag.from);
        }
      }
    } else if (drag.kind === 'empty' && !drag.moved && tool === 'draw') {
      st().addAtom([Math.round(p[0]), Math.round(p[1])]);
    }
    setDrag(null);
  };

  const a = analysis.assignment;
  const errorAtoms = new Set(analysis.problems.filter((p) => p.level === 'error' && p.atom != null).map((p) => p.atom!));
  const xs = mol.atoms.map((x) => x.pos2d[0]);
  const ys = mol.atoms.map((x) => x.pos2d[1]);
  const box = mol.atoms.length ? { x0: Math.min(...xs) - 34, x1: Math.max(...xs) + 34, y0: Math.min(...ys) - 34, y1: Math.max(...ys) + 34 } : null;

  return (
    <div ref={wrapRef} className={`lewis tool-${tool}`}>
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Lewis structure of ${analysis.formula || 'an empty canvas'}`}
      >
        {mol.bonds.map((b) => {
          const p = pos.get(b.a)!;
          const q = pos.get(b.b)!;
          return <BondLines key={b.id} p={p} q={q} order={b.order} hover={hover === b.id} />;
        })}
        {drag?.kind === 'bond' && drag.moved && <line className="rubber" x1={pos.get(drag.from)![0]} y1={pos.get(drag.from)![1]} x2={drag.cur[0]} y2={drag.cur[1]} />}
        {mol.atoms.map((at) => {
          const i = idx.get(at.id)!;
          const nb = mol.bonds
            .filter((b) => b.a === at.id || b.b === at.id)
            .map((b) => {
              const o = pos.get(b.a === at.id ? b.b : b.a)!;
              return Math.atan2(o[1] - at.pos2d[1], o[0] - at.pos2d[0]);
            });
          const pairs = Math.floor((a.nonbonding[i] - a.unpaired[i]) / 2);
          const dots: { ang: number; n: number }[] = [];
          const taken = [...nb];
          for (let k = 0; k < pairs + a.unpaired[i]; k++) {
            const ang = taken.length ? freeAngle(taken) : (k * Math.PI) / 2 - Math.PI / 2;
            taken.push(ang);
            dots.push({ ang, n: k < pairs ? 2 : 1 });
          }
          const fc = a.formalCharge[i];
          const fcAng = freeAngle(taken.length ? taken : [Math.PI / 2]);
          return (
            <g key={at.id} className={`atom${hover === at.id ? ' hover' : ''}`}>
              {selected === at.id && <circle className="sel" cx={at.pos2d[0]} cy={at.pos2d[1]} r={19} />}
              {errorAtoms.has(i) && <circle className="err" cx={at.pos2d[0]} cy={at.pos2d[1]} r={21} />}
              <circle className="atom-bg" cx={at.pos2d[0]} cy={at.pos2d[1]} r={14} />
              <text x={at.pos2d[0]} y={at.pos2d[1]} className="sym" style={{ fill: LABEL_COLOR[at.element] ?? 'var(--ink)' }}>
                {at.element}
              </text>
              {dots.map((d, k) => {
                const cx = at.pos2d[0] + Math.cos(d.ang) * 20;
                const cy = at.pos2d[1] + Math.sin(d.ang) * 20;
                const px = -Math.sin(d.ang) * 4;
                const py = Math.cos(d.ang) * 4;
                return d.n === 2 ? (
                  <g key={k} className="lp">
                    <circle cx={cx + px} cy={cy + py} r={2.6} />
                    <circle cx={cx - px} cy={cy - py} r={2.6} />
                  </g>
                ) : (
                  <circle key={k} className="lp radical" cx={cx} cy={cy} r={2.8} />
                );
              })}
              {fc !== 0 && (
                <g className="fc" transform={`translate(${at.pos2d[0] + Math.cos(fcAng) * 25} ${at.pos2d[1] + Math.sin(fcAng) * 25})`}>
                  <circle r={9} />
                  <text>{fc > 0 ? (fc === 1 ? '+' : `${fc}+`) : fc === -1 ? '−' : `${-fc}−`}</text>
                </g>
              )}
            </g>
          );
        })}
        {box && mol.charge !== 0 && (
          <g className="ion">
            <path d={`M${box.x0 + 8} ${box.y0} H${box.x0} V${box.y1} H${box.x0 + 8}`} />
            <path d={`M${box.x1 - 8} ${box.y0} H${box.x1} V${box.y1} H${box.x1 - 8}`} />
            <text x={box.x1 + 6} y={box.y0 + 4}>
              {chargeLabel(mol.charge)}
            </text>
          </g>
        )}
      </svg>
      {!mol.atoms.length && (
        <div className="empty-hint">
          <strong>Click to place {element}.</strong> Drag from an atom to bond it to a new atom, or onto another atom to connect them. Click a bond to change it from single to double to triple.
        </div>
      )}
    </div>
  );
}

function BondLines({ p, q, order, hover }: { p: Vec2; q: Vec2; order: number; hover: boolean }) {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const trim = Math.min(15, L / 3);
  const a: Vec2 = [p[0] + ux * trim, p[1] + uy * trim];
  const b: Vec2 = [q[0] - ux * trim, q[1] - uy * trim];
  const nx = -uy;
  const ny = ux;
  const offs = order === 1 ? [0] : order === 2 ? [-3.5, 3.5] : [-6, 0, 6];
  return (
    <g className={`bond${hover ? ' hover' : ''}`}>
      <line className="bond-hit" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
      {offs.map((o) => (
        <line key={o} x1={a[0] + nx * o} y1={a[1] + ny * o} x2={b[0] + nx * o} y2={b[1] + ny * o} />
      ))}
    </g>
  );
}

function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
