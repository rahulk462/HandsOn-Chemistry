// Visitor counting with GoatCounter (https://www.goatcounter.com).
//
// Privacy: GoatCounter sets no cookies and stores no IP addresses or other
// personal data, only aggregate counts (page, referrer, browser, screen size,
// country). No consent banner is needed and nothing identifies a student.
//
// Stats are private: the dashboard at https://<code>.goatcounter.com needs a
// login, and only accounts the owner invites (Settings > Users) can see it.
//
// Counting only runs on the live GitHub Pages site, never in local dev,
// tests or the single-file artifact copy. Each lab is a #hash route, so a
// hash change is counted as its own page view (e.g. "/kinetics").

export const GOATCOUNTER_CODE: string =
  (import.meta.env?.VITE_GOATCOUNTER_CODE as string | undefined) || 'handson-chemistry';

type GoatCounter = { count?: (o: { path: string; title?: string; event?: boolean }) => void };
declare global {
  interface Window { goatcounter?: GoatCounter }
}

/** Page name for a hash route: "" or "#experiments" is the home slideshow. */
export function pathForHash(hash: string): string {
  const name = hash.replace(/^#\/?/, '').split(/[?&]/)[0].toLowerCase();
  if (!name || name === 'experiments') return '/';
  return '/' + name.replace(/[^a-z0-9_-]/g, '');
}

export function shouldCount(hostname: string): boolean {
  return hostname.endsWith('.github.io');
}

export function startAnalytics(): void {
  if (typeof window === 'undefined' || !shouldCount(window.location.hostname)) return;

  let last = '';
  const count = () => {
    const path = pathForHash(window.location.hash);
    if (path === last) return;
    last = path;
    window.goatcounter?.count?.({ path, title: document.title });
  };

  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
  // We count ourselves so the hash route becomes the page path.
  s.dataset.goatcounterSettings = JSON.stringify({ no_onload: true });
  s.addEventListener('load', count);
  document.head.appendChild(s);
  window.addEventListener('hashchange', () => {
    if (window.goatcounter?.count) count();
  });
}
