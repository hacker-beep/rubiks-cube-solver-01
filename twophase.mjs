// Herbert Kociemba's two-phase algorithm, as cubejs 1.3.2 implements it
// (src/solve.coffee: its coordinates, move tables, pruning tables and move
// restrictions; MIT, see README), ported to an ES module on typed arrays.
// One change of driver: solve() keeps searching after its first solution
// for shorter ones, as Kociemba's own Cube Explorer does, until a node
// budget is spent. Deterministic: it counts nodes, never the clock.
//
//   initTables()                           builds the tables once (about a second)
//   solve(cube, {maxLength, nodes, first}) {moves, nodes}: the shortest solution found
//                                          within maxLength moves and `nodes` search
//                                          nodes; with `first`, the first one

import { BASIC, Cube } from './cube.mjs';

// ---------------------------------------------------------------- small helpers

// Binomial coefficient n over k.
const choose = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const fact = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
// Move element a[l] to a[r], shifting the block between one step left.
const shiftLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
// Move element a[r] to a[l], shifting the block between one step right.
const shiftRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

// ---------------------------------------------------------------- coordinates

/**
 * A coordinate over a subset of the corners or edges: given the cubies
 * `start..end`, it packs (which of those cubies sit where, in which order)
 * into one index. `fromEnd` counts the subset from the far end instead.
 */
function makePermCoord(isCorners, start, end, fromEnd = false) {
  const span = end - start; // number of cubies in the subset, minus one
  const orderings = fact(span + 1);
  const lastSlot = isCorners ? 7 : 11;
  const field = isCorners ? 'cp' : 'ep';
  const scratch = new Array(span + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= span; i++) scratch[i] = i + start;
      let b = index % orderings;
      let a = (index / orderings) | 0;
      const perm = cube[field];
      for (let i = 0; i <= lastSlot; i++) perm[i] = -1;
      for (let j = 1; j <= span; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          shiftRight(scratch, 0, j);
          k--;
        }
      }
      let x = span;
      if (fromEnd) {
        for (let j = 0; j <= lastSlot; j++) {
          const c = choose(lastSlot - j, x + 1);
          if (a - c >= 0) {
            perm[j] = scratch[span - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = lastSlot; j >= 0; j--) {
          const c = choose(j, x + 1);
          if (a - c >= 0) {
            perm[j] = scratch[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[field];
      for (let i = 0; i <= span; i++) scratch[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = lastSlot; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += choose(lastSlot - j, x + 1);
            scratch[span - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= lastSlot; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += choose(j, x + 1);
            scratch[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = span; j >= 0; j--) {
        let k = 0;
        while (scratch[j] !== start + j) {
          shiftLeft(scratch, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * orderings + b;
    },
  };
}

const COORDS = {
  twist: {
    set(cube, twist) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const ori = twist % 3;
        twist = (twist / 3) | 0;
        cube.co[i] = ori;
        parity += ori;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube, flip) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const ori = flip % 2;
        flip = (flip / 2) | 0;
        cube.eo[i] = ori;
        parity += ori;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: makePermCoord(true, 0, 5),
  URtoUL: makePermCoord(false, 0, 2),
  UBtoDF: makePermCoord(false, 3, 5),
  URtoDF: makePermCoord(false, 0, 5),
  FRtoBR: makePermCoord(false, 8, 11, true),
};

// Corner permutation parity (0 even, 1 odd): the number of inversions mod 2.
const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ---------------------------------------------------------------- table sizes

const N_TWIST = 2187; // 3^7
const N_FLIP = 2048; // 2^11
const N_FRtoBR = 11880;
const N_SLICE1 = 495; // C(12,4)
const N_SLICE2 = 24; // 4!
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;
const N_PARITY = 2;

// How a move changes corner parity, by move number (0..17).
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

/** Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
const PHASE2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_PHASE2 = new Uint8Array(18);
for (const m of PHASE2_MOVES) IN_PHASE2[m] = 1;

/**
 * The moves allowed after a move of face `last` (no face twice running,
 * opposite faces only in the order U D, R L, F B). `last` 6 means "no move
 * yet". Phase 1 uses all 18 moves, phase 2 only PHASE2_MOVES.
 */
const FOLLOW1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
const FOLLOW2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(PHASE2_MOVES.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

const tables = {};

// Build a move table: for every value of coordinate `name`, the value after
// each of the 18 moves. `onCorners` picks corner vs edge multiplication.
function buildMoveTable(onCorners, name, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const fold = onCorners ? 'foldCorners' : 'foldEdges';
  for (let i = 0; i < size; i++) {
    COORDS[name].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[fold](BASIC[j]);
        table[i * 18 + j * 3 + k] = COORDS[name].get(cube);
      }
      cube[fold](BASIC[j]);
    }
  }
  return table;
}

// Build a pruning table by breadth-first search from the solved value 0:
// table[i] is a lower bound on the moves still needed from coordinate i.
function buildPruneTable(size, moves, step) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = step(i, m);
        if (table[j] === 255) {
          table[j] = depth + 1;
          done++;
        }
      }
    }
  }
  return table;
}

/** Builds every table once. */
export function initTables() {
  if (tables.ready) return;
  tables.twist = buildMoveTable(true, 'twist', N_TWIST);
  tables.flip = buildMoveTable(false, 'flip', N_FLIP);
  tables.FRtoBR = buildMoveTable(false, 'FRtoBR', N_FRtoBR);
  tables.URFtoDLF = buildMoveTable(true, 'URFtoDLF', N_URFtoDLF);
  tables.URtoDF = buildMoveTable(false, 'URtoDF', N_URtoDF);
  tables.URtoUL = buildMoveTable(false, 'URtoUL', N_URtoUL);
  tables.UBtoDF = buildMoveTable(false, 'UBtoDF', N_UBtoDF);
  // Merge table: combine the URtoUL and UBtoDF coordinates into URtoDF.
  tables.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORDS.URtoUL.set(a, x);
      COORDS.UBtoDF.set(b, y);
      let clash = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            clash = true;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      tables.merge[x * 336 + y] = clash ? -1 : COORDS.URtoDF.get(b);
    }
  }
  const allMoves = Array.from({ length: 18 }, (_, m) => m);
  tables.sliceTwist = buildPruneTable(N_SLICE1 * N_TWIST, allMoves, (i, m) => {
    const slice = i % N_SLICE1;
    const twist = (i / N_SLICE1) | 0;
    return tables.twist[twist * 18 + m] * N_SLICE1 + ((tables.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  tables.sliceFlip = buildPruneTable(N_SLICE1 * N_FLIP, allMoves, (i, m) => {
    const slice = i % N_SLICE1;
    const flip = (i / N_SLICE1) | 0;
    return tables.flip[flip * 18 + m] * N_SLICE1 + ((tables.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  tables.sliceURFtoDLFParity = buildPruneTable(N_SLICE2 * N_URFtoDLF * N_PARITY, PHASE2_MOVES, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (tables.URFtoDLF[c * 18 + m] * N_SLICE2 + tables.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  tables.sliceURtoDFParity = buildPruneTable(N_SLICE2 * N_URtoDF * N_PARITY, PHASE2_MOVES, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (tables.URtoDF[c * 18 + m] * N_SLICE2 + tables.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  tables.ready = true;
}

// ---------------------------------------------------------------- the search

/**
 * The shortest solution of `cube` the search finds: phase 1 by iterative
 * deepening to the subgroup <U, D, R2, F2, L2, B2>, then for each phase-1
 * solution phase 2 inside the moves left. With `first` it stops at its
 * first solution (as cubejs's solve does); otherwise it goes on for shorter
 * ones until `nodes` are spent. {moves, nodes}; moves null when none fits
 * maxLength.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  initTables();
  const flip0 = COORDS.flip.get(cube);
  const twist0 = COORDS.twist.get(cube);
  const frtobr0 = COORDS.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORDS.URFtoDLF.get(cube);
  const urtoul0 = COORDS.URtoUL.get(cube);
  const ubtodf0 = COORDS.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  // Lower bounds on the moves still needed, from the pruning tables.
  const dist1 = (flip, twist, slice) =>
    Math.max(tables.sliceFlip[N_SLICE1 * flip + slice], tables.sliceTwist[N_SLICE1 * twist + slice]);
  const dist2 = (urtodf, urftodlf, frtobr, parity) =>
    Math.max(
      tables.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
      tables.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity],
    );

  // Depth-first phase 2 from depth `depth` with `togo` moves left.
  function searchPhase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = FOLLOW2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        searchPhase2(
          depth + 1,
          togo - 1,
          tables.URtoDF[urtodf * 18 + m],
          tables.URFtoDLF[urftodlf * 18 + m],
          tables.FRtoBR[frtobr * 18 + m],
          PARITY_MOVE[parity][m],
          (m / 3) | 0,
        )
      ) {
        return true;
      }
      if (stop) return false;
    }
    return false;
  }

  // Run phase 2 after a phase-1 prefix of length d1, trying ever-longer
  // phase-2 tails while the total stays under the best length so far.
  function runPhase2(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = tables.URFtoDLF[urftodlf * 18 + m];
      frtobr = tables.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = tables.URtoUL[urtoul * 18 + m];
      ubtodf = tables.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = tables.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (searchPhase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  // Depth-first phase 1 from depth `depth` with `togo` moves left.
  function searchPhase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_PHASE2[path[depth - 1]])) runPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = FOLLOW1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      searchPhase1(
        depth + 1,
        togo - 1,
        tables.flip[flip * 18 + m],
        tables.twist[twist * 18 + m],
        (tables.FRtoBR[slice * 24 * 18 + m] / 24) | 0,
        (m / 3) | 0,
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) searchPhase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
