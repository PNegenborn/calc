import { CalcEvalError } from './errors';
import { D, type Dec, PI, isInteger } from './value';

/** Bernoulli numbers B2..B30 as [numerator, denominator], for the Stirling series. */
const BERNOULLI: [string, string][] = [
  ['1', '6'], ['-1', '30'], ['1', '42'], ['-1', '30'], ['5', '66'],
  ['-691', '2730'], ['7', '6'], ['-3617', '510'], ['43867', '798'], ['-174611', '330'],
  ['854513', '138'], ['-236364091', '2730'], ['8553103', '6'], ['-23749461029', '870'],
  ['8615841276005', '14322'],
];

/** Shift the argument up to at least this before using the Stirling series. */
const STIRLING_MIN = 50;

/** Largest integer whose factorial is computed as a plain product. */
const PRODUCT_MAX = 1000;

const HALF_LN_2PI = PI.times(2).ln().div(2);

/** ln Γ(x) for x > 0, via recurrence + Stirling series (≈ 40 correct digits). */
export function lnGamma(x: Dec): Dec {
  let z = x;
  let shift = new D(1);
  while (z.lt(STIRLING_MIN)) {
    shift = shift.times(z);
    z = z.plus(1);
  }
  // (z - 1/2) ln z - z + ln(2π)/2 + Σ B2k / (2k(2k-1) z^(2k-1))
  let sum = z.minus(0.5).times(z.ln()).minus(z).plus(HALF_LN_2PI);
  const z2 = z.times(z);
  let zPow = z;
  BERNOULLI.forEach(([num, den], i) => {
    const k2 = 2 * (i + 1);
    sum = sum.plus(new D(num).div(new D(den).times(k2 * (k2 - 1)).times(zPow)));
    zPow = zPow.times(z2);
  });
  return sum.minus(shift.ln());
}

/** Γ(x) for every real x except 0, -1, -2, ... */
export function gamma(x: Dec): Dec {
  if (isInteger(x)) {
    if (x.lte(0)) throw new CalcEvalError(`Γ(${x.toString()}) bestaat niet (pool)`);
    if (x.lte(PRODUCT_MAX + 1)) return factorialProduct(x.toNumber() - 1);
  }
  if (x.lt(0.5)) {
    // Reflection: Γ(x) Γ(1-x) = π / sin(πx)
    return PI.div(PI.times(x).sin().times(gamma(new D(1).minus(x))));
  }
  return lnGamma(x).exp();
}

/** x! for every real x except negative integers. */
export function factorial(x: Dec): Dec {
  if (isInteger(x)) {
    if (x.isNeg()) throw new CalcEvalError('Faculteit van een negatief geheel getal bestaat niet');
    if (x.lte(PRODUCT_MAX)) return factorialProduct(x.toNumber());
  }
  return gamma(x.plus(1));
}

function factorialProduct(n: number): Dec {
  let r = new D(1);
  for (let k = 2; k <= n; k++) r = r.times(k);
  return r;
}
