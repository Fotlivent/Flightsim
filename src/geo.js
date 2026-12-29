// Projecció cònica conforme de Lambert centrada a 41°N 2°E: l'error d'escala dins
// del domini és < 0,1 %. Món: x = est, y = amunt, z = sud (metres).
export const R = 6371000;
const D = Math.PI / 180, P1 = 39.4 * D, P2 = 42.2 * D, LON0 = 2 * D;
const tn = p => Math.tan(Math.PI / 4 + p / 2);
export const CONE = Math.log(Math.cos(P1) / Math.cos(P2)) / Math.log(tn(P2) / tn(P1));
const F = Math.cos(P1) * tn(P1) ** CONE / CONE;
const RHO0 = R * F / tn(41 * D) ** CONE;

export function toWorld(lon, lat) {
  const rho = R * F / tn(lat * D) ** CONE, th = CONE * (lon * D - LON0);
  return [rho * Math.sin(th), rho * Math.cos(th) - RHO0];
}
export function toLonLat(x, z) {
  const y = RHO0 + z, rho = Math.hypot(x, y), th = Math.atan2(x, y);
  return [(th / CONE + LON0) / D, (2 * Math.atan((R * F / rho) ** (1 / CONE)) - Math.PI / 2) / D];
}
// Diferència nord geogràfic − nord de quadrícula (graus) a una longitud.
export const convergence = lon => CONE * (lon - 2);
export const tileLon = (x, z) => x / 2 ** z * 360 - 180;
export const tileLat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / D;
export const lonTile = (lon, z) => (lon + 180) / 360 * 2 ** z;
export const latTile = (lat, z) => (1 - Math.asinh(Math.tan(lat * D)) / Math.PI) / 2 * 2 ** z;
