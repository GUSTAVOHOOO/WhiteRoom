import * as THREE from 'three';
import { AZIMUTE_RAD } from '../../splash/cena/constantes';
import { avaliarPoseFinal } from '../camera';
import { PARAMETROS_QUARTO } from '../parametros';
import {
	BORDA_MAX_INTERNA_FINAL,
	BORDA_MIN_INTERNA_FINAL,
	METROS_POR_U,
	U_POR_METRO,
	Y_PISO_MUNDO,
	type IdObra,
} from '../vitrines/medidas';
import type { InstanciaVitrine } from '../vitrines/vitrine';
import type {
	AreaUtilQuarto,
	MedidaEnquadramentoObra,
	PoseCameraNavegacao,
} from './tipos';

export const LIMITE_YAW_GRAUS = 35;
export const LIMITE_PITCH_GRAUS = 10;
export const MARGEM_ALVO_MIN_PCT = 5.0;
export const MARGEM_ALVO_MAX_PCT = 8.0;
export const MARGEM_ALVO_IDEAL = 0.065;
export const FOLGA_GATE_METROS = 0.25;
export const MARGEM_PAREDE_METROS = 0.42;

const Y_TETO_MUNDO = 0.5;
const ALTURA_MIN_CAM_M = 0.44;
const MARGEM_TETO_CAM_M = 0.52;

// Scratch reaproveitados (zero alocações no laço de quadro)
const _eulerOlhar = new THREE.Euler(0, 0, 0, 'YXZ');
const _quatOlhar = new THREE.Quaternion();
const _frenteTmp = new THREE.Vector3();
const _projTmp = new THREE.Vector3();
const _rayTmp = new THREE.Raycaster();
const _ndcTmp = new THREE.Vector2();
const _camTeste = new THREE.PerspectiveCamera(64, 1, 0.015, 40);
const _posTeste = new THREE.Vector3();
const _alvoTeste = new THREE.Vector3();

export interface AncoraEtiquetaTela {
	x: number;
	y: number;
	visivel: boolean;
}

const _ancoraEtiquetaScratch: AncoraEtiquetaTela = { x: 0, y: 0, visivel: false };

interface CacheCantosVitrine {
	cx: number;
	cz: number;
	cosR: number;
	sinR: number;
	alturaTotalM: number;
	cantos: readonly THREE.Vector3[];
}

const _cacheCantosTotal = new WeakMap<InstanciaVitrine, CacheCantosVitrine>();

/**
 * Retorna os 8 cantos em mundo da Vitrine em cache por geometria/pose,
 * evitando alocar `THREE.Vector3` por quadro durante arrasto com foco ativo.
 */
export function obterCantosTotalEmCache(inst: InstanciaVitrine): readonly THREE.Vector3[] {
	const obb = inst.obbMundo;
	const existente = _cacheCantosTotal.get(inst);
	if (
		existente &&
		existente.cx === obb.cx &&
		existente.cz === obb.cz &&
		existente.cosR === obb.cosR &&
		existente.sinR === obb.sinR &&
		existente.alturaTotalM === inst.alturaTotalM
	) {
		return existente.cantos;
	}
	const cantos = inst.obterCantosTotalMundo();
	_cacheCantosTotal.set(inst, {
		cx: obb.cx,
		cz: obb.cz,
		cosR: obb.cosR,
		sinR: obb.sinR,
		alturaTotalM: inst.alturaTotalM,
		cantos,
	});
	return cantos;
}

/**
 * Pose exata de chegada do Quarto (t = 1,5 s), preservando posição, alvo e FOV da Q2/Q3.
 */
export function obterPoseChegada(
	largura: number,
	altura: number,
	dpr = 1,
	saida?: PoseCameraNavegacao,
): PoseCameraNavegacao {
	const st = avaliarPoseFinal(largura, altura, dpr);
	_frenteTmp.set(0, 0, -1).applyQuaternion(st.quaternion).normalize();
	if (saida) {
		saida.posicao.copy(st.posicao);
		saida.alvo.copy(st.posicao).addScaledVector(_frenteTmp, PARAMETROS_QUARTO.distanciaFocoFinal);
		saida.fovGraus = st.fovGraus;
		return saida;
	}
	return {
		posicao: st.posicao.clone(),
		alvo: st.posicao.clone().addScaledVector(_frenteTmp, PARAMETROS_QUARTO.distanciaFocoFinal),
		fovGraus: st.fovGraus,
	};
}

/**
 * Limite macio assintótico (sem batente seco), idêntico à sensação da P2.
 */
export function aplicarLimiteMacio(valor: number, limite: number): number {
	if (limite <= 0) return 0;
	const k = 0.72 * limite;
	const absV = Math.abs(valor);
	if (absV <= k) return valor;
	const resto = limite - k;
	const excesso = absV - k;
	return Math.sign(valor) * Math.min(limite, k + resto * Math.tanh(excesso / resto));
}

/**
 * Aplica deslocamento de olhar sobre a pose de chegada sem alocar objetos.
 */
export function aplicarOlharNaChegadaEm(
	poseBase: PoseCameraNavegacao,
	yawOffsetGraus: number,
	pitchOffsetGraus: number,
	saida: PoseCameraNavegacao,
): PoseCameraNavegacao {
	const pitchBaseRad = THREE.MathUtils.degToRad(PARAMETROS_QUARTO.pitchFinalGraus);
	const yawFinal = AZIMUTE_RAD + THREE.MathUtils.degToRad(yawOffsetGraus);
	const pitchFinal = pitchBaseRad - THREE.MathUtils.degToRad(pitchOffsetGraus);

	_eulerOlhar.set(-pitchFinal, yawFinal, 0, 'YXZ');
	_quatOlhar.setFromEuler(_eulerOlhar);
	_frenteTmp.set(0, 0, -1).applyQuaternion(_quatOlhar).normalize();

	saida.posicao.copy(poseBase.posicao);
	saida.alvo.copy(poseBase.posicao).addScaledVector(_frenteTmp, PARAMETROS_QUARTO.distanciaFocoFinal);
	saida.fovGraus = poseBase.fovGraus;
	return saida;
}

/**
 * Distância exata (em unidades de mundo) de um ponto 3D até o volume completo de uma Vitrine
 * (pedestal + base + vidro + Passaporte). Negativa se dentro.
 */
export function distanciaPontoParaVitrineMundo(
	pos: THREE.Vector3,
	inst: InstanciaVitrine,
): number {
	const obb = inst.obbMundo;
	const dx = pos.x - obb.cx;
	const dz = pos.z - obb.cz;
	const lx = dx * obb.cosR - dz * obb.sinR;
	const lz = dx * obb.sinR + dz * obb.cosR;

	const ex = Math.abs(lx) - obb.meiaLargura;
	const ez = Math.abs(lz) - obb.meiaProfundidade;

	const yMin = Y_PISO_MUNDO;
	const yMax = Y_PISO_MUNDO + inst.alturaTotalM * U_POR_METRO;
	let ey: number;
	if (pos.y < yMin) {
		ey = yMin - pos.y;
	} else if (pos.y > yMax) {
		ey = pos.y - yMax;
	} else {
		ey = Math.max(pos.y - yMax, yMin - pos.y);
	}

	if (ex <= 0 && ez <= 0 && ey <= 0) {
		return Math.max(ex, ez, ey);
	}
	return Math.hypot(Math.max(ex, 0), Math.max(ez, 0), Math.max(ey, 0));
}

/**
 * Menor folga da câmera (em metros) em relação às 4 paredes, ao piso e a todas as Vitrines ativas.
 */
export function calcularFolgaCameraMetros(
	pos: THREE.Vector3,
	ativas: readonly InstanciaVitrine[],
): { folgaMetros: number; obstaculo: string; vitrineMaisProxima: InstanciaVitrine | null } {
	const dXMin = pos.x - BORDA_MIN_INTERNA_FINAL;
	const dXMax = BORDA_MAX_INTERNA_FINAL - pos.x;
	const dZMin = pos.z - BORDA_MIN_INTERNA_FINAL;
	const dZMax = BORDA_MAX_INTERNA_FINAL - pos.z;
	const dPiso = pos.y - Y_PISO_MUNDO;
	const folgaSalaU = Math.min(dXMin, dXMax, dZMin, dZMax, dPiso);

	let menorM = folgaSalaU * METROS_POR_U;
	let obstaculo = 'parede-ou-piso';
	let vitrineMaisProxima: InstanciaVitrine | null = null;

	for (let i = 0; i < ativas.length; i++) {
		const inst = ativas[i];
		const dM = distanciaPontoParaVitrineMundo(pos, inst) * METROS_POR_U;
		if (dM < menorM) {
			menorM = dM;
			obstaculo = `vitrine:${inst.spec.id}`;
			vitrineMaisProxima = inst;
		}
	}

	return { folgaMetros: menorM, obstaculo, vitrineMaisProxima };
}

/**
 * Calcula a área útil do palco em CSS px, descontando o header e (no celular/retrato) a barra inferior.
 */
export function calcularAreaUtil(
	largura: number,
	altura: number,
	topoReservadoPx: number,
	baseReservadaPx: number,
): AreaUtilQuarto {
	const w = Math.max(1, largura);
	const h = Math.max(1, altura);
	const topo = Math.max(0, Math.min(h * 0.35, topoReservadoPx));
	const base = Math.max(0, Math.min(h * 0.35, baseReservadaPx));
	return {
		esquerdaPx: 0,
		topoPx: topo,
		larguraPx: w,
		alturaPx: Math.max(80, h - topo - base),
		larguraTotalPx: w,
		alturaTotalPx: h,
	};
}

/**
 * Mede as margens (em % da área útil) e o desalinhamento frontal (em graus) de uma pose em relação à Vitrine.
 */
export function medirEnquadramentoObra(
	inst: InstanciaVitrine,
	pose: PoseCameraNavegacao,
	areaUtil: AreaUtilQuarto,
): MedidaEnquadramentoObra {
	const w = areaUtil.larguraTotalPx;
	const h = areaUtil.alturaTotalPx;
	_camTeste.fov = pose.fovGraus;
	_camTeste.aspect = Math.max(0.25, w / Math.max(1, h));
	_camTeste.near = 0.015;
	_camTeste.far = 40;
	_camTeste.position.copy(pose.posicao);
	_camTeste.lookAt(pose.alvo);
	_camTeste.updateMatrixWorld(true);
	_camTeste.updateProjectionMatrix();

	const cantos = obterCantosTotalEmCache(inst);
	let minX = Infinity;
	let maxX = -Infinity;
	let minY = Infinity;
	let maxY = -Infinity;
	let tudoNaFrente = true;

	for (let i = 0; i < cantos.length; i++) {
		_projTmp.copy(cantos[i]).project(_camTeste);
		if (_projTmp.z < -1 || _projTmp.z > 1) {
			tudoNaFrente = false;
		}
		const sx = (_projTmp.x * 0.5 + 0.5) * w;
		const sy = (0.5 - _projTmp.y * 0.5) * h;
		if (sx < minX) minX = sx;
		if (sx > maxX) maxX = sx;
		if (sy < minY) minY = sy;
		if (sy > maxY) maxY = sy;
	}

	const margemEsqPct = ((minX - areaUtil.esquerdaPx) / areaUtil.larguraPx) * 100;
	const margemDirPct = ((areaUtil.esquerdaPx + areaUtil.larguraPx - maxX) / areaUtil.larguraPx) * 100;
	const margemTopoPct = ((minY - areaUtil.topoPx) / areaUtil.alturaPx) * 100;
	const margemBasePct = ((areaUtil.topoPx + areaUtil.alturaPx - maxY) / areaUtil.alturaPx) * 100;
	const margemMinPct = Math.min(margemEsqPct, margemDirPct, margemTopoPct, margemBasePct);

	// Ângulo horizontal entre (pos - centroVitrine) e normalFrente
	const dx = pose.posicao.x - inst.obbMundo.cx;
	const dz = pose.posicao.z - inst.obbMundo.cz;
	const len = Math.hypot(dx, dz) || 1;
	const dot = THREE.MathUtils.clamp(
		(dx * inst.normalFrente.x + dz * inst.normalFrente.z) / len,
		-1,
		1,
	);
	const anguloFrenteGraus = THREE.MathUtils.radToDeg(Math.acos(dot));

	return {
		margemEsqPct: Number(margemEsqPct.toFixed(2)),
		margemDirPct: Number(margemDirPct.toFixed(2)),
		margemTopoPct: Number(margemTopoPct.toFixed(2)),
		margemBasePct: Number(margemBasePct.toFixed(2)),
		margemMinPct: Number(margemMinPct.toFixed(2)),
		anguloFrenteGraus: Number(anguloFrenteGraus.toFixed(3)),
		inteiraNaAreaUtil: tudoNaFrente && margemMinPct >= 0,
	};
}

/**
 * Calcula a pose de aproximação de frente (0,0° de desvio) para uma Obra,
 * garantindo Vitrine + Passaporte inteiros com margem de 5 a 8% (meta 6,5%) na área útil.
 */
export function calcularPoseAproximacaoObra(
	inst: InstanciaVitrine,
	areaUtil: AreaUtilQuarto,
	ativas: readonly InstanciaVitrine[],
): PoseCameraNavegacao {
	const w = areaUtil.larguraTotalPx;
	const h = areaUtil.alturaTotalPx;
	const aspect = Math.max(0.25, w / Math.max(1, h));
	const retrato = h > w;
	const fovGraus = retrato
		? PARAMETROS_QUARTO.fovFinalRetratoGraus
		: PARAMETROS_QUARTO.fovFinalPaisagemGraus;

	const cantos = obterCantosTotalEmCache(inst);
	const cx = inst.obbMundo.cx;
	const cz = inst.obbMundo.cz;
	const nx = inst.normalFrente.x;
	const nz = inst.normalFrente.z;
	const yCentro = Y_PISO_MUNDO + inst.alturaTotalM * 0.5 * U_POR_METRO;
	const yMinCam = Y_PISO_MUNDO + ALTURA_MIN_CAM_M * U_POR_METRO;
	const yMaxCam = Y_TETO_MUNDO - MARGEM_TETO_CAM_M * U_POR_METRO;
	const yCentroUtilPx = areaUtil.topoPx + areaUtil.alturaPx * 0.5;
	const tanMeioFov = Math.tan(THREE.MathUtils.degToRad(fovGraus * 0.5));

	_camTeste.fov = fovGraus;
	_camTeste.aspect = aspect;
	_camTeste.near = 0.015;
	_camTeste.far = 40;
	_camTeste.updateProjectionMatrix();

	const avaliarDist = (distU: number): { margemMinFrac: number; yAlvo: number; yPos: number } => {
		let yShift = 0;
		let minX = 0;
		let maxX = w;
		let minY = 0;
		let maxY = h;
		let yAlvo = yCentro;
		let yPos = Math.max(yMinCam, Math.min(yMaxCam, yCentro + 0.01));

		for (let iter = 0; iter < 4; iter++) {
			yAlvo = yCentro + yShift;
			yPos = Math.max(yMinCam, Math.min(yMaxCam, yAlvo + 0.01));
			_posTeste.set(cx + nx * distU, yPos, cz + nz * distU);
			_alvoTeste.set(cx, yAlvo, cz);

			_camTeste.position.copy(_posTeste);
			_camTeste.lookAt(_alvoTeste);
			_camTeste.updateMatrixWorld(true);

			minX = Infinity;
			maxX = -Infinity;
			minY = Infinity;
			maxY = -Infinity;
			for (let i = 0; i < cantos.length; i++) {
				_projTmp.copy(cantos[i]).project(_camTeste);
				if (_projTmp.z < -1 || _projTmp.z > 1) {
					return { margemMinFrac: -1, yAlvo, yPos };
				}
				const sx = (_projTmp.x * 0.5 + 0.5) * w;
				const sy = (0.5 - _projTmp.y * 0.5) * h;
				if (sx < minX) minX = sx;
				if (sx > maxX) maxX = sx;
				if (sy < minY) minY = sy;
				if (sy > maxY) maxY = sy;
			}

			const centroProjY = (minY + maxY) * 0.5;
			const erroPx = centroProjY - yCentroUtilPx;
			if (Math.abs(erroPx) < 0.2) break;
			// Se o objeto projeta alto demais (erroPx < 0), subir o alvo desloca o objeto para baixo na tela
			const alturaVisivelU = 2 * distU * tanMeioFov;
			yShift -= (erroPx / h) * alturaVisivelU;
			yShift = THREE.MathUtils.clamp(yShift, -0.35, 0.35);
		}

		const mEsq = (minX - areaUtil.esquerdaPx) / areaUtil.larguraPx;
		const mDir = (areaUtil.esquerdaPx + areaUtil.larguraPx - maxX) / areaUtil.larguraPx;
		const mTopo = (minY - areaUtil.topoPx) / areaUtil.alturaPx;
		const mBase = (areaUtil.topoPx + areaUtil.alturaPx - maxY) / areaUtil.alturaPx;
		return {
			margemMinFrac: Math.min(mEsq, mDir, mTopo, mBase),
			yAlvo,
			yPos,
		};
	};

	const distMinSeguro = (inst.spec.profundidadeVidroM * 0.5 + 0.34) * U_POR_METRO;
	let lo = distMinSeguro;
	let hi = 1.65;
	for (let i = 0; i < 16; i++) {
		const mid = 0.5 * (lo + hi);
		if (avaliarDist(mid).margemMinFrac < MARGEM_ALVO_IDEAL) {
			lo = mid;
		} else {
			hi = mid;
		}
	}
	let distIdeal = 0.5 * (lo + hi);

	// Respeita limite das paredes ao longo da normal (mantém 0,0° de alinhamento frontal)
	const margemParedeU = MARGEM_PAREDE_METROS * U_POR_METRO;
	const minLim = BORDA_MIN_INTERNA_FINAL + margemParedeU;
	const maxLim = BORDA_MAX_INTERNA_FINAL - margemParedeU;
	let distMaxParede = distIdeal;
	if (nx < -1e-6) distMaxParede = Math.min(distMaxParede, (minLim - cx) / nx);
	if (nx > 1e-6) distMaxParede = Math.min(distMaxParede, (maxLim - cx) / nx);
	if (nz < -1e-6) distMaxParede = Math.min(distMaxParede, (minLim - cz) / nz);
	if (nz > 1e-6) distMaxParede = Math.min(distMaxParede, (maxLim - cz) / nz);
	if (distMaxParede < distIdeal) {
		distIdeal = Math.max(distMinSeguro, distMaxParede);
	}

	// Se outra Vitrine ficar muito próxima atrás da câmera, ajusta ao longo da normal dentro da faixa 5-8%
	const resInicial = avaliarDist(distIdeal);
	const posFinal = new THREE.Vector3(cx + nx * distIdeal, resInicial.yPos, cz + nz * distIdeal);
	const alvoFinal = new THREE.Vector3(cx, resInicial.yAlvo, cz);

	const verificarColisaoOutras = (p: THREE.Vector3): number => {
		let menor = Infinity;
		for (let i = 0; i < ativas.length; i++) {
			const outra = ativas[i];
			if (outra.spec.id === inst.spec.id) continue;
			const dM = distanciaPontoParaVitrineMundo(p, outra) * METROS_POR_U;
			if (dM < menor) menor = dM;
		}
		return menor;
	};

	if (verificarColisaoOutras(posFinal) < 0.34) {
		// Tenta aproximar ou afastar levemente mantendo margem >= 5% e ângulo 0,0°
		let melhorDist = distIdeal;
		let melhorFolga = verificarColisaoOutras(posFinal);
		for (const deltaM of [-0.08, -0.14, 0.08, 0.14, -0.2, 0.2]) {
			const candDist = Math.max(distMinSeguro, Math.min(distMaxParede, distIdeal + deltaM * U_POR_METRO));
			const r = avaliarDist(candDist);
			if (r.margemMinFrac < MARGEM_ALVO_MIN_PCT / 100) continue;
			_posTeste.set(cx + nx * candDist, r.yPos, cz + nz * candDist);
			const f = verificarColisaoOutras(_posTeste);
			if (f > melhorFolga) {
				melhorFolga = f;
				melhorDist = candDist;
			}
		}
		if (melhorDist !== distIdeal) {
			const r = avaliarDist(melhorDist);
			posFinal.set(cx + nx * melhorDist, r.yPos, cz + nz * melhorDist);
			alvoFinal.set(cx, r.yAlvo, cz);
		}
	}

	return {
		posicao: posFinal,
		alvo: alvoFinal,
		fovGraus,
	};
}

/**
 * Picking analítico 3D (raio vs OBB completa de cada Vitrine ativa), sem malhas extras e sem alocações.
 * Janela, recortes de W/R e paredes nunca respondem.
 */
export function escolherVitrinePorRaio(
	clientX: number,
	clientY: number,
	rect: DOMRect,
	camera: THREE.PerspectiveCamera,
	ativas: readonly InstanciaVitrine[],
): IdObra | null {
	if (rect.width <= 0 || rect.height <= 0 || ativas.length === 0) return null;
	_ndcTmp.set(
		((clientX - rect.left) / rect.width) * 2 - 1,
		-((clientY - rect.top) / rect.height) * 2 + 1,
	);
	_rayTmp.setFromCamera(_ndcTmp, camera);
	const orig = _rayTmp.ray.origin;
	const dir = _rayTmp.ray.direction;

	// Pequena margem generosa de 3 cm facilita clicar nas arestas finas e no Passaporte
	const folgaU = 0.03 * U_POR_METRO;
	let melhorT = Infinity;
	let melhorId: IdObra | null = null;

	for (let i = 0; i < ativas.length; i++) {
		const inst = ativas[i];
		const obb = inst.obbMundo;
		const dx = orig.x - obb.cx;
		const dz = orig.z - obb.cz;
		const ox = dx * obb.cosR - dz * obb.sinR;
		const oz = dx * obb.sinR + dz * obb.cosR;
		const oy = orig.y;

		const rdx = dir.x * obb.cosR - dir.z * obb.sinR;
		const rdz = dir.x * obb.sinR + dir.z * obb.cosR;
		const rdy = dir.y;

		const hw = obb.meiaLargura + folgaU;
		const hd = obb.meiaProfundidade + folgaU;
		const yMin = Y_PISO_MUNDO;
		const yMax = Y_PISO_MUNDO + inst.alturaTotalM * U_POR_METRO + folgaU;

		let tNear = 0.001;
		let tFar = melhorT;

		// Slab X
		if (Math.abs(rdx) < 1e-8) {
			if (ox < -hw || ox > hw) continue;
		} else {
			let t0 = (-hw - ox) / rdx;
			let t1 = (hw - ox) / rdx;
			if (t0 > t1) {
				const tmp = t0;
				t0 = t1;
				t1 = tmp;
			}
			if (t0 > tNear) tNear = t0;
			if (t1 < tFar) tFar = t1;
			if (tNear > tFar) continue;
		}

		// Slab Y
		if (Math.abs(rdy) < 1e-8) {
			if (oy < yMin || oy > yMax) continue;
		} else {
			let t0 = (yMin - oy) / rdy;
			let t1 = (yMax - oy) / rdy;
			if (t0 > t1) {
				const tmp = t0;
				t0 = t1;
				t1 = tmp;
			}
			if (t0 > tNear) tNear = t0;
			if (t1 < tFar) tFar = t1;
			if (tNear > tFar) continue;
		}

		// Slab Z
		if (Math.abs(rdz) < 1e-8) {
			if (oz < -hd || oz > hd) continue;
		} else {
			let t0 = (-hd - oz) / rdz;
			let t1 = (hd - oz) / rdz;
			if (t0 > t1) {
				const tmp = t0;
				t0 = t1;
				t1 = tmp;
			}
			if (t0 > tNear) tNear = t0;
			if (t1 < tFar) tFar = t1;
			if (tNear > tFar) continue;
		}

		if (tNear < melhorT) {
			melhorT = tNear;
			melhorId = inst.spec.id;
		}
	}

	return melhorId;
}

/**
 * Escolhe a Obra mais central e próxima no quadro atual (na chegada, TraceFarm vence).
 */
export function calcularObraMaisCentralNoQuadro(
	camera: THREE.PerspectiveCamera,
	ativas: readonly InstanciaVitrine[],
): IdObra | null {
	if (ativas.length === 0) return null;
	let melhorId: IdObra = ativas[0].spec.id;
	let melhorScore = Infinity;

	for (let i = 0; i < ativas.length; i++) {
		const inst = ativas[i];
		_projTmp.copy(inst.centroMundo).project(camera);
		if (_projTmp.z < -1 || _projTmp.z > 1) continue;
		const distCentro = Math.hypot(_projTmp.x, _projTmp.y * 0.45);
		const distCam = camera.position.distanceTo(inst.centroMundo);
		const score = distCentro + distCam * 0.14;
		if (score < melhorScore) {
			melhorScore = score;
			melhorId = inst.spec.id;
		}
	}
	return melhorId;
}

/**
 * Projeta uma âncora segura em CSS px acima da Vitrine (nunca cobrindo vidro nem Passaporte)
 * para posicionar o rótulo discreto em HTML no computador.
 */
export function projetarAncoraEtiquetaTela(
	inst: InstanciaVitrine,
	camera: THREE.PerspectiveCamera,
	areaUtil: AreaUtilQuarto,
	saida: AncoraEtiquetaTela = _ancoraEtiquetaScratch,
): AncoraEtiquetaTela {
	const w = areaUtil.larguraTotalPx;
	const h = areaUtil.alturaTotalPx;
	const cantos = obterCantosTotalEmCache(inst);
	let minX = Infinity;
	let maxX = -Infinity;
	let minY = Infinity;
	let maxY = -Infinity;
	let visivel = false;

	for (let i = 0; i < cantos.length; i++) {
		_projTmp.copy(cantos[i]).project(camera);
		if (_projTmp.z >= -1 && _projTmp.z <= 1) {
			visivel = true;
			const sx = (_projTmp.x * 0.5 + 0.5) * w;
			const sy = (0.5 - _projTmp.y * 0.5) * h;
			if (sx < minX) minX = sx;
			if (sx > maxX) maxX = sx;
			if (sy < minY) minY = sy;
			if (sy > maxY) maxY = sy;
		}
	}

	if (!visivel || !Number.isFinite(minX)) {
		saida.x = w * 0.5;
		saida.y = areaUtil.topoPx + 24;
		saida.visivel = false;
		return saida;
	}

	const centroX = Math.max(88, Math.min(w - 88, (minX + maxX) * 0.5));
	// Posiciona 12 px acima do topo mais alto (inclusive acima do Passaporte), nunca dentro do header
	const yAcima = minY - 12;
	if (yAcima >= areaUtil.topoPx + 28) {
		saida.x = centroX;
		saida.y = yAcima;
		saida.visivel = true;
		return saida;
	}
	// Se muito perto do header, posiciona abaixo da base
	const yAbaixo = Math.min(areaUtil.topoPx + areaUtil.alturaPx - 14, maxY + 32);
	saida.x = centroX;
	saida.y = yAbaixo;
	saida.visivel = true;
	return saida;
}
