import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { AcidsScene, BuildScene, CellsScene, EnergyScene, ForcesScene, KineticsScene, LessonsScene, PesScene, type SceneProps } from '../scenes';
import '../slides.css';

type Slide = { id: string; open: string; unit: string; title: string; text: string; Scene: ComponentType<SceneProps>; cycle: number };

/* In course order, so the deck reads like the AP units it covers. */
const SLIDES: Slide[] = [
  {
    id: 'pes',
    open: 'Open PES',
    unit: 'Unit 1',
    title: 'Photoelectron spectroscopy',
    text: 'Knock electrons out of an atom and read its shells from the peaks. Position is how tightly the electrons are held; height is how many there are.',
    Scene: PesScene,
    cycle: 5200,
  },
  {
    id: 'build',
    open: 'Open Build',
    unit: 'Unit 2',
    title: 'From Lewis structure to 3D shape',
    text: 'Draw a molecule and watch lone pairs push it into its VSEPR shape, with bond dipoles adding up to a net dipole.',
    Scene: BuildScene,
    cycle: 5200,
  },
  {
    id: 'forces',
    open: 'Open Forces',
    unit: 'Unit 3',
    title: 'Intermolecular forces',
    text: 'Compare two substances and see which attractions hold their molecules together, and why one boils higher than the other.',
    Scene: ForcesScene,
    cycle: 4800,
  },
  {
    id: 'kinetics',
    open: 'Open Kinetics',
    unit: 'Unit 5',
    title: 'Collisions and reaction rate',
    text: 'Particles only react when they collide with enough energy. Change temperature and concentration and watch the rate follow.',
    Scene: KineticsScene,
    cycle: 6000,
  },
  {
    id: 'reactions',
    open: 'Open Energy',
    unit: 'Units 6 and 9',
    title: 'Break bonds, then make bonds',
    text: 'Balance a reaction, pay the energy to break every reactant bond, then get it back as product bonds form. What is left over is ΔH.',
    Scene: EnergyScene,
    cycle: 5400,
  },
  {
    id: 'acids',
    open: 'Open Acids',
    unit: 'Units 7 and 8',
    title: 'Acids, buffers and titration',
    text: 'Pull an H⁺ off an acid, follow a buffer back to equilibrium, and titrate to the steep jump at equivalence.',
    Scene: AcidsScene,
    cycle: 5600,
  },
  {
    id: 'cells',
    open: 'Open Cells',
    unit: 'Unit 9',
    title: 'Galvanic cells',
    text: 'Pick two half-cells, predict the anode, then watch electrons run through the wire and ions cross the salt bridge.',
    Scene: CellsScene,
    cycle: 6000,
  },
  {
    id: 'challenges',
    open: 'Open Lessons & FRQs',
    unit: 'All units',
    title: 'Guided lessons and free response',
    text: 'Work through each unit in order, write AP-style answers and compare them with a model answer. Progress stays in this browser.',
    Scene: LessonsScene,
    cycle: 4800,
  },
];

function useMedia(q: string) {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [q]);
  return on;
}

export function ExperimentsPage() {
  const deck = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const noHover = useMedia('(hover: none)');
  const still = useMedia('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    const root = deck.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(Number((e.target as HTMLElement).dataset.i));
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll('.slide').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  const go = useCallback(
    (i: number) => {
      const root = deck.current;
      const n = Math.max(0, Math.min(SLIDES.length - 1, i));
      const el = root?.querySelectorAll<HTMLElement>('.slide')[n];
      if (!root || !el) return;
      root.scrollTo({ left: el.offsetLeft - (root.clientWidth - el.clientWidth) / 2, behavior: still ? 'auto' : 'smooth' });
    },
    [still],
  );

  // A vertical wheel turn moves one slide, until the deck runs out; then the page scrolls on.
  useEffect(() => {
    const root = deck.current;
    if (!root) return;
    let lockUntil = 0;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const dir = Math.sign(e.deltaY);
      const atEnd = dir > 0 ? root.scrollLeft + root.clientWidth >= root.scrollWidth - 4 : root.scrollLeft <= 4;
      if (atEnd) return;
      e.preventDefault();
      const now = performance.now();
      if (now < lockUntil) return;
      acc += e.deltaY;
      if (Math.abs(acc) < 30) return;
      acc = 0;
      lockUntil = now + 550;
      const slides = [...root.querySelectorAll<HTMLElement>('.slide')];
      const mid = root.scrollLeft + root.clientWidth / 2;
      const here = slides.reduce((best, s, i) => (Math.abs(s.offsetLeft + s.clientWidth / 2 - mid) < Math.abs(slides[best].offsetLeft + slides[best].clientWidth / 2 - mid) ? i : best), 0);
      go(here + dir);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [go]);

  return (
    <section className="experiments" aria-labelledby="exp-h">
      <div className="exp-head">
        <h2 id="exp-h">Choose an experiment</h2>
        <p className="hint-hover">Scroll or use the arrow keys to move through the lab. Hover over a slide to run its experiment.</p>
        <p className="hint-touch">Swipe through the lab. The slide in the middle runs its experiment.</p>
      </div>
      <div
        className="deck"
        ref={deck}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="Experiments"
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'ArrowRight') (e.preventDefault(), go(current + 1));
          if (e.key === 'ArrowLeft') (e.preventDefault(), go(current - 1));
        }}
      >
        {SLIDES.map((s, i) => (
          <SlideCard key={s.id} slide={s} i={i} current={i === current} autoplay={noHover && !still} still={still} onFocusSlide={() => i !== current && go(i)} />
        ))}
      </div>
      <div className="deck-controls">
        <button onClick={() => go(current - 1)} disabled={current === 0} aria-label="Previous experiment">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" /></svg>
        </button>
        <p aria-live="polite">
          <b>{current + 1}</b> of {SLIDES.length}
          <span className="sr-only">: {SLIDES[current].title}</span>
        </p>
        <button onClick={() => go(current + 1)} disabled={current === SLIDES.length - 1} aria-label="Next experiment">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7.5 4 6 6-6 6" /></svg>
        </button>
      </div>
    </section>
  );
}

function SlideCard({ slide, i, current, autoplay, still, onFocusSlide }: { slide: Slide; i: number; current: boolean; autoplay: boolean; still: boolean; onFocusSlide: () => void }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [round, setRound] = useState(0);
  const playing = !still && (hover || focus || (autoplay && current));

  // Replay the scene from the start each cycle while it is playing.
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setRound((r) => r + 1), slide.cycle);
    return () => window.clearInterval(t);
  }, [playing, slide.cycle]);

  const { Scene } = slide;
  return (
    <article
      className={`slide${current ? ' current' : ''}${playing ? ' playing' : ''}`}
      data-i={i}
      aria-roledescription="slide"
      aria-label={`${i + 1} of ${SLIDES.length}: ${slide.title}`}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => (setFocus(true), onFocusSlide())}
      onBlur={() => setFocus(false)}
    >
      <div className="slide-text">
        <p className="slide-unit">{slide.unit}</p>
        <h3>{slide.title}</h3>
        <p className="slide-body">{slide.text}</p>
        <a className="primary slide-open" href={`#${slide.id}`}>
          {slide.open}
        </a>
      </div>
      <div className="slide-stage">
        <Scene key={playing ? `run-${round}` : 'still'} run={playing} />
        {!still && <p className="play-hint" aria-hidden="true">Hover to run</p>}
      </div>
    </article>
  );
}
