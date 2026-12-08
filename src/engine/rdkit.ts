// Cross-check a Lewis structure against RDKit (a standard cheminformatics library),
// as a second opinion on connectivity, charge and unpaired electrons.
import type { ElectronAssignment, Graph } from './lewis';
import { toSmiles } from './smiles';

export type RDKitLike = {
  get_mol: (s: string, opts?: string) => { get_json: () => string; get_smiles: () => string; delete: () => void } | null;
  version: () => string;
};

export type CrossCheck = {
  smiles: string;
  canonical: string | null;
  agrees: boolean;
  messages: string[];
};

export function crossCheck(R: RDKitLike, g: Graph, a: ElectronAssignment): CrossCheck {
  const smiles = toSmiles(g, a);
  const messages: string[] = [];
  let mol = R.get_mol(smiles);
  let sanitized = true;
  if (!mol) {
    sanitized = false;
    mol = R.get_mol(smiles, JSON.stringify({ sanitize: false }));
  }
  if (!mol) return { smiles, canonical: null, agrees: false, messages: ['RDKit could not read this structure.'] };
  try {
    const json = JSON.parse(mol.get_json());
    const atoms: { z?: number; chg?: number; nRad?: number }[] = json.molecules[0].atoms;
    const charge = atoms.reduce((s, x) => s + (x.chg ?? 0), 0);
    const radicals = atoms.reduce((s, x) => s + (x.nRad ?? 0), 0);
    const ourCharge = a.formalCharge.reduce((s, f) => s + f, 0);
    const ourRad = a.unpaired.reduce((s, u) => s + u, 0);
    let agrees = true;
    if (charge !== ourCharge || ourCharge !== g.charge) {
      agrees = false;
      messages.push(`Charge disagrees: RDKit ${charge}, this app ${ourCharge}.`);
    }
    if (sanitized && radicals !== ourRad) {
      agrees = false;
      messages.push(`Unpaired electrons disagree: RDKit ${radicals}, this app ${ourRad}.`);
    }
    if (!sanitized) messages.push("RDKit's valence rules do not allow this expanded octet, so it checked connectivity and charge only.");
    return { smiles, canonical: mol.get_smiles(), agrees, messages };
  } finally {
    mol.delete();
  }
}
