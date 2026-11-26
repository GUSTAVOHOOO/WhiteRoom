import * as THREE from 'three';

/**
 * Gerador pseudoaleatório determinístico local (Mulberry32).
 * Nunca usa Math.random nem THREE.MathUtils.seededRandom.
 */
export function criarPrngLocal(semente: string | number): () => number {
	let estado = 2166136261 >>> 0;
	if (typeof semente === 'number' && Number.isFinite(semente)) {
		estado = (semente >>> 0) || 1;
	} else {
		const texto = String(semente);
		for (let i = 0; i < texto.length; i++) {
			estado ^= texto.charCodeAt(i);
			estado = Math.imul(estado, 16777619) >>> 0;
		}
		if (estado === 0) estado = 1;
	}
	return () => {
		estado = (estado + 0x6d2b79f5) >>> 0;
		let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Direção normalizada do sol oficial (azimute 38° à direita do visitante em +Z, elevação 45°) */
export const DIRECAO_SOL = new THREE.Vector3(0.435, 0.707, 0.557).normalize();

/**
 * Converte uma geometria para não-indexada, computa normais planas por face
 * e aplica uma única cor constante nos 3 vértices de cada triângulo (zero gradiente).
 */
export function pintarConstante(geoInput: THREE.BufferGeometry, corHex: string): THREE.BufferGeometry {
	const geo = geoInput.index ? geoInput.toNonIndexed() : geoInput.clone();
	geo.deleteAttribute('uv');
	geo.computeVertexNormals();
	const pos = geo.attributes.position;
	const cores = new Float32Array(pos.count * 3);
	const c = new THREE.Color(corHex);
	for (let i = 0; i < pos.count; i++) {
		cores[i * 3] = c.r;
		cores[i * 3 + 1] = c.g;
		cores[i * 3 + 2] = c.b;
	}
	geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
	return geo;
}

/**
 * Pinta cada face triangular com um dos 3 degraus [claro, medio, escuro]
 * estritamente conforme a orientação da normal em relação ao sol e vertical (zero sorteio).
 */
export function pintarPorOrientacao(
	geoInput: THREE.BufferGeometry,
	degraus: readonly [string, string, string],
	direcaoLuz: THREE.Vector3 = DIRECAO_SOL,
): THREE.BufferGeometry {
	const geo = geoInput.index ? geoInput.toNonIndexed() : geoInput.clone();
	geo.deleteAttribute('uv');
	geo.computeVertexNormals();
	const pos = geo.attributes.position;
	const cores = new Float32Array(pos.count * 3);

	const cClaro = new THREE.Color(degraus[0]);
	const cMedio = new THREE.Color(degraus[1]);
	const cEscuro = new THREE.Color(degraus[2]);

	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const normal = new THREE.Vector3();

	const totalTri = Math.floor(pos.count / 3);
	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		v0.fromBufferAttribute(pos, i0);
		v1.fromBufferAttribute(pos, i0 + 1);
		v2.fromBufferAttribute(pos, i0 + 2);
		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		normal.crossVectors(e1, e2).normalize();

		const dotSol = normal.dot(direcaoLuz);
		const peso = dotSol * 0.72 + normal.y * 0.28;
		const cor = peso >= 0.44 ? cClaro : peso >= -0.08 ? cMedio : cEscuro;

		for (let k = 0; k < 3; k++) {
			const off = (i0 + k) * 3;
			cores[off] = cor.r;
			cores[off + 1] = cor.g;
			cores[off + 2] = cor.b;
		}
	}

	geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
	return geo;
}

/**
 * Mescla várias BufferGeometry não-indexadas (com position, normal e color) numa única geometria,
 * mantendo chamadas de desenho baixas sem criar arestas compartilhadas indesejadas.
 */
export function mesclarGeometrias(geometrias: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
	let totalVerts = 0;
	const prontas: THREE.BufferGeometry[] = [];
	for (const g of geometrias) {
		const nonIdx = g.index ? g.toNonIndexed() : g;
		if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
		if (!nonIdx.attributes.color) {
			const n = nonIdx.attributes.position.count;
			const br = new Float32Array(n * 3).fill(1);
			nonIdx.setAttribute('color', new THREE.BufferAttribute(br, 3));
		}
		prontas.push(nonIdx);
		totalVerts += nonIdx.attributes.position.count;
	}

	const pos = new Float32Array(totalVerts * 3);
	const nor = new Float32Array(totalVerts * 3);
	const col = new Float32Array(totalVerts * 3);

	let offset = 0;
	for (const g of prontas) {
		const p = g.attributes.position;
		const n = g.attributes.normal;
		const c = g.attributes.color;
		const count = p.count;
		for (let i = 0; i < count; i++) {
			const dst = (offset + i) * 3;
			pos[dst] = p.getX(i);
			pos[dst + 1] = p.getY(i);
			pos[dst + 2] = p.getZ(i);
			nor[dst] = n.getX(i);
			nor[dst + 1] = n.getY(i);
			nor[dst + 2] = n.getZ(i);
			col[dst] = c.getX(i);
			col[dst + 1] = c.getY(i);
			col[dst + 2] = c.getZ(i);
		}
		offset += count;
	}

	const out = new THREE.BufferGeometry();
	out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
	out.setAttribute('color', new THREE.BufferAttribute(col, 3));
	return out;
}

/**
 * Aplica translação/rotação/escala na geometria e retorna a própria geometria transformada.
 */
export function transformarGeometria(
	geo: THREE.BufferGeometry,
	opcoes: {
		pos?: [number, number, number];
		rot?: [number, number, number];
		escala?: [number, number, number];
	},
): THREE.BufferGeometry {
	const m = new THREE.Matrix4();
	const q = new THREE.Quaternion();
	if (opcoes.rot) {
		q.setFromEuler(new THREE.Euler(opcoes.rot[0], opcoes.rot[1], opcoes.rot[2], 'YXZ'));
	}
	const p = opcoes.pos ? new THREE.Vector3(...opcoes.pos) : new THREE.Vector3(0, 0, 0);
	const s = opcoes.escala ? new THREE.Vector3(...opcoes.escala) : new THREE.Vector3(1, 1, 1);
	m.compose(p, q, s);
	geo.applyMatrix4(m);
	geo.computeVertexNormals();
	return geo;
}

/**
 * Cria prisma retangular fechado e manifold com 1 chanfro fino (44 tris, 26 facetas).
 * Centrado em (0, 0, 0). Se chanfro <= 0 ou muito grande, reduz com segurança para evitar degenerados.
 */
export function criarCaixaChanfrada(
	lx: number,
	ly: number,
	lz: number,
	chanfroDesejado: number,
): THREE.BufferGeometry {
	const menorDim = Math.min(lx, ly, lz);
	const c = Math.min(chanfroDesejado, menorDim * 0.3);
	if (c <= 1e-5) {
		const box = new THREE.BoxGeometry(lx, ly, lz).toNonIndexed();
		box.deleteAttribute('uv');
		box.computeVertexNormals();
		return box;
	}

	const hx = lx / 2;
	const hy = ly / 2;
	const hz = lz / 2;

	const verts: number[] = [];
	const mapaVert = new Map<string, number>();
	function v(eixo: 'x' | 'y' | 'z', sx: number, sy: number, sz: number): number {
		const chave = `${eixo}:${sx}:${sy}:${sz}`;
		const existente = mapaVert.get(chave);
		if (existente !== undefined) return existente;
		const idx = verts.length / 3;
		const x = eixo === 'x' ? sx * hx : sx * (hx - c);
		const y = eixo === 'y' ? sy * hy : sy * (hy - c);
		const z = eixo === 'z' ? sz * hz : sz * (hz - c);
		verts.push(x, y, z);
		mapaVert.set(chave, idx);
		return idx;
	}

	const indices: number[] = [];
	const aV = new THREE.Vector3();
	const bV = new THREE.Vector3();
	const cV = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const nCalc = new THREE.Vector3();
	const nEsp = new THREE.Vector3();

	function addTri(i0: number, i1: number, i2: number, nx: number, ny: number, nz: number): void {
		aV.set(verts[i0 * 3], verts[i0 * 3 + 1], verts[i0 * 3 + 2]);
		bV.set(verts[i1 * 3], verts[i1 * 3 + 1], verts[i1 * 3 + 2]);
		cV.set(verts[i2 * 3], verts[i2 * 3 + 1], verts[i2 * 3 + 2]);
		e1.subVectors(bV, aV);
		e2.subVectors(cV, aV);
		nCalc.crossVectors(e1, e2);
		nEsp.set(nx, ny, nz);
		if (nCalc.dot(nEsp) >= 0) {
			indices.push(i0, i1, i2);
		} else {
			indices.push(i0, i2, i1);
		}
	}

	function addQuad(i0: number, i1: number, i2: number, i3: number, nx: number, ny: number, nz: number): void {
		addTri(i0, i1, i2, nx, ny, nz);
		addTri(i0, i2, i3, nx, ny, nz);
	}

	// 6 faces principais
	for (const sx of [-1, 1]) {
		addQuad(v('x', sx, -1, -1), v('x', sx, 1, -1), v('x', sx, 1, 1), v('x', sx, -1, 1), sx, 0, 0);
	}
	for (const sy of [-1, 1]) {
		addQuad(v('y', -1, sy, -1), v('y', 1, sy, -1), v('y', 1, sy, 1), v('y', -1, sy, 1), 0, sy, 0);
	}
	for (const sz of [-1, 1]) {
		addQuad(v('z', -1, -1, sz), v('z', 1, -1, sz), v('z', 1, 1, sz), v('z', -1, 1, sz), 0, 0, sz);
	}

	// 12 chanfros de aresta (45°)
	for (const sx of [-1, 1]) {
		for (const sy of [-1, 1]) {
			addQuad(v('x', sx, sy, -1), v('y', sx, sy, -1), v('y', sx, sy, 1), v('x', sx, sy, 1), sx, sy, 0);
		}
		for (const sz of [-1, 1]) {
			addQuad(v('x', sx, -1, sz), v('z', sx, -1, sz), v('z', sx, 1, sz), v('x', sx, 1, sz), sx, 0, sz);
		}
	}
	for (const sy of [-1, 1]) {
		for (const sz of [-1, 1]) {
			addQuad(v('y', -1, sy, sz), v('z', -1, sy, sz), v('z', 1, sy, sz), v('y', 1, sy, sz), 0, sy, sz);
		}
	}

	// 8 cantos triangulares
	for (const sx of [-1, 1]) {
		for (const sy of [-1, 1]) {
			for (const sz of [-1, 1]) {
				addTri(v('x', sx, sy, sz), v('y', sx, sy, sz), v('z', sx, sy, sz), sx, sy, sz);
			}
		}
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(indices);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Cria prisma retangular fechado e manifold com chanfro nas arestas verticais e superiores,
 * mas com BASE 100% PLANA E A PRUMO em y = -ly/2 (sem chanfro inferior que cause fresta/linha escura no piso).
 * Centrado em (0, 0, 0).
 */
export function criarCaixaChanfradaBasePlana(
	lx: number,
	ly: number,
	lz: number,
	chanfroDesejado: number,
): THREE.BufferGeometry {
	const menorDim = Math.min(lx, ly, lz);
	const c = Math.min(chanfroDesejado, menorDim * 0.28);
	if (c <= 1e-5) {
		const box = new THREE.BoxGeometry(lx, ly, lz).toNonIndexed();
		box.deleteAttribute('uv');
		box.computeVertexNormals();
		return box;
	}

	const hx = lx * 0.5;
	const hy = ly * 0.5;
	const hz = lz * 0.5;

	// Anel octogonal (retângulo chanfrado nos 4 cantos verticais) em sentido CCW visto de +Y
	const anel8: [number, number][] = [
		[-(hx - c), hz],
		[hx - c, hz],
		[hx, hz - c],
		[hx, -(hz - c)],
		[hx - c, -hz],
		[-(hx - c), -hz],
		[-hx, -(hz - c)],
		[-hx, hz - c],
	];

	// 4 cantos da tampa superior (CCW visto de +Y)
	const topo4: [number, number][] = [
		[-(hx - c), hz - c], // 0: frente-esq
		[hx - c, hz - c], // 1: frente-dir
		[hx - c, -(hz - c)], // 2: fundo-dir
		[-(hx - c), -(hz - c)], // 3: fundo-esq
	];

	const verts: number[] = [];
	// 0..7: anel inferior (y = -hy)
	for (const [x, z] of anel8) verts.push(x, -hy, z);
	// 8..15: anel superior das paredes (y = +hy - c)
	for (const [x, z] of anel8) verts.push(x, hy - c, z);
	// 16..19: tampa superior (y = +hy)
	for (const [x, z] of topo4) verts.push(x, hy, z);

	const indices: number[] = [];

	// Tampa inferior plana (y = -hy, normal -Y)
	for (let i = 1; i < 7; i++) {
		indices.push(0, i + 1, i);
	}

	// 8 paredes verticais (4 principais + 4 chanfros de canto, normal para fora)
	for (let i = 0; i < 8; i++) {
		const j = (i + 1) % 8;
		const b0 = i;
		const b1 = j;
		const t0 = 8 + i;
		const t1 = 8 + j;
		indices.push(b0, b1, t1);
		indices.push(b0, t1, t0);
	}

	// 4 chanfros superiores de aresta reta (quads)
	// Lado frente: 8 -> 9 com topo 16 -> 17
	indices.push(8, 9, 17, 8, 17, 16);
	// Lado direito: 10 -> 11 com topo 17 -> 18
	indices.push(10, 11, 18, 10, 18, 17);
	// Lado fundo: 12 -> 13 com topo 18 -> 19
	indices.push(12, 13, 19, 12, 19, 18);
	// Lado esquerdo: 14 -> 15 com topo 19 -> 16
	indices.push(14, 15, 16, 14, 16, 19);

	// 4 cantos triangulares superiores (conectam chanfros verticais aos 4 cantos do topo)
	indices.push(9, 10, 17); // frente-dir
	indices.push(11, 12, 18); // fundo-dir
	indices.push(13, 14, 19); // fundo-esq
	indices.push(15, 8, 16); // frente-esq

	// Tampa superior plana (y = +hy, normal +Y)
	indices.push(16, 17, 18, 16, 18, 19);

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(indices);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Área assinada no plano XZ.
 * Convenção: área < 0 significa CCW quando olhando de +Y para baixo (normal do topo aponta +Y).
 */
function areaAssinadaXZ(pts: readonly [number, number][]): number {
	let s = 0;
	for (let i = 0; i < pts.length; i++) {
		const [x0, z0] = pts[i];
		const [x1, z1] = pts[(i + 1) % pts.length];
		s += x0 * z1 - x1 * z0;
	}
	return 0.5 * s;
}

/**
 * Normaliza um polígono 2D em XZ para ficar CCW quando visto de +Y (área assinada < 0).
 */
export function normalizarPoligonoCCW(pts: readonly [number, number][]): [number, number][] {
	const copia: [number, number][] = pts.map(([x, z]) => [x, z]);
	if (areaAssinadaXZ(copia) > 0) copia.reverse();
	return copia;
}

function pontoNoTrianguloXZ(
	px: number,
	pz: number,
	ax: number,
	az: number,
	bx: number,
	bz: number,
	cx: number,
	cz: number,
): boolean {
	// Produto vetorial 2D com sinal consistente para triângulo CCW visto de +Y (cross <= 0)
	const c1 = (bx - ax) * (pz - az) - (bz - az) * (px - ax);
	const c2 = (cx - bx) * (pz - bz) - (cz - bz) * (px - bx);
	const c3 = (ax - cx) * (pz - cz) - (az - cz) * (px - cx);
	const eps = 1e-9;
	return c1 <= eps && c2 <= eps && c3 <= eps;
}

/**
 * Triangulação ear-clipping determinística para polígono simples em XZ (CCW visto de +Y).
 * Retorna trios de índices [a, b, c] com normal apontando para +Y.
 */
export function triangularPoligonoXZ(ptsCCW: readonly [number, number][]): [number, number, number][] {
	const n = ptsCCW.length;
	const ativos: number[] = [];
	for (let i = 0; i < n; i++) ativos.push(i);

	const tris: [number, number, number][] = [];
	let guarda = 0;

	while (ativos.length > 3 && guarda < n * n * 2) {
		guarda++;
		let cortou = false;
		const m = ativos.length;
		for (let i = 0; i < m; i++) {
			const iAnt = ativos[(i - 1 + m) % m];
			const iAtu = ativos[i];
			const iPrx = ativos[(i + 1) % m];

			const [ax, az] = ptsCCW[iAnt];
			const [bx, bz] = ptsCCW[iAtu];
			const [cx, cz] = ptsCCW[iPrx];

			// Convexo em CCW-de-+Y: (b-a) x (c-a) tem componente Z-2D < 0
			const cross2D = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
			if (cross2D >= -1e-10) continue;

			let temOutroDentro = false;
			for (let j = 0; j < m; j++) {
				const idx = ativos[j];
				if (idx === iAnt || idx === iAtu || idx === iPrx) continue;
				const [px, pz] = ptsCCW[idx];
				if (pontoNoTrianguloXZ(px, pz, ax, az, bx, bz, cx, cz)) {
					temOutroDentro = true;
					break;
				}
			}
			if (temOutroDentro) continue;

			tris.push([iAnt, iAtu, iPrx]);
			ativos.splice(i, 1);
			cortou = true;
			break;
		}
		if (!cortou) {
			// Fallback para polígono quase colinear: corta o vértice com menor ângulo
			tris.push([ativos[0], ativos[1], ativos[2]]);
			ativos.splice(1, 1);
		}
	}
	if (ativos.length === 3) {
		tris.push([ativos[0], ativos[1], ativos[2]]);
	}
	return tris;
}

export interface CamadaPrisma {
	/** Altura Y superior desta faixa (deve crescer estritamente) */
	yTopo: number;
	/** Cor hexadecimal da parede lateral nesta faixa */
	corLateral: string;
	/** Opcional: deslocamento de cada vértice [dx, dz] nesta altura (ex.: talude em curva de nível) */
	aneisXZ?: readonly [number, number][];
}

/**
 * Constrói um prisma sólido fechado e manifold a partir de um polígono 2D em XZ,
 * empilhando N camadas horizontais com cores por faixa (perfeito para estratos de terreno e água!).
 */
export function criarPrismaEstratificado(opcoes: {
	poligonoBaseXZ: readonly [number, number][];
	yBase: number;
	camadas: readonly CamadaPrisma[];
	corTopo: string;
	corBase: string;
}): THREE.BufferGeometry {
	const baseCCW = normalizarPoligonoCCW(opcoes.poligonoBaseXZ);
	const n = baseCCW.length;
	const k = opcoes.camadas.length;

	// Anel 0 = base; Anel 1..k = topo de cada camada
	const aneisY: number[] = [opcoes.yBase];
	const aneisXZ: [number, number][][] = [baseCCW];

	for (let c = 0; c < k; c++) {
		aneisY.push(opcoes.camadas[c].yTopo);
		const anelCustom = opcoes.camadas[c].aneisXZ;
		if (anelCustom) {
			aneisXZ.push(normalizarPoligonoCCW(anelCustom));
		} else {
			aneisXZ.push(baseCCW);
		}
	}

	const trisTopo = triangularPoligonoXZ(aneisXZ[k]);
	const trisBase = triangularPoligonoXZ(aneisXZ[0]);

	const pos: number[] = [];
	const col: number[] = [];
	const corTmp = new THREE.Color();

	function pushTri(
		p0: [number, number, number],
		p1: [number, number, number],
		p2: [number, number, number],
		hex: string,
	): void {
		corTmp.set(hex);
		pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
		col.push(corTmp.r, corTmp.g, corTmp.b, corTmp.r, corTmp.g, corTmp.b, corTmp.r, corTmp.g, corTmp.b);
	}

	// Tampa superior (normal +Y)
	const yTop = aneisY[k];
	const ringTop = aneisXZ[k];
	for (const [a, b, c] of trisTopo) {
		pushTri(
			[ringTop[a][0], yTop, ringTop[a][1]],
			[ringTop[b][0], yTop, ringTop[b][1]],
			[ringTop[c][0], yTop, ringTop[c][1]],
			opcoes.corTopo,
		);
	}

	// Tampa inferior (normal -Y, ordem invertida)
	const yBot = aneisY[0];
	const ringBot = aneisXZ[0];
	for (const [a, b, c] of trisBase) {
		pushTri(
			[ringBot[a][0], yBot, ringBot[a][1]],
			[ringBot[c][0], yBot, ringBot[c][1]],
			[ringBot[b][0], yBot, ringBot[b][1]],
			opcoes.corBase,
		);
	}

	// Paredes laterais por camada (winding verificado: (b0, b1, t1) e (b0, t1, t0) => normal OUTWARD)
	for (let c = 0; c < k; c++) {
		const y0 = aneisY[c];
		const y1 = aneisY[c + 1];
		const r0 = aneisXZ[c];
		const r1 = aneisXZ[c + 1];
		const hex = opcoes.camadas[c].corLateral;
		for (let i = 0; i < n; i++) {
			const j = (i + 1) % n;
			const b0: [number, number, number] = [r0[i][0], y0, r0[i][1]];
			const b1: [number, number, number] = [r0[j][0], y0, r0[j][1]];
			const t1: [number, number, number] = [r1[j][0], y1, r1[j][1]];
			const t0: [number, number, number] = [r1[i][0], y1, r1[i][1]];
			pushTri(b0, b1, t1, hex);
			pushTri(b0, t1, t0, hex);
		}
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	geo.computeVertexNormals();
	return geo;
}

/**
 * Cria um sólido orgânico facetado em antiprisma (fechado e manifold, base achatada em y=0),
 * ideal para copas em guarda-chuva, arbustos, pedras Noguchi e tufos.
 */
export function criarAntiprismaOrganico(opcoes: {
	semente: string;
	lados: number;
	aneis: readonly {
		y: number;
		rx: number;
		rz: number;
		inclinacaoX?: number;
		inclinacaoZ?: number;
		jitterRaio?: number;
		jitterY?: number;
		offsetAngulo?: number;
	}[];
}): THREE.BufferGeometry {
	const rnd = criarPrngLocal(opcoes.semente);
	const lados = opcoes.lados;
	const numAneis = opcoes.aneis.length;

	// Ângulos base assimétricos (evitam densidade uniforme de esfera/cilindro!)
	const pesos: number[] = [];
	let soma = 0;
	for (let i = 0; i < lados; i++) {
		const w = 0.82 + (i % 2 === 0 ? 0.32 : 0.04) + (rnd() - 0.5) * 0.12;
		pesos.push(w);
		soma += w;
	}
	// Ordem CCW vista de +Y significa ângulo crescente com (cos(a), -sin(a))
	const angsBase: number[] = [];
	let acum = 0;
	for (let i = 0; i < lados; i++) {
		angsBase.push((acum / soma) * Math.PI * 2);
		acum += pesos[i];
	}

	const verts: number[] = [];
	for (let a = 0; a < numAneis; a++) {
		const cfg = opcoes.aneis[a];
		const jR = cfg.jitterRaio ?? 0;
		const jY = cfg.jitterY ?? 0;
		const incX = cfg.inclinacaoX ?? 0;
		const incZ = cfg.inclinacaoZ ?? 0;
		const offA = cfg.offsetAngulo ?? 0;

		for (let i = 0; i < lados; i++) {
			const ang = angsBase[i] + offA;
			const fator = 1 + (rnd() - 0.5) * 2 * jR;
			const x = Math.cos(ang) * cfg.rx * fator;
			const z = -Math.sin(ang) * cfg.rz * fator; // -sin => CCW visto de +Y!
			const y = cfg.y + x * incX + z * incZ + (rnd() - 0.5) * 2 * jY;
			verts.push(x, y, z);
		}
	}

	const idx: number[] = [];

	// Tampa inferior (anel 0, normal -Y)
	for (let i = 1; i < lados - 1; i++) {
		idx.push(0, i + 1, i);
	}

	// Cintas entre anéis consecutivos (antiprisma alternado)
	for (let a = 0; a < numAneis - 1; a++) {
		const baseA = a * lados;
		const baseB = (a + 1) * lados;
		for (let i = 0; i < lados; i++) {
			const j = (i + 1) % lados;
			const a0 = baseA + i;
			const a1 = baseA + j;
			const b0 = baseB + i;
			const b1 = baseB + j;
			// (a0, a1, b1) e (a0, b1, b0) apontam estritamente para fora em anel CCW-de-+Y
			idx.push(a0, a1, b1);
			idx.push(a0, b1, b0);
		}
	}

	// Tampa superior (anel numAneis - 1, normal +Y)
	const baseTopo = (numAneis - 1) * lados;
	for (let i = 1; i < lados - 1; i++) {
		idx.push(baseTopo, baseTopo + i, baseTopo + i + 1);
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(idx);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Cria um tubo facetado fechado (tronco inclinado ou galho) ao longo de uma polilinha 3D,
 * com raios decrescentes e tampas fechadas nas duas pontas (100% manifold, volume positivo).
 */
export function criarTuboFechado(
	pontos: readonly [number, number, number][],
	raios: readonly number[],
	lados = 6,
): THREE.BufferGeometry {
	const k = pontos.length;
	const verts: number[] = [];
	const idx: number[] = [];

	const vetores = pontos.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
	let eX = new THREE.Vector3(1, 0, 0);
	let eZ = new THREE.Vector3(0, 0, 1);

	for (let s = 0; s < k; s++) {
		const tang = new THREE.Vector3();
		if (s === 0) {
			tang.subVectors(vetores[1], vetores[0]).normalize();
		} else if (s === k - 1) {
			tang.subVectors(vetores[k - 1], vetores[k - 2]).normalize();
		} else {
			tang.subVectors(vetores[s + 1], vetores[s - 1]).normalize();
		}

		// Constrói base ortonormal estável (eX, tang, eZ) com eX × eZ = +tang
		const ref = Math.abs(tang.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
		eZ = new THREE.Vector3().crossVectors(tang, ref).normalize();
		eX = new THREE.Vector3().crossVectors(eZ, tang).normalize();

		const r = raios[s];
		for (let i = 0; i < lados; i++) {
			const ang = (i / lados) * Math.PI * 2;
			const cx = Math.cos(ang) * r;
			const cz = Math.sin(ang) * r;
			const px = vetores[s].x + eX.x * cx + eZ.x * cz;
			const py = vetores[s].y + eX.y * cx + eZ.y * cz;
			const pz = vetores[s].z + eX.z * cx + eZ.z * cz;
			verts.push(px, py, pz);
		}
	}

	// Tampa inferior (s=0, normal -tang)
	for (let i = 1; i < lados - 1; i++) {
		idx.push(0, i + 1, i);
	}

	// Lateral
	for (let s = 0; s < k - 1; s++) {
		const bA = s * lados;
		const bB = (s + 1) * lados;
		for (let i = 0; i < lados; i++) {
			const j = (i + 1) % lados;
			idx.push(bA + i, bA + j, bB + j);
			idx.push(bA + i, bB + j, bB + i);
		}
	}

	// Tampa superior (s=k-1, normal +tang)
	const bTop = (k - 1) * lados;
	for (let i = 1; i < lados - 1; i++) {
		idx.push(bTop, bTop + i, bTop + i + 1);
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(idx);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}
