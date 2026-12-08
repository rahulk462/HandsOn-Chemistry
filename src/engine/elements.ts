import data from '../data/elements.json';

export type ElementData = {
  symbol: string;
  name: string;
  Z: number;
  group: number;
  period: number;
  valence: number | null;
  en: number | null;
  covalentRadius: number;
  color: string;
  inScope: boolean;
  outOfScopeReason: string | null;
};

export const ELEMENTS: ElementData[] = data.elements as ElementData[];
const BY_SYMBOL = new Map(ELEMENTS.map((e) => [e.symbol, e]));

export function element(symbol: string): ElementData {
  const e = BY_SYMBOL.get(symbol);
  if (!e) throw new Error(`Unknown element ${symbol}`);
  return e;
}

export function isKnownElement(symbol: string): boolean {
  return BY_SYMBOL.has(symbol);
}

export function valence(symbol: string): number {
  const v = element(symbol).valence;
  if (v == null) throw new Error(`${symbol} is outside the app's scope`);
  return v;
}

/** Pauling electronegativity; noble gases without a value are treated as very high. */
export function en(symbol: string): number {
  return element(symbol).en ?? 4.0;
}

export type OctetRule = {
  /** Electrons around the atom (2 x bond orders + nonbonding) that count as "satisfied". */
  target: number;
  /** Hard ceiling on electrons around the atom. */
  max: number;
  /** Whether falling short of the target is an octet violation. */
  mustFill: boolean;
  /** Period 3+ nonmetals may hold more than 8 electrons. */
  canExpand: boolean;
};

export function octetRule(symbol: string): OctetRule {
  const e = element(symbol);
  if (e.period === 1) return { target: 2, max: 2, mustFill: true, canExpand: false };
  // Groups 1, 2, 13: incomplete octets are allowed (BeCl2, BF3, AlCl3).
  if (e.group <= 2 || e.group === 13) {
    return { target: 2 * (e.valence ?? 0), max: 8, mustFill: false, canExpand: false };
  }
  if (e.period === 2) return { target: 8, max: 8, mustFill: true, canExpand: false };
  return { target: 8, max: 12, mustFill: true, canExpand: true };
}

/** Largest total bond order an atom can carry, used to prune the Lewis search. */
export function maxBondOrderSum(symbol: string): number {
  const e = element(symbol);
  if (e.period === 1) return 1;
  if (symbol === 'F') return 1;
  if (e.group === 1) return 1;
  if (e.group === 2) return 2;
  if (e.period === 2) return symbol === 'O' ? 3 : 4;
  return 6;
}
