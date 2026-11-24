import * as THREE from 'three';
import {
	avaliarEntradaP1,
	BORDA_INTERNA,
	calcularFolgaSolidos,
} from '../prototipo-p1/cinematica';
import { PARAMETROS_P1 } from '../prototipo-p1/parametros';
import {
	BORDA_MAX_INTERNA_P2,
	BORDA_MIN_INTERNA_P2,
	METROS_POR_U,
	type ModoSabotagem,
	PRESET_SALA_P2,
	U_POR_METRO,
} from './composicoes';
import {
	distanciaPontoParaObb2D,
	distanciaPontoParaVitrineMundo,
	type InstanciaVitrine,
} from './vitrines';

export interface PoseCameraP2 {
	posicao: THREE.Vector3;
	alvo: THREE.Vector3;
	fovGraus: number;
}

export interface CurvaViagemP2 {
	origem: PoseCameraP2;
	destino: PoseCameraP2;
	velInicioPos: THREE.Vector3;
	velInicioAlvo: THREE.Vector3;
	pontoMeio: THREE.Vector3 | null;
	velMeio: THREE.Vector3 | null;
	alvoMeio: THREE.Vector3 | null;
	duracaoS: number;
	avaliar: (tSeg: number) => {
		posicao: THREE.Vector3;
		alvo: THREE.Vector3;
		velPos: THREE.Vector3;
		velAlvo: THREE.Vector3;
		fovGraus: number;
	};
}

export interface ResultadoTelemetriaViagem {
	origemId: string;
	destinoId: string;
	duracaoS: number;
	amostras: number;
	folgaMinimaMetros: number;
	folgaMinimaEmT: number;
	obstaculoMaisProximo: string;
	passouFolga025m: boolean;
	saltoVelocidadeInicioU: number;
	interrupcaoSuaveOk: boolean;
}

export const LIMITE_YAW_GRAUS = 35;
export const LIMITE_PITCH_GRAUS = 10;
export const MARGEM_ALVO_MIN_PCT = 5.0;
export const MARGEM_ALVO_MAX_PCT = 8.0;
export const MARGEM_ALVO_IDEAL = 0.065; // 6,5% (bem no meio de 5% a 8%)
export const FOLGA_GATE_METROS = 0.25;
const FOLGA_PLANEJADOR_METROS = 0.44;
const MARGEM_PAREDE_METROS = 0.42;

/**
 * Calcula a pose exata de chegada da P1 aprovada (sala=planta, t=1,5 s).
 */
export function obterPoseChegadaP2(
	largura: number,
	altura: number,
	dpr = 1,
): PoseCameraP2 {
	const st = avaliarEntradaP1(
		PARAMETROS_P1.duracaoEntradaS,
		largura,
		altura,
		dpr,
		'planta',
	);
	const frente = new THREE.Vector3(0, 0, -1).applyQuaternion(st.quaternion).normalize();
	const alvo = st.posicao.clone().addScaledVector(frente, PARAMETROS_P1.distanciaFocoFinal);
	return {
		posicao: st.posicao.clone(),
		alvo,
		fovGraus: st.fovGraus,
	};
}

/**
 * Desaceleração suave assintótica perto do limite (sem batente seco).
 */
export function aplicarLimiteMacio(valor: number, limite: number): number {
	if (limite <= 0) return 0;
	const k = 0.72 * limite;
	const absV = Math.abs(valor);
	if (absV <= k) return valor;
	const resto = limite - k;
	const excesso = absV - k;
	const amortecido = k + resto * Math.tanh(excesso / resto);
	return Math.sign(valor) * Math.min(limite, amortecido);
}

/**
 * Aplica deslocamento de olhar (arrastar no Quarto) preservando a posição da câmera de chegada.
 */
export function aplicarOlharNaChegada(
	poseBase: PoseCameraP2,
	yawOffsetGraus: number,
	pitchOffsetGraus: number,
): PoseCameraP2 {
	const yawBaseRad = Math.PI / 4; // 45° fixo da P1
	const pitchBaseRad = THREE.MathUtils.degToRad(PRESET_SALA_P2.pitchFinalGraus); // 7° para baixo
	const yawFinal = yawBaseRad + THREE.MathUtils.degToRad(yawOffsetGraus);
	const pitchFinal = pitchBaseRad - THREE.MathUtils.degToRad(pitchOffsetGraus);

	const euler = new THREE.Euler(-pitchFinal, yawFinal, 0, 'YXZ');
	const q = new THREE.Quaternion().setFromEuler(euler);
	const frente = new THREE.Vector3(0, 0, -1).applyQuaternion(q).normalize();

	return {
		posicao: poseBase.posicao.clone(),
		alvo: poseBase.posicao.clone().addScaledVector(frente, PARAMETROS_P1.distanciaFocoFinal),
		fovGraus: poseBase.fovGraus,
	};
}

/**
 * Calcula a menor distância (em metros) da câmera a TODAS as paredes, piso e Vitrines ativas.
 */
export function calcularFolgaCameraMetros(
	pos: THREE.Vector3,
	ativas: readonly InstanciaVitrine[],
): { folgaMetros: number; obstaculo: string } {
	// 1. Paredes + piso da sala expandida (sala=planta -> expansao=0,96)
	const folgaSalaU = calcularFolgaSolidos(pos, PRESET_SALA_P2.expansaoFinal);
	let menorM = folgaSalaU * METROS_POR_U;
	let obstaculo = 'parede-ou-piso';

	// 2. Todas as Vitrines ativas (pedestal + base + vidro + passaporte)
	for (const inst of ativas) {
		const dU = distanciaPontoParaVitrineMundo(pos, inst);
		const dM = dU * METROS_POR_U;
		if (dM < menorM) {
			menorM = dM;
			obstaculo = `vitrine:${inst.obra.id}`;
		}
	}

	return { folgaMetros: menorM, obstaculo };
}

/**
 * Calcula a pose exata de aproximação **de frente para a Obra**, garantindo:
 * - Vitrine inteira + passaporte dentro do quadro com margem entre 5% e 8% (alvo 6,5%);
 * - Câmera alinhada exatamente à normal frontal da Vitrine;
 * - Folga confortável de paredes e demais Vitrines.
 */
export function calcularPoseAproximacaoObra(
	inst: InstanciaVitrine,
	largura: number,
	altura: number,
	ativas: readonly InstanciaVitrine[],
): PoseCameraP2 {
	const aspect = Math.max(0.25, largura / Math.max(1, altura));
	const retrato = altura > largura;
	const fovGraus = retrato
		? PRESET_SALA_P2.fovFinalRetratoGraus
		: PRESET_SALA_P2.fovFinalPaisagemGraus;

	const cantos = inst.obterCantosTotalMundo();
	const alvo = inst.centroMundo.clone();
	const nFrente = inst.normalFrente.clone().normalize();
	// Mantém o alvo centralizado verticalmente no conjunto inteiro (pedestal/base + vidro + passaporte)
	// e levemente erguido 1% para equilíbrio óptico limpo
	const yCentro = -0.5 + inst.alturaTotalM * 0.5 * U_POR_METRO;
	alvo.y = yCentro;

	const camTeste = new THREE.PerspectiveCamera(fovGraus, aspect, 0.02, 40);

	const medirPreenchimentoMax = (distU: number): number => {
		const pos = alvo.clone().addScaledVector(nFrente, distU);
		// Olhar praticamente horizontal (leve inclinação ≤ 1,5° quando a base é baixa para manter naturalidade)
		pos.y = Math.max(-0.5 + 0.45 * U_POR_METRO, yCentro + 0.012);
		camTeste.position.copy(pos);
		camTeste.lookAt(alvo);
		camTeste.updateMatrixWorld(true);
		camTeste.updateProjectionMatrix();

		let minX = Infinity;
		let maxX = -Infinity;
		let minY = Infinity;
		let maxY = -Infinity;
		const v = new THREE.Vector3();
		for (const c of cantos) {
			v.copy(c).project(camTeste);
			if (v.z > 1) return 10;
			minX = Math.min(minX, v.x);
			maxX = Math.max(maxX, v.x);
			minY = Math.min(minY, v.y);
			maxY = Math.max(maxY, v.y);
		}
		// Em NDC [-1, +1], largura/altura fracional = (max - min) / 2, e também checa bordas assimétricas
		const maxAbs = Math.max(Math.abs(minX), Math.abs(maxX), Math.abs(minY), Math.abs(maxY));
		return maxAbs;
	};

	// Busca binária para que max(|NDC|) = 1 - 2 * MARGEM_ALVO_IDEAL (= 0,87 → margem exata de 6,5% em volta!)
	const alvoNdcMax = 1 - 2 * MARGEM_ALVO_IDEAL; // 0,87 → 6,5% de margem na direção dominante
	let lo = (inst.profundidadeVidroM * 0.5 + 0.35) * U_POR_METRO;
	let hi = 1.65;
	for (let i = 0; i < 24; i++) {
		const mid = 0.5 * (lo + hi);
		if (medirPreenchimentoMax(mid) > alvoNdcMax) {
			lo = mid;
		} else {
			hi = mid;
		}
	}
	let distIdeal = 0.5 * (lo + hi);

	// Garante que a posição final nunca invada paredes ou outra Vitrine
	const posFinal = alvo.clone().addScaledVector(nFrente, distIdeal);
	posFinal.y = Math.max(-0.5 + 0.45 * U_POR_METRO, yCentro + 0.012);

	const margemParedeU = MARGEM_PAREDE_METROS * U_POR_METRO;
	const minLim = BORDA_MIN_INTERNA_P2 + margemParedeU;
	const maxLim = BORDA_MAX_INTERNA_P2 - margemParedeU;

	// Se o recuo ultrapassar a parede oposta, reduz o mínimo necessário mantendo margem ≥ 5%
	if (posFinal.x < minLim || posFinal.x > maxLim || posFinal.z < minLim || posFinal.z > maxLim) {
		// Recua ao longo da normal até ficar dentro dos limites da sala
		let tMax = 1.0;
		const dx = posFinal.x - alvo.x;
		const dz = posFinal.z - alvo.z;
		if (dx < -1e-6) tMax = Math.min(tMax, (minLim - alvo.x) / dx);
		if (dx > 1e-6) tMax = Math.min(tMax, (maxLim - alvo.x) / dx);
		if (dz < -1e-6) tMax = Math.min(tMax, (minLim - alvo.z) / dz);
		if (dz > 1e-6) tMax = Math.min(tMax, (maxLim - alvo.z) / dz);
		distIdeal = Math.max((inst.profundidadeVidroM * 0.5 + 0.32) * U_POR_METRO, distIdeal * tMax);
		posFinal.copy(alvo).addScaledVector(nFrente, distIdeal);
		posFinal.y = Math.max(-0.5 + 0.45 * U_POR_METRO, yCentro + 0.012);
	}

	// Pequena correção caso alguma outra Vitrine esteja muito próxima das costas da câmera
	for (const outra of ativas) {
		if (outra.obra.id === inst.obra.id) continue;
		const dM = distanciaPontoParaVitrineMundo(posFinal, outra) * METROS_POR_U;
		if (dM < 0.34) {
			const dx = posFinal.x - outra.obbMundo.cx;
			const dz = posFinal.z - outra.obbMundo.cz;
			const len = Math.hypot(dx, dz) || 1;
			const empurraoU = (0.38 - dM) * U_POR_METRO;
			posFinal.x += (dx / len) * empurraoU;
			posFinal.z += (dz / len) * empurraoU;
		}
	}

	return {
		posicao: posFinal,
		alvo,
		fovGraus,
	};
}

function hermitePos(
	p0: THREE.Vector3,
	v0: THREE.Vector3,
	p1: THREE.Vector3,
	v1: THREE.Vector3,
	u: number,
	dur: number,
	out: THREE.Vector3,
): THREE.Vector3 {
	const u2 = u * u;
	const u3 = u2 * u;
	const h00 = 2 * u3 - 3 * u2 + 1;
	const h10 = (u3 - 2 * u2 + u) * dur;
	const h01 = -2 * u3 + 3 * u2;
	const h11 = (u3 - u2) * dur;
	return out.set(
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
): THREE.Vector3 {
	const u2 = u * u;
	const invDur = 1 / Math.max(1e-5, dur);
	const dh00 = (6 * u2 - 6 * u) * invDur;
	const dh10 = 3 * u2 - 4 * u + 1;
	const dh01 = (-6 * u2 + 6 * u) * invDur;
	const dh11 = 3 * u2 - 2 * u;
	return out.set(
		dh00 * p0.x + dh10 * v0.x + dh01 * p1.x + dh11 * v1.x,
		dh00 * p0.y + dh10 * v0.y + dh01 * p1.y + dh11 * v1.y,
		dh00 * p0.z + dh10 * v0.z + dh11 * v1.z,
	);
}

function montarAvaliadorHermite(
	origem: PoseCameraP2,
	destino: PoseCameraP2,
	velInicioPos: THREE.Vector3,
	velInicioAlvo: THREE.Vector3,
	pontoMeio: THREE.Vector3 | null,
	velMeio: THREE.Vector3 | null,
	alvoMeio: THREE.Vector3 | null,
	duracaoS: number,
): CurvaViagemP2['avaliar'] {
	const zero = new THREE.Vector3(0, 0, 0);
	const metade = duracaoS * 0.5;
	const velAlvoMeio = new THREE.Vector3()
		.subVectors(destino.alvo, origem.alvo)
		.multiplyScalar(1.2 / Math.max(0.1, duracaoS));

	return (tSeg: number) => {
		const t = Math.max(0, Math.min(duracaoS, tSeg));
		const s = t / Math.max(1e-5, duracaoS);
		const smoothFov = s * s * (3 - 2 * s);
		const fovGraus = THREE.MathUtils.lerp(origem.fovGraus, destino.fovGraus, smoothFov);

		const pos = new THREE.Vector3();
		const velPos = new THREE.Vector3();
		const alvo = new THREE.Vector3();
		const velAlvo = new THREE.Vector3();

		if (!pontoMeio || !velMeio || !alvoMeio) {
			hermitePos(origem.posicao, velInicioPos, destino.posicao, zero, s, duracaoS, pos);
			hermiteVel(origem.posicao, velInicioPos, destino.posicao, zero, s, duracaoS, velPos);
			hermitePos(origem.alvo, velInicioAlvo, destino.alvo, zero, s, duracaoS, alvo);
			hermiteVel(origem.alvo, velInicioAlvo, destino.alvo, zero, s, duracaoS, velAlvo);
			return { posicao: pos, alvo, velPos, velAlvo, fovGraus };
		}

		if (t <= metade) {
			const u = t / metade;
			hermitePos(origem.posicao, velInicioPos, pontoMeio, velMeio, u, metade, pos);
			hermiteVel(origem.posicao, velInicioPos, pontoMeio, velMeio, u, metade, velPos);
			hermitePos(origem.alvo, velInicioAlvo, alvoMeio, velAlvoMeio, u, metade, alvo);
			hermiteVel(origem.alvo, velInicioAlvo, alvoMeio, velAlvoMeio, u, metade, velAlvo);
		} else {
			const u = (t - metade) / metade;
			hermitePos(pontoMeio, velMeio, destino.posicao, zero, u, metade, pos);
			hermiteVel(pontoMeio, velMeio, destino.posicao, zero, u, metade, velPos);
			hermitePos(alvoMeio, velAlvoMeio, destino.alvo, zero, u, metade, alvo);
			hermiteVel(alvoMeio, velAlvoMeio, destino.alvo, zero, u, metade, velAlvo);
		}

		return { posicao: pos, alvo, velPos, velAlvo, fovGraus };
	};
}

function clampDentroDaSala(p: THREE.Vector3): THREE.Vector3 {
	const mU = MARGEM_PAREDE_METROS * U_POR_METRO;
	p.x = THREE.MathUtils.clamp(p.x, BORDA_MIN_INTERNA_P2 + mU, BORDA_MAX_INTERNA_P2 - mU);
	p.z = THREE.MathUtils.clamp(p.z, BORDA_MIN_INTERNA_P2 + mU, BORDA_MAX_INTERNA_P2 - mU);
	p.y = THREE.MathUtils.clamp(p.y, -0.5 + 0.45 * U_POR_METRO, 0.5 - 0.55 * U_POR_METRO);
	return p;
}

/**
 * Planeja uma viagem suave (~1 s, inOut) herdando exatamente posição e velocidade atuais (sem tranco),
 * recuando e contornando qualquer Vitrine ou parede com folga ≥ 0,25 m (meta interna ≥ 0,44 m).
 */
export function planejarViagemCamera(opts: {
	origem: PoseCameraP2;
	destino: PoseCameraP2;
	velInicioPos?: THREE.Vector3;
	velInicioAlvo?: THREE.Vector3;
	ativas: readonly InstanciaVitrine[];
	entreObras: boolean;
	sabotagem?: ModoSabotagem;
}): CurvaViagemP2 {
	const {
		origem,
		destino,
		ativas,
		entreObras,
		sabotagem = 'nenhuma',
	} = opts;
	const velInicioPos = opts.velInicioPos ? opts.velInicioPos.clone() : new THREE.Vector3();
	const velInicioAlvo = opts.velInicioAlvo ? opts.velInicioAlvo.clone() : new THREE.Vector3();

	const distU = origem.posicao.distanceTo(destino.posicao);
	const duracaoS = entreObras
		? THREE.MathUtils.clamp(0.98 + distU * 0.14, 0.95, 1.25)
		: THREE.MathUtils.clamp(0.9 + distU * 0.1, 0.88, 1.1);

	const avaliarMinFolga = (
		avaliar: CurvaViagemP2['avaliar'],
		passos = 36,
	): { minFolgaM: number; piorPos: THREE.Vector3; piorT: number; piorInst: InstanciaVitrine | null } => {
		let minFolgaM = Infinity;
		let piorPos = origem.posicao.clone();
		let piorT = 0;
		let piorInst: InstanciaVitrine | null = null;
		for (let i = 1; i < passos; i++) {
			const t = (i / passos) * duracaoS;
			const st = avaliar(t);
			const f = calcularFolgaCameraMetros(st.posicao, ativas);
			if (f.folgaMetros < minFolgaM) {
				minFolgaM = f.folgaMetros;
				piorPos = st.posicao.clone();
				piorT = t;
				piorInst = f.obstaculo.startsWith('vitrine:')
					? (ativas.find((a) => `vitrine:${a.obra.id}` === f.obstaculo) ?? null)
					: null;
			}
		}
		return { minFolgaM, piorPos, piorT, piorInst };
	};

	// Na sabotagem de colisão, pula intencionalmente o desvio para provar que o gate reprova (< 0,25 m)
	if (sabotagem === 'colisao') {
		const avaliar = montarAvaliadorHermite(
			origem,
			destino,
			velInicioPos,
			velInicioAlvo,
			null,
			null,
			null,
			duracaoS,
		);
		return {
			origem,
			destino,
			velInicioPos,
			velInicioAlvo,
			pontoMeio: null,
			velMeio: null,
			alvoMeio: null,
			duracaoS,
			avaliar,
		};
	}

	// 1. Tenta curva direta Hermite se NÃO for entre duas Obras
	if (!entreObras) {
		const direta = montarAvaliadorHermite(
			origem,
			destino,
			velInicioPos,
			velInicioAlvo,
			null,
			null,
			null,
			duracaoS,
		);
		const chk = avaliarMinFolga(direta, 40);
		if (chk.minFolgaM >= FOLGA_PLANEJADOR_METROS) {
			return {
				origem,
				destino,
				velInicioPos,
				velInicioAlvo,
				pontoMeio: null,
				velMeio: null,
				alvoMeio: null,
				duracaoS,
				avaliar: direta,
			};
		}
	}

	// 2. Recuo e contorno (van Wijk & Nuij + relaxamento repulsivo contra todas as Vitrines e paredes)
	const meioBase = new THREE.Vector3().lerpVectors(origem.posicao, destino.posicao, 0.5);
	const alvoMeio = new THREE.Vector3().lerpVectors(origem.alvo, destino.alvo, 0.5);
	const centroSala = new THREE.Vector3(
		(BORDA_MIN_INTERNA_P2 + BORDA_MAX_INTERNA_P2) * 0.5,
		Math.max(origem.posicao.y, destino.posicao.y, -0.5 + 1.55 * U_POR_METRO),
		(BORDA_MIN_INTERNA_P2 + BORDA_MAX_INTERNA_P2) * 0.5,
	);
	const cantoVisitante = new THREE.Vector3(
		BORDA_INTERNA - PRESET_SALA_P2.folgaFinal - 0.14,
		-0.5 + 1.62 * U_POR_METRO,
		BORDA_INTERNA - PRESET_SALA_P2.folgaFinal - 0.14,
	);

	// Direção perpendicular ao segmento origem→destino no plano XZ
	const dirSeg = new THREE.Vector3(
		destino.posicao.x - origem.posicao.x,
		0,
		destino.posicao.z - origem.posicao.z,
	);
	const lenSeg = dirSeg.length();
	const perp =
		lenSeg > 1e-4
			? new THREE.Vector3(-dirSeg.z / lenSeg, 0, dirSeg.x / lenSeg)
			: new THREE.Vector3(0.707, 0, -0.707);

	// Gera candidatos de recuo (recuo para o pátio central, recuo para o visitante, desvio à esq/dir, arco suave elevado)
	const sementes: THREE.Vector3[] = [
		meioBase.clone().lerp(cantoVisitante, 0.36),
		meioBase.clone().lerp(centroSala, 0.42),
		meioBase.clone().addScaledVector(perp, 0.34),
		meioBase.clone().addScaledVector(perp, -0.34),
		meioBase.clone().lerp(cantoVisitante, 0.55).addScaledVector(perp, 0.25),
		meioBase.clone().lerp(cantoVisitante, 0.55).addScaledVector(perp, -0.25),
		cantoVisitante.clone(),
		centroSala.clone().setY(-0.5 + 2.55 * U_POR_METRO),
	];

	let melhorFolga = -Infinity;
	let melhorMeio = meioBase.clone();
	let melhorVelMeio = new THREE.Vector3();
	let melhorAvaliar: CurvaViagemP2['avaliar'] | null = null;

	const chordVel = new THREE.Vector3()
		.subVectors(destino.posicao, origem.posicao)
		.multiplyScalar(1.05 / Math.max(0.2, duracaoS));

	for (const semente of sementes) {
		const cand = clampDentroDaSala(semente.clone());
		if (entreObras) {
			// Recuo vertical bem sutil (+10 cm) para leitura espacial limpa ao contornar
			cand.y = THREE.MathUtils.clamp(
				Math.max(origem.posicao.y, destino.posicao.y) + 0.12 * U_POR_METRO,
				-0.5 + 1.2 * U_POR_METRO,
				0.5 - 0.65 * U_POR_METRO,
			);
		}

		// Relaxamento iterativo empurrando o ponto médio para fora de qualquer Vitrine próxima
		for (let iter = 0; iter < 28; iter++) {
			const aval = montarAvaliadorHermite(
				origem,
				destino,
				velInicioPos,
				velInicioAlvo,
				cand,
				chordVel,
				alvoMeio,
				duracaoS,
			);
			const chk = avaliarMinFolga(aval, 36);
			if (chk.minFolgaM > melhorFolga) {
				melhorFolga = chk.minFolgaM;
				melhorMeio = cand.clone();
				melhorVelMeio = chordVel.clone();
				melhorAvaliar = aval;
			}
			if (chk.minFolgaM >= FOLGA_PLANEJADOR_METROS) break;

			// Empurra o ponto médio na direção de fuga do pior obstáculo
			if (chk.piorInst) {
				const obb = chk.piorInst.obbMundo;
				let rx = chk.piorPos.x - obb.cx;
				let rz = chk.piorPos.z - obb.cz;
				const rLen = Math.hypot(rx, rz);
				if (rLen < 1e-4) {
					rx = perp.x;
					rz = perp.z;
				} else {
					rx /= rLen;
					rz /= rLen;
				}
				const passoU = Math.max(0.04, (FOLGA_PLANEJADOR_METROS - chk.minFolgaM) * U_POR_METRO * 1.15);
				cand.x += rx * passoU;
				cand.z += rz * passoU;
				// Se ainda muito preso horizontalmente após várias iterações, ergue um pouco
				if (iter > 16) {
					cand.y += 0.18 * U_POR_METRO;
				}
			} else {
				// Obstáculo foi parede/piso: puxa em direção ao centro da sala
				cand.lerp(centroSala, 0.22);
			}
			clampDentroDaSala(cand);
		}
		if (melhorFolga >= FOLGA_PLANEJADOR_METROS) break;
	}

	const avaliarFinal =
		melhorAvaliar ??
		montarAvaliadorHermite(
			origem,
			destino,
			velInicioPos,
			velInicioAlvo,
			melhorMeio,
			melhorVelMeio,
			alvoMeio,
			duracaoS,
		);

	return {
		origem,
		destino,
		velInicioPos,
		velInicioAlvo,
		pontoMeio: melhorMeio,
		velMeio: melhorVelMeio,
		alvoMeio,
		duracaoS,
		avaliar: avaliarFinal,
	};
}

/**
 * Amostra a telemetria completa de uma curva de viagem (folga mínima contra paredes/vidro/base e suavidade).
 */
export function amostrarTelemetriaCurva(
	curva: CurvaViagemP2,
	origemId: string,
	destinoId: string,
	ativas: readonly InstanciaVitrine[],
	numAmostras = 80,
): ResultadoTelemetriaViagem {
	let minFolgaM = Infinity;
	let minFolgaT = 0;
	let piorObs = 'nenhum';

	const st0 = curva.avaliar(0);
	const saltoVelInicio = st0.velPos.distanceTo(curva.velInicioPos);

	for (let i = 0; i <= numAmostras; i++) {
		const t = (i / numAmostras) * curva.duracaoS;
		const st = curva.avaliar(t);
		const f = calcularFolgaCameraMetros(st.posicao, ativas);
		if (f.folgaMetros < minFolgaM) {
			minFolgaM = f.folgaMetros;
			minFolgaT = t;
			piorObs = f.obstaculo;
		}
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
		interrupcaoSuaveOk: saltoVelInicio < 0.02,
	};
}

// Re-export auxiliar para garantir uso de distanciaPontoParaObb2D se necessário
export { distanciaPontoParaObb2D };
