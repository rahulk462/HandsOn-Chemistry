import { describe, expect, it } from 'vitest';
import { pathForHash, shouldCount } from '../src/analytics';

describe('visitor counting', () => {
  it('maps hash routes to page paths', () => {
    expect(pathForHash('')).toBe('/');
    expect(pathForHash('#experiments')).toBe('/');
    expect(pathForHash('#kinetics')).toBe('/kinetics');
    expect(pathForHash('#Build')).toBe('/build');
    expect(pathForHash('#about?x=1')).toBe('/about');
  });
  it('only counts on the live GitHub Pages site', () => {
    expect(shouldCount('rahulk462.github.io')).toBe(true);
    expect(shouldCount('localhost')).toBe(false);
    expect(shouldCount('127.0.0.1')).toBe(false);
    expect(shouldCount('claude.ai')).toBe(false);
  });
});
