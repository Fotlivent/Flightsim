// Atmosfera estàndard amb desviació de temperatura (dISA), QNH i humitat.
export const G = 9.80665, INHG = 3386.39, KT = 0.514444, MPH = 0.44704, FT = 0.3048;
export function atmosphere(alt, { dT = 0, qnh = 101325, rh = 0.5 } = {}, out = {}) {
  const h = Math.max(-300, Math.min(14000, alt));
  const isa = Math.max(216.65, 288.15 - 0.0065 * h);
  let p = qnh * (Math.min(1.02, 1 - 2.25577e-5 * Math.min(h, 11000))) ** 5.25588;
  if (h > 11000) p *= Math.exp(-(h - 11000) / 6341.6);
  const T = isa + dT, tc = T - 273.15;
  const e = Math.min(1, Math.max(0, rh)) * 610.94 * Math.exp(17.625 * tc / (tc + 243.04)); // pressió de vapor
  out.p = p; out.T = T; out.vapor = e; out.rh = rh;
  out.rho = (p - 0.378 * e) / (287.05 * T);
  out.a = Math.sqrt(1.4 * 287.05 * T);
  out.dewpoint = (() => { const l = Math.log(Math.max(1, e) / 610.94); return 243.04 * l / (17.625 - l); })();
  return out;
}
export const pressureAltitude = p => (1 - (p / 101325) ** (1 / 5.25588)) / 2.25577e-5;
