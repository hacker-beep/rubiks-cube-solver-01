# Rubik's Cube Solver

Entry for make.fun bounty `rubiks-cube-solver-01-run-20261206`: one program
(`main.ts`, Node 22, stdlib only) that reads ten scrambled 3×3×3 cubes from
`/input/<id>/cube.txt` and writes a solving move string for each to
`/output/<id>/solution.txt`.

## Approach

Herbert Kociemba's two-phase algorithm, with the search run in three
orientations of the cube — the U/D axis on U, F, and R — and the shortest
verified solution kept.

- `cube.mjs` — the cubie model: 8 corners (position + twist), 12 edges
  (position + flip), the six face turns, facelet-string parsing and move
  names.
- `twophase.mjs` — the two-phase search: coordinates, move tables and
  pruning tables, phase 1 by iterative deepening into the subgroup
  ⟨U, D, R2, F2, L2, B2⟩, then phase 2 inside the moves left. It searches
  past its first solution for shorter ones until a node budget is spent.
- `main.ts` — the driver. Per cube, two passes:
  1. **Secure** one solution of at most 22 moves (`first: true`), so every
     cube is always answered.
  2. **Improve** in each of the three orientations (`first: false`,
     8,000,000 nodes each). A candidate solution is mapped back to the
     original cube, replayed on it, and kept only if it solves it and is
     shorter than the current best.

Rotating the cube is exact 3D geometry on the facelet string (the rotated
cube's centres are relabelled home), so a solution found in any orientation
is a genuine solution of the original cube.

## Operating point

3 orientations × 8,000,000 nodes per cube, solutions capped at 22 moves.
The budget is counted in search nodes, never the clock, so two executions
produce byte-identical output.

## Development score (practice set, kit checker)

**682,016** — mean 682.02 points per cube, 10/10 solved. The house baseline
(two-phase 1.0.0, first solution ≤ 22 moves) scores 585,405 on the same set,
so this entry beats it by **+96,611**.

| cube | moves | points |
|------|-------|--------|
| i001 | 19 | 767.31 |
| i002 | 20 | 592.00 |
| i003 | 19 | 698.61 |
| i004 | 20 | 592.00 |
| i005 | 19 | 767.31 |
| i006 | 19 | 634.35 |
| i007 | 21 | 664.40 |
| i008 | 19 | 698.61 |
| i009 | 20 | 650.00 |
| i010 | 18 | 755.56 |

Wall time on this machine: ~14 s for the whole set (table init ~1.4 s
included), well under the 60 s limit. Determinism verified: two runs into
separate output directories are byte-identical.

## Attribution

- The two-phase algorithm is Herbert Kociemba's, as implemented by cubejs
  1.3.2 (MIT) — the cubie model and the coordinates, move tables, pruning
  tables and search here are derived from cubejs's `src/cube.coffee` and
  `src/solve.coffee`, via the kit's baseline program (see `LICENSE`).
  Copyright (c) 2013–2017 Petri Lehtinen, (c) 2018 Ludovic Fernandez.
- The three-orientation search and the secure-then-improve driver follow the
  benchmark in the entry's development notes: solving in rotated
  orientations finds shorter solutions than a single orientation at the same
  node budget.
- The house baseline this entry beats is make.fun's own two-phase 1.0.0
  (MIT, Copyright (c) 2026 make.fun).
