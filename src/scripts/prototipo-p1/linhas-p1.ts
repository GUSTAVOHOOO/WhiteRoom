import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { CORES, ESPESSURA_CONTORNO_1024_PX, LIMIAR_ARESTAS_GRAUS, REFERENCIA_PX } from '../splash/cena/constantes';
import { pontoEstaADireitaDoR } from '../splash/cena/linhas/mascaras';
import type { PecasCubo } from '../splash/cena/pecas';
import { BORDA_INTERNA } from './cinematica';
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

/**
 * Testa se um ponto no espaço local do cubo pertence à extrusão curva do ombro superior
 * direito do R descartada por `uMascaraOmbroR` (evita aresta fantasma acima da curva ocre).
 */
function pontoNoOmbroDescartadoR(x: number, y: number, z: number): boolean {
	if (x >= 0.495 || y >= 0.495 || y <= 0.16 || z >= -0.155) return false;
	const xR = (0.5 - z) * 1000;
	const yR = (0.5 - y) * 1000;
	if (xR <= 660 || yR >= 336) return false;
	const dx = (xR - 660) / 340;
	const dy = (yR - 336) / 336;
	return dx * dx + dy * dy > 0.85;
}

/**
 * Identifica emendas coplanares internas no topo branco (y = +0,5) onde as malhas
 * separadas de W, R, fundo-esquerda e fundo-direita se encostam nos 4 cantos.
 */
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
	// Emenda em z = +B dentro da espessura lateral esquerda (x < -B) ou direita (x > +B)
	if (perto(az, B) && perto(bz, B) && (mx < -B + EPS || mx > B - EPS)) return true;
	// Emenda em z = -B dentro da espessura lateral esquerda (x < -B) ou direita (x > +B)
	if (perto(az, -B) && perto(bz, -B) && (mx < -B + EPS || mx > B - EPS)) return true;
	// Emenda em x = -B dentro da espessura frontal (z > +B) ou traseira (z < -B)
	if (perto(ax, -B) && perto(bx, -B) && (mz > B - EPS || mz < -B + EPS)) return true;
	// Emenda em x = +B dentro da espessura frontal (z > +B) ou traseira (z < -B)
	if (perto(ax, B) && perto(bx, B) && (mz > B - EPS || mz < -B + EPS)) return true;
	return false;
}

function extrairSegmentosLimpos(pecas: PecasCubo): {
	principais: number[];
	posMascara: number[];
	rodape: number[];
} {
	const principais: number[] = [];
	const posMascara: number[] = [];
	const vistosPrincipais = new Set<string>();
	const vistosPosMascara = new Set<string>();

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

			// 1. Elimina emendas coplanares no topo branco entre as 4 paredes
			if (ehEmendaCoplanarTopo(ax, ay, az, bx, by, bz)) continue;

			// 2. Filtros específicos por peça (elimina tampas internas coplanares entre peças adjacentes)
			if (papel === 'w') {
				// Tampa direita recuada do W encostada dentro do R (x ≈ +0,4992)
				if (ax >= 0.494 && bx >= 0.494) continue;
				// Tampa esquerda encostada dentro de fundo-esquerda (x = -0,5, z = +B) — mantém aresta externa z=+0,5
				if (perto(ax, -0.5) && perto(bx, -0.5) && perto(az, B) && perto(bz, B)) continue;
				// Emenda vertical falsa na base entre W e fundo-esquerda
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, B) && perto(bz, B) && mx < -B + EPS) continue;
			} else if (papel === 'r') {
				// Usa malha-r-solido (sem emenda vertical na quina ocre!). Remove tampa frontal recuada dentro do W (z ≈ +0,4992)
				if (az >= 0.494 && bz >= 0.494) continue;
				// Remove curva extrudada oculta do ombro superior direito do R (`uMascaraOmbroR`)
				if (pontoNoOmbroDescartadoR(mx, my, mz)) continue;
				// Remove tampa traseira do R encostada atrás de fundo-direita (z = -0,5, x < 0,495)
				if (perto(az, -0.5) && perto(bz, -0.5) && mx < 0.495 && my > -0.495 && my < 0.495) continue;
			} else if (papel === 'fe') {
				// Tampa frontal de fundo-esquerda encostada no verso do W (z = +B), preservando só o canto interno x = -B
				if (perto(az, B) && perto(bz, B) && !(perto(ax, -B) && perto(bx, -B))) continue;
				// Emenda na base em x = -0,5..-B na quina traseira
				if (perto(ay, -0.5) && perto(by, -0.5) && perto(az, -B) && perto(bz, -B)) continue;
			} else if (papel === 'fd') {
				// Tampa esquerda encostada dentro de fundo-esquerda (x = -B), preservando só o canto interno z = -B
				if (perto(ax, -B) && perto(bx, -B) && !(perto(az, -B) && perto(bz, -B))) continue;
				// Tampa direita recuada encostada atrás do R (x ≈ +0,4992) — elimina linha vertical fantasma à direita
				if (ax >= 0.494 && bx >= 0.494) continue;
				// Emenda vertical da parede traseira na quina com o R (x > B + EPS e y < 0,495): fica atrás do R, nunca visível por fora
				if (ax > B + EPS && bx > B + EPS && my < 0.495) continue;

				// Subdivide em 12 trechos para respeitar exatamente a máscara `pontoEstaADireitaDoR`
				// (nenhuma linha fantasma onde a logo é vazia à direita do bojo do R!)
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
						emitir(principais, vistosPrincipais, p0x, p0y, p0z, p1x, p1y, p1z);
					} else if (pmx <= B + EPS && pmz >= -B - EPS && pmy < 0.495) {
						// Trecho interior real da parede fundo-direita (só aparece quando já estamos dentro do Quarto)
						emitir(posMascara, vistosPosMascara, p0x, p0y, p0z, p1x, p1y, p1z);
					}
				}
				continue;
			}

			emitir(principais, vistosPrincipais, ax, ay, az, bx, by, bz);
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

	// Arestas arquitetônicas limpas que fecham o cubo unificado:
	// 1. Quina vertical frontal externa (união W + R em x = +0,5, z = +0,5)
	emitir(principais, vistosPrincipais, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5);
	// 2. Borda branca superior reta acima do ombro curvo do R (`meshRTopoContinuo`: z ∈ [-0,5; +0,16])
	emitir(principais, vistosPrincipais, 0.5, 0.5, 0.16, 0.5, 0.5, -0.5);
	emitir(principais, vistosPrincipais, B, 0.5, 0.16, B, 0.5, -B);
	// 3. Quina vertical interna traseira direita (entre fundo-direita e R, visível de dentro do Quarto)
	emitir(posMascara, vistosPosMascara, B, -0.5, -B, B, 0.5, -B);

	// Rodapé fino interno apenas nas paredes do fundo (sem cruzar os vãos inferiores de W e R por fora)
	const y = -0.499;
	const rodape = [
		-B, y, -B, -B, y, -0.105,
		-B, y, 0.155, -B, y, B,
		-B, y, -0.105, -0.435, y, -0.105,
		-B, y, 0.155, -0.435, y, 0.155,
		-B, y, -B, B, y, -B,
	];

	return { principais, posMascara, rodape };
}

function criarCamadaLine2(
	nome: string,
	posicoes: number[],
	cor: string,
	renderOrder: number,
): { obj: LineSegments2; geom: LineSegmentsGeometry; mat: LineMaterial } {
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

/**
 * Pipeline de linhas 3D em perspectiva com `LineSegments2`:
 * - Sem emendas coplanares entre peças nem caixa fantasma à direita do bojo do R.
 * - Começa com a espessura exata do contorno da logo (`5,5 px` em 1024²) sob o HLR
 *   e afina continuamente até a linha fina do Quarto (`1,15 px`), sem degrau.
 */
export function criarLinhas3DP1(pecas: PecasCubo): Linhas3DP1 {
	const { principais, posMascara, rodape } = extrairSegmentosLimpos(pecas);

	const grupo = new THREE.Group();
	grupo.name = 'p1-linhas-3d';

	const camPrinc = criarCamadaLine2('p1-linhas-principais', principais, CORES.contorno, 2);
	const camPos = criarCamadaLine2('p1-linhas-pos-mascara', posMascara, PARAMETROS_P1.corLinhaInterna, 2);
	const camRodape = criarCamadaLine2('p1-linhas-rodape', rodape, PARAMETROS_P1.corLinhaInterna, 2);

	grupo.add(camPrinc.obj, camPos.obj, camRodape.obj);

	const corInicio = new THREE.Color(CORES.contorno);
	const corQuarto = new THREE.Color(PARAMETROS_P1.corLinhaInterna);
	const corTemp = new THREE.Color();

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
	}) => {
		const w = Math.max(1, largura);
		const h = Math.max(1, altura);
		camPrinc.mat.resolution.set(w, h);
		camPos.mat.resolution.set(w, h);
		camRodape.mat.resolution.set(w, h);

		// Mesma fórmula de espessura de `src/scripts/splash/cena/linhas/svg.ts`
		const escala = Math.min(w, h) / REFERENCIA_PX;
		const fator = Math.max(0.01, escalaCubo);
		const espLogo =
			fator > 1
				? Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala * fator)
				: Math.max(1, ESPESSURA_CONTORNO_1024_PX * escala) * fator;
		const espQuarto = PARAMETROS_P1.espessuraLinhaQuartoPx;
		const espAtual = modoTopo ? 1.25 : espQuarto + (espLogo - espQuarto) * fatorEspessura;

		corTemp.copy(corInicio).lerp(corQuarto, modoTopo ? 1 : suavizacaoCor);

		// Camada principal
		const opPrinc = modoTopo ? 0.55 : opacidadeContorno;
		camPrinc.mat.linewidth = espAtual;
		camPrinc.mat.color.copy(corTemp);
		camPrinc.mat.opacity = opPrinc;
		camPrinc.obj.visible = opPrinc > 0.004;

		// Arestas internas antes mascaradas à direita do R (só visíveis após t >= 0,86 s ou câmera de topo)
		const opPos = modoTopo ? 0.55 : mostrarPosMascara ? opacidadeContorno : 0;
		camPos.mat.linewidth = modoTopo ? 1.25 : espQuarto;
		camPos.mat.color.copy(corQuarto);
		camPos.mat.opacity = opPos;
		camPos.obj.visible = opPos > 0.004;

		// Rodapé fino no encontro parede-piso
		const opRod = modoTopo ? 0.55 : opacidadeRodape;
		camRodape.mat.linewidth = modoTopo ? 1.25 : espQuarto;
		camRodape.mat.color.copy(corQuarto);
		camRodape.mat.opacity = opRod;
		camRodape.obj.visible = opRod > 0.004;
	};

	const destruir = (): void => {
		camPrinc.geom.dispose();
		camPrinc.mat.dispose();
		camPos.geom.dispose();
		camPos.mat.dispose();
		camRodape.geom.dispose();
		camRodape.mat.dispose();
	};

	return { grupo, atualizar, destruir };
}
