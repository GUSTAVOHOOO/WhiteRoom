import * as THREE from 'three';
import { H, VITRINE } from './medidas';

export type NomeCamera =
	| 'quarto37'
	| 'quarto66'
	| 'aproximacao'
	| 'perto'
	| 'esq34'
	| 'dir34'
	| 'topo'
	| 'passaporte-frente'
	| 'passaporte-34'
	| 'passaporte-perfil'
	| 'codex-composicao'
	| 'codex-peca';

export interface PoseCamera {
	posicao: THREE.Vector3;
	alvo: THREE.Vector3;
	fov: number;
}

export interface ContextoCamera {
	larguraPx: number;
	alturaPx: number;
	yTopoBase: number;
	yTopoVidro: number;
	caixaVitrineComPassaporte: THREE.Box3;
	caixaPassaporte: THREE.Box3;
	caixaPecaIsolada?: THREE.Box3;
	/** Giro horizontal da aproximação em graus (0, 12 ou 20; padrão escolhido = 12°) */
	giroGraus: number;
	/** Deslocamento interativo temporário de arraste (graus, limitado a ±25°) */
	arrasteAzimuteGraus?: number;
	/** Deslocamento interativo vertical em 'perto' para olhar o passaporte no alto (graus) */
	arrasteElevacaoGraus?: number;
}

const DEG2RAD = Math.PI / 180;

/**
 * Calcula a distância exata da câmera ao centro de uma Box3 de modo que os 8 cantos
 * projetados caibam dentro da fração [preenchimentoX, preenchimentoY] do quadro,
 * garantindo margens precisas sem cortes em qualquer proporção de tela e ângulo.
 */
function calcularDistanciaEnquadramento(
	caixa: THREE.Box3,
	dirUnidade: THREE.Vector3,
	fovGraus: number,
	aspecto: number,
	preenchimentoX: number,
	preenchimentoY: number,
): { alvo: THREE.Vector3; distancia: number } {
	const alvo = new THREE.Vector3();
	caixa.getCenter(alvo);

	const upMundo = Math.abs(dirUnidade.y) > 0.96 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
	const eixoX = new THREE.Vector3().crossVectors(upMundo, dirUnidade).normalize();
	const eixoY = new THREE.Vector3().crossVectors(dirUnidade, eixoX).normalize();

	const tanV = Math.tan((fovGraus * 0.5) * DEG2RAD);
	const tanH = tanV * aspecto;

	const min = caixa.min;
	const max = caixa.max;
	const cantos = [
		new THREE.Vector3(min.x, min.y, min.z),
		new THREE.Vector3(min.x, min.y, max.z),
		new THREE.Vector3(min.x, max.y, min.z),
		new THREE.Vector3(min.x, max.y, max.z),
		new THREE.Vector3(max.x, min.y, min.z),
		new THREE.Vector3(max.x, min.y, max.z),
		new THREE.Vector3(max.x, max.y, min.z),
		new THREE.Vector3(max.x, max.y, max.z),
	];

	let distMax = 0.5;
	const rel = new THREE.Vector3();
	for (const c of cantos) {
		rel.subVectors(c, alvo);
		const px = Math.abs(rel.dot(eixoX));
		const py = Math.abs(rel.dot(eixoY));
		const pz = rel.dot(dirUnidade);
		const dX = pz + px / (tanH * preenchimentoX);
		const dY = pz + py / (tanV * preenchimentoY);
		if (dX > distMax) distMax = dX;
		if (dY > distMax) distMax = dY;
	}

	return { alvo, distancia: distMax };
}

function vetorDirecaoEsferica(azimuteGraus: number, elevacaoGraus: number): THREE.Vector3 {
	const az = azimuteGraus * DEG2RAD;
	const el = elevacaoGraus * DEG2RAD;
	const cosEl = Math.cos(el);
	return new THREE.Vector3(Math.sin(az) * cosEl, Math.sin(el), Math.cos(az) * cosEl).normalize();
}

/**
 * Calcula a pose (posição, alvo, FOV) exata para cada câmera da A3.
 */
export function calcularPoseCamera(nome: NomeCamera, ctx: ContextoCamera): PoseCamera {
	const aspecto = ctx.larguraPx / Math.max(1, ctx.alturaPx);
	const retrato = aspecto < 0.85;
	const arrAz = ctx.arrasteAzimuteGraus ?? 0;
	const arrEl = ctx.arrasteElevacaoGraus ?? 0;

	// 1) Câmeras do Quarto: olhos a 1,60 m, FOV 65° paisagem / 78° retrato, 6° para baixo
	if (nome === 'quarto37' || nome === 'quarto66') {
		const distancia = nome === 'quarto37' ? 3.7 : 6.6;
		const fov = retrato ? 78 : 65;
		const olhosY = 1.6;
		const pitchRad = 6 * DEG2RAD;
		const pos = new THREE.Vector3(0, olhosY, distancia);
		const alvo = new THREE.Vector3(0, olhosY - Math.tan(pitchRad) * distancia, 0);
		return { posicao: pos, alvo, fov };
	}

	// 2) Aproximação (padrão): Vitrine + base + Passaporte inteiros com margem vertical de ~5% em 1440×900;
	// em 390×844 retrato: usa ~92% da largura sem corte lateral e sobe o conjunto para o centro óptico!
	if (nome === 'aproximacao') {
		const fov = retrato ? 38 : 35;
		const az = ctx.giroGraus + arrAz;
		const el = Math.max(4, Math.min(48, 18 + arrEl));
		const dir = vetorDirecaoEsferica(az, el);
		const fillX = retrato ? 0.92 : 0.9;
		const fillY = retrato ? 0.88 : 0.9; // 5% margem superior e 5% inferior em 1440×900!
		const { alvo, distancia } = calcularDistanciaEnquadramento(
			ctx.caixaVitrineComPassaporte,
			dir,
			fov,
			aspecto,
			fillX,
			fillY,
		);
		if (retrato) {
			// Sobe o conjunto para o centro óptico em 390×844 (abaixando levemente o alvo no mundo)
			alvo.y -= 0.14 * H;
		} else {
			// Equilibra margem superior e inferior (~45 px cada) compensando perspectiva a 18°
			alvo.y -= 0.025 * H;
		}
		return {
			posicao: alvo.clone().addScaledVector(dir, distancia * (retrato ? 0.98 : 0.975)),
			alvo,
			fov,
		};
	}

	// 3) Perto: o Mini-mundo domina (H perto de 69% da altura da tela em 1440x900 = ~621 px)
	// O passaporte aparece parcialmente no topo e desce ao enquadramento quando o visitante olha para cima (arrEl < 0)
	if (nome === 'perto') {
		const fov = retrato ? 40 : 35;
		const az = ctx.giroGraus + arrAz;
		const el = Math.max(8, Math.min(36, 18 + arrEl * 0.5));
		const dir = vetorDirecaoEsferica(az, el);
		const tanV = Math.tan((fov * 0.5) * DEG2RAD);
		const alvoYBase = ctx.yTopoBase + H * 0.48 + Math.max(0, -arrEl) * 0.022 * H;
		const alvo = new THREE.Vector3(0, alvoYBase, 0);

		let distancia = (H / (2 * 0.69 * tanV)) * 0.96;
		if (retrato) {
			// Em 390x844 retrato, garante largura da Vitrine sem corte lateral
			const caixaMini = new THREE.Box3(
				new THREE.Vector3(-VITRINE.meiaLarguraVidro, ctx.yTopoBase, -VITRINE.meiaProfundidadeVidro),
				new THREE.Vector3(VITRINE.meiaLarguraVidro, ctx.yTopoVidro, VITRINE.meiaProfundidadeVidro),
			);
			const enq = calcularDistanciaEnquadramento(caixaMini, dir, fov, aspecto, 0.88, 0.72);
			distancia = Math.max(distancia, enq.distancia);
		}
		return {
			posicao: alvo.clone().addScaledVector(dir, distancia),
			alvo,
			fov,
		};
	}

	// 4) Três quartos esquerda / direita
	if (nome === 'esq34' || nome === 'dir34') {
		const fov = 35;
		const az = nome === 'esq34' ? -36 : 36;
		const dir = vetorDirecaoEsferica(az, 22);
		const { alvo, distancia } = calcularDistanciaEnquadramento(
			ctx.caixaVitrineComPassaporte,
			dir,
			fov,
			aspecto,
			0.86,
			0.86,
		);
		return { posicao: alvo.clone().addScaledVector(dir, distancia), alvo, fov };
	}

	// 5) Topo (leitura da planta, trilha em S e patamares)
	if (nome === 'topo') {
		const fov = 35;
		const dir = vetorDirecaoEsferica(0, 82);
		const caixaPlanta = new THREE.Box3(
			new THREE.Vector3(-VITRINE.baseLargura * 0.5, ctx.yTopoBase, -VITRINE.baseProfundidade * 0.5),
			new THREE.Vector3(VITRINE.baseLargura * 0.5, ctx.yTopoVidro, VITRINE.baseProfundidade * 0.5),
		);
		const { alvo, distancia } = calcularDistanciaEnquadramento(caixaPlanta, dir, fov, aspecto, 0.84, 0.84);
		return { posicao: alvo.clone().addScaledVector(dir, distancia), alvo, fov };
	}

	// 6) Passaporte nos 3 ângulos (frente, 3/4, perfil lateral) — para silhueta e leitura como livro
	if (nome === 'passaporte-frente' || nome === 'passaporte-34' || nome === 'passaporte-perfil') {
		const fov = 32;
		const az = nome === 'passaporte-frente' ? 0 : nome === 'passaporte-34' ? 38 : 90;
		const el = nome === 'passaporte-34' ? 14 : 6;
		const dir = vetorDirecaoEsferica(az, el);
		const { alvo, distancia } = calcularDistanciaEnquadramento(
			ctx.caixaPassaporte,
			dir,
			fov,
			aspecto,
			0.74,
			0.74,
		);
		return { posicao: alvo.clone().addScaledVector(dir, distancia), alvo, fov };
	}

	// 7) Composição inteira 1536×1536 para Codex
	if (nome === 'codex-composicao') {
		const fov = 35;
		const dir = vetorDirecaoEsferica(ctx.giroGraus, 18);
		const { alvo, distancia } = calcularDistanciaEnquadramento(
			ctx.caixaVitrineComPassaporte,
			dir,
			fov,
			aspecto,
			0.84,
			0.84,
		);
		return { posicao: alvo.clone().addScaledVector(dir, distancia), alvo, fov };
	}

	// 8) Peça isolada 1536×1536 em três quartos ocupando ~80% do quadro para Codex
	const fov = 34;
	const dir = vetorDirecaoEsferica(32, 20);
	const caixa = ctx.caixaPecaIsolada ?? ctx.caixaVitrineComPassaporte;
	const { alvo, distancia } = calcularDistanciaEnquadramento(caixa, dir, fov, aspecto, 0.8, 0.8);
	return { posicao: alvo.clone().addScaledVector(dir, distancia), alvo, fov };
}
