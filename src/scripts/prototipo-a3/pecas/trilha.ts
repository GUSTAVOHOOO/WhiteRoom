import * as THREE from 'three';
import {
	H,
	MARCOS_POS_FRAC,
	PATAMARES,
	PEDRA,
	TRILHA_ATO1_FRAC,
	TRILHA_ATO2_FRAC,
	TRILHA_ATO3_FRAC,
	TRILHA_ESCADA1,
	TRILHA_ESCADA2,
	TRILHA_LARGURA_FIM,
	TRILHA_LARGURA_INICIO,
	alturaTerreno,
	h,
} from '../medidas';
import {
	CORES_ID,
	PALETA_V0,
	criarMaterialFabricado,
	criarMaterialNatureza,
	type ModoCor,
} from '../paleta';
import {
	criarCaixaChanfrada,
	mesclarGeometrias,
	pintarConstante,
	transformarGeometria,
} from '../geometria-utils';

export interface OpcoesTrilha {
	modoCor: ModoCor;
}

export interface SecaoTrilha {
	readonly centro: THREE.Vector3;
	readonly esquerda: THREE.Vector3;
	readonly direita: THREE.Vector3;
	readonly largura: number;
	readonly t: number;
}

/**
 * Amostra N seções transversais (esquerda, centro, direita) ao longo de TODA a fita contínua
 * da trilha em S (Ato 1 -> Escada 1 -> Ato 2 -> Escada 2 -> Ato 3), da borda frontal até a Casa do Mel.
 * Usada pelo gate da rodada 2 para medir a largura visível em 48 seções!
 */
export function amostrarSecoesTrilha(numSecoes = 48): SecaoTrilha[] {
	const c1 = new THREE.CatmullRomCurve3(
		TRILHA_ATO1_FRAC.map(([x, z]) => new THREE.Vector3(x * H, PATAMARES.p1, z * H)),
		false,
		'centripetal',
		0.45,
	);
	const c2 = new THREE.CatmullRomCurve3(
		TRILHA_ATO2_FRAC.map(([x, z]) => new THREE.Vector3(x * H, PATAMARES.p2, z * H)),
		false,
		'centripetal',
		0.45,
	);
	const c3 = new THREE.CatmullRomCurve3(
		TRILHA_ATO3_FRAC.map(([x, z]) => new THREE.Vector3(x * H, PATAMARES.p3, z * H)),
		false,
		'centripetal',
		0.45,
	);

	// Constrói polilinha 3D contínua unindo os 5 trechos com comprimentos reais
	const pontos: THREE.Vector3[] = [];
	const pushCurva = (curva: THREE.CatmullRomCurve3, passos: number, pularPrimeiro: boolean) => {
		for (let i = pularPrimeiro ? 1 : 0; i <= passos; i++) {
			pontos.push(curva.getPoint(i / passos));
		}
	};
	const pushEscada = (esc: typeof TRILHA_ESCADA1 | typeof TRILHA_ESCADA2, passos: number) => {
		const x0 = esc.inicio[0] * H, z0 = esc.inicio[1] * H;
		const x1 = esc.fim[0] * H, z1 = esc.fim[1] * H;
		for (let i = 1; i <= passos; i++) {
			const f = i / passos;
			pontos.push(
				new THREE.Vector3(
					x0 + (x1 - x0) * f,
					esc.yBase + (esc.yTopo - esc.yBase) * f + h(0.01),
					z0 + (z1 - z0) * f,
				),
			);
		}
	};

	pushCurva(c1, 18, false);
	pushEscada(TRILHA_ESCADA1, 10);
	pushCurva(c2, 20, true);
	pushEscada(TRILHA_ESCADA2, 10);
	pushCurva(c3, 10, true);

	// Comprimento acumulado
	const cumLen: number[] = [0];
	for (let i = 1; i < pontos.length; i++) {
		cumLen.push(cumLen[i - 1] + pontos[i].distanceTo(pontos[i - 1]));
	}
	const totalLen = cumLen[cumLen.length - 1] || 1;

	function avaliarEmS(s: number): { pos: THREE.Vector3; tang: THREE.Vector3 } {
		const alvo = Math.max(0, Math.min(totalLen, s));
		let idx = 0;
		while (idx < cumLen.length - 2 && cumLen[idx + 1] < alvo) idx++;
		const segLen = Math.max(1e-6, cumLen[idx + 1] - cumLen[idx]);
		const f = (alvo - cumLen[idx]) / segLen;
		const pos = pontos[idx].clone().lerp(pontos[idx + 1], f);
		const tang = pontos[idx + 1].clone().sub(pontos[idx]);
		tang.y = 0;
		if (tang.lengthSq() < 1e-8) tang.set(0, 0, -1);
		else tang.normalize();
		return { pos, tang };
	}

	const secoes: SecaoTrilha[] = [];
	for (let i = 0; i < numSecoes; i++) {
		// Evita o 1º e último 1% exatos na quina da parede para não escapar do vidro
		const t = 0.015 + (i / (numSecoes - 1)) * 0.97;
		const { pos, tang } = avaliarEmS(t * totalLen);
		const largura = TRILHA_LARGURA_INICIO + (TRILHA_LARGURA_FIM - TRILHA_LARGURA_INICIO) * t;
		// Normal lateral no plano XZ
		const lat = new THREE.Vector3(-tang.z, 0, tang.x).normalize();
		const centro = pos.clone();
		centro.y += h(0.004);
		secoes.push({
			centro,
			esquerda: centro.clone().addScaledVector(lat, largura * 0.42),
			direita: centro.clone().addScaledVector(lat, -largura * 0.42),
			largura,
			t,
		});
	}
	return secoes;
}

export function amostrarCentroTrilha(passos = 80): THREE.Vector3[] {
	return amostrarSecoesTrilha(passos).map((s) => s.centro);
}

/**
 * Constrói uma FITA CONTÍNUA ESTRUTURADA (faixa de quads fechada e manifold, sem artefatos de ear-clipping!)
 * com borda esculpida (meio-fio baixo embutido no gramado) para a trilha ler com clareza até em cinza puro!
 */
function criarFitaContinuaPatamar(opcoes: {
	pontosFrac: readonly [number, number][];
	yPatamar: number;
	tInicio: number;
	tFim: number;
	passos: number;
	corTopo: string;
	corBorda: string;
	corGuia: string;
	recortarFrenteZ?: number;
}): THREE.BufferGeometry[] {
	const ctrl = opcoes.pontosFrac.map(([x, z]) => new THREE.Vector3(x * H, 0, z * H));
	const curva = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.45);

	const esq: [number, number][] = [];
	const dir: [number, number][] = [];

	for (let i = 0; i <= opcoes.passos; i++) {
		const f = i / opcoes.passos;
		const tGlobal = opcoes.tInicio + (opcoes.tFim - opcoes.tInicio) * f;
		const largura = TRILHA_LARGURA_INICIO + (TRILHA_LARGURA_FIM - TRILHA_LARGURA_INICIO) * tGlobal;
		const meia = largura * 0.5;
		const p = curva.getPoint(f);
		const tang = curva.getTangent(f);
		const len = Math.hypot(tang.x, tang.z) || 1;
		// Em nossa convenção XZ, se a curva avança para -Z (frente -> fundo), (-tang.z, +tang.x) aponta para +X (direita)
		const nx = -tang.z / len;
		const nz = tang.x / len;

		let lx = p.x - nx * meia;
		let lz = p.z - nz * meia;
		let rx = p.x + nx * meia;
		let rz = p.z + nz * meia;
		if (opcoes.recortarFrenteZ !== undefined) {
			if (lz > opcoes.recortarFrenteZ) lz = opcoes.recortarFrenteZ;
			if (rz > opcoes.recortarFrenteZ) rz = opcoes.recortarFrenteZ;
		}
		esq.push([lx, lz]);
		dir.push([rx, rz]);
	}

	// Malha fechada estruturada por faixa de quads (yBase embutido no solo, yTopo rente +3mm)
	const y0 = opcoes.yPatamar - h(0.005);
	const y1 = opcoes.yPatamar + h(0.003);
	const pos: number[] = [];
	const col: number[] = [];
	const cTmp = new THREE.Color();

	function pushTri(
		a: [number, number, number],
		b: [number, number, number],
		c: [number, number, number],
		hex: string,
	): void {
		cTmp.set(hex);
		pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
		col.push(cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b);
	}

	const pushQuad = (
		a: [number, number, number],
		b: [number, number, number],
		c: [number, number, number],
		d: [number, number, number],
		hex: string,
	) => {
		pushTri(a, b, c, hex);
		pushTri(a, c, d, hex);
	};

	const n = opcoes.passos;
	for (let i = 0; i < n; i++) {
		const L0 = esq[i], L1 = esq[i + 1];
		const R0 = dir[i], R1 = dir[i + 1];
		// Topo (normal +Y: L0 -> R0 -> R1 -> L1 tem (R0-L0)×(R1-L0) = (+X)×(-Z) = +Y!)
		pushQuad([L0[0], y1, L0[1]], [R0[0], y1, R0[1]], [R1[0], y1, R1[1]], [L1[0], y1, L1[1]], opcoes.corTopo);
		// Base (normal -Y)
		pushQuad([L0[0], y0, L0[1]], [L1[0], y0, L1[1]], [R1[0], y0, R1[1]], [R0[0], y0, R0[1]], opcoes.corBorda);
		// Borda esquerda (normal para fora-esquerda)
		pushQuad([L1[0], y0, L1[1]], [L0[0], y0, L0[1]], [L0[0], y1, L0[1]], [L1[0], y1, L1[1]], opcoes.corBorda);
		// Borda direita (normal para fora-direita)
		pushQuad([R0[0], y0, R0[1]], [R1[0], y0, R1[1]], [R1[0], y1, R1[1]], [R0[0], y1, R0[1]], opcoes.corBorda);
	}
	// Tampa inicial (i = 0, normal +Z/fora)
	pushQuad([esq[0][0], y0, esq[0][1]], [dir[0][0], y0, dir[0][1]], [dir[0][0], y1, dir[0][1]], [esq[0][0], y1, esq[0][1]], opcoes.corBorda);
	// Tampa final (i = n, normal -Z/fora)
	pushQuad([dir[n][0], y0, dir[n][1]], [esq[n][0], y0, esq[n][1]], [esq[n][0], y1, esq[n][1]], [dir[n][0], y1, dir[n][1]], opcoes.corBorda);

	const geoFita = new THREE.BufferGeometry();
	geoFita.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geoFita.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	geoFita.computeVertexNormals();

	// Guias/meio-fio sutis em pedra clara ladeando a fita (garantem leitura forte do S até em cinza puro!)
	const resultado: THREE.BufferGeometry[] = [geoFita];
	const wGuia = h(0.009);
	const hGuia = h(0.011);
	for (let i = 0; i < n; i += 2) {
		const j = Math.min(n, i + 2);
		for (const ladoArr of [esq, dir]) {
			const a = ladoArr[i];
			const b = ladoArr[j];
			const dx = b[0] - a[0];
			const dz = b[1] - a[1];
			const len = Math.hypot(dx, dz);
			if (len < h(0.008)) continue;
			const ang = Math.atan2(dx, dz);
			const g = pintarConstante(
				criarCaixaChanfrada(wGuia, hGuia, Math.max(h(0.006), len - h(0.003)), h(0.002)),
				opcoes.corGuia,
			);
			transformarGeometria(g, {
				pos: [(a[0] + b[0]) * 0.5, opcoes.yPatamar + hGuia * 0.42, (a[1] + b[1]) * 0.5],
				rot: [0, ang, 0],
			});
			resultado.push(g);
		}
	}

	return resultado;
}

/**
 * Constrói uma escada completa encaixada no barranco, com espelhos verticais contínuos até o solo,
 * degraus de 3% H de altura da largura da trilha e muretas laterais rentes ao degrau (sem tapar a vista!).
 */
function criarEscadaEncaixada(
	cfg: typeof TRILHA_ESCADA1 | typeof TRILHA_ESCADA2,
	corPiso: string,
	corLateral: string,
): THREE.BufferGeometry[] {
	const x0 = cfg.inicio[0] * H;
	const z0 = cfg.inicio[1] * H;
	const x1 = cfg.fim[0] * H;
	const z1 = cfg.fim[1] * H;

	const dx = x1 - x0;
	const dz = z1 - z0;
	const compTotal = Math.hypot(dx, dz);
	const ang = Math.atan2(dx, dz);
	const ux = dx / compTotal;
	const uz = dz / compTotal;
	const nx = -uz;
	const nz = ux;

	const n = cfg.numDegraus;
	const profDegrau = compTotal / n;
	const deltaY = cfg.yTopo - cfg.yBase;
	const passoY = deltaY / n;

	const partes: THREE.BufferGeometry[] = [];
	const folga = h(0.0004);

	for (let i = 0; i < n; i++) {
		const f = (i + 0.5) / n;
		const larg = (cfg.larguraInicioFrac + (cfg.larguraFimFrac - cfg.larguraInicioFrac) * f) * H;
		const yTopoDeg = cfg.yBase + passoY * (i + 1);
		const yFundoDeg = cfg.yBase - h(0.008);
		const altBloco = yTopoDeg - yFundoDeg;

		const profBloco = profDegrau + (i < n - 1 ? h(0.012) : h(0.014));
		const distCentro = (i + 0.5) * profDegrau + (i < n - 1 ? h(0.005) : h(0.006));
		const cx = x0 + ux * distCentro;
		const cz = z0 + uz * distCentro;

		const geo = pintarConstante(
			criarCaixaChanfrada(larg, altBloco, profBloco, h(0.003)),
			corPiso,
		);
		transformarGeometria(geo, {
			pos: [cx, yFundoDeg + altBloco * 0.5, cz],
			rot: [0, ang, 0],
		});
		partes.push(geo);
	}

	// Muretas laterais rentes ao degrau (+2 mm apenas, nunca viram cerca na frente dos degraus!)
	const largMedia = ((cfg.larguraInicioFrac + cfg.larguraFimFrac) * 0.5) * H;
	const espMureta = h(0.013);
	for (const lado of [-1, 1]) {
		for (let i = 0; i < n; i++) {
			const yTopoM = cfg.yBase + passoY * (i + 1) + h(0.0025);
			const yFundoM = cfg.yBase - h(0.01);
			const altM = yTopoM - yFundoM;
			const distC = (i + 0.5) * profDegrau;
			const offLat = lado * (largMedia * 0.5 + espMureta * 0.5 + folga);
			const cx = x0 + ux * distC + nx * offLat;
			const cz = z0 + uz * distC + nz * offLat;

			const m = pintarConstante(
				criarCaixaChanfrada(espMureta, altM, profDegrau - folga * 2, h(0.0022)),
				corLateral,
			);
			transformarGeometria(m, {
				pos: [cx, yFundoM + altM * 0.5, cz],
				rot: [0, ang, 0],
			});
			partes.push(m);
		}
	}

	return partes;
}

/**
 * Bloco canônico de degrau de pedra (altura exata 3% H conforme tabela!).
 */
export function criarGeometriaDegrau(corHex: string): THREE.BufferGeometry {
	const geo = criarCaixaChanfrada(
		PEDRA.degrauLargura,
		PEDRA.degrauAltura,
		PEDRA.degrauProfundidade,
		h(0.004),
	);
	transformarGeometria(geo, { pos: [0, PEDRA.degrauAltura * 0.5, 0] });
	return pintarConstante(geo, corHex);
}

/**
 * Trilha contínua em S de terra clara (#c39965) embutida no terreno,
 * escadas de pedra encaixadas nos recortes do barranco (com espelhos e laterais)
 * e 3 marcos de lote como placas baixas de pedra clara com faixa #FFE100.
 */
export function criarTrilha(opcoes: OpcoesTrilha): THREE.Object3D {
	const grupo = new THREE.Group();
	grupo.name = 'trilha-grupo';

	const [terraClaro, terraMedio] = PALETA_V0.terraCorte;
	const [pedraClaro, pedraMedio, pedraEscuro] = PALETA_V0.pedraAbrigo;

	const idMode = opcoes.modoCor === 'id';
	const corFitaTopo = idMode ? CORES_ID.trilha : terraClaro;
	const corFitaBorda = idMode ? CORES_ID.trilha : terraMedio;
	const corGuia = idMode ? CORES_ID.miniMundo : pedraMedio;
	const corEscadaPiso = idMode ? CORES_ID.trilha : pedraClaro;
	const corEscadaLat = idMode ? CORES_ID.miniMundo : pedraMedio;

	const geosTrilha: THREE.BufferGeometry[] = [
		// Ato 1 (Patamar 1: borda frontal rente ao vidro -> pé da Escada 1)
		...criarFitaContinuaPatamar({
			pontosFrac: TRILHA_ATO1_FRAC,
			yPatamar: PATAMARES.p1,
			tInicio: 0.0,
			tFim: 0.28,
			passos: 12,
			corTopo: corFitaTopo,
			corBorda: corFitaBorda,
			corGuia,
			recortarFrenteZ: 0.404 * H,
		}),
		// Escada 1 (encaixada no barranco P1 -> P2)
		...criarEscadaEncaixada(TRILHA_ESCADA1, corEscadaPiso, corEscadaLat),
		// Ato 2 (Patamar 2: topo da Escada 1 -> S central -> pé da Escada 2)
		...criarFitaContinuaPatamar({
			pontosFrac: TRILHA_ATO2_FRAC,
			yPatamar: PATAMARES.p2,
			tInicio: 0.42,
			tFim: 0.68,
			passos: 12,
			corTopo: corFitaTopo,
			corBorda: corFitaBorda,
			corGuia,
		}),
		// Escada 2 (encaixada no barranco P2 -> P3)
		...criarEscadaEncaixada(TRILHA_ESCADA2, corEscadaPiso, corEscadaLat),
		// Ato 3 (Patamar 3: topo da Escada 2 -> porta da Casa do Mel)
		...criarFitaContinuaPatamar({
			pontosFrac: TRILHA_ATO3_FRAC,
			yPatamar: PATAMARES.p3,
			tInicio: 0.84,
			tFim: 1.0,
			passos: 6,
			corTopo: corFitaTopo,
			corBorda: corFitaBorda,
			corGuia,
		}),
	];

	const meshTrilha = new THREE.Mesh(
		mesclarGeometrias(geosTrilha),
		criarMaterialNatureza({
			modoCor: opcoes.modoCor,
			vertexColors: true,
		}),
	);
	meshTrilha.name = 'trilha';
	meshTrilha.castShadow = true;
	meshTrilha.receiveShadow = true;
	grupo.add(meshTrilha);

	// 3 Marcos de lote (Item 7): placas baixas de pedra clara com faixa #FFE100 encostadas na trilha
	const geosMarcos: THREE.BufferGeometry[] = [];
	const wPlaca = h(0.036);
	const hPlaca = h(0.038);
	const tPlaca = h(0.015);
	const hFaixa = h(0.011);

	for (const m of MARCOS_POS_FRAC) {
		const mx = m.x * H;
		const mz = m.z * H;
		const ySolo = alturaTerreno(mx, mz);

		// Sapata baixa assentada no chão
		const sapata = pintarConstante(
			criarCaixaChanfrada(wPlaca * 1.14, h(0.008), tPlaca * 1.24, h(0.0018)),
			idMode ? CORES_ID.miniMundo : pedraEscuro,
		);
		transformarGeometria(sapata, { pos: [mx, ySolo + h(0.004), mz], rot: [0, m.rotY, 0] });
		geosMarcos.push(sapata);

		// Corpo baixo em pedra clara (#d8d0c1) — visual de marco de museu, sem cara de poste
		const placa = pintarConstante(
			criarCaixaChanfrada(wPlaca, hPlaca, tPlaca, h(0.003)),
			idMode ? CORES_ID.miniMundo : pedraClaro,
		);
		transformarGeometria(placa, {
			pos: [mx, ySolo + h(0.0084) + hPlaca * 0.5, mz],
			rot: [0, m.rotY, 0],
		});
		geosMarcos.push(placa);

		// Faixa amarela horizontal #FFE100 cravada na parte superior da placa (visível de frente e 3/4)
		const faixa = pintarConstante(
			criarCaixaChanfrada(wPlaca + h(0.0024), hFaixa, tPlaca + h(0.0024), h(0.0016)),
			idMode ? CORES_ID.acento : PALETA_V0.acento,
		);
		transformarGeometria(faixa, {
			pos: [mx, ySolo + h(0.0084) + hPlaca * 0.72, mz],
			rot: [0, m.rotY, 0],
		});
		geosMarcos.push(faixa);
	}

	const meshMarcos = new THREE.Mesh(
		mesclarGeometrias(geosMarcos),
		criarMaterialFabricado({
			modoCor: opcoes.modoCor,
			vertexColors: true,
		}),
	);
	meshMarcos.name = 'marcos-lote';
	meshMarcos.castShadow = true;
	meshMarcos.receiveShadow = true;
	grupo.add(meshMarcos);

	return grupo;
}
