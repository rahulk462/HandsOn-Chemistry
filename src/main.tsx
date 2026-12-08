import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { readStartState } from './ui/share';
import { useStore } from './ui/store';
import { LESSON_UNIT2 } from './engine/presets';
import './ui/styles.css';
import { startAnalytics } from './analytics';

// Links like ?p=SF4&predict=1 or ?m=<encoded molecule> open a specific structure.
const start = readStartState();
const s = useStore.getState();
if (start.lesson) s.startLesson(LESSON_UNIT2);
else if (start.molecule) s.setMolecule(start.molecule);
else if (start.presetKey) s.load(start.presetKey);
if (start.predict) s.setPredictFirst(true);
else if (start.hide) s.setHideAnswers(true);
useStore.setState({ past: [], future: [] });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

startAnalytics();
