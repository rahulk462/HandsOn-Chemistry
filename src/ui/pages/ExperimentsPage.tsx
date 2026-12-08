import { useCallback, useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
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

/** Replays a scene from the start every cycle while it is playing. */
function useRound(playing: boolean, cycle: number) {
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setRound((r) => r + 1), cycle);
    return () => window.clearInterval(t);
  }, [playing, cycle]);
  return round;
}

/** Swap views inside a view transition where the browser has one, so the slide grows into place. */
function morph(update: () => void, still: boolean) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (still || !doc.startViewTransition) return update();
  doc.startViewTransition(() => flushSync(update));
}

const N = SLIDES.length;

export function ExperimentsPage() {
  const room = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const noHover = useMedia('(hover: none)');
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const current = Math.min(N - 1, Math.max(0, Math.round(pos)));
  // Where the stack is heading: repeated presses during a move keep counting from here.
  const target = useRef(0);

  // The room scrolls one screen per slide; scroll position becomes a slide position.
  useEffect(() => {
    const el = room.current;
    if (!el) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setPos(el.scrollTop / Math.max(1, el.clientHeight)));
    };
    const settle = () => (target.current = Math.round(el.scrollTop / Math.max(1, el.clientHeight)));
    el.addEventListener('scroll', on, { passive: true });
    el.addEventListener('scrollend', settle);
    el.focus({ preventScroll: true });
    return () => (el.removeEventListener('scroll', on), el.removeEventListener('scrollend', settle), cancelAnimationFrame(raf));
  }, []);

  /** The slide to count from: where the pile sits when it is still, or where it is heading mid-move. */
  const base = () => {
    const el = room.current;
    if (!el) return target.current;
    const at = el.scrollTop / Math.max(1, el.clientHeight);
    return Math.abs(at - Math.round(at)) < 0.02 ? Math.round(at) : target.current;
  };

  const go = useCallback(
    (i: number) => {
      const el = room.current;
      if (!el) return;
      const n = Math.max(0, Math.min(N - 1, i));
      target.current = n;
      el.scrollTo({ top: n * el.clientHeight, behavior: still ? 'auto' : 'smooth' });
    },
    [still],
  );

  // One wheel gesture moves exactly one slide, however far a mouse notch or trackpad fling would scroll.
  useEffect(() => {
    const el = room.current;
    if (!el) return;
    let lockUntil = 0;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      if (open !== null || e.ctrlKey) return;
      e.preventDefault();
      const now = performance.now();
      if (now < lockUntil) return;
      acc += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(acc) < 24) return;
      const dir = Math.sign(acc);
      acc = 0;
      lockUntil = now + 750;
      go(base() + dir);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [go, open]);

  const expand = (i: number) => {
    const el = room.current;
    if (el) el.scrollTo({ top: i * el.clientHeight, behavior: 'auto' }); // settle the pile first
    target.current = i;
    morph(() => setOpen(i), still);
  };
  const close = () => {
    const at = target.current;
    // Put the pile back exactly where it was: some browsers reset the scroll of a locked scroller.
    const restore = () => {
      const el = room.current;
      if (!el) return;
      el.scrollTo({ top: at * el.clientHeight, behavior: 'auto' });
      setPos(at);
      el.focus({ preventScroll: true });
    };
    morph(() => setOpen(null), still);
    restore();
    requestAnimationFrame(restore);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open !== null) {
        if (e.key === 'Escape') (e.preventDefault(), close());
        return;
      }
      if ((e.target as HTMLElement).closest('a, button')) return;
      if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) (e.preventDefault(), go(base() + 1));
      else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) (e.preventDefault(), go(base() - 1));
      else if (e.key === 'Home') (e.preventDefault(), go(0));
      else if (e.key === 'End') (e.preventDefault(), go(N - 1));
      else if (e.key === 'Enter') (e.preventDefault(), expand(current));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className={`room${open !== null ? ' locked' : ''}`} ref={room} tabIndex={-1} aria-label="Molecule Lab experiments">
      <div className="track" style={{ height: `${N * 100}dvh` }}>
        <div className="pile" role="region" aria-roledescription="slide stack" aria-label="Experiments">
          <div className="spot" aria-hidden="true" />
          <header className="room-title">
            <h1>Molecule Lab</h1>
            <p>AP Chemistry, one experiment per slide</p>
          </header>
          {SLIDES.map((s, i) => (
            <PileSlide
              key={s.id}
              slide={s}
              i={i}
              rel={i - pos}
              top={i === current && open === null}
              hidden={open === i}
              autoplay={noHover && !still}
              still={still}
              onOpen={() => expand(i)}
            />
          ))}
          <nav className="pile-foot" aria-label="Slides">
            <button onClick={() => go(base() - 1)} disabled={current === 0} aria-label="Previous slide">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 12.5 6-6 6 6" /></svg>
            </button>
            <p aria-live="polite">
              <b>{current + 1}</b> of {N}
              <span className="sr-only">: {SLIDES[current].title}</span>
            </p>
            <button onClick={() => go(base() + 1)} disabled={current === N - 1} aria-label="Next slide">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 7.5 6 6 6-6" /></svg>
            </button>
          </nav>
          <p className="pile-hint">{noHover ? 'Swipe up for the next slide. Tap a slide to open it full screen.' : 'Scroll for the next slide. Hover to run it, click to open it full screen.'}</p>
        </div>
        {SLIDES.map((s, i) => (
          <div key={s.id} className="snap" style={{ top: `${i * 100}dvh` }} aria-hidden="true" />
        ))}
      </div>
      {open !== null && <FullSlide slide={SLIDES[open]} still={still} onClose={close} />}
    </div>
  );
}

/** A slide in the pile. rel is its distance from the top: below 0 it is lifting off, above 0 it waits underneath. */
function PileSlide({ slide, i, rel, top, hidden, autoplay, still, onOpen }: { slide: Slide; i: number; rel: number; top: boolean; hidden: boolean; autoplay: boolean; still: boolean; onOpen: () => void }) {
  const [hover, setHover] = useState(false);
  const playing = top && !still && (hover || autoplay);
  const round = useRound(playing, slide.cycle);
  const tilt = [-1.6, 1.2, -0.7, 1.8, -1.2, 0.9, -1.9, 1.4][i % 8];
  let style: CSSProperties;
  if (rel < 0) {
    const t = Math.min(1, -rel);
    style = { transform: `translateY(${-t * 118}vh) rotate(${-t * 7}deg)`, '--lit': 1 } as CSSProperties;
  } else {
    const d = Math.min(rel, 4);
    style = {
      transform: `translateY(${d * 16}px) scale(${1 - d * 0.04}) rotate(${tilt * Math.min(d, 1)}deg)`,
      opacity: rel > 3.5 ? 0 : 1,
      '--lit': 1 - Math.min(d, 3) * 0.2,
    } as CSSProperties;
  }
  style.zIndex = 100 - i;
  if (top) (style as Record<string, unknown>).viewTransitionName = 'open-slide';
  const { Scene } = slide;
  return (
    <article
      className={`pslide${top ? ' is-top' : ''}${playing ? ' playing' : ''}`}
      style={{ ...style, visibility: hidden ? 'hidden' : undefined }}
      aria-roledescription="slide"
      aria-label={`${i + 1} of ${N}: ${slide.title}`}
      aria-hidden={!top}
      inert={!top}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={() => setHover(false)}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('a')) onOpen();
      }}
    >
      <div className="slide-text">
        <p className="slide-unit">{slide.unit}</p>
        <h2>{slide.title}</h2>
        <p className="slide-body">{slide.text}</p>
        <div className="slide-actions">
          <button className="primary" onClick={(e) => (e.stopPropagation(), onOpen())}>
            View full screen
          </button>
          <a className="slide-go" href={`#${slide.id}`}>
            {slide.open}
          </a>
        </div>
      </div>
      <div className="slide-stage">
        <Scene key={playing ? `run-${round}` : 'still'} run={playing} />
        {!still && <p className="play-hint" aria-hidden="true">Hover to run</p>}
      </div>
    </article>
  );
}

/** The slide blown up to fill the screen, running its experiment on a loop. */
function FullSlide({ slide, still, onClose }: { slide: Slide; still: boolean; onClose: () => void }) {
  const round = useRound(!still, slide.cycle);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => closeBtn.current?.focus(), []);
  const { Scene } = slide;
  return (
    <div className="full" role="dialog" aria-modal="true" aria-label={slide.title} style={{ viewTransitionName: 'open-slide' } as CSSProperties}>
      <div className="full-stage">
        <Scene key={still ? 'still' : `run-${round}`} run={!still} />
      </div>
      <div className="full-text">
        <p className="slide-unit">{slide.unit}</p>
        <h2>{slide.title}</h2>
        <p className="slide-body">{slide.text}</p>
        <a className="primary slide-open" href={`#${slide.id}`}>
          {slide.open}
        </a>
      </div>
      <button className="full-close" ref={closeBtn} onClick={onClose}>
        Back to slides
      </button>
    </div>
  );
}
