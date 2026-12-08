import { Line, OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { Analysis } from '../engine/analyze';
import { element } from '../engine/elements';
import type { Vec3 } from '../engine/types';
import { add, angleDeg, cross, dot, length, normalize, rotateAbout, scale, sub } from '../engine/vec';
import { useStore } from './store';

const DIPOLE = '#ffd43b';
const NET = '#ff6b8b';
const LONE = '#b197fc';

export function Viewer3D({ analysis, hidden, overlay }: { analysis: Analysis; hidden: boolean; overlay?: React.ReactNode }) {
  const view = useStore((s) => s.view);
  const selected = useStore((s) => s.selectedAtom);
  const [spin, setSpin] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const emb = analysis.embedding;

  const data = useMemo(() => {
    if (!emb) return null;
    const n = emb.positions.length;
    const c = scale(emb.positions.reduce<Vec3>((s, p) => add(s, p), [0, 0, 0]), 1 / n);
    const P = emb.positions.map((p) => sub(p, c));
    const radius = Math.max(1, ...P.map((p) => length(p)));
    return { P, radius };
  }, [emb]);

  // The Canvas stays mounted while molecules change (unmounting it under drei's Html
  // labels throws in React 19), so empty and hidden states are drawn as overlays.
  const ready = !!emb && !!data;
  const P = data?.P ?? [];
  const radius = data?.radius ?? 1;
  const mol = analysis.molecule;
  const selIndex = selected ? mol.atoms.findIndex((a) => a.id === selected) : -1;

  return (
    <div className={`stage${hidden ? ' veiled' : ''}`}>
      <Canvas camera={{ position: [0, 0, 5], fov: 40 }} dpr={[1, 2]} onPointerDown={() => setSpin(false)}>
        <CameraFit distance={radius * 2.6 + 2.4} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 6, 8]} intensity={1.6} />
        <directionalLight position={[-6, -2, -4]} intensity={0.5} />
        {ready && !hidden && (
        <group>
          {mol.atoms.map((a, i) => (
            <AtomBall key={a.id} el={a.element} pos={P[i]} spaceFill={view.spaceFill} charge={view.chargeColors && !hidden ? a.partialCharge : null} selected={i === selIndex} index={i} id={a.id} />
          ))}
          {!view.spaceFill &&
            mol.bonds.map((b, k) => {
              const [i, j] = analysis.graph.edges[k];
              return <BondSticks key={b.id} p={P[i]} q={P[j]} order={b.averageOrder} hint={otherNeighbor(analysis, i, j, P)} />;
            })}
          {view.lonePairs &&
            emb!.domains.map((ds, i) =>
              ds.map((d, k) =>
                d.domain.kind === 'bond' ? null : <Lobe key={`${i}-${k}`} pos={P[i]} dir={d.dir} radical={d.domain.kind === 'radical'} big={view.spaceFill} />,
              ),
            )}
          {!hidden && view.bondDipoles && analysis.polarity && <BondDipoles analysis={analysis} P={P} />}
          {!hidden && view.netDipole && analysis.polarity && analysis.polarity.netMagnitude >= 0.15 && <NetArrow net={analysis.polarity.net} />}
          {view.labels && mol.atoms.map((a, i) => <Label key={a.id} pos={P[i]} text={a.element} spaceFill={view.spaceFill} toward={0} />)}
          {!hidden && selIndex >= 0 && <Protractor analysis={analysis} atom={selIndex} P={P} />}
        </group>
        )}
        <OrbitControls enablePan={false} autoRotate={spin} autoRotateSpeed={1.2} minDistance={2} maxDistance={40} />
      </Canvas>
      {!ready && !hidden && (
        <p className="stage-msg">{analysis.molecule.atoms.length ? 'Fix the structure on the left to see its 3D shape.' : 'Build a molecule to see it in 3D.'}</p>
      )}
      {!hidden && ready && (
      <>
      <div className="stage-legend">
        {!hidden && view.bondDipoles && <span><i style={{ background: DIPOLE }} /> bond dipole (points to δ−)</span>}
        {!hidden && view.netDipole && <span><i style={{ background: NET }} /> net dipole</span>}
        {view.lonePairs && <span><i style={{ background: LONE }} /> lone pair</span>}
        {view.chargeColors && !hidden && <span><i className="grad" /> δ+ blue · δ− red</span>}
      </div>
      <p className="stage-tip">Drag to rotate. Click an atom to measure its bond angles.</p>
      </>
      )}
      {overlay}
    </div>
  );
}

/** Move the camera back along its current direction so the whole molecule fits. */
function CameraFit({ distance }: { distance: number }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const dir = camera.position.clone().normalize();
    if (dir.lengthSq() === 0) dir.set(0, 0, 1);
    camera.position.copy(dir.multiplyScalar(distance));
    camera.updateProjectionMatrix();
  }, [camera, distance]);
  return null;
}

function otherNeighbor(a: Analysis, i: number, j: number, P: Vec3[]): Vec3 | null {
  for (const [x, y] of a.graph.edges) {
    const o = x === i && y !== j ? y : y === i && x !== j ? x : x === j && y !== i ? y : y === j && x !== i ? x : -1;
    if (o >= 0) return P[o];
  }
  return null;
}

export function chargeColor(q: number): string {
  const t = Math.max(-1, Math.min(1, q / 0.6));
  const c = new THREE.Color('#f1f3f5');
  return '#' + c.lerp(new THREE.Color(t > 0 ? '#3b6cff' : '#ff3b3b'), Math.abs(t)).getHexString();
}

function AtomBall(props: { el: string; pos: Vec3; spaceFill: boolean; charge: number | null; selected: boolean; index: number; id: string }) {
  const e = element(props.el);
  const r = props.spaceFill ? (e.covalentRadius / 100 + 0.9) * 0.85 : 0.16 + (e.covalentRadius / 100) * 0.24;
  const color = props.charge != null ? chargeColor(props.charge) : e.color;
  return (
    <mesh
      position={props.pos}
      onClick={(ev) => {
        ev.stopPropagation();
        const s = useStore.getState();
        s.selectAtom(s.selectedAtom === props.id ? null : props.id);
      }}
    >
      <sphereGeometry args={[r, 28, 20]} />
      <meshStandardMaterial color={color} roughness={0.45} metalness={0.05} emissive={props.selected ? '#335' : '#000'} />
    </mesh>
  );
}

export function Cylinder({ a, b, radius, color, opacity = 1 }: { a: Vec3; b: Vec3; radius: number; color: string; opacity?: number }) {
  const { mid, quat, len } = useMemo(() => {
    const v = sub(b, a);
    const len = length(v);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...normalize(v)));
    return { mid: scale(add(a, b), 0.5), quat: q, len };
  }, [a, b]);
  return (
    <mesh position={mid} quaternion={quat}>
      <cylinderGeometry args={[radius, radius, len, 14]} />
      <meshStandardMaterial color={color} roughness={0.5} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
}

export function BondSticks({ p, q, order, hint }: { p: Vec3; q: Vec3; order: number; hint: Vec3 | null }) {
  const u = normalize(sub(q, p));
  let perp = hint ? sub(sub(hint, p), scale(u, dot(sub(hint, p), u))) : cross(u, [0, 0, 1]);
  if (length(perp) < 1e-3) perp = cross(u, [0, 1, 0]);
  if (length(perp) < 1e-3) perp = cross(u, [1, 0, 0]);
  perp = normalize(perp);
  const whole = Math.floor(order + 1e-6);
  const frac = order - whole;
  const total = whole + (frac > 0.05 ? 1 : 0);
  const gap = 0.13;
  const sticks = [...Array(total).keys()].map((k) => (k - (total - 1) / 2) * gap);
  return (
    <>
      {sticks.map((o, k) => {
        const off = scale(perp, o);
        const partial = k === total - 1 && frac > 0.05;
        return <Cylinder key={k} a={add(p, off)} b={add(q, off)} radius={partial ? 0.035 : total > 1 ? 0.05 : 0.075} color={partial ? '#ced4da' : '#adb5bd'} opacity={partial ? 0.55 : 1} />;
      })}
    </>
  );
}

function Lobe({ pos, dir, radical, big }: { pos: Vec3; dir: Vec3; radical: boolean; big: boolean }) {
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...normalize(dir))), [dir]);
  const d = big ? 0.95 : 0.42;
  const center = add(pos, scale(normalize(dir), d));
  const s = radical ? 0.6 : 1;
  return (
    <mesh position={center} quaternion={quat} scale={[0.17 * s, 0.3 * s, 0.17 * s]}>
      <sphereGeometry args={[1, 20, 14]} />
      <meshStandardMaterial color={LONE} transparent opacity={0.45} depthWrite={false} />
    </mesh>
  );
}

export function Arrow({ from, vec, color, radius }: { from: Vec3; vec: Vec3; color: string; radius: number }) {
  const L = length(vec);
  const u = normalize(vec);
  const head = Math.min(0.28, L * 0.35);
  const shaftEnd = add(from, scale(u, L - head));
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...u)), [u[0], u[1], u[2]]); // eslint-disable-line
  // AP "crossed arrow": a short bar across the tail marks the positive end.
  let side = cross(u, [0, 0, 1]);
  if (length(side) < 1e-3) side = cross(u, [0, 1, 0]);
  side = scale(normalize(side), 0.12);
  const tailBar = add(from, scale(u, Math.min(0.2, L * 0.15)));
  return (
    <group renderOrder={10}>
      <Cylinder a={from} b={shaftEnd} radius={radius} color={color} />
      <mesh position={add(shaftEnd, scale(u, head / 2))} quaternion={quat}>
        <coneGeometry args={[radius * 2.6, head, 16]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <Cylinder a={sub(tailBar, side)} b={add(tailBar, side)} radius={radius * 0.7} color={color} />
    </group>
  );
}

/** Net dipole: one bold arrow through the centre of the molecule, length scaled by its size. */
function NetArrow({ net }: { net: Vec3 }) {
  const L = Math.min(2.2, Math.max(0.9, length(net) * 0.9));
  const u = normalize(net);
  return <Arrow from={scale(u, -L / 2)} vec={scale(u, L)} color={NET} radius={0.06} />;
}

function BondDipoles({ analysis, P }: { analysis: Analysis; P: Vec3[] }) {
  const pol = analysis.polarity!;
  return (
    <>
      {pol.bondDipoles.map((b) => {
        if (!b.polar) return null;
        const p = P[b.from];
        const q = P[b.to];
        const u = normalize(sub(q, p));
        const hint = otherNeighbor(analysis, b.from, b.to, P);
        let side = hint ? sub(sub(hint, p), scale(u, dot(sub(hint, p), u))) : cross(u, [0, 0, 1]);
        if (length(side) < 1e-3) side = cross(u, [0, 1, 0]);
        side = scale(normalize(side), -0.32);
        const L = Math.min(length(sub(q, p)) * 0.9, 0.35 + b.deltaEN * 0.45);
        const mid = scale(add(p, q), 0.5);
        const from = add(sub(mid, scale(u, L / 2)), side);
        return <Arrow key={b.edge} from={from} vec={scale(u, L)} color={DIPOLE} radius={0.03} />;
      })}
    </>
  );
}

/**
 * Text drawn into a canvas texture on a sprite. Sprites always face the camera and need
 * no DOM nodes, which keeps rotation smooth on school Chromebooks.
 */
export function TextSprite({ pos, text, height, color, background }: { pos: Vec3; text: string; height: number; color: string; background?: string }) {
  const { texture, aspect } = useMemo(() => {
    const c = document.createElement('canvas');
    const px = 64;
    const ctx = c.getContext('2d')!;
    ctx.font = `700 ${px}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
    const w = Math.ceil(ctx.measureText(text).width) + px * 0.6;
    c.width = w;
    c.height = px * 1.4;
    const g = c.getContext('2d')!;
    if (background) {
      g.fillStyle = background;
      const r = px * 0.3;
      g.beginPath();
      g.roundRect(0, 0, c.width, c.height, r);
      g.fill();
    }
    g.font = `700 ${px}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (!background) {
      g.lineWidth = px * 0.16;
      g.strokeStyle = 'rgba(0,0,0,0.85)';
      g.strokeText(text, c.width / 2, c.height / 2);
    }
    g.fillStyle = color;
    g.fillText(text, c.width / 2, c.height / 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { texture: t, aspect: c.width / c.height };
  }, [text, color, background]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={pos} scale={[height * aspect, height, 1]} renderOrder={20}>
      <spriteMaterial map={texture} depthTest={false} transparent />
    </sprite>
  );
}

function Label({ pos, text, spaceFill, toward }: { pos: Vec3; text: string; spaceFill: boolean; toward: number }) {
  // nudge the label toward the camera so it sits on the front of the ball
  const p = add(pos, [0, 0, toward]);
  return <TextSprite pos={p} text={text} height={spaceFill ? 0.32 : 0.24} color="#ffffff" />;
}

function Protractor({ analysis, atom, P }: { analysis: Analysis; atom: number; P: Vec3[] }) {
  const nbrs = analysis.graph.edges.flatMap(([i, j]) => (i === atom ? [j] : j === atom ? [i] : []));
  if (nbrs.length < 2) return null;
  const c = P[atom];
  const arcs: { pts: Vec3[]; label: Vec3; deg: number }[] = [];
  for (let x = 0; x < nbrs.length; x++) {
    for (let y = x + 1; y < nbrs.length; y++) {
      const u = normalize(sub(P[nbrs[x]], c));
      const v = normalize(sub(P[nbrs[y]], c));
      const deg = angleDeg(u, v);
      if (deg > 178.5 && nbrs.length > 2) continue; // trans pairs clutter octahedral views
      let axis = cross(u, v);
      if (length(axis) < 1e-6) axis = cross(u, Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
      axis = normalize(axis);
      const r = 0.45 + 0.05 * arcs.length;
      const steps = 24;
      const rad = (deg * Math.PI) / 180;
      const pts = [...Array(steps + 1).keys()].map((s) => add(c, scale(rotateAbout(u, axis, (rad * s) / steps), r)));
      arcs.push({ pts, label: add(c, scale(rotateAbout(u, axis, rad / 2), r + 0.25)), deg });
    }
  }
  return (
    <>
      {arcs.slice(0, 12).map((a, k) => (
        <group key={k}>
          <Line points={a.pts} color="#ffffff" lineWidth={2} transparent opacity={0.9} />
          <TextSprite pos={a.label} text={`${a.deg.toFixed(1)}°`} height={0.2} color="#14171d" background="#ffffff" />
        </group>
      ))}
    </>
  );
}
