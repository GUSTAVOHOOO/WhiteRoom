import * as THREE from 'three';

/**
 * Três degraus neutros de cinza arquitetônico (sem cor, L ≥ 0,52) para leitura escultórica
 * nítida de volumes e facetas sob a luz do Quarto.
 */
export const CINZA_BLOCO = {
	escuro: '#7E7E7A',
	medio: '#A2A29D',
	claro: '#C9C8C2',
	destaque: '#D8D7D1',
} as const;

export function criarPrng(sementeTexto: string): () => number {
	let h = 2166136261 >>> 0;
	for (let i = 0; i < sementeTexto.length; i++) {
		h ^= sementeTexto.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	let estado = h || 1;
	return () => {
		estado = (estado + 0x6d2b79f5) | 0;
		let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function prepararGeometria(
	geom: THREE.BufferGeometry,
	corHex: string,
	flat = false,
): THREE.BufferGeometry {
	const g = geom.index ? geom.toNonIndexed() : geom.clone();
	if (g.getAttribute('uv')) g.deleteAttribute('uv');
	if (flat || !g.getAttribute('normal')) {
		g.computeVertexNormals();
	}
	const pos = g.getAttribute('position');
	const cor = new THREE.Color(corHex);
	const cores = new Float32Array(pos.count * 3);
	for (let i = 0; i < pos.count; i++) {
		cores[i * 3] = cor.r;
		cores[i * 3 + 1] = cor.g;
		cores[i * 3 + 2] = cor.b;
	}
	g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
	return g;
}

export function fundirPartes(partes: THREE.BufferGeometry[]): THREE.BufferGeometry {
	if (partes.length === 0) {
		throw new Error('Falha ao fundir geometrias do bloco cinza.');
	}
	const naoIdx = partes.map((g) => (g.index ? g.toNonIndexed() : g));
	const nomes = Object.keys(naoIdx[0].attributes);
	let totalVerts = 0;
	for (const g of naoIdx) {
		const pos = g.getAttribute('position');
		if (!pos) throw new Error('Falha ao fundir geometrias do bloco cinza.');
		totalVerts += pos.count;
	}
	const merged = new THREE.BufferGeometry();
	for (const nome of nomes) {
		const ref = naoIdx[0].getAttribute(nome);
		const tam = ref.itemSize;
		const dst = new Float32Array(totalVerts * tam);
		let off = 0;
		for (const g of naoIdx) {
			const attr = g.getAttribute(nome);
			if (!attr || attr.itemSize !== tam) {
				throw new Error('Falha ao fundir geometrias do bloco cinza.');
			}
			dst.set(attr.array as Float32Array, off);
			off += attr.count * tam;
		}
		merged.setAttribute(nome, new THREE.BufferAttribute(dst, tam, ref.normalized));
	}
	for (let i = 0; i < partes.length; i++) {
		if (naoIdx[i] !== partes[i]) naoIdx[i].dispose();
		partes[i].dispose();
	}
	return merged;
}

export function contarTriangulos(geom: THREE.BufferGeometry): number {
	const idx = geom.getIndex();
	if (idx) return Math.round(idx.count / 3);
	const pos = geom.getAttribute('position');
	return pos ? Math.round(pos.count / 3) : 0;
}

/**
 * Caixa fabricada com 1 chanfro fino (0,5–0,8% H) nas bordas frontais/laterais,
 * usando perfil retangular chanfrado extrudado com 1 segmento de chanfro (liso, sem serrilha).
 */
export function criarCaixaChanfrada(
	w: number,
	h: number,
	d: number,
	chanfro: number,
	corHex: string,
): THREE.BufferGeometry {
	const c = Math.max(0.001, Math.min(chanfro, w * 0.2, h * 0.2, d * 0.2));
	const hw = w * 0.5 - c;
	const hh = h * 0.5 - c;
	const shape = new THREE.Shape();
	shape.moveTo(-hw, -hh);
	shape.lineTo(hw, -hh);
	shape.lineTo(hw, hh);
	shape.lineTo(-hw, hh);
	shape.closePath();

	const ext = new THREE.ExtrudeGeometry(shape, {
		depth: Math.max(0.001, d - 2 * c),
		bevelEnabled: true,
		bevelThickness: c,
		bevelSize: c,
		bevelSegments: 1,
		curveSegments: 1,
	});
	ext.translate(0, 0, -(d - 2 * c) * 0.5);
	const out = prepararGeometria(ext, corHex, true);
	ext.dispose();
	return out;
}

/**
 * Caixa prismática com base inferior 100% plana em -h/2 e chanfro fino no topo e laterais
 * (assenta sem fresta escura sobre patamares ou bases).
 */
export function criarCaixaBasePlana(
	w: number,
	h: number,
	d: number,
	chanfro: number,
	corHex: string,
): THREE.BufferGeometry {
	const c = Math.max(0.001, Math.min(chanfro, w * 0.18, h * 0.22, d * 0.18));
	const hw = w * 0.5;
	const hd = d * 0.5;
	const y0 = -h * 0.5;
	const y1 = h * 0.5 - c;
	const y2 = h * 0.5;

	// Constrói prisma inferior + tronco chanfrado superior (zero faces degeneradas)
	const pts: number[] = [];
	const pushQuad = (
		a: [number, number, number],
		b: [number, number, number],
		c3: [number, number, number],
		d3: [number, number, number],
	) => {
		pts.push(...a, ...b, ...c3, ...a, ...c3, ...d3);
	};

	const b0: [number, number, number] = [-hw, y0, -hd];
	const b1: [number, number, number] = [hw, y0, -hd];
	const b2: [number, number, number] = [hw, y0, hd];
	const b3: [number, number, number] = [-hw, y0, hd];

	const m0: [number, number, number] = [-hw, y1, -hd];
	const m1: [number, number, number] = [hw, y1, -hd];
	const m2: [number, number, number] = [hw, y1, hd];
	const m3: [number, number, number] = [-hw, y1, hd];

	const t0: [number, number, number] = [-hw + c, y2, -hd + c];
	const t1: [number, number, number] = [hw - c, y2, -hd + c];
	const t2: [number, number, number] = [hw - c, y2, hd - c];
	const t3: [number, number, number] = [-hw + c, y2, hd - c];

	// Fundo (normal -Y)
	pushQuad(b0, b1, b2, b3);
	// Topo (normal +Y)
	pushQuad(t0, t3, t2, t1);
	// 4 paredes verticais (base → ombro)
	pushQuad(b3, b2, m2, m3); // +Z
	pushQuad(b1, b0, m0, m1); // -Z
	pushQuad(b2, b1, m1, m2); // +X
	pushQuad(b0, b3, m3, m0); // -X
	// 4 chanfros superiores (ombro → topo)
	pushQuad(m3, m2, t2, t3); // +Z
	pushQuad(m1, m0, t0, t1); // -Z
	pushQuad(m2, m1, t1, t2); // +X
	pushQuad(m0, m3, t3, t0); // -X

	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
	const out = prepararGeometria(g, corHex, true);
	g.dispose();
	return out;
}

export function caixaTransformada(
	w: number,
	h: number,
	d: number,
	corHex: string,
	opts?: {
		x?: number;
		y?: number;
		z?: number;
		rotX?: number;
		rotY?: number;
		rotZ?: number;
		chanfro?: number;
	},
): THREE.BufferGeometry {
	const g = opts?.chanfro
		? criarCaixaChanfrada(w, h, d, opts.chanfro, corHex)
		: (() => {
				const raw = new THREE.BoxGeometry(w, h, d);
				const out = prepararGeometria(raw, corHex, true);
				raw.dispose();
				return out;
			})();
	if (opts?.rotX) g.rotateX(opts.rotX);
	if (opts?.rotY) g.rotateY(opts.rotY);
	if (opts?.rotZ) g.rotateZ(opts.rotZ);
	if (opts?.x || opts?.y || opts?.z) {
		g.translate(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
	}
	return g;
}

/**
 * Massa orgânica facetada com corte intencional (sem parecer esfera crua):
 * achata a base, desloca vértices por semente fixa e preserva facetas nítidas.
 */
export function criarMassaFacetada(opts: {
	raioX: number;
	raioY: number;
	raioZ: number;
	detalhe?: number;
	semente: string;
	corHex: string;
	achatarBase?: number;
	x?: number;
	y?: number;
	z?: number;
	rotY?: number;
}): THREE.BufferGeometry {
	const raw = new THREE.IcosahedronGeometry(1, opts.detalhe ?? 0);
	const rand = criarPrng(opts.semente);
	const pos = raw.getAttribute('position');
	const mapa = new Map<string, [number, number, number]>();

	for (let i = 0; i < pos.count; i++) {
		const vx = pos.getX(i);
		const vy = pos.getY(i);
		const vz = pos.getZ(i);
		const chave = `${Math.round(vx * 1000)},${Math.round(vy * 1000)},${Math.round(vz * 1000)}`;
		let p = mapa.get(chave);
		if (!p) {
			const f = 0.86 + rand() * 0.28;
			let ny = vy * f;
			if (opts.achatarBase !== undefined && ny < opts.achatarBase) {
				ny = opts.achatarBase;
			}
			p = [vx * f * opts.raioX, ny * opts.raioY, vz * f * opts.raioZ];
			mapa.set(chave, p);
		}
		pos.setXYZ(i, p[0], p[1], p[2]);
	}

	if (opts.rotY) raw.rotateY(opts.rotY);
	raw.translate(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
	const out = prepararGeometria(raw, opts.corHex, true);
	raw.dispose();
	return out;
}

export function criarMaterialFallbackCinza(): THREE.MeshLambertMaterial {
	return new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
}
