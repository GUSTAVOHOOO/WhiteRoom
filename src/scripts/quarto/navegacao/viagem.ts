import * as THREE from 'three';
import { PARAMETROS_QUARTO } from '../parametros';
import {
	BORDA_MAX_INTERNA_FINAL,
	BORDA_MIN_INTERNA_FINAL,
	U_POR_METRO,
	Y_PISO_MUNDO,
} from '../vitrines/medidas';
import type { InstanciaVitrine } from '../vitrines/vitrine';
import {
	calcularFolgaCameraMetros,
	FOLGA_GATE_METROS,
	MARGEM_PAREDE_METROS,
} from './poses';
import type {
	CurvaViagemCamera,
	EstadoAvaliadoViagem,
	ModoSabotagemNavegacao,
	PoseCameraNavegacao,
	ResumoViagemCamera,
} from './tipos';

const FOLGA_PLANEJADOR_METROS = 0.44;
const ZERO_VEC = new THREE.Vector3(0, 0, 0);

function hermitePos(
	p0: THREE.Vector3,
	v0: THREE.Vector3,
	p1: THREE.Vector3,
	v1: THREE.Vector3,
	u: number,
	dur: number,
	out: THREE.Vector3,
): void {
	const u2 = u * u;
	const u3 = u2 * u;
	const h00 = 2 * u3 - 3 * u2 + 1;
	const h10 = (u3 - 2 * u2 + u) * dur;
	const h01 = -2 * u3 + 3 * u2;
	const h11 = (u3 - u2) * dur;
	out.set(
		h00 * p0.x + h10 * v0.x + h01 * p1.x + h11 * v1.x,
		h00 * p0.y + h10 * v0.y + h01 * p1.y + h11 * v1.y,
		h00 * p0.z + h10 * v0.z + h01 * p1.z + h11 * v1.z,
	);
}

function hermiteVel(
	p0: THREE.Vector3,
	v0: THREE.Vector3,
	p1: THREE.Vector3,
	v1: THREE.Vector3,
	u: number,
	dur: number,
	out: THREE.Vector3,
): void {
	const u2 = u * u;
	const invDur = 1 / Math.max(1e-5, dur);
	const dh00 = (6 * u2 - 6 * u) * invDur;
	const dh10 = 3 * u2 - 4 * u + 1;
	const dh01 = (-6 * u2 + 6 * u) * invDur;
	const dh11 = 3 * u2 - 2 * u;
	out.set(
		dh00 * p0.x + dh10 * v0.x + dh01 * p1.x + dh11 * v1.x,
		dh00 * p0.y + dh10 * v0.y + dh01 * p1.y + dh11 * v1.y,
		dh00 * p0.z + dh10 * v0.z + dh01 * p1.z + dh11 * v1.z,
	);
}

/**
 * Velocidade no ponto médio que garante continuidade C² (aceleração contínua sem salto no meio)
 * para qualquer spline Hermite de dois segmentos iguais com velocidade final zero.
 */
function calcularVelocidadeMeioC2(
	p0: THREE.Vector3,
	p1: THREE.Vector3,
	v0: THREE.Vector3,
	duracaoS: number,
): THREE.Vector3 {
	const k = 1.5 / Math.max(0.1, duracaoS);
	return new THREE.Vector3(
		k * (p1.x - p0.x) - 0.25 * v0.x,
		k * (p1.y - p0.y) - 0.25 * v0.y,
		k * (p1.z - p0.z) - 0.25 * v0.z,
	);
}

function clampDentroDaSala(p: THREE.Vector3): THREE.Vector3 {
	const mU = MARGEM_PAREDE_METROS * U_POR_METRO;
	p.x = THREE.MathUtils.clamp(p.x, BORDA_MIN_INTERNA_FINAL + mU, BORDA_MAX_INTERNA_FINAL - mU);
	p.z = THREE.MathUtils.clamp(p.z, BORDA_MIN_INTERNA_FINAL + mU, BORDA_MAX_INTERNA_FINAL - mU);
	p.y = THREE.MathUtils.clamp(
		p.y,
		Y_PISO_MUNDO + 0.45 * U_POR_METRO,
		0.5 - 0.55 * U_POR_METRO,
	);
	return p;
}

function montarAvaliadorHermite(
	origem: PoseCameraNavegacao,
	destino: PoseCameraNavegacao,
	velInicioPos: THREE.Vector3,
	velInicioAlvo: THREE.Vector3,
	pontoMeio: THREE.Vector3 | null,
	velMeio: THREE.Vector3 | null,
	alvoMeio: THREE.Vector3 | null,
	velAlvoMeio: THREE.Vector3 | null,
	duracaoS: number,
): CurvaViagemCamera['avaliarEm'] {
	const metade = duracaoS * 0.5;
	const invDur = 1 / Math.max(1e-5, duracaoS);
	const invMetade = 1 / Math.max(1e-5, metade);

	return (tSeg: number, saida: EstadoAvaliadoViagem): EstadoAvaliadoViagem => {
		const t = tSeg <= 0 ? 0 : tSeg >= duracaoS ? duracaoS : tSeg;
		const s = t * invDur;
		const smoothFov = s * s * (3 - 2 * s);
		saida.fovGraus = origem.fovGraus + (destino.fovGraus - origem.fovGraus) * smoothFov;

		if (!pontoMeio || !velMeio || !alvoMeio || !velAlvoMeio) {
			hermitePos(origem.posicao, velInicioPos, destino.posicao, ZERO_VEC, s, duracaoS, saida.posicao);
			hermiteVel(origem.posicao, velInicioPos, destino.posicao, ZERO_VEC, s, duracaoS, saida.velPos);
			hermitePos(origem.alvo, velInicioAlvo, destino.alvo, ZERO_VEC, s, duracaoS, saida.alvo);
			hermiteVel(origem.alvo, velInicioAlvo, destino.alvo, ZERO_VEC, s, duracaoS, saida.velAlvo);
			return saida;
		}

		if (t <= metade) {
			const u = t * invMetade;
			hermitePos(origem.posicao, velInicioPos, pontoMeio, velMeio, u, metade, saida.posicao);
			hermiteVel(origem.posicao, velInicioPos, pontoMeio, velMeio, u, metade, saida.velPos);
			hermitePos(origem.alvo, velInicioAlvo, alvoMeio, velAlvoMeio, u, metade, saida.alvo);
			hermiteVel(origem.alvo, velInicioAlvo, alvoMeio, velAlvoMeio, u, metade, saida.velAlvo);
		} else {
			const u = (t - metade) * invMetade;
			hermitePos(pontoMeio, velMeio, destino.posicao, ZERO_VEC, u, metade, saida.posicao);
			hermiteVel(pontoMeio, velMeio, destino.posicao, ZERO_VEC, u, metade, saida.velPos);
			hermitePos(alvoMeio, velAlvoMeio, destino.alvo, ZERO_VEC, u, metade, saida.alvo);
			hermiteVel(alvoMeio, velAlvoMeio, destino.alvo, ZERO_VEC, u, metade, saida.velAlvo);
		}

		return saida;
	};
}

/**
 * Planeja uma viagem suave (~1 s, inOut) herdando exatamente posição e velocidade atuais (sem tranco),
 * recuando e contornando qualquer Vitrine ou parede com folga ≥ 0,25 m (meta interna ≥ 0,44 m).
 */
export function planejarViagemCamera(opts: {
	origem: PoseCameraNavegacao;
	destino: PoseCameraNavegacao;
	velInicioPos?: THREE.Vector3;
	velInicioAlvo?: THREE.Vector3;
	ativas: readonly InstanciaVitrine[];
	entreObras: boolean;
	duracaoForcadaS?: number;
	sabotagem?: ModoSabotagemNavegacao;
}): CurvaViagemCamera {
	const { origem, destino, ativas, entreObras, sabotagem = 'nenhuma' } = opts;
	const origemCopia: PoseCameraNavegacao = {
		posicao: origem.posicao.clone(),
		alvo: origem.alvo.clone(),
		fovGraus: origem.fovGraus,
	};
	const destinoCopia: PoseCameraNavegacao = {
		posicao: destino.posicao.clone(),
		alvo: destino.alvo.clone(),
		fovGraus: destino.fovGraus,
	};
	const velInicioPos = opts.velInicioPos ? opts.velInicioPos.clone() : new THREE.Vector3();
	const velInicioAlvo = opts.velInicioAlvo ? opts.velInicioAlvo.clone() : new THREE.Vector3();

	const distU = origemCopia.posicao.distanceTo(destinoCopia.posicao);
	const duracaoBase = entreObras
		? THREE.MathUtils.clamp(0.98 + distU * 0.14, 0.95, 1.22)
		: THREE.MathUtils.clamp(0.9 + distU * 0.1, 0.88, 1.1);
	const duracaoS = opts.duracaoForcadaS
		? THREE.MathUtils.clamp(opts.duracaoForcadaS, 0.35, 1.25)
		: duracaoBase;

	const scratchAval: EstadoAvaliadoViagem = {
		posicao: new THREE.Vector3(),
		alvo: new THREE.Vector3(),
		velPos: new THREE.Vector3(),
		velAlvo: new THREE.Vector3(),
		fovGraus: origemCopia.fovGraus,
	};

	const avaliarMinFolga = (
		avaliarEm: CurvaViagemCamera['avaliarEm'],
		passos = 40,
	): { minFolgaM: number; piorPos: THREE.Vector3; piorInst: InstanciaVitrine | null } => {
		let minFolgaM = Infinity;
		const piorPos = origemCopia.posicao.clone();
		let piorInst: InstanciaVitrine | null = null;
		for (let i = 1; i < passos; i++) {
			const t = (i / passos) * duracaoS;
			avaliarEm(t, scratchAval);
			const f = calcularFolgaCameraMetros(scratchAval.posicao, ativas);
			if (f.folgaMetros < minFolgaM) {
				minFolgaM = f.folgaMetros;
				piorPos.copy(scratchAval.posicao);
				piorInst = f.vitrineMaisProxima;
			}
		}
		return { minFolgaM, piorPos, piorInst };
	};

	// Sabotagem (só usada pelo gate): atravessa direto em direção a uma Vitrine no meio do caminho
	if (sabotagem === 'vitrine-no-caminho') {
		const vitrineAlvo = ativas[0] ?? null;
		const pontoSab = vitrineAlvo
			? vitrineAlvo.centroMundo.clone()
			: origemCopia.posicao.clone().lerp(destinoCopia.posicao, 0.5);
		const velMeioSab = calcularVelocidadeMeioC2(
			origemCopia.posicao,
			destinoCopia.posicao,
			velInicioPos,
			duracaoS,
		);
		const alvoMeioSab = origemCopia.alvo.clone().lerp(destinoCopia.alvo, 0.5);
		const velAlvoMeioSab = calcularVelocidadeMeioC2(
			origemCopia.alvo,
			destinoCopia.alvo,
			velInicioAlvo,
			duracaoS,
		);
		return {
			origem: origemCopia,
			destino: destinoCopia,
			velInicioPos,
			velInicioAlvo,
			pontoMeio: pontoSab,
			duracaoS,
			avaliarEm: montarAvaliadorHermite(
				origemCopia,
				destinoCopia,
				velInicioPos,
				velInicioAlvo,
				pontoSab,
				velMeioSab,
				alvoMeioSab,
				velAlvoMeioSab,
				duracaoS,
			),
		};
	}

	// 1. Tenta curva direta limpa se não for entre Obras (Quarto ↔ Obra)
	const avaliarDireto = montarAvaliadorHermite(
		origemCopia,
		destinoCopia,
		velInicioPos,
		velInicioAlvo,
		null,
		null,
		null,
		null,
		duracaoS,
	);
	const folgaDireta = avaliarMinFolga(avaliarDireto, 24);
	if (!entreObras && folgaDireta.minFolgaM >= FOLGA_PLANEJADOR_METROS) {
		return {
			origem: origemCopia,
			destino: destinoCopia,
			velInicioPos,
			velInicioAlvo,
			pontoMeio: null,
			duracaoS,
			avaliarEm: avaliarDireto,
		};
	}

	// 2. Entre Obras (ou quando a linha reta passa perto de uma Vitrine): recua e contorna suavemente
	const meioBase = origemCopia.posicao.clone().lerp(destinoCopia.posicao, 0.5);
	const alvoMeio = origemCopia.alvo.clone().lerp(destinoCopia.alvo, 0.5);
	const velMeioC2 = calcularVelocidadeMeioC2(
		origemCopia.posicao,
		destinoCopia.posicao,
		velInicioPos,
		duracaoS,
	);
	const velAlvoMeioC2 = calcularVelocidadeMeioC2(
		origemCopia.alvo,
		destinoCopia.alvo,
		velInicioAlvo,
		duracaoS,
	);

	const centroSala = new THREE.Vector3(
		(BORDA_MIN_INTERNA_FINAL + BORDA_MAX_INTERNA_FINAL) * 0.5,
		Y_PISO_MUNDO + 1.55 * U_POR_METRO,
		(BORDA_MIN_INTERNA_FINAL + BORDA_MAX_INTERNA_FINAL) * 0.5,
	);
	const cantoVisitante = new THREE.Vector3(
		BORDA_MAX_INTERNA_FINAL - PARAMETROS_QUARTO.folgaFinal - 0.14,
		Y_PISO_MUNDO + 1.62 * U_POR_METRO,
		BORDA_MAX_INTERNA_FINAL - PARAMETROS_QUARTO.folgaFinal - 0.14,
	);

	const dirSegX = destinoCopia.posicao.x - origemCopia.posicao.x;
	const dirSegZ = destinoCopia.posicao.z - origemCopia.posicao.z;
	const lenSeg = Math.hypot(dirSegX, dirSegZ);
	const perpX = lenSeg > 1e-4 ? -dirSegZ / lenSeg : 0.707;
	const perpZ = lenSeg > 1e-4 ? dirSegX / lenSeg : -0.707;

	const sementes: THREE.Vector3[] = [
		meioBase.clone().lerp(cantoVisitante, 0.36),
		meioBase.clone().lerp(centroSala, 0.42),
		new THREE.Vector3(meioBase.x + perpX * 0.34, meioBase.y, meioBase.z + perpZ * 0.34),
		new THREE.Vector3(meioBase.x - perpX * 0.34, meioBase.y, meioBase.z - perpZ * 0.34),
		meioBase.clone().lerp(cantoVisitante, 0.55).add(new THREE.Vector3(perpX * 0.25, 0, perpZ * 0.25)),
		meioBase.clone().lerp(cantoVisitante, 0.55).add(new THREE.Vector3(-perpX * 0.25, 0, -perpZ * 0.25)),
		cantoVisitante.clone(),
		centroSala.clone().setY(Y_PISO_MUNDO + 2.55 * U_POR_METRO),
	];

	let melhorFolga = -Infinity;
	let melhorMeio = meioBase.clone();
	let melhorAvaliar: CurvaViagemCamera['avaliarEm'] | null = null;

	for (const semente of sementes) {
		const cand = clampDentroDaSala(semente.clone());
		if (entreObras) {
			cand.y = THREE.MathUtils.clamp(
				Math.max(origemCopia.posicao.y, destinoCopia.posicao.y) + 0.1 * U_POR_METRO,
				Y_PISO_MUNDO + 1.15 * U_POR_METRO,
				0.5 - 0.65 * U_POR_METRO,
			);
		}

		for (let iter = 0; iter < 14; iter++) {
			const aval = montarAvaliadorHermite(
				origemCopia,
				destinoCopia,
				velInicioPos,
				velInicioAlvo,
				cand,
				velMeioC2,
				alvoMeio,
				velAlvoMeioC2,
				duracaoS,
			);
			const chk = avaliarMinFolga(aval, 20);
			if (chk.minFolgaM > melhorFolga) {
				melhorFolga = chk.minFolgaM;
				melhorMeio = cand.clone();
				melhorAvaliar = aval;
			}
			if (chk.minFolgaM >= FOLGA_PLANEJADOR_METROS) break;

			if (chk.piorInst) {
				const obb = chk.piorInst.obbMundo;
				let rx = chk.piorPos.x - obb.cx;
				let rz = chk.piorPos.z - obb.cz;
				const rLen = Math.hypot(rx, rz);
				if (rLen < 1e-4) {
					rx = perpX;
					rz = perpZ;
				} else {
					rx /= rLen;
					rz /= rLen;
				}
				const passoU = Math.max(0.04, (FOLGA_PLANEJADOR_METROS - chk.minFolgaM) * U_POR_METRO * 1.15);
				cand.x += rx * passoU;
				cand.z += rz * passoU;
				if (iter > 16) {
					cand.y += 0.16 * U_POR_METRO;
				}
			} else {
				cand.lerp(centroSala, 0.22);
			}
			clampDentroDaSala(cand);
		}
		if (melhorFolga >= FOLGA_PLANEJADOR_METROS) break;
	}

	const avaliarFinal =
		melhorAvaliar ??
		montarAvaliadorHermite(
			origemCopia,
			destinoCopia,
			velInicioPos,
			velInicioAlvo,
			melhorMeio,
			velMeioC2,
			alvoMeio,
			velAlvoMeioC2,
			duracaoS,
		);

	return {
		origem: origemCopia,
		destino: destinoCopia,
		velInicioPos,
		velInicioAlvo,
		pontoMeio: melhorMeio,
		duracaoS,
		avaliarEm: avaliarFinal,
	};
}

/**
 * Amostra folga mínima, continuidade de velocidade inicial e suavidade (segunda diferença) de uma curva.
 */
export function amostrarResumoCurva(
	curva: CurvaViagemCamera,
	origemId: string,
	destinoId: string,
	ativas: readonly InstanciaVitrine[],
	numAmostras = 80,
): ResumoViagemCamera {
	let minFolgaM = Infinity;
	let minFolgaT = 0;
	let piorObs = 'nenhum';

	const st: EstadoAvaliadoViagem = {
		posicao: new THREE.Vector3(),
		alvo: new THREE.Vector3(),
		velPos: new THREE.Vector3(),
		velAlvo: new THREE.Vector3(),
		fovGraus: curva.origem.fovGraus,
	};

	curva.avaliarEm(0, st);
	const saltoVelInicio = st.velPos.distanceTo(curva.velInicioPos);

	const pAnt2 = new THREE.Vector3();
	const pAnt1 = new THREE.Vector3();
	let maxSegDif = 0;

	for (let i = 0; i <= numAmostras; i++) {
		const t = (i / numAmostras) * curva.duracaoS;
		curva.avaliarEm(t, st);
		const f = calcularFolgaCameraMetros(st.posicao, ativas);
		if (f.folgaMetros < minFolgaM) {
			minFolgaM = f.folgaMetros;
			minFolgaT = t;
			piorObs = f.obstaculo;
		}
		if (i >= 2) {
			const ddx = st.posicao.x - 2 * pAnt1.x + pAnt2.x;
			const ddy = st.posicao.y - 2 * pAnt1.y + pAnt2.y;
			const ddz = st.posicao.z - 2 * pAnt1.z + pAnt2.z;
			const mag = Math.hypot(ddx, ddy, ddz);
			if (mag > maxSegDif) maxSegDif = mag;
		}
		pAnt2.copy(pAnt1);
		pAnt1.copy(st.posicao);
	}

	return {
		origemId,
		destinoId,
		duracaoS: Number(curva.duracaoS.toFixed(3)),
		amostras: numAmostras + 1,
		folgaMinimaMetros: Number(minFolgaM.toFixed(3)),
		folgaMinimaEmT: Number(minFolgaT.toFixed(3)),
		obstaculoMaisProximo: piorObs,
		passouFolga025m: minFolgaM >= FOLGA_GATE_METROS,
		saltoVelocidadeInicioU: Number(saltoVelInicio.toFixed(5)),
		maxSegundaDiferencaPosU: Number(maxSegDif.toFixed(5)),
	};
}
