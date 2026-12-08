import { useEffect, useMemo, useState } from 'react';
import { analyze, formula, type Analysis } from '../engine/analyze';
import { LESSON_UNIT2, PRESET_GROUPS, PRESETS, preset } from '../engine/presets';
import type { MoleculeInput } from '../engine/types';
import { LewisEditor } from './LewisEditor';
import { AnalysisPanel, Toolbar, ViewToggles } from './Panels';
import { FeedbackCard, PredictCard, type Feedback } from './Predict';
import { shareLink } from './share';
import { useStore } from './store';
import { Viewer3D } from './Viewer3D';

/** Structural key: analysis only depends on elements, bonds and charge, not on 2D positions. */
function structureKey(m: MoleculeInput) {
  return JSON.stringify([m.charge, m.atoms.map((a) => a.element + a.id), m.bonds.map((b) => `${b.a}${b.b}${b.order}`)]);
}

function safeAnalyze(m: MoleculeInput): Analysis | null {
  try {
    return analyze(m);
  } catch {
    return null;
  }
}

export function App() {
  const s = useStore();
  const key = structureKey(s.molecule);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const analysis = useMemo(() => safeAnalyze(s.molecule), [key]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => setFeedback(null), [key]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) useStore.getState().redo();
        else useStore.getState().undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('projector', s.projector);
  }, [s.projector]);

  const name = useMemo(() => {
    if (s.presetKey) return preset(s.presetKey).display;
    const f = formula(s.molecule);
    const match = PRESETS.find((p) => formula(p.build()) === f);
    return match ? match.display : f || 'your molecule';
  }, [s.presetKey, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const fullName = s.presetKey ? preset(s.presetKey).name : PRESETS.find((p) => p.display === name)?.name ?? (s.molecule.atoms.length ? 'Your molecule' : 'Empty canvas');

  const hidden = s.hideAnswers && !s.revealed && !!analysis?.embedding;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <h1>Molecule Lab</h1>
          <p>AP Chemistry: build a molecule, then see why its structure decides its shape and polarity.</p>
        </div>
        <div className="top-controls">
          <label className="pick">
            <span className="sr-only">Load a molecule</span>
            <select value={s.presetKey ?? ''} onChange={(e) => e.target.value && s.load(e.target.value)}>
              <option value="">Load a molecule…</option>
              {PRESET_GROUPS.map((g) => (
                <optgroup key={g} label={g}>
                  {PRESETS.filter((p) => p.group === g).map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.display}  {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button onClick={() => (s.lesson ? s.endLesson() : s.startLesson(LESSON_UNIT2))} className={s.lesson ? 'on' : ''}>
            {s.lesson ? 'End lesson' : 'Unit 2 lesson'}
          </button>
          <label className="chk switch">
            <input type="checkbox" checked={s.predictFirst} onChange={(e) => s.setPredictFirst(e.target.checked)} />
            Predict first
          </label>
          <button
            className={s.projector ? 'on' : ''}
            onClick={() => {
              const on = !s.projector;
              s.setProjector(on);
              if (!s.predictFirst) s.setHideAnswers(on);
            }}
            title="Large text for a projector, with answers hidden until you reveal them"
          >
            Teacher mode
          </button>
          <button onClick={() => setShareOpen(!shareOpen)} aria-expanded={shareOpen}>
            Share
          </button>
        </div>
        {shareOpen && <SharePanel onClose={() => setShareOpen(false)} />}
      </header>

      {s.lesson && (
        <div className="lesson-bar">
          <span>
            Unit 2 lesson · molecule {s.lesson.index + 1} of {s.lesson.keys.length}: <b>{name}</b>
          </span>
          <button onClick={() => s.lessonStep(-1)} disabled={s.lesson.index === 0}>Previous</button>
          <button onClick={() => s.lessonStep(1)} disabled={s.lesson.index === s.lesson.keys.length - 1}>Next molecule</button>
        </div>
      )}

      <Toolbar />

      <main className="workspace">
        <section className="pane">
          <div className="pane-head">
            <h2>
              {fullName} <span className="formula">{name !== fullName ? name : ''}</span>
            </h2>
            <span className="pane-sub">Lewis structure</span>
          </div>
          {analysis ? <LewisEditor analysis={analysis} /> : <div className="lewis"><p className="empty-hint">This drawing uses an element the app does not model. Undo or clear to continue.</p></div>}
        </section>
        <section className="pane dark">
          <div className="pane-head">
            <h2>
              {hidden ? '3D shape' : analysis?.overallShape ? <span className="shape-name">{analysis.overallShape}</span> : '3D shape'}
              {!hidden && analysis?.centers.length === 1 && <span className="eg"> · {analysis.centers[0].electronGeometry} electron geometry</span>}
            </h2>
          </div>
          <ViewToggles />
          {analysis && <Viewer3D analysis={analysis} hidden={hidden} overlay={hidden ? <PredictCard analysis={analysis} name={name} onDone={setFeedback} /> : null} />}
        </section>
      </main>

      {feedback && <FeedbackCard feedback={feedback} onClose={() => setFeedback(null)} />}
      {analysis && <AnalysisPanel analysis={analysis} hidden={hidden} name={name} />}

      <footer className="foot">
        <p>
          Bond dipoles use the AP convention: the arrow points toward the more electronegative atom, with a cross at the positive end. Bonds with ΔEN of 0.35 or less (like C–H) count as nonpolar. Angles come from a repulsion model in which lone pairs push harder than bonding pairs, so they are estimates near the measured values.
        </p>
        <p>
          <a href="https://github.com/rahulk462/HandsOn-Chemistry">Source on GitHub</a>
        </p>
      </footer>
    </div>
  );
}

function SharePanel({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const [predict, setPredict] = useState(s.predictFirst);
  const [hide, setHide] = useState(s.hideAnswers && !s.predictFirst);
  const [copied, setCopied] = useState(false);
  const link = shareLink(s.molecule, s.presetKey, { predict, hide });
  return (
    <div className="share" role="dialog" aria-label="Share this molecule">
      <p>
        <b>Send this molecule to your class.</b> Students open the link and see exactly this structure.
      </p>
      <label className="chk">
        <input type="checkbox" checked={predict} onChange={(e) => setPredict(e.target.checked)} /> Students must predict first
      </label>
      <label className="chk">
        <input type="checkbox" checked={hide} disabled={predict} onChange={(e) => setHide(e.target.checked)} /> Hide answers until revealed
      </label>
      <div className="share-row">
        <input id="share-link" readOnly value={link} onFocus={(e) => e.target.select()} />
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setCopied(true);
            } catch {
              (document.getElementById('share-link') as HTMLInputElement | null)?.select();
            }
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <button className="link" onClick={onClose}>Close</button>
    </div>
  );
}
