import { useMemo, useState } from 'react';
import type { Analysis } from '../engine/analyze';
import { record } from './progress';
import { useStore } from './store';

const FAMILY: Record<number, string[]> = {
  2: ['linear', 'bent'],
  3: ['trigonal planar', 'bent', 'trigonal pyramidal'],
  4: ['tetrahedral', 'trigonal pyramidal', 'bent', 'trigonal planar'],
  5: ['trigonal bipyramidal', 'seesaw', 'T-shaped', 'linear'],
  6: ['octahedral', 'square pyramidal', 'square planar', 'tetrahedral'],
};

export type Feedback = { items: { ok: boolean; text: string }[] };

export function PredictCard({ analysis, name, onDone }: { analysis: Analysis; name: string; onDone: (f: Feedback) => void }) {
  const predict = useStore((s) => s.predictFirst);
  const reveal = useStore((s) => s.reveal);
  const center = analysis.centers.length === 1 ? analysis.centers[0] : null;
  const [shape, setShape] = useState<string | null>(null);
  const [polar, setPolar] = useState<string | null>(null);

  const options = useMemo(() => {
    if (!center) return [];
    const set = new Set([center.shape, center.electronGeometry, ...(FAMILY[center.domains] ?? [])]);
    return [...set].slice(0, 4).sort();
  }, [center]);

  if (!predict) {
    return (
      <div className="predict teacher">
        <p className="q">What shape is {name}? Is it polar?</p>
        <p>Answers are hidden so the class can commit to a prediction first.</p>
        <button className="primary" onClick={reveal}>Reveal answers</button>
      </div>
    );
  }

  const ready = (!center || shape) && polar && analysis.polarity;
  const submit = () => {
    const items: Feedback['items'] = [];
    if (center && shape) {
      if (shape === center.shape) items.push({ ok: true, text: `Shape: ${center.shape}. Correct.` });
      else if (shape === center.electronGeometry && center.nonbonding > 0)
        items.push({
          ok: false,
          text: `You chose the electron geometry (${center.electronGeometry}). Lone pairs take up space but are invisible in the shape name: with ${center.nonbonding} lone pair${center.nonbonding > 1 ? 's' : ''}, the atoms form a ${center.shape} shape.`,
        });
      else items.push({ ok: false, text: `It is ${center.shape}: ${center.bonding} bonding domain${center.bonding > 1 ? 's' : ''} and ${center.nonbonding} lone pair${center.nonbonding === 1 ? '' : 's'} around the central atom (${center.electronGeometry} electron geometry).` });
    }
    const pol = analysis.polarity!;
    const isPolar = pol.verdict !== 'nonpolar';
    const saidPolar = polar === 'polar';
    const polarBonds = pol.bondDipoles.some((b) => b.polar);
    if (saidPolar === isPolar) items.push({ ok: true, text: `Polarity: ${pol.verdict}. Correct.` });
    else if (saidPolar && polarBonds)
      items.push({ ok: false, text: `A polar bond does not make a polar molecule. Each bond here is polar, but the symmetric shape makes the bond dipoles cancel, so ${name} is nonpolar.` });
    else items.push({ ok: false, text: `It is ${pol.verdict}. ${pol.explanation}` });
    onDone({ items });
    record('build', name, items.every((i) => i.ok));
    reveal();
  };

  return (
    <div className="predict">
      <p className="kicker">Predict first</p>
      {center && (
        <fieldset>
          <legend>What is the molecular shape of {name}?</legend>
          <div className="choices">
            {options.map((o) => (
              <button key={o} className={shape === o ? 'on' : ''} onClick={() => setShape(o)} aria-pressed={shape === o}>
                {o}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>Is {name} polar?</legend>
        <div className="choices">
          {['polar', 'nonpolar'].map((o) => (
            <button key={o} className={polar === o ? 'on' : ''} onClick={() => setPolar(o)} aria-pressed={polar === o}>
              {o}
            </button>
          ))}
        </div>
      </fieldset>
      <button className="primary" disabled={!ready} onClick={submit}>
        Lock in and reveal
      </button>
      <p className="note">Tip: the Lewis structure on the left is a fair clue. Count electron domains around the central atom.</p>
    </div>
  );
}

export function FeedbackCard({ feedback, onClose }: { feedback: Feedback; onClose: () => void }) {
  return (
    <div className="feedback" role="status">
      {feedback.items.map((f, i) => (
        <p key={i} className={f.ok ? 'right' : 'wrong'}>
          <b>{f.ok ? '✓' : '✗'}</b> {f.text}
        </p>
      ))}
      <button className="link" onClick={onClose}>Dismiss</button>
    </div>
  );
}
