// A small read-only 3D scene: one or more copies of a molecule, with dashed links
// between them (hydrogen bonds or dipole alignment).
import { Line, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useState } from 'react';
import { element } from '../engine/elements';
import type { Vec3 } from '../engine/types';
import { length } from '../engine/vec';
import { BondSticks, chargeColor, TextSprite } from './Viewer3D';

export type SceneMol = { atoms: { el: string; pos: Vec3; charge?: number }[]; bonds: { a: number; b: number; order: number }[] };
export type SceneLink = { a: Vec3; b: Vec3; kind: 'hbond' | 'dipole' };

export function Scene({ mols, links = [], height = 360, labels = true, caption }: { mols: SceneMol[]; links?: SceneLink[]; height?: number; labels?: boolean; caption?: string }) {
  const [spin, setSpin] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const radius = Math.max(1.5, ...mols.flatMap((m) => m.atoms.map((a) => length(a.pos))));
  return (
    <div className="scene" style={{ height }}>
      <Canvas camera={{ position: [0, 0, radius * 2.4 + 2], fov: 40 }} dpr={[1, 2]} onPointerDown={() => setSpin(false)}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 6, 8]} intensity={1.6} />
        <directionalLight position={[-6, -2, -4]} intensity={0.5} />
        {mols.map((m, k) => (
          <group key={k}>
            {m.atoms.map((a, i) => {
              const e = element(a.el);
              return (
                <mesh key={i} position={a.pos}>
                  <sphereGeometry args={[0.16 + (e.covalentRadius / 100) * 0.24, 24, 16]} />
                  <meshStandardMaterial color={a.charge != null ? chargeColor(a.charge) : e.color} roughness={0.45} />
                </mesh>
              );
            })}
            {m.bonds.map((b, i) => (
              <BondSticks key={i} p={m.atoms[b.a].pos} q={m.atoms[b.b].pos} order={b.order} hint={null} />
            ))}
            {labels && m.atoms.map((a, i) => <TextSprite key={`t${i}`} pos={a.pos} text={a.el} height={0.22} color="#ffffff" />)}
          </group>
        ))}
        {links.map((l, i) => (
          <Line key={i} points={[l.a, l.b]} color={l.kind === 'hbond' ? '#69db7c' : '#ff6b8b'} lineWidth={3} dashed dashSize={0.12} gapSize={0.09} />
        ))}
        <OrbitControls enablePan={false} autoRotate={spin} autoRotateSpeed={1} minDistance={2} maxDistance={60} />
      </Canvas>
      {caption && <p className="scene-cap">{caption}</p>}
    </div>
  );
}
