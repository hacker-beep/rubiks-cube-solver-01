// Rubik's cube solver entry: Kociemba two-phase search, run in three
// orientations of the cube (U/D axis on U, F, R) and the shortest verified
// solution kept. Two passes per cube: first secure one solution of at most
// 22 moves, then spend a fixed node budget in each orientation looking for
// a shorter one. Every solution is replayed on the ORIGINAL cube and kept
// only if it solves it. Node budgets, never the clock, so two runs agree
// byte for byte. Node 22, stdlib only, no network.

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, FACES, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// --- operating point (benchmarked on the practice set) ---
const MAX_MOVES = 22; // never answer longer than this
const IMPROVE_NODES = 8000000; // per orientation, per cube
const ORIENTATIONS = ['I', 'X', 'Z']; // identity, +90 about x, +90 about z

// --- exact 3D rotations of the facelet string ---
// Face normals in U R F D L B order; pos() gives a facelet's 3D position.
const NORMALS = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
];
function faceletPos(face, row, col) {
  switch (face) {
    case 0:
      return [col - 1, 1, row - 1]; // U
    case 1:
      return [1, 1 - row, 1 - col]; // R
    case 2:
      return [col - 1, 1 - row, 1]; // F
    case 3:
      return [col - 1, -1, 1 - row]; // D
    case 4:
      return [-1, 1 - row, col - 1]; // L
    case 5:
      return [1 - col, 1 - row, -1]; // B
  }
}
const posKey = (p, n) => p.join(',') + '|' + n.join(',');
const SLOT_OF = new Map();
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      SLOT_OF.set(posKey(faceletPos(f, r, c), NORMALS[f]), f * 9 + r * 3 + c);
    }
  }
}

function rotationMatrix(kind) {
  if (kind === 'X') return ([x, y, z]) => [x, -z, y];
  if (kind === 'Z') return ([x, y, z]) => [-y, x, z];
  return ([x, y, z]) => [x, y, z];
}

// A rotation: perm maps rotated slots to original slots (S'[perm[i]] = S[i]),
// faceMap maps an original face to the face it lands on. invFace maps a
// rotated face back to the original face, so a move on the rotated cube
// maps back to a move on the original cube.
function buildRotation(kind) {
  const M = rotationMatrix(kind);
  const perm = new Array(54);
  const faceMap = new Array(6);
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        perm[SLOT_OF.get(posKey(M(faceletPos(f, r, c)), M(NORMALS[f])))] = f * 9 + r * 3 + c;
      }
    }
  }
  for (let f = 0; f < 6; f++) {
    const moved = M(NORMALS[f]);
    faceMap[f] = NORMALS.findIndex((n) => n[0] === moved[0] && n[1] === moved[1] && n[2] === moved[2]);
  }
  const invFace = new Array(6);
  for (let f = 0; f < 6; f++) invFace[faceMap[f]] = f;
  return { perm, faceMap, invFace };
}

function rotateFacelets(facelets, rotation) {
  const moved = new Array(54);
  for (let i = 0; i < 54; i++) moved[i] = facelets[rotation.perm[i]];
  // Relabel the letters so the rotated cube's centres sit at home: a centre
  // letter X now sits where faceMap[X] moved, so relabel X to that face.
  const relabel = {};
  for (let f = 0; f < 6; f++) relabel[FACES[f]] = FACES[rotation.faceMap[f]];
  return moved.map((ch) => relabel[ch]).join('');
}

// Map a solution found on the rotated cube back to the original cube.
function mapBack(moves, rotation) {
  return moves.map((m) => rotation.invFace[(m / 3) | 0] * 3 + (m % 3));
}

// The three rotations, built once and reused for every cube: rotating the
// cube is pure geometry, so there is no reason to rebuild the permutation
// and face maps ten times over.
const ROTATIONS = ORIENTATIONS.map((kind) => ({ kind, ...buildRotation(kind) }));

// --- per-cube solve ---
function solveCube(facelets) {
  const original = Cube.fromFacelets(facelets);
  if (original === null) throw new Error('cube.txt names no cube');

  // Pass 1: secure one solution, so the cube is always answered.
  const first = solve(original, { maxLength: MAX_MOVES, first: true });
  if (first.moves === null) throw new Error('no solution within 22 moves');
  let best = first.moves;

  // Pass 2: improve in each orientation, keeping only verified shorter ones.
  for (const rotation of ROTATIONS) {
    const rotated = Cube.fromFacelets(rotateFacelets(facelets, rotation));
    if (rotated === null) throw new Error(`rotation ${rotation.kind} is not a cube`);
    const found = solve(rotated, { maxLength: MAX_MOVES, nodes: IMPROVE_NODES, first: false });
    if (found.moves === null) continue;
    const candidate = mapBack(found.moves, rotation);
    if (candidate.length >= best.length) continue;
    // Verify on the original cube before trusting it.
    if (!original.clone().apply(candidate).isSolved()) continue;
    best = candidate;
  }
  return best;
}

// --- driver ---
initTables();
const ids = readdirSync(INPUT_DIR).sort();
for (const id of ids) {
  const facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(facelets);
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
