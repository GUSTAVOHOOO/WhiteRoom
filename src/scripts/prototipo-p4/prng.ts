/**
 * PRNG determinístico local (FNV-1a 32-bit + Mulberry32).
 * Sem estado global e sem Math.random(), garantindo buffers idênticos entre execuções.
 */
export type Prng = () => number;

function hashSemente(semente: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < semente.length; i++) {
		h ^= semente.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0) || 0x9e3779b9;
}

export function criarPrng(semente: string): Prng {
	let estado = hashSemente(semente);
	return () => {
		estado = (estado + 0x6d2b79f5) >>> 0;
		let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
		t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function faixa(rng: Prng, min: number, max: number): number {
	return min + (max - min) * rng();
}

export function inteiro(rng: Prng, min: number, maxInclusivo: number): number {
	return Math.floor(min + rng() * (maxInclusivo - min + 1));
}
