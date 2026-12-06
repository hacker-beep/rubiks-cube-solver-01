// Rubik's cube in cubie form: 8 corners (position + twist) and 12 edges
// (position + flip). The six face turns are the BASIC tables below, taken
// from cubejs 1.3.2 (MIT, see README) — the values are the physics of the
// cube and are kept exact; the code around them is written fresh here.
//
// A facelet string is Kociemba order: faces U, R, F, D, L, B, nine facelets
// each, read row by row as the face looks from outside. The solved cube is
// 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB'.
//
// A move is a number 0..17: face index * 3 + power, power 0 = quarter turn
// clockwise, 1 = half turn, 2 = counter-clockwise quarter turn (half-turn
// metric: every move counts 1). Centres never move.

export const FACES = 'URFDLB';

// Corner slots in the order the cubie model numbers them.
const SLOT_URF = 0, SLOT_UFL = 1, SLOT_ULB = 2, SLOT_UBR = 3;
const SLOT_DFR = 4, SLOT_DLF = 5, SLOT_DBL = 6, SLOT_DRB = 7;
// Edge slots.
const SLOT_UR = 0, SLOT_UF = 1, SLOT_UL = 2, SLOT_UB = 3;
const SLOT_DR = 4, SLOT_DF = 5, SLOT_DL = 6, SLOT_DB = 7;
const SLOT_FR = 8, SLOT_FL = 9, SLOT_BL = 10, SLOT_BR = 11;

// Where each cubie's facelets sit in the 54-letter string: facelet index
// = 9 * face + (number - 1).
const at = (face, n) => 9 * FACES.indexOf(face) + n - 1;

// For each corner slot, the three facelet positions holding that corner,
// in the order of the corner's colour letters.
const CORNER_SPOTS = [
  [at('U', 9), at('R', 1), at('F', 3)], // URF
  [at('U', 7), at('F', 1), at('L', 3)], // UFL
  [at('U', 1), at('L', 1), at('B', 3)], // ULB
  [at('U', 3), at('B', 1), at('R', 3)], // UBR
  [at('D', 3), at('F', 9), at('R', 7)], // DFR
  [at('D', 1), at('L', 9), at('F', 7)], // DLF
  [at('D', 7), at('B', 9), at('L', 7)], // DBL
  [at('D', 9), at('R', 9), at('B', 7)], // DRB
];
const EDGE_SPOTS = [
  [at('U', 6), at('R', 2)], // UR
  [at('U', 8), at('F', 2)], // UF
  [at('U', 4), at('L', 2)], // UL
  [at('U', 2), at('B', 2)], // UB
  [at('D', 6), at('R', 8)], // DR
  [at('D', 2), at('F', 8)], // DF
  [at('D', 4), at('L', 8)], // DL
  [at('D', 8), at('B', 8)], // DB
  [at('F', 6), at('R', 4)], // FR
  [at('F', 4), at('L', 6)], // FL
  [at('B', 6), at('L', 4)], // BL
  [at('B', 4), at('R', 6)], // BR
];
const CORNER_LETTERS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_LETTERS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

/**
 * The six face turns as cubie permutations and orientation changes, in
 * U R F D L B order. For each turn: cp/ep say which cubie moves into each
 * slot, co/eo say how its twist/flip changes. (cubejs's Cube.moves.)
 */
export const BASIC = Object.freeze([
  { cp: [SLOT_UBR, SLOT_URF, SLOT_UFL, SLOT_ULB, SLOT_DFR, SLOT_DLF, SLOT_DBL, SLOT_DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [SLOT_UB, SLOT_UR, SLOT_UF, SLOT_UL, SLOT_DR, SLOT_DF, SLOT_DL, SLOT_DB, SLOT_FR, SLOT_FL, SLOT_BL, SLOT_BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [SLOT_DFR, SLOT_UFL, SLOT_ULB, SLOT_URF, SLOT_DRB, SLOT_DLF, SLOT_DBL, SLOT_UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [SLOT_FR, SLOT_UF, SLOT_UL, SLOT_UB, SLOT_BR, SLOT_DF, SLOT_DL, SLOT_DB, SLOT_DR, SLOT_FL, SLOT_BL, SLOT_UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [SLOT_UFL, SLOT_DLF, SLOT_ULB, SLOT_UBR, SLOT_URF, SLOT_DFR, SLOT_DBL, SLOT_DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [SLOT_UR, SLOT_FL, SLOT_UL, SLOT_UB, SLOT_DR, SLOT_FR, SLOT_DL, SLOT_DB, SLOT_UF, SLOT_DF, SLOT_BL, SLOT_BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [SLOT_URF, SLOT_UFL, SLOT_ULB, SLOT_UBR, SLOT_DLF, SLOT_DBL, SLOT_DRB, SLOT_DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [SLOT_UR, SLOT_UF, SLOT_UL, SLOT_UB, SLOT_DF, SLOT_DL, SLOT_DB, SLOT_DR, SLOT_FR, SLOT_FL, SLOT_BL, SLOT_BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [SLOT_URF, SLOT_ULB, SLOT_DBL, SLOT_UBR, SLOT_DFR, SLOT_UFL, SLOT_DLF, SLOT_DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [SLOT_UR, SLOT_UF, SLOT_BL, SLOT_UB, SLOT_DR, SLOT_DF, SLOT_FL, SLOT_DB, SLOT_FR, SLOT_UL, SLOT_DL, SLOT_BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [SLOT_URF, SLOT_UFL, SLOT_UBR, SLOT_DRB, SLOT_DFR, SLOT_DLF, SLOT_ULB, SLOT_DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [SLOT_UR, SLOT_UF, SLOT_UL, SLOT_BR, SLOT_DR, SLOT_DF, SLOT_DL, SLOT_BL, SLOT_FR, SLOT_FL, SLOT_UB, SLOT_DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
]);

/** A cube: cp/co hold the 8 corners, ep/eo the 12 edges. */
export class Cube {
  constructor(seed) {
    this.cp = seed ? seed.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = seed ? seed.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = seed ? seed.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = seed ? seed.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new Cube(this);
  }

  /** Compose this cube with `turn` on the corners only (this := this * turn). */
  foldCorners(turn) {
    const nextCp = new Array(8);
    const nextCo = new Array(8);
    for (let slot = 0; slot < 8; slot++) {
      const src = turn.cp[slot];
      nextCp[slot] = this.cp[src];
      nextCo[slot] = (this.co[src] + turn.co[slot]) % 3;
    }
    this.cp = nextCp;
    this.co = nextCo;
    return this;
  }

  /** Compose this cube with `turn` on the edges only. */
  foldEdges(turn) {
    const nextEp = new Array(12);
    const nextEo = new Array(12);
    for (let slot = 0; slot < 12; slot++) {
      const src = turn.ep[slot];
      nextEp[slot] = this.ep[src];
      nextEo[slot] = (this.eo[src] + turn.eo[slot]) % 2;
    }
    this.ep = nextEp;
    this.eo = nextEo;
    return this;
  }

  /** Apply move number `m`: face = m / 3, power = m % 3 (0 quarter, 1 half, 2 counter-quarter). */
  turn(m) {
    const faceTurn = BASIC[(m / 3) | 0];
    for (let rep = 0; rep <= m % 3; rep++) this.foldCorners(faceTurn).foldEdges(faceTurn);
    return this;
  }

  /** Apply a list of move numbers in order. */
  apply(moves) {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  /** The 54-letter facelet string of this cube. */
  toFacelets() {
    const out = new Array(54);
    for (let face = 0; face < 6; face++) out[9 * face + 4] = FACES[face];
    for (let slot = 0; slot < 8; slot++) {
      for (let n = 0; n < 3; n++) {
        out[CORNER_SPOTS[slot][(n + this.co[slot]) % 3]] = CORNER_LETTERS[this.cp[slot]][n];
      }
    }
    for (let slot = 0; slot < 12; slot++) {
      for (let n = 0; n < 2; n++) {
        out[EDGE_SPOTS[slot][(n + this.eo[slot]) % 2]] = EDGE_LETTERS[this.ep[slot]][n];
      }
    }
    return out.join('');
  }

  /** The cube a facelet string names, or null when no reachable cube matches it. */
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let face = 0; face < 6; face++) if (s[9 * face + 4] !== FACES[face]) return null;
    const c = new Cube();
    const seenCorners = new Set();
    for (let slot = 0; slot < 8; slot++) {
      // The twist is read off the U/D facelet of the corner.
      let twist = 0;
      while (twist < 3 && s[CORNER_SPOTS[slot][twist]] !== 'U' && s[CORNER_SPOTS[slot][twist]] !== 'D') twist++;
      if (twist === 3) return null;
      const second = s[CORNER_SPOTS[slot][(twist + 1) % 3]];
      const third = s[CORNER_SPOTS[slot][(twist + 2) % 3]];
      const piece = CORNER_LETTERS.findIndex(
        (letters) => letters[0] === s[CORNER_SPOTS[slot][twist]] && letters[1] === second && letters[2] === third,
      );
      if (piece < 0 || seenCorners.has(piece)) return null;
      seenCorners.add(piece);
      c.cp[slot] = piece;
      c.co[slot] = twist;
    }
    const seenEdges = new Set();
    for (let slot = 0; slot < 12; slot++) {
      const a = s[EDGE_SPOTS[slot][0]];
      const b = s[EDGE_SPOTS[slot][1]];
      let piece = EDGE_LETTERS.findIndex((letters) => letters[0] === a && letters[1] === b);
      let flip = 0;
      if (piece < 0) {
        piece = EDGE_LETTERS.findIndex((letters) => letters[0] === b && letters[1] === a);
        flip = 1;
      }
      if (piece < 0 || seenEdges.has(piece)) return null;
      seenEdges.add(piece);
      c.ep[slot] = piece;
      c.eo[slot] = flip;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

/** The name of move number m: U, U2, U', R, ... */
export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** A whitespace-separated move string as move numbers, or null on a bad token. */
export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}
