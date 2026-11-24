/**
 * Gerador pseudoaleatório determinístico com estado local (Mulberry32).
 * Evita THREE.MathUtils.seededRandom (estado global no módulo) e Math.random.
 */
export function hashSemente(semente) {
  if (typeof semente === 'number' && Number.isFinite(semente)) {
    return (semente >>> 0) || 1;
  }
  const texto = String(semente ?? 'whiteroom/padrao');
  let h = 2166136261 >>> 0; // FNV-1a 32-bit
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

export function criarPrng(semente) {
  let estado = hashSemente(semente);
  return function proximo() {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
