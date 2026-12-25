import { imul32 } from "../../shared/luau";
// core/math/rng.ts — детерминированные PRNG для ядра (Luau-совместимо: unsigned-арифметика, без BigInt).
//
// PCG32 (XSH-RR 64/32, эталон pcg-random.org 0.9.x, pcg32-demo.c):
//   state  — 64-бит как пара u32 (hi, lo); inc = 0x14057b7ef767814f; mult = 0x5851f42d4c957f2d;
//   step(): state = state * mult + inc (mod 2^64);
//   next(): step(); xorshifted = (u32)(((state >> 18) ^ state) >> 27); rot = (u32)(state >> 59);
//           output = rotr32(xorshifted, rot);
//   init: state = 0; step(); state += seed; step().
// Умножение 64×64 через 4×u16-разложение в double (точность < 2^53).

export type Rng = () => number;
export interface RngState {
  hi: number;
  lo: number;
  incHi: number;
  incLo: number;
}

export const PCG32_DEFAULT_INC_LO = 0xf767814f;
export const PCG32_DEFAULT_INC_HI = 0x14057b7e;
export const PCG32_MULT_LO = 0x4c957f2d;
export const PCG32_MULT_HI = 0x5851f42d;

const TWO_POW_32 = 4294967296;
const INV_TWO_POW_32 = 1 / 4294967296;

/** Умножение 64-бит (hi,lo) на 64-бит (mHi,mLo) mod 2^64 через 4×u16. */
function mul64(lo: number, hi: number, mLo: number, mHi: number): [number, number] {
  const a0 = lo & 0xffff;
  const a1 = (lo >>> 16) & 0xffff;
  const a2 = hi & 0xffff;
  const a3 = (hi >>> 16) & 0xffff;
  const b0 = mLo & 0xffff;
  const b1 = (mLo >>> 16) & 0xffff;
  const b2 = mHi & 0xffff;
  const b3 = (mHi >>> 16) & 0xffff;
  // pK — суммы 16-битных произведений (double, до ~4·2^32 < 2^53); переносы — только >>> (double-совместимо, без &/|).
  const p0 = a0 * b0;
  const p1 = a0 * b1 + a1 * b0;
  const p2 = a0 * b2 + a1 * b1 + a2 * b0;
  const p3 = a0 * b3 + a1 * b2 + a2 * b1 + a3 * b0;
  const c0 = (p0 >>> 0) & 0xffff; // p0 < 2^32 — & безопасен только на u32-значении
  const s1 = p1 + (p0 >>> 16);
  const c1 = (s1 >>> 0) & 0xffff;
  const s2 = p2 + (s1 >>> 16);
  const c2 = (s2 >>> 0) & 0xffff;
  const s3 = p3 + (s2 >>> 16);
  const c3 = (s3 >>> 0) & 0xffff;
  // Сборка без `|` (знаковый int32): c*65536 + c_lo < 2^32, double точен.
  return [c1 * 65536 + c0, c3 * 65536 + c2];
}

/** state = state * mult + inc (mod 2^64). */
function step64(lo: number, hi: number, incLo: number, incHi: number): [number, number] {
  const p = mul64(lo, hi, PCG32_MULT_LO, PCG32_MULT_HI);
  // ВАЖНО: `>>> 0` = ToUint32 корректен для double (<2^53); `% 2^32` на double ломается при >2^32.
  const sLo = (p[0] >>> 0) + (incLo >>> 0);
  const carry = sLo >= TWO_POW_32 ? 1 : 0;
  const lo2 = sLo >>> 0;
  const hi2 = ((p[1] >>> 0) + (incHi >>> 0) + carry) >>> 0;
  return [lo2, hi2];
}

/** PCG32 с явным состоянием (нужен для реплеев: snapshot/restore). */
export class Pcg32State {
  hi = 0;
  lo = 0;
  incHi: number;
  incLo: number;

  constructor(seed: number, incHi: number = PCG32_DEFAULT_INC_HI, incLo: number = PCG32_DEFAULT_INC_LO) {
    this.incHi = incHi >>> 0;
    this.incLo = incLo >>> 0;
    const s1 = step64(0, 0, this.incLo, this.incHi);
    const seedLo = seed >>> 0;
    const seedHi = seed >= TWO_POW_32 ? math.floor(seed / TWO_POW_32) >>> 0 : 0;
    const sLo = (s1[0] >>> 0) + seedLo;
    const carry = sLo >= TWO_POW_32 ? 1 : 0;
    const midLo = sLo >>> 0;
    const midHi = ((s1[1] >>> 0) + seedHi + carry) >>> 0;
    const s2 = step64(midLo, midHi, this.incLo, this.incHi);
    this.lo = s2[0];
    this.hi = s2[1];
  }

  /** Следующий u32 (0..2^32-1): PCG XSH-RR (64-бит state через BigInt-эквивалент на u32-парах). */
  nextU32(): number {
    const s = step64(this.lo, this.hi, this.incLo, this.incHi);
    this.lo = s[0];
    this.hi = s[1];
    // state = hi·2^32 + lo; xorshifted = (u32)(((state>>18) ^ state) >> 27); rot = state>>59.
    // Прямое вычисление xorshifted = (u32)(state >> 27) ^ (u32)(state >> 45):
    //   state >> 27: низ 32 бит = (hi * 32) + (lo >>> 27) mod 2^32
    //   state >> 45: низ 32 бит = hi >>> 13  (lo >> 45 = 0)
    const hi = this.hi;
    const lo = this.lo;
    const s27 = (hi * 32 + (lo >>> 27)) >>> 0;
    const s45 = (hi >>> 13) >>> 0;
    const xs = (s27 ^ s45) >>> 0;
    // rot = state >> 59 = (hi >>> 27) & 31.
    const rot = (hi >>> 27) & 31;
    return ((xs >>> rot) | (xs << ((32 - rot) & 31))) >>> 0;
  }

  /** Следующий float в [0, 1). */
  nextFloat(): number {
    return this.nextU32() * INV_TWO_POW_32;
  }

  snapshot(): RngState {
    return { hi: this.hi, lo: this.lo, incHi: this.incHi, incLo: this.incLo };
  }

  restore(s: RngState): void {
    this.hi = s.hi >>> 0;
    this.lo = s.lo >>> 0;
    this.incHi = s.incHi >>> 0;
    this.incLo = s.incLo >>> 0;
  }
}

export class Pcg32Rng {
  readonly state: Pcg32State;
  constructor(seed: number) {
    this.state = new Pcg32State(seed);
  }
  nextU32(): number {
    return this.state.nextU32();
  }
  nextFloat(): number {
    return this.state.nextFloat();
  }
  float(): Rng {
    return () => this.state.nextFloat();
  }
}

export function pcg32(seed: number): () => number {
  const s = new Pcg32State(seed);
  return () => s.nextU32();
}

export function pcg32Float(seed: number): Rng {
  const s = new Pcg32State(seed);
  return () => s.nextFloat();
}

/** Mulberry32 (bryc): детерминированный float [0,1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = imul32(a ^ (a >>> 15), a | 1);
    t = (t + imul32(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) * INV_TWO_POW_32;
  };
}
