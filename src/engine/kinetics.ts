// Phase 5: kinetics sandbox. Particles in a 2D box with a Maxwell–Boltzmann spread of
// energies; a collision reacts only when its energy is at least Ea.
export const R = 8.314;

/** In two dimensions the fraction of molecules with kinetic energy ≥ Ea is exactly e^(−Ea/RT). */
export const fractionAbove = (EaKJ: number, T: number) => Math.exp((-EaKJ * 1000) / (R * T));

/** Relative rate constant from the Arrhenius equation, normalized to 1 at (Ea, T0). */
export const arrheniusRatio = (EaKJ: number, T: number, T0: number) => Math.exp(((-EaKJ * 1000) / R) * (1 / T - 1 / T0));

/** 2D Maxwell–Boltzmann energy density p(E) = (1/kT) e^(−E/kT), with E and RT in kJ/mol. */
export const energyDensity = (EkJ: number, T: number) => {
  const RT = (R * T) / 1000;
  return Math.exp(-EkJ / RT) / RT;
};

/** Seeded random numbers so the sandbox looks the same each time it opens. */
export function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export type Particle = { x: number; y: number; vx: number; vy: number; kind: 'A' | 'B' | 'P' };

/** Speed for a random kinetic energy drawn from the 2D distribution (E = ½mv², scaled for display). */
export function sampleVelocity(T: number, rand: () => number): [number, number] {
  const RT = (R * T) / 1000;
  const E = -RT * Math.log(1 - rand());
  const speed = Math.sqrt(E) * 34;
  const ang = rand() * Math.PI * 2;
  return [Math.cos(ang) * speed, Math.sin(ang) * speed];
}

/** Collision energy (kJ/mol) from the relative speed of two particles (inverse of the display scaling). */
export const collisionEnergy = (dvx: number, dvy: number) => (dvx * dvx + dvy * dvy) / (34 * 34) / 2;

export function stepParticles(ps: Particle[], dt: number, W: number, H: number, EaKJ: number, r = 6): number {
  let reactions = 0;
  for (const p of ps) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.x < r) (p.x = r), (p.vx = Math.abs(p.vx));
    if (p.x > W - r) (p.x = W - r), (p.vx = -Math.abs(p.vx));
    if (p.y < r) (p.y = r), (p.vy = Math.abs(p.vy));
    if (p.y > H - r) (p.y = H - r), (p.vy = -Math.abs(p.vy));
  }
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 4 * r * r || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const pair = (a.kind === 'A' && b.kind === 'B') || (a.kind === 'B' && b.kind === 'A');
      if (pair && collisionEnergy(rel * nx, rel * ny) >= EaKJ) {
        a.kind = 'P';
        b.kind = 'P';
        reactions++;
      }
      // elastic collision of equal masses along the line of centres
      a.vx -= rel * nx;
      a.vy -= rel * ny;
      b.vx += rel * nx;
      b.vy += rel * ny;
    }
  }
  return reactions;
}
