import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import {
	CORES,
	ESPESSURA_CONTORNO_1024_PX,
	LIMIAR_ARESTAS_GRAUS,
	REFERENCIA_PX,
} from '../splash/cena/constantes';
import { pontoEstaADireitaDoR } from '../splash/cena/linhas/mascaras';
import type { PecasCubo } from '../splash/cena/pecas';
import { BORDA_INTERNA } from './cinematica';
import { mapearPontoFundoDireita, mapearPontoFundoEsquerda } from './geometria-sala';
import { PARAMETROS_P1 } from './parametros';

export interface Linhas3DP1 {
	grupo: THREE.Group;
	atualizar: (opts: {
		largura: number;
		altura: number;
		escalaCubo: number;
		opacidadeContorno: number;
		fatorEspessura: number;
		suavizacaoCor: number;
		opacidadeRodape: number;
		mostrarPosMascara: boolean;
		modoTopo: boolean;
		expansaoSala: number;
		kPorta: number;
		kJanela: number;
	}) => void;
	destruir: () => void;
}

const EPS = 0.0045;
const B = BORDA_INTERNA; // 0.365

function perto(a: number, b: number, tol = EPS): boolean {
	return Math.abs(a - b) <= tol;
}

function chavePonto(x: number, y: number, z: number): string {
	const q = (v: number): number => Math.round(v * 2000);
	return `${q(x)},${q(y)},${q(z)}`;
}

function chaveSegmento(ax: number, ay: number, az: number, bx: number, by: number, bz: number): string {
	const ka = chavePonto(ax, ay, az);
	const kb = chavePonto(bx, by, bz);
	return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

function pontoNoOmbroDescartadoR(x: number, y: number, z: number): boolean {
	if (x >= 0.495 || y >= 0.495 || y <= 0.16 || z >= -0.155) return false;
	const xR = (0.5 - z) * 1000;
	const yR = (0.5 - y) * 1000;
	if (xR <= 660 || yR >= 336) return false;
	const dx = (xR - 660) / 340;
	const dy = (yR - 336) / 336;
	return dx * dx + dy * dy > 0.85;
}

function ehEmendaCoplanarTopo(
	ax: number,
	ay: number,
	az: number,
	bx: number,
	by: number,
	bz: number,
): boolean {
	if (!perto(ay, 0.5) || !perto(by, 0.5)) return false;
	const mx = (ax + bx) * 0.5;
	const mz = (az + bz) * 0.5;
	if (perto(az, B) && perto(bz, B) && (mx < -B + EPS || mx > B - EPS)) return true;
	if (perto(az, -B) && perto(bz, -B) && (mx < -B + EPS || mx > B - EPS)) return true;
	if (perto(ax, -B) && perto(bx, -B) && (mz > B - EPS || mz < -B + EPS)) return true;
	if (perto(ax, B) && perto(bx, B) && (mz > B - EPS || mz < -B + EPS)) return true;
	return false;
}

function extrairSegmentosPorPeca(pecas: PecasCubo): {
	segW: number[];
	segR: number[];
	segFE: number[];
	segFD: number[];
	posMascaraFD: number[];
} {
	const segW: number[] = [];
	const segR: number[] = [];
	const segFE: number[] = [];
	const segFD: number[] = [];
	const posMascaraFD: number[] = [];

	const vistosW = new Set<string>();
	const vistosR = new Set<string>();
	const vistosFE = new Set<string>();
	const vistosFD = new Set<string>();
	const vistosPos = new Set<string>();

	const emitir = (
		destino: number[],
		vistos: Set<string>,
		ax: number,
		ay: number,
		az: number,
		bx: number,
		by: number,
		bz: number,
	): void => {
		if (Math.hypot(bx - ax, by - ay, bz - az) < 1e-4) return;
		const k = chaveSegmento(ax, ay, az, bx, by, bz);
		if (vistos.has(k)) return;
		vistos.add(k);
		destino.push(ax, ay, az, bx, by, bz);
	};

	const vA = new THREE.Vector3();
	const vB = new THREE.Vector3();

	const processarMalha = (
		malha: THREE.Mesh | null,
		papel: 'w' | 'r' | 'fe' | 'fd',
	): void => {
		if (!malha) return;
		malha.updateWorldMatrix(true, false);
		const edges = new THREE.EdgesGeometry(malha.geometry, LIMIAR_ARESTAS_GRAUS);
		const pos = edges.getAttribute('position');

		for (let i = 0; i < pos.count; i += 2) {
			vA.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(malha.matrixWorld);
			vB.set(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)).applyMatrix4(malha.matrixWorld);

			const ax = vA.x;
			const ay = vA.y;
			const az = vA.z;
			const bx = vB.x;
			const by = vB.y;
			const bz = vB.z;
			const mx = (ax + bx) * 0.5;
			const my = (ay + by) * 0.5;
			const mz = (az + bz) * 0.5;

			if (ehEmendaCoplanarTopo(ax, ay, az, bx, by, bz)) continue;

			if (papel === 'w') {
				if (ax >= 0.494 && bx >= 0.494) continue;
				if (perto(ax, -0.5) && perto(bx, -0.5) && perto(az, B) && perto(bz, B)) continue;
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, B) && perto(bz, B) && mx < -B + EPS) continue;
				emitir(segW, vistosW, ax, ay, az, bx, by, bz);
			} else if (papel === 'r') {
				if (az >= 0.494 && bz >= 0.494) continue;
				if (pontoNoOmbroDescartadoR(mx, my, mz)) continue;
				if (perto(az, -0.5) && perto(bz, -0.5) && mx < 0.495 && my > -0.495 && my < 0.495) continue;
				emitir(segR, vistosR, ax, ay, az, bx, by, bz);
			} else if (papel === 'fe') {
				if (perto(az, B) && perto(bz, B) && !(perto(ax, -B) && perto(bx, -B))) continue;
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, -B) && perto(bz, -B)) continue;
				emitir(segFE, vistosFE, ax, ay, az, bx, by, bz);
			} else if (papel === 'fd') {
				if (perto(ax, -B) && perto(bx, -B) && !(perto(az, -B) && perto(bz, -B))) continue;
				if (ax >= 0.494 && bx >= 0.494) continue;
				if (ax > B + EPS && bx > B + EPS && my < 0.495) continue;

				const passos = 12;
				for (let s = 0; s < passos; s++) {
					const t0 = s / passos;
					const t1 = (s + 1) / passos;
					const p0x = ax + (bx - ax) * t0;
					const p0y = ay + (by - ay) * t0;
					const p0z = az + (bz - az) * t0;
					const p1x = ax + (bx - ax) * t1;
					const p1y = ay + (by - ay) * t1;
					const p1z = az + (bz - az) * t1;
					const pmx = (p0x + p1x) * 0.5;
					const pmy = (p0y + p1y) * 0.5;
					const pmz = (p0z + p1z) * 0.5;

					const mascarado = pontoEstaADireitaDoR(pmx, pmy, pmz);
					if (!mascarado) {
						emitir(segFD, vistosFD, p0x, p0y, p0z, p1x, p1y, p1z);
					} else if (pmx <= B + EPS && pmz >= -B - EPS && pmy < 0.495) {
						emitir(posMascaraFD, vistosPos, p0x, p0y, p0z, p1x, p1y, p1z);
					}
				}
			}
		}

		edges.dispose();
	};

	pecas.w.updateWorldMatrix(true, true);
	pecas.r.updateWorldMatrix(true, true);
	pecas.quarto.updateWorldMatrix(true, true);

	processarMalha(pecas.w.getObjectByName('malha-w') as THREE.Mesh | null, 'w');
	processarMalha(pecas.r.getObjectByName('malha-r-solido') as THREE.Mesh | null, 'r');
	processarMalha(pecas.quarto.getObjectByName('malha-fundo-esquerda') as THREE.Mesh | null, 'fe');
	processarMalha(pecas.quarto.getObjectByName('malha-fundo-direita') as THREE.Mesh | null, 'fd');

	// Arestas arquitetônicas limpas que fecham o cubo unificado
	emitir(segW, vistosW, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5);
	emitir(segR, vistosR, 0.5, 0.5, 0.16, 0.5, 0.5, -0.5);
	emitir(segR, vistosR, B, 0.5, 0.16, B, 0.5, -B);
	emitir(posMascaraFD, vistosPos, B, -0.5, -B, B, 0.5, -B);

	return { segW, segR, segFE, segFD, posMascaraFD };
}

interface CamadaLine2 {
	obj: LineSegments2;
	geom: LineSegmentsGeometry;
	mat: LineMaterial;
}

function criarCamadaLine2(
	nome: string,
	posicoes: number[],
	cor: string,
	renderOrder: number,
): CamadaLine2 {
	const geom = new LineSegmentsGeometry();
	geom.setPositions(posicoes.length >= 6 ? posicoes : [0, 0, 0, 0, 0, 0]);
	const mat = new LineMaterial({
		color: new THREE.Color(cor).getHex(),
		linewidth: 1.15,
		transparent: true,
		opacity: 0,
		depthTest: true,
		depthWrite: false,
		worldUnits: false,
	});
	mat.resolution.set(1440, 900);
	const obj = new LineSegments2(geom, mat);
	obj.name = nome;
	obj.renderOrder = renderOrder;
	obj.frustumCulled = false;
	return { obj, geom, mat };
}

function calcularRodape(expansao: number, kPorta: number): number[] {
	const bMin = -B - expansao;
	const zP0 = -0.105 - kPorta * expansao;
	const zP1 = 0.155 - kPorta * expansao;
	const xPortaTras = bMin - 0.07;
	const y = -0.499;
	return [
		bMin, y, bMin, bMin, y, zP0,
		bMin, y, zP1, bMin, y, B,
		bMin, y, zP0, xPortaTras, y, zP0,
		bMin, y, zP1, xPortaTras, y, zP1,
		bMin, y, bMin, B, y, bMin,
	];
}

/**
 * Pipeline de linhas 3D em perspectiva com `LineSegments2` adaptado à expansão contínua da sala:
 * - Mantém espessura constante em pixels de tela (nunca estica durante o crescimento da sala).
 * - Atualiza as arestas de fundo-esquerda, fundo-direita e rodapé exatamente pelas mesmas fórmulas
 *   da geometria da sala, preservando 100% da proporção da porta e da janela.
 */
export function criarLinhas3DP1(pecas: PecasCubo): Linhas3DP1 {
	const { segW, segR, segFE, segFD, posMascaraFD } = extrairSegmentosPorPeca(pecas);
	const origFE = new Float32Array(segFE);
	const origFD = new Float32Array(segFD);
	const origPosFD = new Float32Array(posMascaraFD);
	const bufFE = new Float32Array(origFE.length);
	const bufFD = new Float32Array(origFD.length);
	const bufPosFD = new Float32Array(origPosFD.length);

	const grupo = new THREE.Group();
	grupo.name = 'p1-linhas-3d';

	const camW = criarCamadaLine2('p1-linhas-w', segW, CORES.contorno, 2);
	const camR = criarCamadaLine2('p1-linhas-r', segR, CORES.contorno, 2);
	const camFE = criarCamadaLine2('p1-linhas-fe', segFE, CORES.contorno, 2);
	const camFD = criarCamadaLine2('p1-linhas-fd', segFD, CORES.contorno, 2);
	const camPos = criarCamadaLine2('p1-linhas-pos-mascara', posMascaraFD, PARAMETROS_P1.corLinhaInterna, 2);
	const camRodape = criarCamadaLine2('p1-linhas-rodape', calcularRodape(0, 0), PARAMETROS_P1.corLinhaInterna, 2);

	const todasPrincipais = [camW, camR, camFE, camFD];
	const todasCamadas = [...todasPrincipais, camPos, camRodape];
	for (const c of todasCamadas) grupo.add(c.obj);

	const corInicio = new THREE.Color(CORES.contorno);
	const corQuarto = new THREE.Color(PARAMETROS_P1.corLinhaInterna);
	const corTemp = new THREE.Color();

	let ultimaExpansao = 0;
	let ultimoKP = 0;
	let ultimoKJ = 0;

	const atualizarGeometriasExpandidas = (expansao: number, kPorta: number, kJanela: number): void => {
		if (
			Math.abs(expansao - ultimaExpansao) < 1e-7 &&
			kPorta === ultimoKP &&
			kJanela === ultimoKJ
		) {
			return;
		}
		ultimaExpansao = expansao;
		ultimoKP = kPorta;
		ultimoKJ = kJanela;

		// W e R acompanham a escala da parede; LineMaterial mantém espessura fixa em px de tela
		const sWR = 1 + expansao;
		camW.obj.scale.set(sWR, 1, 1);
		camW.obj.position.set(-0.5 * expansao, 0, 0);
		camR.obj.scale.set(1, 1, sWR);
		camR.obj.position.set(0, 0, -0.5 * expansao);

		for (let i = 0; i < origFE.length; i += 3) {
			const [nx, ny, nz] = mapearPontoFundoEsquerda(
				origFE[i],
				origFE[i + 1],
				origFE[i + 2],
				expansao,
				kPorta,
			);
			bufFE[i] = nx;
			bufFE[i + 1] = ny;
			bufFE[i + 2] = nz;
		}
		camFE.geom.setPositions(bufFE);

		for (let i = 0; i < origFD.length; i += 3) {
			const [nx, ny, nz] = mapearPontoFundoDireita(
				origFD[i],
				origFD[i + 1],
				origFD[i + 2],
				expansao,
				kJanela,
			);
			bufFD[i] = nx;
			bufFD[i + 1] = ny;
			bufFD[i + 2] = nz;
		}
		camFD.geom.setPositions(bufFD);

		for (let i = 0; i < origPosFD.length; i += 3) {
			const [nx, ny, nz] = mapearPontoFundoDireita(
				origPosFD[i],
				origPosFD[i + 1],
				origPosFD[i + 2],
				expansao,
				kJanela,
			);
			bufPosFD[i] = nx;
			bufPosFD[i + 1] = ny;
			bufPosFD[i + 2] = nz;
		}
		camPos.geom.setPositions(bufPosFD);

		camRodape.geom.setPositions(calcularRodape(expansao, kPorta));
	};

	const atualizar: Linhas3DP1['atualizar'] = ({
		largura,
		altura,
		escalaCubo,
		opacidadeContorno,
		fatorEspessura,
		suavizacaoCor,
		opacidadeRodape,
		mostrarPosMascara,
		modoTopo,
		expansaoSala,
		kPorta,
		kJanela,
	}) => {
		const w = Math.max(1, largura);
		const h = Math.max(1, altura);
		for (const c of todasCamadas) {
			c.mat.resolution.set(w, h);
		}

		atualizarGeometriasExpandidas(expansaoSala, kPorta, kJanela);

		const escala = Math.min(w, h) / REFERENCIA_PX;
		const fator = Math.max(0.01, escalaCubo);
		const espLogo =
			fator > 1
				? Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala * fator)
				: Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala) * fator;
		const espQuarto = PARAMETROS_P1.espessuraLinhaQuartoPx;
		const espAtual = modoTopo ? 1.25 : espQuarto + (espLogo - espQuarto) * fatorEspessura;

		corTemp.copy(corInicio).lerp(corQuarto, modoTopo ? 1 : suavizacaoCor);

		const opPrinc = modoTopo ? 0.55 : opacidadeContorno;
		for (const c of todasPrincipais) {
			c.mat.linewidth = espAtual;
			c.mat.color.copy(corTemp);
			c.mat.opacity = opPrinc;
			c.obj.visible = opPrinc > 0.004;
		}

		const opPos = modoTopo ? 0.55 : mostrarPosMascara ? opacidadeContorno : 0;
		camPos.mat.linewidth = modoTopo ? 1.25 : espQuarto;
		camPos.mat.color.copy(corQuarto);
		camPos.mat.opacity = opPos;
		camPos.obj.visible = opPos > 0.004;

		const opRod = modoTopo ? 0.55 : opacidadeRodape;
		camRodape.mat.linewidth = modoTopo ? 1.25 : espQuarto;
		camRodape.mat.color.copy(corQuarto);
		camRodape.mat.opacity = opRod;
		camRodape.obj.visible = opRod > 0.004;
	};

	const destruir = (): void => {
		for (const c of todasCamadas) {
			c.geom.dispose();
			c.mat.dispose();
		}
	};

	return { grupo, atualizar, destruir };
}
