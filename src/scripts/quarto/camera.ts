import * as THREE from 'three';
import { calcularEscalaEnquadramento } from '../splash/cena/camera';
import {
	AZIMUTE_RAD,
	CENTRO_CUBO_X_PX,
	CENTRO_CUBO_Y_PX,
	ELEVACAO_RAD,
	FRUSTUM_CUBO,
	REFERENCIA_PX,
} from '../splash/cena/constantes';
import { BORDA_INTERNA, calcularDirecaoSolFinal, PARAMETROS_QUARTO } from './parametros';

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

export interface EstadoCameraQuarto {
	t: number;
	u: number;
	fovGraus: number;
	fovInicialGraus: number;
	fovFinalGraus: number;
	pitchGraus: number;
	yawGraus: number;
	rollGraus: number;
	distanciaFoco: number;
	posicao: THREE.Vector3;
	quaternion: THREE.Quaternion;
	near: number;
	far: number;
	offsetWeight: number;
	viewOffsetX: number;
	viewOffsetY: number;
	opacidadeHlr: number;
	opacidadeConstrucao: number;
	opacidadeLine2: number;
	fatorEspessuraLine2: number;
	suavizacaoCorLine2: number;
	opacidadePiso: number;
	tomSalaPiso: number;
	misturaMateriais: number;
	mascaraDireitaRAtiva: boolean;
	pesoMascaraDireitaR: number;
	direcaoSol: THREE.Vector3;
	progressoSol: number;
	expansaoQuarto: number;
	progressoCrescimento: number;
	bordaMinInterna: number;
	bordaMaxInterna: number;
	zPortaCentro: number;
	xJanelaCentro: number;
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

export function calcularFovInicialGraus(largura: number, altura: number, dpr = 1): number {
	const p = calcularEnquadramentoOrtho(largura, altura);
	const pxPorUnidadeFisico = (p.lado * Math.max(1, dpr)) / FRUSTUM_CUBO;
	const maxTanMetade = (0.18 * p.alturaFrustum) / (2 * 0.42 * pxPorUnidadeFisico);
	const fovGraus = THREE.MathUtils.radToDeg(2 * Math.atan(maxTanMetade));
	return Math.max(0.08, Math.min(0.45, fovGraus));
}

const SOL_FINAL_CACHE = calcularDirecaoSolFinal();

export function avaliarDirecaoSol(tSeg: number): { direcao: THREE.Vector3; progresso: number } {
	const u = clamp01(tSeg / PARAMETROS_QUARTO.duracaoEntradaS);
	const s = smootherstep((u - 0.08) / 0.87);
	const inicio = PARAMETROS_QUARTO.solSplash;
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
 * Trajetória determinística de entrada no Quarto (`t ∈ [0, 1,5]` s):
 * passa de ortográfica para perspectiva sobre a quina frontal, desce pelo topo aberto
 * e pousa na altura dos olhos (1,60 m) com a planta expandida para 9,66 × 9,66 m.
 */
export function avaliar(
	tSeg: number,
	largura: number,
	altura: number,
	dpr = 1,
): EstadoCameraQuarto {
	const t = Math.max(0, Math.min(PARAMETROS_QUARTO.duracaoEntradaS, tSeg));
	const u = t / PARAMETROS_QUARTO.duracaoEntradaS;

	const p = calcularEnquadramentoOrtho(largura, altura);
	const retrato = altura > largura;
	const fovInicialGraus = calcularFovInicialGraus(largura, altura, dpr);
	const fovFinalGraus = retrato
		? PARAMETROS_QUARTO.fovFinalRetratoGraus
		: PARAMETROS_QUARTO.fovFinalPaisagemGraus;

	const tan0 = Math.tan(THREE.MathUtils.degToRad(fovInicialGraus / 2));
	const tan1 = Math.tan(THREE.MathUtils.degToRad(fovFinalGraus / 2));

	const cFinal = BORDA_INTERNA - PARAMETROS_QUARTO.folgaFinal;
	const sFinal = cFinal * Math.SQRT2;
	const yFinal = -0.5 + PARAMETROS_QUARTO.alturaOlhosFinal;
	const pitchFinalRad = THREE.MathUtils.degToRad(PARAMETROS_QUARTO.pitchFinalGraus);
	const dFinal = PARAMETROS_QUARTO.distanciaFocoFinal;

	const sTFinal = sFinal - dFinal * Math.cos(pitchFinalRad);
	const yTFinal = yFinal - dFinal * Math.sin(pitchFinalRad);
	const hFocoFinal = 2 * dFinal * tan1;

	const sFov = smootherstep(u / 0.9);
	const sTan = Math.pow(0.95 * sFov + 0.05 * smootherstep(u), 1.38);
	const tanMetade = tan0 + (tan1 - tan0) * sTan;
	const fovGraus = THREE.MathUtils.radToDeg(2 * Math.atan(tanMetade));

	const sZoom = smootherstep((u - 0.08) / 0.88);
	const hFoco = p.alturaFrustum * Math.pow(hFocoFinal / p.alturaFrustum, sZoom);
	const distanciaFoco = hFoco / (2 * tanMetade);

	const sPitch = smootherstep((u - 0.7) / 0.3);
	const pitchRad = ELEVACAO_RAD + (pitchFinalRad - ELEVACAO_RAD) * sPitch;
	const pitchGraus = THREE.MathUtils.radToDeg(pitchRad);

	const sTMoveS = smootherstep((u - 0.16) / 0.54);
	const sTMoveY = smootherstep((u - 0.7) / 0.3);
	const arcBell = Math.sin(Math.PI * smootherstep((u - 0.3) / 0.66));
	const yArc = 0.405 * arcBell * arcBell;
	const sT = sTFinal * sTMoveS;
	const yT = yTFinal * sTMoveY + yArc;

	const sCam = sT + distanciaFoco * Math.cos(pitchRad);
	const yCam = yT + distanciaFoco * Math.sin(pitchRad);
	const posicao = new THREE.Vector3(sCam / Math.SQRT2, yCam, sCam / Math.SQRT2);

	const euler = new THREE.Euler(-pitchRad, AZIMUTE_RAD, 0, 'YXZ');
	const quaternion = new THREE.Quaternion().setFromEuler(euler);

	const progressoCrescimento = smootherstep(
		(t - PARAMETROS_QUARTO.crescimentoInicioS) /
			(PARAMETROS_QUARTO.crescimentoFimS - PARAMETROS_QUARTO.crescimentoInicioS),
	);
	const expansaoQuarto = PARAMETROS_QUARTO.expansaoFinal * progressoCrescimento;
	const bordaMinInterna = -BORDA_INTERNA - expansaoQuarto;
	const bordaMaxInterna = BORDA_INTERNA;
	const zPortaCentro = 0.025 - PARAMETROS_QUARTO.kPorta * expansaoQuarto;
	const xJanelaCentro = -PARAMETROS_QUARTO.kJanela * expansaoQuarto;

	const frente = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
	let zMin = Infinity;
	let zMax = -Infinity;
	const minExt = -0.55 - expansaoQuarto;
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

	const offsetWeight = 1 - smootherstep(u / 0.55);
	const viewOffsetX = p.largura * (p.deslocamentoX / p.larguraFrustum) * offsetWeight;
	const viewOffsetY = -p.altura * (p.deslocamentoY / p.alturaFrustum) * offsetWeight;

	const opacidadeHlr =
		t <= PARAMETROS_QUARTO.hlrFadeOutInicioS
			? 1
			: 1 -
				smootherstep(
					(t - PARAMETROS_QUARTO.hlrFadeOutInicioS) /
						(PARAMETROS_QUARTO.hlrFimS - PARAMETROS_QUARTO.hlrFadeOutInicioS),
				);
	const opacidadeConstrucao =
		t <= PARAMETROS_QUARTO.construcaoFadeOutInicioS
			? 1
			: 1 -
				smootherstep(
					(t - PARAMETROS_QUARTO.construcaoFadeOutInicioS) /
						(PARAMETROS_QUARTO.construcaoFimS - PARAMETROS_QUARTO.construcaoFadeOutInicioS),
				);
	const line2FadeIn = smootherstep(t / PARAMETROS_QUARTO.line2FadeInFimS);
	const suavizacaoCorLine2 = smootherstep(
		(t - PARAMETROS_QUARTO.line2SuavizaInicioS) /
			(PARAMETROS_QUARTO.line2SuavizaFimS - PARAMETROS_QUARTO.line2SuavizaInicioS),
	);
	const opacidadeLine2 = line2FadeIn * (1 - 0.58 * suavizacaoCorLine2);
	const fatorEspessuraLine2 =
		1 -
		smootherstep(
			(t - PARAMETROS_QUARTO.line2AfinaInicioS) /
				(PARAMETROS_QUARTO.line2AfinaFimS - PARAMETROS_QUARTO.line2AfinaInicioS),
		);

	const opacidadePiso = smootherstep(
		(t - PARAMETROS_QUARTO.pisoInicioS) /
			(PARAMETROS_QUARTO.pisoFimS - PARAMETROS_QUARTO.pisoInicioS),
	);
	const tomSalaPiso = smootherstep(
		(t - PARAMETROS_QUARTO.pisoTomSalaInicioS) /
			(PARAMETROS_QUARTO.pisoTomSalaFimS - PARAMETROS_QUARTO.pisoTomSalaInicioS),
	);
	const misturaMateriais = smootherstep(
		(t - PARAMETROS_QUARTO.materiaisInicioS) /
			(PARAMETROS_QUARTO.materiaisFimS - PARAMETROS_QUARTO.materiaisInicioS),
	);
	const mascaraDireitaRAtiva = posicao.x > 0.501;
	const pesoMascaraDireitaR = mascaraDireitaRAtiva
		? smootherstep((posicao.x - 0.501) / 0.14)
		: 0;

	const sol = avaliarDirecaoSol(t);

	return {
		t,
		u,
		fovGraus,
		fovInicialGraus,
		fovFinalGraus,
		pitchGraus,
		yawGraus: THREE.MathUtils.radToDeg(AZIMUTE_RAD),
		rollGraus: 0,
		distanciaFoco,
		posicao,
		quaternion,
		near,
		far,
		offsetWeight,
		viewOffsetX,
		viewOffsetY,
		opacidadeHlr,
		opacidadeConstrucao,
		opacidadeLine2,
		fatorEspessuraLine2,
		suavizacaoCorLine2,
		opacidadePiso,
		tomSalaPiso,
		misturaMateriais,
		mascaraDireitaRAtiva,
		pesoMascaraDireitaR,
		direcaoSol: sol.direcao,
		progressoSol: sol.progresso,
		expansaoQuarto,
		progressoCrescimento,
		bordaMinInterna,
		bordaMaxInterna,
		zPortaCentro,
		xJanelaCentro,
	};
}

export function avaliarPoseFinal(
	largura: number,
	altura: number,
	dpr = 1,
): EstadoCameraQuarto {
	return avaliar(PARAMETROS_QUARTO.duracaoEntradaS, largura, altura, dpr);
}

export function aplicarEstadoNaCameraPerspectiva(
	camera: THREE.PerspectiveCamera,
	estado: EstadoCameraQuarto,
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
