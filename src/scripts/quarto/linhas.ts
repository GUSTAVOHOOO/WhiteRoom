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
import { mapearPontoFundoDireita, mapearPontoFundoEsquerda } from './geometria';
import {
	BORDA_INTERNA,
	PARAMETROS_QUARTO,
	PORTA_Z_BASE_MAX,
	PORTA_Z_BASE_MIN,
} from './parametros';

export interface Linhas3DQuarto {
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
		expansaoQuarto: number;
	}) => void;
	destruir: () => void;
}

const EPS = 0.0045;
const B = BORDA_INTERNA;

function perto(a: number, b: number, tol = EPS): boolean {
	return Math.abs(a - b) <= tol;
}

function chavePonto(x: number, y: number, z: number): string {
	const q = (v: number): number => Math.round(v * 2000);
	return `${q(x)},${q(y)},${q(z)}`;
}

function chaveSegmento(
	ax: number,
	ay: number,
	az: number,
	bx: number,
	by: number,
	bz: number,
): string {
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

	const processarMalha = (malha: THREE.Mesh | null, papel: 'w' | 'r' | 'fe' | 'fd'): void => {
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
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, B) && perto(bz, B) && mx < -B + EPS)
					continue;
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

				// Funde trechos contíguos da mesma classificação (sem fatiar arestas retas em 12 emendas)
				const passos = 12;
				let modoAtual: 'nenhum' | 'fd' | 'pos' = 'nenhum';
				let inicioT = 0;

				const descarregarTrecho = (fimT: number): void => {
					if (modoAtual === 'nenhum' || fimT <= inicioT) return;
					const p0x = ax + (bx - ax) * inicioT;
					const p0y = ay + (by - ay) * inicioT;
					const p0z = az + (bz - az) * inicioT;
					const p1x = ax + (bx - ax) * fimT;
					const p1y = ay + (by - ay) * fimT;
					const p1z = az + (bz - az) * fimT;
					if (modoAtual === 'fd') {
						emitir(segFD, vistosFD, p0x, p0y, p0z, p1x, p1y, p1z);
					} else {
						emitir(posMascaraFD, vistosPos, p0x, p0y, p0z, p1x, p1y, p1z);
					}
				};

				for (let s = 0; s < passos; s++) {
					const t0 = s / passos;
					const t1 = (s + 1) / passos;
					const tm = (t0 + t1) * 0.5;
					const pmx = ax + (bx - ax) * tm;
					const pmy = ay + (by - ay) * tm;
					const pmz = az + (bz - az) * tm;

					const mascarado = pontoEstaADireitaDoR(pmx, pmy, pmz);
					const proximoModo: 'nenhum' | 'fd' | 'pos' = !mascarado
						? 'fd'
						: pmx <= B + EPS && pmz >= -B - EPS && pmy < 0.495
							? 'pos'
							: 'nenhum';

					if (proximoModo !== modoAtual) {
						descarregarTrecho(t0);
						modoAtual = proximoModo;
						inicioT = t0;
					}
				}
				descarregarTrecho(1);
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
		linewidth: PARAMETROS_QUARTO.espessuraLinhaQuartoPx,
		transparent: true,
		opacity: 0,
		depthTest: true,
		depthWrite: false,
		worldUnits: false,
		// Guarda de stencil por sub-amostra MSAA: evita dupla mistura de opacidade
		// nas calotas arredondadas onde duas ou mais arestas se encontram (zero pontinhos em dpr 3).
		stencilWrite: true,
		stencilRef: 1,
		stencilFunc: THREE.NotEqualStencilFunc,
		stencilFail: THREE.KeepStencilOp,
		stencilZFail: THREE.KeepStencilOp,
		stencilZPass: THREE.ReplaceStencilOp,
	});
	mat.resolution.set(1440, 900);
	const obj = new LineSegments2(geom, mat);
	obj.name = nome;
	obj.renderOrder = renderOrder;
	obj.frustumCulled = false;
	return { obj, geom, mat };
}

function calcularRodape(expansao: number): number[] {
	const kPorta = PARAMETROS_QUARTO.kPorta;
	const bMin = -B - expansao;
	const zP0 = PORTA_Z_BASE_MIN - kPorta * expansao;
	const zP1 = PORTA_Z_BASE_MAX - kPorta * expansao;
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

export function criarLinhas3DQuarto(pecas: PecasCubo): Linhas3DQuarto {
	const { segW, segR, segFE, segFD, posMascaraFD } = extrairSegmentosPorPeca(pecas);
	const origFE = new Float32Array(segFE);
	const origFD = new Float32Array(segFD);
	const origPosFD = new Float32Array(posMascaraFD);
	const bufFE = new Float32Array(origFE.length);
	const bufFD = new Float32Array(origFD.length);
	const bufPosFD = new Float32Array(origPosFD.length);

	const grupo = new THREE.Group();
	grupo.name = 'quarto-linhas-3d';

	const camW = criarCamadaLine2('quarto-linhas-w', segW, CORES.contorno, 2);
	const camR = criarCamadaLine2('quarto-linhas-r', segR, CORES.contorno, 2);
	const camFE = criarCamadaLine2('quarto-linhas-fe', segFE, CORES.contorno, 2);
	const camFD = criarCamadaLine2('quarto-linhas-fd', segFD, CORES.contorno, 2);
	const camPos = criarCamadaLine2(
		'quarto-linhas-pos-mascara',
		posMascaraFD,
		PARAMETROS_QUARTO.corLinhaInterna,
		2,
	);
	const camRodape = criarCamadaLine2(
		'quarto-linhas-rodape',
		calcularRodape(0),
		PARAMETROS_QUARTO.corLinhaInterna,
		2,
	);

	const todasPrincipais = [camW, camR, camFE, camFD];
	const todasCamadas = [...todasPrincipais, camPos, camRodape];
	for (const c of todasCamadas) grupo.add(c.obj);

	const corInicio = new THREE.Color(CORES.contorno);
	const corQuarto = new THREE.Color(PARAMETROS_QUARTO.corLinhaInterna);
	const corTemp = new THREE.Color();

	let ultimaExpansao = 0;

	const atualizarGeometriasExpandidas = (expansao: number): void => {
		if (Math.abs(expansao - ultimaExpansao) < 1e-7) return;
		ultimaExpansao = expansao;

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
			);
			bufPosFD[i] = nx;
			bufPosFD[i + 1] = ny;
			bufPosFD[i + 2] = nz;
		}
		camPos.geom.setPositions(bufPosFD);

		camRodape.geom.setPositions(calcularRodape(expansao));
	};

	const atualizar: Linhas3DQuarto['atualizar'] = ({
		largura,
		altura,
		escalaCubo,
		opacidadeContorno,
		fatorEspessura,
		suavizacaoCor,
		opacidadeRodape,
		mostrarPosMascara,
		expansaoQuarto,
	}) => {
		const w = Math.max(1, largura);
		const h = Math.max(1, altura);
		for (const c of todasCamadas) {
			c.mat.resolution.set(w, h);
		}

		atualizarGeometriasExpandidas(expansaoQuarto);

		const escala = Math.min(w, h) / REFERENCIA_PX;
		const fator = Math.max(0.01, escalaCubo);
		const espLogo =
			fator > 1
				? Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala * fator)
				: Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala) * fator;
		const espQuarto = PARAMETROS_QUARTO.espessuraLinhaQuartoPx;
		const espAtual = espQuarto + (espLogo - espQuarto) * fatorEspessura;

		corTemp.copy(corInicio).lerp(corQuarto, suavizacaoCor);

		for (const c of todasPrincipais) {
			c.mat.linewidth = espAtual;
			c.mat.color.copy(corTemp);
			c.mat.opacity = opacidadeContorno;
			c.obj.visible = opacidadeContorno > 0.004;
		}

		const opPos = mostrarPosMascara ? opacidadeContorno : 0;
		camPos.mat.linewidth = espQuarto;
		camPos.mat.color.copy(corQuarto);
		camPos.mat.opacity = opPos;
		camPos.obj.visible = opPos > 0.004;

		camRodape.mat.linewidth = espQuarto;
		camRodape.mat.color.copy(corQuarto);
		camRodape.mat.opacity = opacidadeRodape;
		camRodape.obj.visible = opacidadeRodape > 0.004;
	};

	const destruir = (): void => {
		for (const c of todasCamadas) {
			c.geom.dispose();
			c.mat.dispose();
		}
	};

	return { grupo, atualizar, destruir };
}
