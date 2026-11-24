import * as THREE from 'three';
import { calcularEscalaEnquadramento } from '../splash/cena/camera';
import {
	AZIMUTE_RAD,
	CENTRO_CUBO_X_PX,
	CENTRO_CUBO_Y_PX,
	ELEVACAO_RAD,
	ESPESSURA_PAREDE,
	FRUSTUM_CUBO,
	REFERENCIA_PX,
} from '../splash/cena/constantes';
import {
	calcularDirecaoSolFinal,
	type ModoSalaP1,
	obterPresetSala,
	PARAMETROS_P1,
	SALA_PADRAO_P1,
} from './parametros';

export const BORDA_INTERNA = 0.5 - ESPESSURA_PAREDE; // 0.365

export interface ParametrosEnquadramentoOrtho {
	largura: number;
	altura: number;
	escalaEnquadramento: number;
	lado: number;
	meiaLargura: number;
	meiaAltura: number;
	larguraFrustum: number;
	alturaFrustum: number;
	deslocamentoX: number;
	deslocamentoY: number;
}

export interface EstadoCameraEntrada {
	t: number;
	u: number;
	sala: ModoSalaP1;
	fovGraus: number;
	fovInicialGraus: number;
	fovFinalGraus: number;
	pitchGraus: number;
	yawGraus: number;
	rollGraus: number;
	distanciaFoco: number;
	sCam: number;
	yCam: number;
	posicao: THREE.Vector3;
	quaternion: THREE.Quaternion;
	near: number;
	far: number;
	offsetWeight: number;
	viewOffsetX: number;
	viewOffsetY: number;
	folgaSolidos: number;
	opacidadeHlr: number;
	opacidadeLine2: number;
	fatorEspessuraLine2: number;
	suavizacaoCorLine2: number;
	opacidadePiso: number;
	misturaMateriais: number;
	mascaraDireitaRAtiva: boolean;
	direcaoSol: THREE.Vector3;
	progressoSol: number;
	expansaoSala: number;
	progressoCrescimento: number;
	bordaMinInterna: number;
	bordaMaxInterna: number;
	zPortaCentro: number;
	xJanelaCentro: number;
	fatorProjetorFino: number;
}

interface CaixaSolida {
	min: readonly [number, number, number];
	max: readonly [number, number, number];
}

export function smootherstep(x: number): number {
	const t = Math.max(0, Math.min(1, x));
	return t * t * t * (t * (t * 6 - 15) + 10);
}

export function clamp01(x: number): number {
	return Math.max(0, Math.min(1, x));
}

export function calcularEnquadramentoOrtho(
	largura: number,
	altura: number,
): ParametrosEnquadramentoOrtho {
	const w = Math.max(1, largura);
	const h = Math.max(1, altura);
	const escalaEnquadramento = calcularEscalaEnquadramento(w, h);
	const lado = Math.round(Math.min(w, h) * escalaEnquadramento);
	const meiaLargura = (FRUSTUM_CUBO / 2) * (w / lado);
	const meiaAltura = (FRUSTUM_CUBO / 2) * (h / lado);
	const deslocamentoX = ((REFERENCIA_PX / 2 - CENTRO_CUBO_X_PX) / REFERENCIA_PX) * FRUSTUM_CUBO;
	const deslocamentoY = ((CENTRO_CUBO_Y_PX - REFERENCIA_PX / 2) / REFERENCIA_PX) * FRUSTUM_CUBO;

	return {
		largura: w,
		altura: h,
		escalaEnquadramento,
		lado,
		meiaLargura,
		meiaAltura,
		larguraFrustum: 2 * meiaLargura,
		alturaFrustum: 2 * meiaAltura,
		deslocamentoX,
		deslocamentoY,
	};
}

export function calcularFovInicialGraus(largura: number, altura: number, dpr: number): number {
	const p = calcularEnquadramentoOrtho(largura, altura);
	const pxPorUnidadeFisico = (p.lado * Math.max(1, dpr)) / FRUSTUM_CUBO;
	const maxTanMetade = (0.18 * p.alturaFrustum) / (2 * 0.42 * pxPorUnidadeFisico);
	const fovGraus = THREE.MathUtils.radToDeg(2 * Math.atan(maxTanMetade));
	return Math.max(0.08, Math.min(0.45, fovGraus));
}

function distanciaParaCaixa(px: number, py: number, pz: number, b: CaixaSolida): number {
	const dx = Math.max(b.min[0] - px, 0, px - b.max[0]);
	const dy = Math.max(b.min[1] - py, 0, py - b.max[1]);
	const dz = Math.max(b.min[2] - pz, 0, pz - b.max[2]);
	if (dx === 0 && dy === 0 && dz === 0) {
		const pen = Math.min(
			px - b.min[0],
			b.max[0] - px,
			py - b.min[1],
			b.max[1] - py,
			pz - b.min[2],
			b.max[2] - pz,
		);
		return -pen;
	}
	return Math.hypot(dx, dy, dz);
}

/**
 * Calcula a menor distância assinada da câmera aos sólidos do Quarto no estado atual de expansão.
 * Valores positivos indicam folga externa/interna sem atravessar nenhuma parede ou piso.
 */
export function calcularFolgaSolidos(pos: THREE.Vector3, expansaoSala = 0): number {
	const e = Math.max(0, expansaoSala);
	const caixas: readonly CaixaSolida[] = [
		{ min: [-0.5 - e, -0.5, BORDA_INTERNA], max: [0.5, 0.5, 0.5] }, // Parede W
		{ min: [BORDA_INTERNA, -0.5, -0.5 - e], max: [0.5, 0.5, 0.5] }, // Parede R
		{ min: [-0.5 - e, -0.5, -0.5 - e], max: [-BORDA_INTERNA - e, 0.5, BORDA_INTERNA] }, // Fundo-esquerda
		{ min: [-BORDA_INTERNA - e, -0.5, -0.5 - e], max: [0.5, 0.5, -BORDA_INTERNA - e] }, // Fundo-direita
		{ min: [-0.5 - e, -0.55, -0.5 - e], max: [0.5, -0.5, 0.5] }, // Piso
	];

	let menor = Infinity;
	for (const caixa of caixas) {
		const d = distanciaParaCaixa(pos.x, pos.y, pos.z, caixa);
		if (d < menor) menor = d;
	}
	return menor;
}

const SOL_FINAL_CACHE = calcularDirecaoSolFinal();

/**
 * Interpola a direção do sol em arco esférico suave (SLERP geodésico) da splash até o sol final.
 */
export function avaliarDirecaoSol(tSeg: number): { direcao: THREE.Vector3; progresso: number } {
	const u = clamp01(tSeg / PARAMETROS_P1.duracaoEntradaS);
	const s = smootherstep((u - 0.08) / 0.87);
	const inicio = PARAMETROS_P1.solSplashRaw;
	const fim = SOL_FINAL_CACHE;

	const dot = THREE.MathUtils.clamp(inicio.dot(fim), -1, 1);
	const omega = Math.acos(dot);
	const direcao = new THREE.Vector3();
	if (omega < 1e-5) {
		direcao.copy(fim);
	} else {
		const sinO = Math.sin(omega);
		const a = Math.sin((1 - s) * omega) / sinO;
		const b = Math.sin(s * omega) / sinO;
		direcao
			.set(inicio.x * a + fim.x * b, inicio.y * a + fim.y * b, inicio.z * a + fim.z * b)
			.normalize();
	}
	return { direcao, progresso: s };
}

/**
 * Avalia o estado completo da câmera, projeção, expansão da sala, camadas e sol em `tSeg ∈ [0, 1.5]`.
 */
export function avaliarEntradaP1(
	tSeg: number,
	largura: number,
	altura: number,
	dpr: number,
	sala: ModoSalaP1 = SALA_PADRAO_P1,
): EstadoCameraEntrada {
	const t = Math.max(0, Math.min(PARAMETROS_P1.duracaoEntradaS, tSeg));
	const u = t / PARAMETROS_P1.duracaoEntradaS;
	const preset = obterPresetSala(sala);

	const p = calcularEnquadramentoOrtho(largura, altura);
	const retrato = altura > largura;
	const fovInicialGraus = calcularFovInicialGraus(largura, altura, dpr);
	const fovFinalGraus = retrato ? preset.fovFinalRetratoGraus : preset.fovFinalPaisagemGraus;

	const tan0 = Math.tan(THREE.MathUtils.degToRad(fovInicialGraus / 2));
	const tan1 = Math.tan(THREE.MathUtils.degToRad(fovFinalGraus / 2));

	const cFinal = BORDA_INTERNA - preset.folgaFinal;
	const sFinal = cFinal * Math.SQRT2;
	const yFinal = -0.5 + preset.hOlhosFinal;
	const pitchFinalRad = THREE.MathUtils.degToRad(preset.pitchFinalGraus);
	const dFinal = PARAMETROS_P1.distanciaFocoFinal;

	const sTFinal = sFinal - dFinal * Math.cos(pitchFinalRad);
	const yTFinal = yFinal - dFinal * Math.sin(pitchFinalRad);
	const hFocoFinal = 2 * dFinal * tan1;

	// 1. Abertura de perspectiva via tan(fov/2)
	const sFov = smootherstep(u / 0.9);
	const sTan = Math.pow(0.95 * sFov + 0.05 * smootherstep(u), 1.38);
	const tanMetade = tan0 + (tan1 - tan0) * sTan;
	const fovGraus = THREE.MathUtils.radToDeg(2 * Math.atan(tanMetade));

	// 2. Altura visível no plano de foco (dolly zoom)
	const sZoom = smootherstep((u - 0.08) / 0.88);
	const hFoco = p.alturaFrustum * Math.pow(hFocoFinal / p.alturaFrustum, sZoom);
	const distanciaFoco = hFoco / (2 * tanMetade);

	// 3. Inclinação (pitch): constante em 33,37° sobre a quina, levantando no fim da descida
	const sPitch = smootherstep((u - 0.7) / 0.3);
	const pitchRad = ELEVACAO_RAD + (pitchFinalRad - ELEVACAO_RAD) * sPitch;
	const pitchGraus = THREE.MathUtils.radToDeg(pitchRad);

	// 4. Alvo T(u) com arco suave por cima da quina frontal (+0,5, +0,5, +0,5)
	const sTMoveS = smootherstep((u - 0.16) / 0.54);
	const sTMoveY = smootherstep((u - 0.7) / 0.3);
	const arcBell = Math.sin(Math.PI * smootherstep((u - 0.3) / 0.66));
	const yArc = 0.405 * arcBell * arcBell;
	const sT = sTFinal * sTMoveS;
	const yT = yTFinal * sTMoveY + yArc;

	// 5. Posição da câmera no plano diagonal X = Z (azimute 45° fixo, roll 0° fixo)
	const sCam = sT + distanciaFoco * Math.cos(pitchRad);
	const yCam = yT + distanciaFoco * Math.sin(pitchRad);
	const posicao = new THREE.Vector3(sCam / Math.SQRT2, yCam, sCam / Math.SQRT2);

	const euler = new THREE.Euler(-pitchRad, AZIMUTE_RAD, 0, 'YXZ');
	const quaternion = new THREE.Quaternion().setFromEuler(euler);

	// 6. Expansão contínua da planta da sala (ancorada na quina frontal +0,5; paredes do fundo recuam)
	const progressoCrescimento = smootherstep(
		(t - PARAMETROS_P1.crescimentoInicioS) /
			(PARAMETROS_P1.crescimentoFimS - PARAMETROS_P1.crescimentoInicioS),
	);
	const expansaoSala = preset.expansaoFinal * progressoCrescimento;
	const bordaMinInterna = -BORDA_INTERNA - expansaoSala;
	const bordaMaxInterna = BORDA_INTERNA;
	const zPortaCentro = 0.025 - preset.kPorta * expansaoSala;
	const xJanelaCentro = 0.0 - preset.kJanela * expansaoSala;

	// 7. Ajuste dinâmico de near/far cobrindo a sala no tamanho atual
	const frente = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
	let zMin = Infinity;
	let zMax = -Infinity;
	const minExt = -0.55 - expansaoSala;
	for (const sx of [minExt, 0.55]) {
		for (const sy of [-0.55, 0.55]) {
			for (const sz of [minExt, 0.55]) {
				const z =
					(sx - posicao.x) * frente.x +
					(sy - posicao.y) * frente.y +
					(sz - posicao.z) * frente.z;
				if (z < zMin) zMin = z;
				if (z > zMax) zMax = z;
			}
		}
	}
	const near = Math.max(0.015, zMin - 0.25);
	const far = Math.max(near + 3.0, zMax + 0.8);

	// 8. Frustum assimétrico da splash via setViewOffset nativo
	const offsetWeight = 1 - smootherstep(u / 0.55);
	const viewOffsetX = p.largura * (p.deslocamentoX / p.larguraFrustum) * offsetWeight;
	const viewOffsetY = -p.altura * (p.deslocamentoY / p.alturaFrustum) * offsetWeight;

	// 9. Transições contínuas de linhas, piso, materiais e projetor fino
	const opacidadeHlr =
		t <= PARAMETROS_P1.hlrFadeOutInicioS
			? 1
			: 1 -
				smootherstep(
					(t - PARAMETROS_P1.hlrFadeOutInicioS) /
						(PARAMETROS_P1.hlrFimS - PARAMETROS_P1.hlrFadeOutInicioS),
				);
	const line2FadeIn = smootherstep(t / PARAMETROS_P1.line2FadeInFimS);
	const suavizacaoCorLine2 = smootherstep(
		(t - PARAMETROS_P1.line2SuavizaInicioS) /
			(PARAMETROS_P1.line2SuavizaFimS - PARAMETROS_P1.line2SuavizaInicioS),
	);
	const opacidadeLine2 = line2FadeIn * (1 - 0.58 * suavizacaoCorLine2);
	const fatorEspessuraLine2 =
		1 -
		smootherstep(
			(t - PARAMETROS_P1.line2AfinaInicioS) /
				(PARAMETROS_P1.line2AfinaFimS - PARAMETROS_P1.line2AfinaInicioS),
		);

	const opacidadePiso = smootherstep(
		(t - PARAMETROS_P1.pisoInicioS) / (PARAMETROS_P1.pisoFimS - PARAMETROS_P1.pisoInicioS),
	);
	const misturaMateriais = smootherstep(
		(t - PARAMETROS_P1.materiaisInicioS) /
			(PARAMETROS_P1.materiaisFimS - PARAMETROS_P1.materiaisInicioS),
	);
	const mascaraDireitaRAtiva = t < PARAMETROS_P1.desmascaraDireitaRS;
	const fatorProjetorFino = smootherstep(
		(t - PARAMETROS_P1.projetorAfinaInicioS) /
			(PARAMETROS_P1.projetorAfinaFimS - PARAMETROS_P1.projetorAfinaInicioS),
	);

	const sol = avaliarDirecaoSol(t);

	return {
		t,
		u,
		sala,
		fovGraus,
		fovInicialGraus,
		fovFinalGraus,
		pitchGraus,
		yawGraus: THREE.MathUtils.radToDeg(AZIMUTE_RAD),
		rollGraus: 0,
		distanciaFoco,
		sCam,
		yCam,
		posicao,
		quaternion,
		near,
		far,
		offsetWeight,
		viewOffsetX,
		viewOffsetY,
		folgaSolidos: calcularFolgaSolidos(posicao, expansaoSala),
		opacidadeHlr,
		opacidadeLine2,
		fatorEspessuraLine2,
		suavizacaoCorLine2,
		opacidadePiso,
		misturaMateriais,
		mascaraDireitaRAtiva,
		direcaoSol: sol.direcao,
		progressoSol: sol.progresso,
		expansaoSala,
		progressoCrescimento,
		bordaMinInterna,
		bordaMaxInterna,
		zPortaCentro,
		xJanelaCentro,
		fatorProjetorFino,
	};
}

export function aplicarEstadoNaCameraPerspectiva(
	camera: THREE.PerspectiveCamera,
	estado: EstadoCameraEntrada,
	largura: number,
	altura: number,
): void {
	const w = Math.max(1, largura);
	const h = Math.max(1, altura);
	camera.fov = estado.fovGraus;
	camera.aspect = w / h;
	camera.near = estado.near;
	camera.far = estado.far;
	camera.position.copy(estado.posicao);
	camera.quaternion.copy(estado.quaternion);

	if (estado.offsetWeight > 1e-6) {
		camera.setViewOffset(w, h, estado.viewOffsetX, estado.viewOffsetY, w, h);
	} else {
		camera.clearViewOffset();
	}
	camera.updateMatrixWorld(true);
	camera.updateProjectionMatrix();
}

export function obterVerticesReferenciaSala(
	expansaoSala: number,
	zPortaCentro: number,
	xJanelaCentro: number,
): ReadonlyArray<{ nome: string; pos: THREE.Vector3 }> {
	const bMin = -BORDA_INTERNA - expansaoSala;
	const centro = (bMin + BORDA_INTERNA) * 0.5;
	return [
		{ nome: 'canto-fundo-piso', pos: new THREE.Vector3(bMin, -0.5, bMin) },
		{ nome: 'canto-fundo-topo', pos: new THREE.Vector3(bMin, 0.5, bMin) },
		{ nome: 'porta-lintel', pos: new THREE.Vector3(bMin, 0.175, zPortaCentro) },
		{ nome: 'janela-centro', pos: new THREE.Vector3(xJanelaCentro, 0.175, bMin) },
		{ nome: 'piso-centro', pos: new THREE.Vector3(centro, -0.5, centro) },
	];
}

export const VERTICES_REFERENCIA_P1 = obterVerticesReferenciaSala(0, 0.025, 0);
