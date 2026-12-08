# AP Chem Molecule Lab

A browser app where AP Chemistry students build a molecule once and see why its
structure decides its shape and polarity. It runs entirely in the browser (no
backend, no accounts), so it works on school Chromebooks.

**Open it:** https://rahulk462.github.io/HandsOn-Chemistry/

## What it does (Phases 0 and 1 of the roadmap)

- **2D Lewis editor.** Click to place an atom, drag from an atom to bond it, click a
  bond to cycle single, double, triple. Lone pairs and formal charges
  (FC = V − N − B/2) fill in automatically.
- **Validation.** Counts valence electrons, flags missing octets, and allows
  expanded octets only for period 3 and below. Incomplete octets on B and Be are
  allowed with a note.
- **Best Lewis structure and resonance.** Searches every bond-order arrangement of
  the skeleton and ranks them by the AP rules: complete octets, fewest formal
  charges, negative charge on the most electronegative atom. Equivalent forms are
  listed as resonance structures, and the 3D view shows the averaged hybrid.
- **VSEPR in 3D.** Counts electron domains on every central atom, names the
  electron geometry and molecular shape, and relaxes the domain directions with a
  small repulsion solver in which lone pairs push harder than bonds. H₂O comes out
  at 104.5° and NH₃ at 106.8° without hard-coding. Click an atom to measure angles.
- **Polarity overlay.** Bond dipole arrows from ΔEN (AP crossed-arrow convention),
  a bold net dipole arrow, and a partial-charge colour map.
- **Teaching layer.** Predict-first questions with feedback on the common
  misconceptions ("a polar bond means a polar molecule", "lone pairs don't affect
  shape"), the Unit 2 lesson path (CH₄ → NH₃ → H₂O → CO₂ → SF₄ → XeF₄), a teacher
  projector mode that hides answers until revealed, and share links.

## For teachers

- Pick a molecule from **Load a molecule** or draw one.
- **Teacher mode** enlarges everything for a projector and hides the shape and
  polarity until you press **Reveal answers**.
- **Share** makes a link to the exact structure on screen. Tick *Students must
  predict first* to make students answer before they see the 3D model.
- Link formats: `?p=SF4` opens a preset, `?p=SF4&predict=1` adds predict-first,
  `?lesson=unit2` starts the Unit 2 lesson.

## Development

```sh
npm install
npm run dev        # local dev server
npm test           # engine unit tests and the golden set
npm run build      # production build in dist/
npm run build:single  # everything inlined into one HTML file (dist-single/)
```

The chemistry engine (`src/engine/`) has no React or browser dependencies, so it is
tested directly with Vitest. `tests/golden.json` holds the textbook answers (shape,
angles, polarity, formal charges, resonance count) for 40 molecules, including the
15 in the Phase 1 gate: H₂O, NH₃, CH₄, CO₂, BF₃, SO₂, SO₃, NO₃⁻, CO₃²⁻, PCl₅, SF₄,
ClF₃, XeF₂, SF₆, XeF₄. CI fails if any answer changes.

Reference data lives in `src/data/`: `elements.json` (Pauling electronegativity,
covalent radius, CPK colour, and which elements are in AP main-group scope) and
`bondEnthalpies.json` (average bond enthalpies for Phase 3).

## Deployment

`.github/workflows/deploy.yml` tests and builds every push and pull request, and
publishes `main` to GitHub Pages. One-time setup in the repository:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Modelling notes

- Bonds with ΔEN under 0.4 count as nonpolar covalent (the AP convention), so
  hydrocarbons come out nonpolar.
- For expanded-octet atoms the app prefers the structure with the fewest formal
  charges (for example O=S=O for SO₂). The octet-only structure with formal charges
  is also accepted on the AP exam.
- Angles are model estimates. The parent geometry and the direction of each
  distortion (below 109.5°, below 90° and so on) match the textbook; exact values
  differ slightly from measured ones.

## Roadmap status

Done: Phase 0 (setup, data, first tests) and Phase 1 (builder and VSEPR).
Next: RDKit.js cross-check, then Phase 2 (IMFs and boiling-point ranking),
Phase 3 (thermodynamics), Phase 4 (acids and bases).
