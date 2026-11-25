import * as THREE from 'three';
import { H, PEDRA, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialNatureza, type ModoCor } from '../paleta';
import { criarPrngLocal, pintarConstante } from '../geometria-utils';

export interface OpcoesPedra {
	modoCor: ModoCor;
	escala?: number;
	semente?: string;
	nome?: string;
	/** Apenas para sabotagem controlada do gate A4: omite o corte plano único */
	sabotagemSemCorte?: boolean;
}

/**
 * Contrato da peça (docs/guia-low-poly.md, seção 4).
 */
export const ficha = {
	id: 'tracefarm/pedra-grande-1',
	nome: 'Pedra Noguchi (TraceFarm)',
	tipo: 'pedra-g',
	categoria: 'natureza' as const,
	fechada: true,
	alturaH: H,
	fraseMinima: 'pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face',
	decisaoManual:
		'bloco convexo deitado com 1 corte plano inclinado grande voltado ao sol, cintura reentrante em planos virados para baixo que geram a sombra natural e base enterrada 0,3% H sem fresta',
	caixaDeclaradaFracH: {
		x: Number((PEDRA.grandeLargura / H).toFixed(4)),
		y: Number((PEDRA.grandeAltura / H).toFixed(4)),
		z: Number((PEDRA.grandeProfundidade / H).toFixed(4)),
	},
} as const;

/**
 * Paleta v0 completa do Mini-mundo TraceFarm (20 cores-base, docs/pranchas/tracefarm.md).
 */
export const paleta = {
	familias: [
		{ nome: 'folhagem-oliva', degraus: [...PALETA_V0.folhagemOliva] },
		{ nome: 'passaporte-mata', degraus: [...PALETA_V0.passaporteMata] },
		{ nome: 'mel-madeira', degraus: [...PALETA_V0.melMadeira] },
		{ nome: 'terra-corte', degraus: [...PALETA_V0.terraCorte] },
		{ nome: 'pedra-abrigo', degraus: [...PALETA_V0.pedraAbrigo] },
		{ nome: 'agua-nascente', degraus: [...PALETA_V0.aguaNascente] },
	],
	acento: PALETA_V0.acento,
	luz: PALETA_V0.luz,
};

export const semente = ficha.id;

// ==================== MOTOR CONVEXO EXATO (RECORTE POR SEMI-ESPAÇOS) ====================

interface Vet3 {
	x: number;
	y: number;
	z: number;
}

interface PlanoCorte {
	id: string;
	n: Vet3;
	d: number;
}

interface FacePoligono {
	id: string;
	n: Vet3;
	verts: Vet3[];
}

function vNorm(v: Vet3): Vet3 {
	const len = Math.hypot(v.x, v.y, v.z) || 1;
	return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function vDot(a: Vet3, b: Vet3): number {
	return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vCross(a: Vet3, b: Vet3): Vet3 {
	return {
		x: a.y * b.z - a.z * b.y,
		y: a.z * b.x - a.x * b.z,
		z: a.x * b.y - a.y * b.x,
	};
}

function vSub(a: Vet3, b: Vet3): Vet3 {
	return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vDist(a: Vet3, b: Vet3): number {
	return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function criarCuboInicial(semiLado: number): FacePoligono[] {
	const s = semiLado;
	return [
		{
			id: 'cubo+x',
			n: { x: 1, y: 0, z: 0 },
			verts: [
				{ x: s, y: -s, z: -s },
				{ x: s, y: s, z: -s },
				{ x: s, y: s, z: s },
				{ x: s, y: -s, z: s },
			],
		},
		{
			id: 'cubo-x',
			n: { x: -1, y: 0, z: 0 },
			verts: [
				{ x: -s, y: -s, z: s },
				{ x: -s, y: s, z: s },
				{ x: -s, y: s, z: -s },
				{ x: -s, y: -s, z: -s },
			],
		},
		{
			id: 'cubo+y',
			n: { x: 0, y: 1, z: 0 },
			verts: [
				{ x: -s, y: s, z: s },
				{ x: s, y: s, z: s },
				{ x: s, y: s, z: -s },
				{ x: -s, y: s, z: -s },
			],
		},
		{
			id: 'cubo-y',
			n: { x: 0, y: -1, z: 0 },
			verts: [
				{ x: -s, y: -s, z: -s },
				{ x: s, y: -s, z: -s },
				{ x: s, y: -s, z: s },
				{ x: -s, y: -s, z: s },
			],
		},
		{
			id: 'cubo+z',
			n: { x: 0, y: 0, z: 1 },
			verts: [
				{ x: -s, y: -s, z: s },
				{ x: s, y: -s, z: s },
				{ x: s, y: s, z: s },
				{ x: -s, y: s, z: s },
			],
		},
		{
			id: 'cubo-z',
			n: { x: 0, y: 0, z: -1 },
			verts: [
				{ x: s, y: -s, z: -s },
				{ x: -s, y: -s, z: -s },
				{ x: -s, y: s, z: -s },
				{ x: s, y: s, z: -s },
			],
		},
	];
}

function areaPoligono(verts: readonly Vet3[]): number {
	if (verts.length < 3) return 0;
	let sx = 0;
	let sy = 0;
	let sz = 0;
	const p0 = verts[0];
	for (let i = 1; i < verts.length - 1; i++) {
		const e1 = vSub(verts[i], p0);
		const e2 = vSub(verts[i + 1], p0);
		const c = vCross(e1, e2);
		sx += c.x;
		sy += c.y;
		sz += c.z;
	}
	return 0.5 * Math.hypot(sx, sy, sz);
}

function limparPoligono(verts: readonly Vet3[], eps = 1e-6): Vet3[] {
	const out: Vet3[] = [];
	for (const p of verts) {
		if (out.length === 0 || vDist(out[out.length - 1], p) > eps) {
			out.push(p);
		}
	}
	while (out.length > 1 && vDist(out[0], out[out.length - 1]) <= eps) {
		out.pop();
	}
	return out;
}

function recortarPoliedroPorPlano(faces: FacePoligono[], plano: PlanoCorte): FacePoligono[] {
	const eps = 1e-6;
	const n = vNorm(plano.n);
	const d = plano.d;
	const novasFaces: FacePoligono[] = [];
	const pontosTampa: Vet3[] = [];

	function addPontoTampa(p: Vet3): void {
		for (const q of pontosTampa) {
			if (vDist(p, q) <= 1e-5) return;
		}
		pontosTampa.push(p);
	}

	for (const face of faces) {
		const vs = face.verts;
		const dists = vs.map((v) => vDot(n, v) - d);
		let todosFora = true;
		let todosDentro = true;
		for (const di of dists) {
			if (di <= eps) todosFora = false;
			if (di > eps) todosDentro = false;
		}
		if (todosFora) continue;
		if (todosDentro) {
			for (let i = 0; i < vs.length; i++) {
				if (Math.abs(dists[i]) <= eps) addPontoTampa(vs[i]);
			}
			novasFaces.push(face);
			continue;
		}

		const recortado: Vet3[] = [];
		const m = vs.length;
		for (let i = 0; i < m; i++) {
			const j = (i + 1) % m;
			const vi = vs[i];
			const vj = vs[j];
			const di = dists[i];
			const dj = dists[j];
			const inI = di <= eps;
			const inJ = dj <= eps;

			if (inI) {
				recortado.push(vi);
				if (Math.abs(di) <= eps) addPontoTampa(vi);
			}
			if ((di < -eps && dj > eps) || (di > eps && dj < -eps)) {
				const t = di / (di - dj);
				const inter: Vet3 = {
					x: vi.x + (vj.x - vi.x) * t,
					y: vi.y + (vj.y - vi.y) * t,
					z: vi.z + (vj.z - vi.z) * t,
				};
				recortado.push(inter);
				addPontoTampa(inter);
			}
		}

		const limpo = limparPoligono(recortado, 1e-5);
		if (limpo.length >= 3 && areaPoligono(limpo) > 1e-9) {
			novasFaces.push({ id: face.id, n: face.n, verts: limpo });
		}
	}

	if (pontosTampa.length >= 3) {
		// Ordena os pontos da tampa em sentido CCW visto de +n
		let cx = 0;
		let cy = 0;
		let cz = 0;
		for (const p of pontosTampa) {
			cx += p.x;
			cy += p.y;
			cz += p.z;
		}
		const inv = 1 / pontosTampa.length;
		const cen: Vet3 = { x: cx * inv, y: cy * inv, z: cz * inv };
		const ref: Vet3 = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
		const eixoU = vNorm(vCross(ref, n));
		const eixoV = vNorm(vCross(n, eixoU));

		const ordenados = [...pontosTampa]
			.map((p) => {
				const rel = vSub(p, cen);
				return { p, ang: Math.atan2(vDot(rel, eixoV), vDot(rel, eixoU)) };
			})
			.sort((a, b) => a.ang - b.ang)
			.map((item) => item.p);

		const tampaLimpa = limparPoligono(ordenados, 1e-5);
		if (tampaLimpa.length >= 3 && areaPoligono(tampaLimpa) > 1e-9) {
			novasFaces.push({ id: plano.id, n, verts: tampaLimpa });
		}
	}

	return novasFaces;
}

function construirPoliedroPorPlanos(planos: readonly PlanoCorte[]): FacePoligono[] {
	let faces = criarCuboInicial(3.0);
	for (const p of planos) {
		faces = recortarPoliedroPorPlano(faces, p);
	}
	return soldarVerticesPoliedro(faces, 6e-3);
}

/**
 * Solda vértices quase coincidentes em todo o poliedro convexo (em espaço normalizado)
 * para impedir micro-arestas (< 0,5 mm) e triângulos degenerados após a escala final,
 * preservando a topologia 100% fechada e sem fendas.
 */
function soldarVerticesPoliedro(faces: FacePoligono[], tol: number): FacePoligono[] {
	const unicos: Vet3[] = [];
	const tol2 = tol * tol;

	function mapear(p: Vet3): Vet3 {
		for (const u of unicos) {
			const dx = p.x - u.x;
			const dy = p.y - u.y;
			const dz = p.z - u.z;
			if (dx * dx + dy * dy + dz * dz <= tol2) return u;
		}
		const copia = { x: p.x, y: p.y, z: p.z };
		unicos.push(copia);
		return copia;
	}

	const out: FacePoligono[] = [];
	for (const f of faces) {
		const mapeados: Vet3[] = [];
		for (const v of f.verts) {
			const u = mapear(v);
			if (mapeados.length === 0 || mapeados[mapeados.length - 1] !== u) {
				mapeados.push(u);
			}
		}
		while (mapeados.length > 1 && mapeados[0] === mapeados[mapeados.length - 1]) {
			mapeados.pop();
		}
		if (mapeados.length >= 3 && areaPoligono(mapeados) > 1e-6) {
			out.push({ id: f.id, n: f.n, verts: mapeados });
		}
	}
	return out;
}

// ==================== CONVERSÃO OKLCH INTERNA (REGRA 9 POR GRUPOS DE 2-4 FACES) ====================

function srgbCompParaLinear(c: number): number {
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearParaSrgbComp(c: number): number {
	const v = Math.max(0, Math.min(1, c));
	return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

function hexParaOklchLocal(hex: string): { L: number; C: number; h: number } {
	const limpo = hex.replace('#', '');
	const r = srgbCompParaLinear(parseInt(limpo.slice(0, 2), 16) / 255);
	const g = srgbCompParaLinear(parseInt(limpo.slice(2, 4), 16) / 255);
	const b = srgbCompParaLinear(parseInt(limpo.slice(4, 6), 16) / 255);

	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
	const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const bLab = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

	const C = Math.hypot(a, bLab);
	const hAng = ((Math.atan2(bLab, a) * 180) / Math.PI + 360) % 360;
	return { L, C, h: hAng };
}

function oklchParaCorThree(L: number, C: number, hGraus: number): THREE.Color {
	const hRad = (hGraus * Math.PI) / 180;
	const a = C * Math.cos(hRad);
	const bLab = C * Math.sin(hRad);

	const l_ = L + 0.3963377774 * a + 0.2158037573 * bLab;
	const m_ = L - 0.1055613458 * a - 0.0638541728 * bLab;
	const s_ = L - 0.0894841775 * a - 1.291485548 * bLab;

	const l = l_ * l_ * l_;
	const m = m_ * m_ * m_;
	const s = s_ * s_ * s_;

	const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
	const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
	const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

	const r = linearParaSrgbComp(rLin);
	const g = linearParaSrgbComp(gLin);
	const b = linearParaSrgbComp(bLin);

	const cor = new THREE.Color();
	cor.setRGB(r, g, b, THREE.SRGBColorSpace);
	return cor;
}

// ==================== RECEITA ESCULTÓRICA DA PEDRA (B PRINCIPAL + A VARIAÇÃO) ====================

/**
 * Converte vetor da câmera de 3/4 (u = direita na tela, w = frente para câmera, y = cima)
 * para coordenadas locais da pedra (X, Y, Z), permitindo esculpir diretamente no ritmo dos estudos B e A.
 */
function normalNoQuadroEstudo(
	dirTela: number,
	frenteTela: number,
	cima: number,
	espelhoX: number,
	giroRad: number,
): Vet3 {
	// Quadro alinhado à vista de 3/4 (az 26°) para reproduzir o ritmo exato de ombros, corte e cintura
	// dos estudos B e A mantendo encaixe limpo na Vitrine sem colidir com a vegetação vizinha.
	const u = dirTela * espelhoX;
	const x0 = u * 0.8988 + frenteTela * 0.4384;
	const z0 = u * -0.4384 + frenteTela * 0.8988;
	const c = Math.cos(giroRad);
	const s = Math.sin(giroRad);
	return vNorm({
		x: x0 * c + z0 * s,
		y: cima,
		z: -x0 * s + z0 * c,
	});
}

function gerarPlanosPedra(
	sementeStr: string,
	grande: boolean,
	sabotagemSemCorte: boolean,
): { planos: PlanoCorte[]; perfilA: number; espelhoX: number; giroRad: number } {
	const rnd = criarPrngLocal(sementeStr);
	const ehPrincipal = sementeStr === ficha.id || sementeStr === 'tracefarm/pedra/01';

	// perfilA = 0 -> estudo B (mais baixa e deitada, principal); perfilA = 1 -> estudo A (mais cheia)
	const perfilA = ehPrincipal ? 0.0 : sementeStr === 'tracefarm/pedra-grande-2' ? 0.86 : rnd();
	const espelhoX = ehPrincipal ? 1 : rnd() < 0.5 ? 1 : -1;
	const giroRad = ehPrincipal ? 0 : (rnd() - 0.5) * 0.85;

	const j = (amp: number) => (ehPrincipal ? 0 : (rnd() - 0.5) * 2 * amp);

	// Função auxiliar de criação de plano com leve variação controlada por semente
	const plano = (
		id: string,
		u: number,
		w: number,
		y: number,
		dBase: number,
		jDir = 0.032,
		jDist = 0.018,
	): PlanoCorte => ({
		id,
		n: normalNoQuadroEstudo(u + j(jDir), w + j(jDir), y + j(jDir * 0.5), espelhoX, giroRad),
		d: dBase + j(jDist),
	});

	if (!grande) {
		// Pedra pequena (pedra-p: 8 a 20 triângulos, 8 planos ativos -> 18-20 tris)
		// Versão enxuta da mesma família: bloco baixo deitado, 1 corte plano grande dominante (>= 1,5× a 2ª face)
		// e cintura reentrante em sombra natural (nunca piramidal).
		const planosP: PlanoCorte[] = [
			{ id: 'base', n: { x: 0, y: -1, z: 0 }, d: 0.34 + perfilA * 0.03 },
			// 3 planos superiores/laterais enxutos em volta do corte principal
			plano('ombro-topo-esq', -0.74, 0.14, 0.66, 0.68 + perfilA * 0.03, 0.028, 0.012),
			plano('ombro-dir', 0.94, 0.12, 0.32, 0.70 - perfilA * 0.03, 0.028, 0.012),
			plano('costas-topo', -0.06, -0.96, 0.26, 0.64 + perfilA * 0.03, 0.028, 0.012),
			// 3 planos inferiores firmes com dobra escura na esquerda/frente
			plano('cintura-frente-esq', -0.72, 0.52, -0.46, 0.70 + perfilA * 0.02, 0.028, 0.012),
			plano('cintura-frente-dir', 0.24, 0.92, -0.30, 0.68, 0.028, 0.012),
			plano('cintura-tras', 0.08, -0.90, -0.42, 0.66, 0.028, 0.012),
		];
		if (!sabotagemSemCorte) {
			// Corte plano único inclinado amplo e dominante (pega o sol e limpa toda a face frontal-superior)
			planosP.push(plano('corte-principal', -0.04, 0.52, 0.85, 0.245 + perfilA * 0.028, 0.02, 0.01));
		}
		return { planos: planosP, perfilA, espelhoX, giroRad };
	}

	// Pedra grande (pedra-g: 24 a 60 triângulos, 14 facetas limpas em casco convexo)
	// Fiel ao estudo B (principal: baixa, deitada, base larga assentada, rampa superior-esquerda em 2 planos,
	// 1 corte plano luminoso grande e faixa escura da cintura só pela luz + geometria)
	// e variando até o estudo A (mais cheia) conforme a semente.
	const planosG: PlanoCorte[] = [
		// 1. Base enterrada larga e sólida (oculta sob o terreno, assentada pesada no chão)
		{ id: 'base', n: { x: 0, y: -1, z: 0 }, d: 0.34 + perfilA * 0.04 },

		// 2. Ombros superiores e laterais ao redor do corte (2 planos nítidos acima da crista diagonal, sem pico agudo)
		// Rampa superior-esquerda larga voltada ligeiramente para frente/cima (claramente visível acima do corte no estudo B!)
		plano('ombro-topo-esq', -0.36, 0.18, 0.915, 0.455 + perfilA * 0.055, 0.024, 0.011),
		// Faceta lateral-alta esquerda descendo até a proa esquerda
		plano('ombro-proa-esq', -0.80, 0.16, 0.58, 0.76 - perfilA * 0.04, 0.028, 0.013),
		// Faceta direita encorpada descendo da crista direita até o canto direito da cintura
		plano('ombro-dir', 0.80, 0.18, 0.57, 0.79 - perfilA * 0.04, 0.028, 0.013),
		// Costas superiores (dá massa cheia de perfil e topo)
		plano('costas-topo', 0.04, -0.78, 0.62, 0.70 + perfilA * 0.04, 0.028, 0.013),
		// Costas esquerda-superior
		plano('costas-esq', -0.66, -0.66, 0.36, 0.73, 0.028, 0.013),
		// Costas direita
		plano('costas-dir', 0.66, -0.68, 0.32, 0.78 - perfilA * 0.03, 0.028, 0.013),

		// 3. Cintura e pés largos assentados no chão (base larga e pesada, dobra escura SÓ pela luz + geometria!)
		// Dobra escura esquerda-frontal sob a proa (virada para esquerda-baixo -> sombra nítida do estudo B)
		plano('cintura-sombra-esq', -0.70, 0.50, -0.51, 0.76 + perfilA * 0.02, 0.024, 0.011),
		// Faixa escura frontal-central logo sob o corte (inclinada para baixo/esquerda -> sombra da cintura)
		plano('cintura-sombra-centro', -0.26, 0.72, -0.64, 0.66 + perfilA * 0.02, 0.024, 0.011),
		// Face frontal-inferior ampla e quase aprumada (assenta firme no chão e pega luz suave como no estudo B/A)
		plano('base-frente-dir', 0.18, 0.96, -0.21, 0.67 + perfilA * 0.02, 0.024, 0.011),
		// Pé inferior-direito largo e firme (fecha a base à direita sem afunilar em V!)
		plano('cintura-dir', 0.86, 0.38, -0.34, 0.80 - perfilA * 0.02, 0.024, 0.011),
		// Costas inferiores (fecham a base sólida atrás)
		plano('cintura-tras-esq', -0.44, -0.84, -0.31, 0.73, 0.024, 0.011),
		plano('cintura-tras-dir', 0.46, -0.84, -0.31, 0.76, 0.024, 0.011),
	];

	if (!sabotagemSemCorte) {
		// 4. O CORTE PLANO ÚNICO INCLINADO QUE LIMPA A FACE (Noguchi R04, estudo B e A)
		// Normal aponta para cima-frente-sol (dot com DIRECAO_SOL ~ 0,96), revelando ombro-topo-esq acima da crista!
		planosG.push(plano('corte-principal', -0.04, 0.66, 0.75, 0.385 + perfilA * 0.045, 0.02, 0.01));
	}

	return { planos: planosG, perfilA, espelhoX, giroRad };
}

/**
 * Monta geometria não-indexada a partir das faces poligonais convexas,
 * normalizando exatamente para as dimensões declaradas e enterrando a base 0,3% H no chão.
 */
function montarGeometriaPedra(
	faces: FacePoligono[],
	sementeStr: string,
	escala: number,
	perfilA: number,
	modoCor: ModoCor,
): THREE.BufferGeometry {
	// 1. Mede caixa bruta do poliedro convexo
	let minX = Infinity;
	let maxX = -Infinity;
	let minY = Infinity;
	let maxY = -Infinity;
	let minZ = Infinity;
	let maxZ = -Infinity;

	for (const f of faces) {
		for (const v of f.verts) {
			if (v.x < minX) minX = v.x;
			if (v.x > maxX) maxX = v.x;
			if (v.y < minY) minY = v.y;
			if (v.y > maxY) maxY = v.y;
			if (v.z < minZ) minZ = v.z;
			if (v.z > maxZ) maxZ = v.z;
		}
	}

	const spanX = Math.max(1e-5, maxX - minX);
	const spanY = Math.max(1e-5, maxY - minY);
	const spanZ = Math.max(1e-5, maxZ - minZ);
	const cenX = (minX + maxX) * 0.5;
	const cenZ = (minZ + maxZ) * 0.5;

	// Dimensões alvo:
	// - Grande (escala >= 0,8): B (perfilA=0) crava a caixa declarada completa (12,5×8,0×10,5% H),
	//   A (perfilA=1) fica ~9% mais compacta em largura (mais cheia), sempre sem colidir com a vegetação vizinha.
	// - Pequena (escala < 0,8): planta levemente mais enxuta para preservar folga limpa com os tufos vizinhos da Vitrine.
	const grande = escala >= 0.8;
	const fatorLarg = grande ? 1.0 - perfilA * 0.09 : 0.90 - perfilA * 0.04;
	const fatorProf = grande ? 1.0 - perfilA * 0.05 : 0.88 - perfilA * 0.03;
	const fatorAlt = grande ? 1.0 : 0.82 + perfilA * 0.06;
	const alvoX = PEDRA.grandeLargura * escala * fatorLarg;
	const alvoY = PEDRA.grandeAltura * escala * fatorAlt;
	const alvoZ = PEDRA.grandeProfundidade * escala * fatorProf;

	// A base entra 0,3% H no terreno (sem fresta, sem base plana aparente, dentro da tolerância 0,4% H do gate A3)
	const enterro = h(0.003) * Math.min(1.0, escala);

	const escX = alvoX / spanX;
	const escY = alvoY / spanY;
	const escZ = alvoZ / spanZ;

	// Centraliza na origem XZ com mínimo ajuste (-0,5% H em Z na grande principal) para preservar folga limpa com o tufo frontal
	const ajusteZ = grande ? -h(0.006) * (1 - perfilA) : 0;
	const facesEscaladas: FacePoligono[] = faces.map((f) => {
		const verts = f.verts.map((v) => ({
			x: (v.x - cenX) * escX,
			y: (v.y - minY) * escY - enterro,
			z: (v.z - cenZ) * escZ + ajusteZ,
		}));
		// Recalcula normal exata após escala não-uniforme
		const e1 = vSub(verts[1], verts[0]);
		const e2 = vSub(verts[2], verts[0]);
		const n = vNorm(vCross(e1, e2));
		return { id: f.id, n, verts };
	});

	// 2. Constrói adjacência entre faces (duas faces vizinhas compartilham >= 2 vértices próximos)
	const numFaces = facesEscaladas.length;
	const vizinhos: number[][] = Array.from({ length: numFaces }, () => []);
	for (let i = 0; i < numFaces; i++) {
		for (let j = i + 1; j < numFaces; j++) {
			let comuns = 0;
			for (const va of facesEscaladas[i].verts) {
				for (const vb of facesEscaladas[j].verts) {
					if (vDist(va, vb) < 1e-4) {
						comuns++;
						break;
					}
				}
				if (comuns >= 2) break;
			}
			if (comuns >= 2) {
				vizinhos[i].push(j);
				vizinhos[j].push(i);
			}
		}
	}

	// 3. Agrupa faces vizinhas em ilhas conexas de 2 a 4 faces (Regra 9 — zero ruído por triângulo isolado)
	// Sem pintar faixa escura na cintura: toda a pedra parte do mesmo material pedra-abrigo,
	// com variação sutil em OKLCH (±0,022 em L, ±4,5° em H) por ilhas de 2–4 faces.
	const rndCor = criarPrngLocal(`${sementeStr}/cor-grupos`);
	const grupoDe = new Int32Array(numFaces).fill(-1);
	const grupos: number[][] = [];

	// Ordena começando pelo corte principal para que ele lidere um grupo coeso de 2–3 faces
	const ordem = Array.from({ length: numFaces }, (_, i) => i).sort((a, b) => {
		if (facesEscaladas[a].id === 'corte-principal') return -1;
		if (facesEscaladas[b].id === 'corte-principal') return 1;
		return a - b;
	});

	for (const i of ordem) {
		if (grupoDe[i] !== -1) continue;
		const alvoTam = facesEscaladas[i].id === 'corte-principal' ? 2 : 2 + Math.floor(rndCor() * 3);
		const gid = grupos.length;
		const membros = [i];
		grupoDe[i] = gid;
		const fila = [i];

		while (fila.length > 0 && membros.length < alvoTam) {
			const atual = fila.shift()!;
			// Prioriza vizinhos com orientação mais próxima (evita misturar corte com cintura escura)
			const cands = [...vizinhos[atual]]
				.filter((v) => grupoDe[v] === -1)
				.sort((a, b) => vDot(facesEscaladas[atual].n, facesEscaladas[b].n) - vDot(facesEscaladas[atual].n, facesEscaladas[a].n));
			for (const v of cands) {
				if (membros.length >= alvoTam) break;
				grupoDe[v] = gid;
				membros.push(v);
				fila.push(v);
			}
		}

		if (membros.length === 1 && vizinhos[i].length > 0) {
			let melhorG = -1;
			let menorTam = Infinity;
			for (const v of vizinhos[i]) {
				const gv = grupoDe[v];
				if (gv !== -1 && grupos[gv].length < menorTam) {
					menorTam = grupos[gv].length;
					melhorG = gv;
				}
			}
			if (melhorG !== -1) {
				grupoDe[i] = melhorG;
				grupos[melhorG].push(i);
				continue;
			}
		}
		grupos.push(membros);
	}

	// Base da pedra: pedraAbrigo[0] (#d8d0c1, claro quente) no grupo do corte principal e pedraAbrigo[1] (#b5b1a3, médio)
	// nos demais grupos conexos de 2–4 faces, com deslocamentos sutis dentro da Regra 9 (sem pintar faixa na cintura).
	const claroLch = hexParaOklchLocal(PALETA_V0.pedraAbrigo[0]);
	const medioLch = hexParaOklchLocal(PALETA_V0.pedraAbrigo[1]);
	const offsetsGrupo = [
		{ base: claroLch, dL: -0.024, dH: +4.2, dC: +0.002 }, // grupo 0 (corte principal + ombro): pedra clara quente do estudo B
		{ base: medioLch, dL: +0.024, dH: -4.4, dC: +0.002 },
		{ base: medioLch, dL: +0.016, dH: +4.5, dC: -0.002 },
		{ base: medioLch, dL: -0.018, dH: -4.2, dC: +0.002 },
		{ base: claroLch, dL: -0.030, dH: -4.6, dC: -0.002 },
	];

	const coresGrupo: THREE.Color[] = grupos.map((_, gid) => {
		const off = offsetsGrupo[gid % offsetsGrupo.length];
		return oklchParaCorThree(
			Math.max(0.30, Math.min(0.92, off.base.L + off.dL)),
			Math.max(0.012, off.base.C + off.dC),
			(off.base.h + off.dH + 360) % 360,
		);
	});

	// 4. Emite triângulos não-indexados em leque por face (todos os triângulos da mesma face são 100% coplanares e mesma cor!)
	const pos: number[] = [];
	const col: number[] = [];
	for (let fIdx = 0; fIdx < numFaces; fIdx++) {
		const f = facesEscaladas[fIdx];
		const cor = coresGrupo[grupoDe[fIdx]];
		const p0 = f.verts[0];
		for (let k = 1; k < f.verts.length - 1; k++) {
			const p1 = f.verts[k];
			const p2 = f.verts[k + 1];
			pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
			col.push(cor.r, cor.g, cor.b, cor.r, cor.g, cor.b, cor.r, cor.g, cor.b);
		}
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	geo.computeVertexNormals();

	if (modoCor === 'id') {
		return pintarConstante(geo, CORES_ID.miniMundo);
	}
	return geo;
}

/**
 * Pedra facetada à la Isamu Noguchi (R04 · A4 final):
 * "pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face"
 * Altura exata = 8,0% H quando escala = 1 (tabela oficial).
 * Base entra 0,3% H no terreno (sem fresta e sem base plana aparente).
 */
export function criarPedra(opcoes: OpcoesPedra): THREE.Object3D {
	const esc = opcoes.escala ?? 1.0;
	const sementeStr = opcoes.semente ?? ficha.id;
	const grande = esc >= 0.8;

	const { planos, perfilA } = gerarPlanosPedra(sementeStr, grande, Boolean(opcoes.sabotagemSemCorte));
	const faces = construirPoliedroPorPlanos(planos);
	const geo = montarGeometriaPedra(faces, sementeStr, esc, perfilA, opcoes.modoCor);

	const mat = criarMaterialNatureza({
		modoCor: opcoes.modoCor,
		categoriaId: 'miniMundo',
		vertexColors: true,
	});

	const mesh = new THREE.Mesh(geo, mat);
	mesh.name = opcoes.nome ?? 'pedra';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	mesh.userData.perfilA = Number(perfilA.toFixed(3));
	mesh.userData.temCorte = !opcoes.sabotagemSemCorte;
	mesh.userData.totalFacetasDeclarado = faces.length;
	return mesh;
}

/**
 * Entrada oficial do contrato de peça (seção 4 do guia-low-poly.md) para o gate automático.
 */
export function criarPeca(sementePeca: string = ficha.id): THREE.Object3D {
	return criarPedra({
		modoCor: 'v0',
		escala: 1.0,
		semente: sementePeca,
		nome: 'pedra',
	});
}
