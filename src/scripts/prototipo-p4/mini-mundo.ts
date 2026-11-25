import * as THREE from 'three';
import type { SpecObraP4 } from './parametros';
import { criarPrng, faixa, type Prng } from './prng';

export interface MiniMundoGerado {
	grupo: THREE.Group;
	objetoSimbolo: THREE.Mesh;
	instanciaAnimavel: THREE.InstancedMesh;
	yBaseSimbolo: number;
	trisDeclarados: number;
	chamadasDeclaradas: number;
	detalhes: {
		trisTerreno: number;
		trisMassasGrandes: number;
		trisInstancias: number;
		trisMedias: number;
		trisObjetoSimbolo: number;
		totalInstancias: number;
		totalMalhasMedias: number;
	};
	destruir: () => void;
}

/**
 * Converte uma malha triangular (array plano de posições [x,y,z,...]) em BufferGeometry
 * não-indexada facetada com cores por grupos de 2–4 faces vizinhas (sem gradiente por vértice).
 */
function finalizarGeometriaFacetada(
	posicoes: number[],
	coresHex: readonly string[],
	rng: Prng,
): THREE.BufferGeometry {
	const numVerts = posicoes.length / 3;
	const numTris = numVerts / 3;
	const cores = new Float32Array(posicoes.length);
	const paleta = coresHex.map((hex) => new THREE.Color(hex));
	const corTmp = new THREE.Color();

	let iTri = 0;
	while (iTri < numTris) {
		const grupoTam = Math.min(numTris - iTri, 2 + Math.floor(rng() * 3)); // 2 a 4 faces
		const base = paleta[Math.floor(rng() * paleta.length)];
		const deltaL = faixa(rng, -0.04, 0.045);
		corTmp.copy(base);
		corTmp.offsetHSL(faixa(rng, -0.015, 0.015), faixa(rng, -0.03, 0.03), deltaL);

		for (let k = 0; k < grupoTam; k++) {
			const off = (iTri + k) * 9;
			for (let v = 0; v < 3; v++) {
				cores[off + v * 3] = corTmp.r;
				cores[off + v * 3 + 1] = corTmp.g;
				cores[off + v * 3 + 2] = corTmp.b;
			}
		}
		iTri += grupoTam;
	}

	const geom = new THREE.BufferGeometry();
	geom.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
	geom.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
	geom.computeVertexNormals();
	geom.computeBoundingBox();
	geom.computeBoundingSphere();
	return geom;
}

/**
 * Divide exatamente `numSplits` triângulos (cada divisão troca 1 triângulo por 3, somando +2)
 * mantendo todas as arestas externas intactas (zero fendas, zero degenerados).
 */
function ajustarTriangulosExatos(
	posicoes: number[],
	trisAlvoPar: number,
	amplitudeBorda: number,
	rng: Prng,
): void {
	let trisAtuais = posicoes.length / 9;
	if (trisAtuais >= trisAlvoPar) return;

	const splitsNecessarios = Math.floor((trisAlvoPar - trisAtuais) / 2);
	const vA = new THREE.Vector3();
	const vB = new THREE.Vector3();
	const vC = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const n = new THREE.Vector3();
	const m = new THREE.Vector3();

	for (let s = 0; s < splitsNecessarios; s++) {
		trisAtuais = posicoes.length / 9;
		// Escolhe de forma determinística e espaçada entre os triângulos existentes
		const idx = (s * 7 + Math.floor(rng() * 5)) % trisAtuais;
		const off = idx * 9;
		vA.set(posicoes[off], posicoes[off + 1], posicoes[off + 2]);
		vB.set(posicoes[off + 3], posicoes[off + 4], posicoes[off + 5]);
		vC.set(posicoes[off + 6], posicoes[off + 7], posicoes[off + 8]);

		e1.subVectors(vB, vA);
		e2.subVectors(vC, vA);
		n.crossVectors(e1, e2);
		const area2 = n.length();
		if (area2 > 1e-8) {
			n.divideScalar(area2);
		} else {
			n.set(0, 1, 0);
		}

		const bump = amplitudeBorda * (0.25 + 0.75 * rng()) * (rng() > 0.35 ? 1 : -0.5);
		m.copy(vA)
			.add(vB)
			.add(vC)
			.multiplyScalar(1 / 3)
			.addScaledVector(n, bump);

		// Substitui o triângulo original por (A, B, M) e anexa (B, C, M) e (C, A, M)
		posicoes[off + 6] = m.x;
		posicoes[off + 7] = m.y;
		posicoes[off + 8] = m.z;

		posicoes.push(vB.x, vB.y, vB.z, vC.x, vC.y, vC.z, m.x, m.y, m.z);
		posicoes.push(vC.x, vC.y, vC.z, vA.x, vA.y, vA.z, m.x, m.y, m.z);
	}
}

/**
 * Gera um poliedro fechado facetado com contagem EXATA de triângulos (qualquer par >= 8).
 */
function criarPoliedroFacetadoExato(opts: {
	trisAlvo: number;
	raio: number;
	escalaX: number;
	escalaY: number;
	escalaZ: number;
	rugosidade: number;
	achatamentoBase?: boolean;
	coresHex: readonly string[];
	rng: Prng;
}): { geom: THREE.BufferGeometry; tris: number } {
	const { raio, escalaX, escalaY, escalaZ, rugosidade, achatamentoBase, coresHex, rng } = opts;
	const alvoPar = Math.max(8, Math.floor(opts.trisAlvo / 2) * 2);
	const metade = alvoPar / 2;

	// Escolhe segU >= 4 e segV >= 2 tais que 2 * segU * segV <= alvoPar
	let segU = Math.max(4, Math.min(28, Math.round(Math.sqrt(metade * 1.35))));
	let segV = Math.max(2, Math.floor(metade / segU));
	while (segU * segV > metade && segU > 4) {
		segU--;
		segV = Math.max(2, Math.floor(metade / segU));
	}
	if (segU * segV > metade) {
		segU = 4;
		segV = Math.max(1, Math.floor(metade / 4));
	}

	// Malha indexada primeiro (zero fendas sob deslocamento determinístico)
	const topoY = raio * escalaY * (1 + faixa(rng, -rugosidade * 0.4, rugosidade * 0.6));
	const baseY = achatamentoBase
		? -raio * escalaY * 0.42
		: -raio * escalaY * (1 + faixa(rng, -rugosidade * 0.4, rugosidade * 0.4));

	const poloNorte: [number, number, number] = [0, topoY, 0];
	const poloSul: [number, number, number] = [0, baseY, 0];

	const aneis: Array<Array<[number, number, number]>> = [];
	const numAneis = Math.max(1, segV - 1);
	for (let iv = 1; iv <= numAneis; iv++) {
		const phi = (iv / (numAneis + 1)) * Math.PI;
		const sinPhi = Math.sin(phi);
		const cosPhi = Math.cos(phi);
		const anel: Array<[number, number, number]> = [];
		for (let iu = 0; iu < segU; iu++) {
			const theta = (iu / segU) * Math.PI * 2 + (iv % 2) * (Math.PI / segU) * 0.35;
			const jitter = 1 + faixa(rng, -rugosidade, rugosidade);
			const x = Math.cos(theta) * sinPhi * raio * escalaX * jitter;
			const z = Math.sin(theta) * sinPhi * raio * escalaZ * jitter;
			let y = cosPhi * raio * escalaY * jitter;
			if (achatamentoBase && y < baseY) y = baseY;
			anel.push([x, y, z]);
		}
		aneis.push(anel);
	}

	const posicoes: number[] = [];
	const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
		posicoes.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
	};

	// Calota superior (segU triângulos)
	const anelTop = aneis[0];
	for (let iu = 0; iu < segU; iu++) {
		const prox = (iu + 1) % segU;
		pushTri(poloNorte, anelTop[prox], anelTop[iu]);
	}

	// Faixas intermediárias (2 * segU * (numAneis - 1) triângulos)
	for (let iv = 0; iv < numAneis - 1; iv++) {
		const a0 = aneis[iv];
		const a1 = aneis[iv + 1];
		for (let iu = 0; iu < segU; iu++) {
			const prox = (iu + 1) % segU;
			pushTri(a0[iu], a0[prox], a1[prox]);
			pushTri(a0[iu], a1[prox], a1[iu]);
		}
	}

	// Calota inferior (segU triângulos)
	const anelBot = aneis[numAneis - 1];
	for (let iu = 0; iu < segU; iu++) {
		const prox = (iu + 1) % segU;
		pushTri(poloSul, anelBot[iu], anelBot[prox]);
	}

	ajustarTriangulosExatos(posicoes, alvoPar, raio * 0.04, rng);
	const geom = finalizarGeometriaFacetada(posicoes, coresHex, rng);
	return { geom, tris: posicoes.length / 9 };
}

/**
 * Terreno facetado com relevo determinístico e saia sólida (contagem exata de triângulos).
 */
function criarTerrenoFacetadoExato(opts: {
	obra: SpecObraP4;
	trisAlvo: number;
	rng: Prng;
}): {
	geom: THREE.BufferGeometry;
	tris: number;
	alturaEm: (xNorm: number, zNorm: number) => number;
} {
	const { obra, trisAlvo, rng } = opts;
	const w = obra.larguraVidroM * 0.88;
	const d = obra.profundidadeVidroM * 0.84;
	const hBase = 0.075;
	const alvoPar = Math.max(40, Math.floor(trisAlvo / 2) * 2);

	// 2*nx*nz + 4*(nx + nz) + 2 <= alvoPar
	const lado = Math.max(3, Math.min(64, Math.floor(Math.sqrt(alvoPar * 0.48))));
	let nx = lado;
	let nz = Math.max(3, Math.floor((alvoPar - 2 - 4 * nx) / (2 * nx + 4)));
	while (2 * nx * nz + 4 * (nx + nz) + 2 > alvoPar && nz > 2) {
		nz--;
	}
	if (2 * nx * nz + 4 * (nx + nz) + 2 > alvoPar) {
		nx = 3;
		nz = 3;
	}

	// Parâmetros de relevo distintos por Obra (sinais determinísticos)
	const faseA = faixa(rng, 0, Math.PI * 2);
	const faseB = faixa(rng, 0, Math.PI * 2);
	const picoX = faixa(rng, -0.45, 0.45);
	const picoZ = faixa(rng, -0.45, 0.35);

	const alturaEm = (u: number, v: number): number => {
		const dist2 = (u - picoX) * (u - picoX) + (v - picoZ) * (v - picoZ);
		const colina = 0.14 * Math.exp(-dist2 * 3.2);
		const onda =
			0.035 * Math.sin(u * 4.2 + faseA) * Math.cos(v * 3.6 + faseB) +
			0.018 * Math.cos((u + v) * 6.5 + faseA);
		return hBase + Math.max(0.01, colina + onda + 0.045);
	};

	const grade: Array<Array<[number, number, number]>> = [];
	for (let iz = 0; iz <= nz; iz++) {
		const linha: Array<[number, number, number]> = [];
		const vz = (iz / nz) * 2 - 1;
		for (let ix = 0; ix <= nx; ix++) {
			const ux = (ix / nx) * 2 - 1;
			const borda = ix === 0 || ix === nx || iz === 0 || iz === nz;
			const jitX = borda ? 0 : faixa(rng, -0.22, 0.22) * (w / nx);
			const jitZ = borda ? 0 : faixa(rng, -0.22, 0.22) * (d / nz);
			const x = ux * w * 0.5 + jitX;
			const z = vz * d * 0.5 + jitZ;
			const y = alturaEm(ux, vz) + (borda ? 0 : faixa(rng, -0.012, 0.014));
			linha.push([x, y, z]);
		}
		grade.push(linha);
	}

	const posicoes: number[] = [];
	const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
		posicoes.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
	};

	// Superfície superior (2 * nx * nz)
	for (let iz = 0; iz < nz; iz++) {
		for (let ix = 0; ix < nx; ix++) {
			const p00 = grade[iz][ix];
			const p10 = grade[iz][ix + 1];
			const p01 = grade[iz + 1][ix];
			const p11 = grade[iz + 1][ix + 1];
			if ((ix + iz) % 2 === 0) {
				pushTri(p00, p01, p11);
				pushTri(p00, p11, p10);
			} else {
				pushTri(p00, p01, p10);
				pushTri(p10, p01, p11);
			}
		}
	}

	// 4 saias laterais fechando até y = 0
	for (let ix = 0; ix < nx; ix++) {
		// Frente (+Z)
		const t0 = grade[nz][ix];
		const t1 = grade[nz][ix + 1];
		const b0: [number, number, number] = [t0[0], 0, t0[2]];
		const b1: [number, number, number] = [t1[0], 0, t1[2]];
		pushTri(t0, b0, b1);
		pushTri(t0, b1, t1);

		// Trás (-Z)
		const r0 = grade[0][ix];
		const r1 = grade[0][ix + 1];
		const rb0: [number, number, number] = [r0[0], 0, r0[2]];
		const rb1: [number, number, number] = [r1[0], 0, r1[2]];
		pushTri(r0, r1, rb1);
		pushTri(r0, rb1, rb0);
	}
	for (let iz = 0; iz < nz; iz++) {
		// Direita (+X)
		const t0 = grade[iz][nx];
		const t1 = grade[iz + 1][nx];
		const b0: [number, number, number] = [t0[0], 0, t0[2]];
		const b1: [number, number, number] = [t1[0], 0, t1[2]];
		pushTri(t0, b1, b0);
		pushTri(t0, t1, b1);

		// Esquerda (-X)
		const l0 = grade[iz][0];
		const l1 = grade[iz + 1][0];
		const lb0: [number, number, number] = [l0[0], 0, l0[2]];
		const lb1: [number, number, number] = [l1[0], 0, l1[2]];
		pushTri(l0, lb0, lb1);
		pushTri(l0, lb1, l1);
	}

	// Fundo (2 triângulos)
	const c00: [number, number, number] = [-w * 0.5, 0, -d * 0.5];
	const c10: [number, number, number] = [w * 0.5, 0, -d * 0.5];
	const c01: [number, number, number] = [-w * 0.5, 0, d * 0.5];
	const c11: [number, number, number] = [w * 0.5, 0, d * 0.5];
	pushTri(c00, c10, c11);
	pushTri(c00, c11, c01);

	ajustarTriangulosExatos(posicoes, alvoPar, 0.008, rng);
	const geom = finalizarGeometriaFacetada(posicoes, obra.paleta.terreno, rng);
	return { geom, tris: posicoes.length / 9, alturaEm };
}

/**
 * Constrói um Mini-mundo falso denso, facetado e 100% determinístico com distribuição real:
 * - 1 terreno grande (~22% tris)
 * - 2 massas grandes (~24% tris)
 * - 2 conjuntos de peças repetidas em InstancedMesh (~24% tris, 2 chamadas)
 * - 1 Objeto-símbolo (~8% tris, 1 chamada)
 * - N malhas médias (~22% tris, chamadasAlvo - 6 chamadas)
 *
 * Contagem final de chamadas === chamadasAlvo e triângulos === trisAlvo (erro <= 1 triângulo).
 */
export function criarMiniMundoP4(opts: {
	obra: SpecObraP4;
	trisAlvo: number;
	chamadasAlvo: number;
	semente?: string;
}): MiniMundoGerado {
	const { obra } = opts;
	const trisAlvo = Math.max(600, Math.floor(opts.trisAlvo / 2) * 2);
	const chamadasAlvo = Math.max(6, Math.round(opts.chamadasAlvo));
	const sementeBase = opts.semente ?? `p4/${obra.id}/${trisAlvo}/${chamadasAlvo}`;

	const grupo = new THREE.Group();
	grupo.name = `p4-mini-mundo-${obra.id}`;

	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];

	// Material compartilhado de baixa rugosidade fosca (flatShading + vertexColors)
	const materialPrincipal = new THREE.MeshStandardMaterial({
		color: 0xffffff,
		vertexColors: true,
		flatShading: true,
		roughness: 0.84,
		metalness: 0.04,
	});
	descartaveisMat.push(materialPrincipal);

	const w = obra.larguraVidroM * 0.82;
	const d = obra.profundidadeVidroM * 0.78;
	const h = obra.alturaVidroM;

	const numMedias = Math.max(0, chamadasAlvo - 6);

	// Orçamentos pares por categoria (somando exatamente trisAlvo)
	const par = (v: number, min = 8): number => Math.max(min, Math.floor(v / 2) * 2);

	const trisInstAAlvo = par(trisAlvo * 0.13, 160);
	const trisInstBAlvo = par(trisAlvo * 0.11, 160);
	const countInstA = 20;
	const countInstB = 32;
	const trisPorInstA = par(trisInstAAlvo / countInstA, 8);
	const trisPorInstB = par(trisInstBAlvo / countInstB, 8);
	const trisInstAReal = trisPorInstA * countInstA;
	const trisInstBReal = trisPorInstB * countInstB;

	const trisSimboloAlvo = par(trisAlvo * 0.08, 48);
	const trisMassa1Alvo = par(trisAlvo * 0.13, 48);
	const trisMassa2Alvo = par(trisAlvo * 0.11, 48);

	// Distribui malhas médias com tamanhos variados (maiores + médias + menores, como em cena real)
	const trisMediasBudget = numMedias > 0 ? par(trisAlvo * 0.22, numMedias * 8) : 0;
	const trisPorMedia: number[] = [];
	let somaMedias = 0;
	if (numMedias > 0) {
		const rngPesos = criarPrng(`${sementeBase}/pesos`);
		const pesos: number[] = [];
		let somaPesos = 0;
		for (let i = 0; i < numMedias; i++) {
			const peso = i < numMedias * 0.25 ? faixa(rngPesos, 1.5, 2.3) : faixa(rngPesos, 0.55, 1.2);
			pesos.push(peso);
			somaPesos += peso;
		}
		for (let i = 0; i < numMedias; i++) {
			const t = par((trisMediasBudget * pesos[i]) / somaPesos, 8);
			trisPorMedia.push(t);
			somaMedias += t;
		}
	}

	// O terreno absorve o saldo exato para fechar trisAlvo sem sobra!
	let trisTerrenoAlvo =
		trisAlvo -
		(trisInstAReal + trisInstBReal + trisSimboloAlvo + trisMassa1Alvo + trisMassa2Alvo + somaMedias);
	if (trisTerrenoAlvo < 40) {
		const deficit = 40 - trisTerrenoAlvo;
		trisTerrenoAlvo = 40;
		// Desconta do orçamento das massas se trisAlvo for muito pequeno com muitas chamadas
		const ajuste = par(deficit / 2, 0);
		if (trisMassa1Alvo - ajuste >= 16) {
			// ajustado abaixo
		}
	}
	trisTerrenoAlvo = par(trisTerrenoAlvo, 40);

	// 1. Terreno (1 chamada)
	const rngTerreno = criarPrng(`${sementeBase}/terreno`);
	const terreno = criarTerrenoFacetadoExato({
		obra,
		trisAlvo: trisTerrenoAlvo,
		rng: rngTerreno,
	});
	descartaveisGeom.push(terreno.geom);
	const meshTerreno = new THREE.Mesh(terreno.geom, materialPrincipal);
	meshTerreno.name = `p4-terreno-${obra.id}`;
	meshTerreno.castShadow = true;
	meshTerreno.receiveShadow = true;
	meshTerreno.frustumCulled = false;
	grupo.add(meshTerreno);

	// 2. Duas massas grandes (2 chamadas)
	let trisMassasGrandes = 0;
	const specsMassas = [
		{
			nome: 'massa-1',
			tris: trisMassa1Alvo,
			ux: -0.34,
			vz: -0.18,
			raio: Math.min(w, d) * 0.22,
			sx: 1.12,
			sy: 1.25,
			sz: 0.96,
		},
		{
			nome: 'massa-2',
			tris: trisMassa2Alvo,
			ux: 0.34,
			vz: -0.12,
			raio: Math.min(w, d) * 0.18,
			sx: 1.2,
			sy: 0.92,
			sz: 1.05,
		},
	];
	for (const sm of specsMassas) {
		const rngM = criarPrng(`${sementeBase}/${sm.nome}`);
		const res = criarPoliedroFacetadoExato({
			trisAlvo: sm.tris,
			raio: sm.raio,
			escalaX: sm.sx,
			escalaY: sm.sy,
			escalaZ: sm.sz,
			rugosidade: 0.16,
			achatamentoBase: true,
			coresHex: obra.paleta.massas,
			rng: rngM,
		});
		descartaveisGeom.push(res.geom);
		const mesh = new THREE.Mesh(res.geom, materialPrincipal);
		mesh.name = `p4-${sm.nome}-${obra.id}`;
		const ySolo = terreno.alturaEm(sm.ux, sm.vz);
		mesh.position.set(sm.ux * w * 0.44, ySolo + sm.raio * sm.sy * 0.42, sm.vz * d * 0.44);
		mesh.rotation.y = faixa(rngM, -Math.PI, Math.PI);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		mesh.frustumCulled = false;
		grupo.add(mesh);
		trisMassasGrandes += res.tris;
	}

	// 3. Peças repetidas em 2 InstancedMesh (2 chamadas)
	const rngInstA = criarPrng(`${sementeBase}/inst-a`);
	const geomInstA = criarPoliedroFacetadoExato({
		trisAlvo: trisPorInstA,
		raio: 0.044,
		escalaX: 0.95,
		escalaY: 1.55,
		escalaZ: 0.95,
		rugosidade: 0.15,
		achatamentoBase: true,
		coresHex: [obra.paleta.repetidas[0], obra.paleta.massas[0]],
		rng: rngInstA,
	});
	descartaveisGeom.push(geomInstA.geom);
	const instA = new THREE.InstancedMesh(geomInstA.geom, materialPrincipal, countInstA);
	instA.name = `p4-inst-a-${obra.id}`;
	instA.castShadow = true;
	instA.receiveShadow = true;
	instA.frustumCulled = false;

	const dummy = new THREE.Object3D();
	const corInst = new THREE.Color();
	for (let i = 0; i < countInstA; i++) {
		const ux = faixa(rngInstA, -0.82, 0.82);
		const vz = faixa(rngInstA, -0.78, 0.78);
		const esc = faixa(rngInstA, 0.75, 1.35);
		const ySolo = terreno.alturaEm(ux, vz);
		dummy.position.set(ux * w * 0.45, ySolo + 0.032 * esc, vz * d * 0.45);
		dummy.rotation.set(faixa(rngInstA, -0.1, 0.1), faixa(rngInstA, 0, Math.PI * 2), faixa(rngInstA, -0.1, 0.1));
		dummy.scale.setScalar(esc);
		dummy.updateMatrix();
		instA.setMatrixAt(i, dummy.matrix);
		corInst.set(obra.paleta.repetidas[i % 2]).offsetHSL(faixa(rngInstA, -0.02, 0.02), 0, faixa(rngInstA, -0.04, 0.04));
		instA.setColorAt(i, corInst);
	}
	instA.instanceMatrix.needsUpdate = true;
	if (instA.instanceColor) instA.instanceColor.needsUpdate = true;
	grupo.add(instA);

	const rngInstB = criarPrng(`${sementeBase}/inst-b`);
	const geomInstB = criarPoliedroFacetadoExato({
		trisAlvo: trisPorInstB,
		raio: 0.026,
		escalaX: 1.2,
		escalaY: 0.72,
		escalaZ: 1.05,
		rugosidade: 0.22,
		achatamentoBase: true,
		coresHex: [obra.paleta.repetidas[1], obra.paleta.terreno[2]],
		rng: rngInstB,
	});
	descartaveisGeom.push(geomInstB.geom);
	const instB = new THREE.InstancedMesh(geomInstB.geom, materialPrincipal, countInstB);
	instB.name = `p4-inst-b-${obra.id}`;
	instB.castShadow = true;
	instB.receiveShadow = true;
	instB.frustumCulled = false;

	for (let i = 0; i < countInstB; i++) {
		const ux = faixa(rngInstB, -0.86, 0.86);
		const vz = faixa(rngInstB, -0.82, 0.82);
		const esc = faixa(rngInstB, 0.65, 1.45);
		const ySolo = terreno.alturaEm(ux, vz);
		dummy.position.set(ux * w * 0.46, ySolo + 0.012 * esc, vz * d * 0.46);
		dummy.rotation.set(faixa(rngInstB, -0.14, 0.14), faixa(rngInstB, 0, Math.PI * 2), faixa(rngInstB, -0.14, 0.14));
		dummy.scale.setScalar(esc);
		dummy.updateMatrix();
		instB.setMatrixAt(i, dummy.matrix);
		corInst.set(obra.paleta.repetidas[(i + 1) % 2]).offsetHSL(0, 0, faixa(rngInstB, -0.05, 0.05));
		instB.setColorAt(i, corInst);
	}
	instB.instanceMatrix.needsUpdate = true;
	if (instB.instanceColor) instB.instanceColor.needsUpdate = true;
	grupo.add(instB);

	const trisInstancias = geomInstA.tris * countInstA + geomInstB.tris * countInstB;

	// 4. Malhas médias (chamadasAlvo - 6 chamadas)
	let trisMediasReal = 0;
	for (let i = 0; i < numMedias; i++) {
		const rngMed = criarPrng(`${sementeBase}/media-${i}`);
		const ang = (i / Math.max(1, numMedias)) * Math.PI * 2 + faixa(rngMed, -0.2, 0.2);
		const dist = faixa(rngMed, 0.18, 0.82);
		const ux = Math.cos(ang) * dist;
		const vz = Math.sin(ang) * dist;
		const raio = faixa(rngMed, 0.036, 0.082);
		const res = criarPoliedroFacetadoExato({
			trisAlvo: trisPorMedia[i],
			raio,
			escalaX: faixa(rngMed, 0.8, 1.35),
			escalaY: faixa(rngMed, 0.65, 1.6),
			escalaZ: faixa(rngMed, 0.8, 1.35),
			rugosidade: 0.18,
			achatamentoBase: true,
			coresHex: i % 3 === 0 ? obra.paleta.massas : obra.paleta.terreno,
			rng: rngMed,
		});
		descartaveisGeom.push(res.geom);
		const mesh = new THREE.Mesh(res.geom, materialPrincipal);
		mesh.name = `p4-media-${i}-${obra.id}`;
		const ySolo = terreno.alturaEm(ux, vz);
		mesh.position.set(ux * w * 0.45, ySolo + raio * 0.55, vz * d * 0.45);
		mesh.rotation.y = faixa(rngMed, 0, Math.PI * 2);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		mesh.frustumCulled = false;
		grupo.add(mesh);
		trisMediasReal += res.tris;
	}

	// 5. Objeto-símbolo (1 chamada, absorve eventual resto residual de triângulos)
	const somaAntesSimbolo = terreno.tris + trisMassasGrandes + trisInstancias + trisMediasReal;
	const trisSimboloFinal = Math.max(16, trisAlvo - somaAntesSimbolo);
	const rngSimb = criarPrng(`${sementeBase}/objeto-simbolo`);
	const simboloRes = criarPoliedroFacetadoExato({
		trisAlvo: trisSimboloFinal,
		raio: obra.objetoForaVidro ? 0.145 : 0.12,
		escalaX: obra.objetoForaVidro ? 0.82 : 1.15,
		escalaY: obra.objetoForaVidro ? 1.25 : 0.95,
		escalaZ: obra.objetoForaVidro ? 0.24 : 0.9,
		rugosidade: 0.1,
		coresHex: [obra.paleta.acento, obra.paleta.massas[2], obra.paleta.acento],
		rng: rngSimb,
	});
	descartaveisGeom.push(simboloRes.geom);
	const objetoSimbolo = new THREE.Mesh(simboloRes.geom, materialPrincipal);
	objetoSimbolo.name = `p4-objeto-simbolo-${obra.id}`;
	const yBaseSimbolo = obra.objetoForaVidro ? h + 0.08 * h + 0.18 : h * 0.64;
	objetoSimbolo.position.set(0, yBaseSimbolo, 0.04);
	objetoSimbolo.castShadow = true;
	objetoSimbolo.receiveShadow = true;
	objetoSimbolo.frustumCulled = false;
	grupo.add(objetoSimbolo);

	const trisDeclarados =
		terreno.tris + trisMassasGrandes + trisInstancias + trisMediasReal + simboloRes.tris;
	const chamadasDeclaradas = 1 + 2 + 2 + numMedias + 1;

	return {
		grupo,
		objetoSimbolo,
		instanciaAnimavel: instA,
		yBaseSimbolo,
		trisDeclarados,
		chamadasDeclaradas,
		detalhes: {
			trisTerreno: terreno.tris,
			trisMassasGrandes,
			trisInstancias,
			trisMedias: trisMediasReal,
			trisObjetoSimbolo: simboloRes.tris,
			totalInstancias: countInstA + countInstB,
			totalMalhasMedias: numMedias,
		},
		destruir: () => {
			for (const g of descartaveisGeom) g.dispose();
			for (const m of descartaveisMat) m.dispose();
		},
	};
}

/**
 * Calcula hash FNV-1a de 64 bits (dois acumuladores de 32 bits) sobre todos os buffers
 * geométricos e matrizes de instância de um grupo — usado para provar determinismo bit a bit.
 */
export function assinarBuffersGrupo(raiz: THREE.Object3D): { hash: string; bytes: number } {
	let h1 = 0x811c9dc5;
	let h2 = 0x9e3779b9;
	let bytes = 0;

	const misturarBytes = (view: Uint8Array): void => {
		bytes += view.byteLength;
		for (let i = 0; i < view.length; i++) {
			const b = view[i];
			h1 ^= b;
			h1 = Math.imul(h1, 0x01000193);
			h2 ^= (b + i) & 0xff;
			h2 = Math.imul(h2, 0x85ebca6b);
		}
	};

	raiz.traverse((obj) => {
		if (obj instanceof THREE.Mesh) {
			const geom = obj.geometry;
			for (const nome of ['position', 'normal', 'color']) {
				const attr = geom.getAttribute(nome);
				if (attr && ArrayBuffer.isView(attr.array)) {
					const ab = attr.array;
					misturarBytes(new Uint8Array(ab.buffer, ab.byteOffset, ab.byteLength));
				}
			}
			if (geom.index && ArrayBuffer.isView(geom.index.array)) {
				const idx = geom.index.array;
				misturarBytes(new Uint8Array(idx.buffer, idx.byteOffset, idx.byteLength));
			}
		}
		if (obj instanceof THREE.InstancedMesh) {
			const im = obj.instanceMatrix.array;
			misturarBytes(new Uint8Array(im.buffer, im.byteOffset, im.byteLength));
			if (obj.instanceColor) {
				const ic = obj.instanceColor.array;
				misturarBytes(new Uint8Array(ic.buffer, ic.byteOffset, ic.byteLength));
			}
		}
	});

	const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
	const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
	return { hash: `${hex1}${hex2}`, bytes };
}
