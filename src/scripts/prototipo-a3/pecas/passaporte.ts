import * as THREE from 'three';
import { CHANFRO_FABRICADO, H, PASSAPORTE, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialFabricado, type ModoCor } from '../paleta';
import { mesclarGeometrias, pintarConstante, transformarGeometria } from '../geometria-utils';

/** Espessura útil de cada capa rígida chanfrada (permite chanfro de 0,50% H conforme Regras 3 e 6) */
const ESPESSURA_CAPA = h(0.0114);
const CHANFRO_CAPA = h(0.005); // 0,50% H (dentro de 0,5–0,8% H)
const LARGURA_LOMBADA = h(0.0235);
const FOLGA_VINCO = h(0.0016); // folga > (ESPESSURA_CAPA/2)*sin(13°) = 0,128% H -> zero interpenetração na dobradiça!
const PROFUNDIDADE_ASSINATURA = h(0.0022); // 0,0022 H: relevo esculpido legível em 1440×900 aproximacao-cinza sem emissivo em cinza
const FOLGA_Z_ASSINATURA = h(0.00055); // > tolerância de solda (1e-4) e zero z-fighting em dpr 1..3

export type QualidadeAssinatura = 'completa' | 'simplificada';
export type SabotagemPassaporte = 'titulo-deslocado' | 'folha-escondida' | 'selo-rodada-1';

/** Limiares de altura projetada (px CSS) com histerese para troca sem estalo entre simplificada e completa */
export const PASSAPORTE_LOD_LIMIARES = {
	subirParaCompletaPx: 90,
	descerParaSimplificadaPx: 78,
} as const;

export interface OpcoesPassaporte {
	modoCor: ModoCor;
	/** Qualidade da assinatura vetorial: 'completa' na aproximação (padrão) e 'simplificada' no Quarto */
	detalhe?: QualidadeAssinatura;
	/** Quando verdadeiro, cria ambas as capas (completa e simplificada) uma única vez para troca só por visibilidade */
	habilitarLod?: boolean;
	/** Uso exclusivo do gate para provar detecção de defeitos */
	sabotagem?: SabotagemPassaporte;
}

/** Contrato da seção 4 do guia-low-poly.md */
export const ficha = {
	id: 'tracefarm/passaporte',
	nome: 'Passaporte de origem',
	tipo: 'objeto-simbolo',
	categoria: 'fabricado',
	fechada: true,
	alturaH: H,
	fraseMinima:
		'passaporte = capa verde-mata dobrada em lombada vincada + miolo aparente + assinatura vetorial',
	decisaoManual:
		'Capa em canto reto como na capa real (quatro cantos iguais com o mesmo chanfro fino de 0,50% H), costura interna fechada na raiz da lombada em todos os azimutes, folha interna #FFE100 dobrada a 7,8° lida como fita limpa pela abertura de 13° sobre o miolo creme recuado e contracapa reta; capa frontal no grupo dobradica-capa (13°) pronta para a Passagem; assinatura vetorial em relevo real (0,0022 H, selo 0,00187 H) legível em 1440×900 aproximacao-cinza, material padrão dedicado para o texto creme #FFF4D2 (L>=0,92 idêntico nos dois LODs, sem injeção por shader e fosco puro em argila cinza) e LOD alinhado ao plano frontal sem estalo em 78, 84 e 90 px.',
	excecoesMaterial: ['texto-vetorial'],
	malhaTipografica: 'passaporte-capa-frontal',
	excecoesLuminosidade: [{ hex: PALETA_V0.luz, motivo: 'nucleo-luz' }],
	apoio: 'flutuante',
	minYEsperadoFracaoH: -0.17,
	familiasCor: ['passaporte-mata', 'pedra-abrigo'],
} as const;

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
} as const;

export const semente = 'tracefarm/passaporte';

// ============================================================================
// 1. PRIMITIVA DE PLACA CONVEXA CHANFRADA (LIVRO — INTACTO DA RODADA 1)
// ============================================================================

type Pt2 = readonly [number, number];

function areaAssinada2D(pts: readonly Pt2[]): number {
	let s = 0;
	for (let i = 0; i < pts.length; i++) {
		const [x0, y0] = pts[i];
		const [x1, y1] = pts[(i + 1) % pts.length];
		s += x0 * y1 - x1 * y0;
	}
	return 0.5 * s;
}

function recuarPoligonoConvexoCCW(ptsCCW: readonly Pt2[], c: number): Pt2[] {
	const n = ptsCCW.length;
	const normais: [number, number][] = [];
	for (let i = 0; i < n; i++) {
		const [x0, y0] = ptsCCW[i];
		const [x1, y1] = ptsCCW[(i + 1) % n];
		const dx = x1 - x0;
		const dy = y1 - y0;
		const len = Math.hypot(dx, dy) || 1;
		normais.push([-dy / len, dx / len]);
	}

	const recuado: Pt2[] = [];
	for (let i = 0; i < n; i++) {
		const nPrev = normais[(i - 1 + n) % n];
		const nNext = normais[i];
		const dot = nPrev[0] * nNext[0] + nPrev[1] * nNext[1];
		const denom = Math.max(0.25, 1 + dot);
		const escala = c / denom;
		const ox = (nPrev[0] + nNext[0]) * escala;
		const oy = (nPrev[1] + nNext[1]) * escala;
		recuado.push([ptsCCW[i][0] + ox, ptsCCW[i][1] + oy]);
	}
	return recuado;
}

function criarPlacaChanfrada(
	contornoXY: readonly Pt2[],
	espessuraZ: number,
	chanfroDesejado: number,
): THREE.BufferGeometry {
	const ptsCCW: Pt2[] =
		areaAssinada2D(contornoXY) >= 0 ? [...contornoXY] : [...contornoXY].reverse();
	const n = ptsCCW.length;
	const hz = espessuraZ * 0.5;
	const c = Math.min(chanfroDesejado, hz * 0.86);
	const inner = recuarPoligonoConvexoCCW(ptsCCW, c);

	const verts: number[] = [];
	for (const [x, y] of inner) verts.push(x, y, hz);
	for (const [x, y] of ptsCCW) verts.push(x, y, hz - c);
	for (const [x, y] of ptsCCW) verts.push(x, y, -(hz - c));
	for (const [x, y] of inner) verts.push(x, y, -hz);

	const idx: number[] = [];
	for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1);
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n;
		idx.push(i, n + i, n + j, i, n + j, j);
	}
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n;
		idx.push(n + i, 2 * n + i, 2 * n + j, n + i, 2 * n + j, n + j);
	}
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n;
		idx.push(2 * n + i, 3 * n + i, 3 * n + j, 2 * n + i, 3 * n + j, 2 * n + j);
	}
	const offTras = 3 * n;
	for (let i = 1; i < n - 1; i++) idx.push(offTras, offTras + i + 1, offTras + i);

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(idx);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

function criarContornoRetangular(x0: number, x1: number, y0: number, y1: number): Pt2[] {
	return [
		[x0, y0],
		[x1, y0],
		[x1, y1],
		[x0, y1],
	];
}

// ============================================================================
// 2. MOTOR VETORIAL SVG -> THREE.SHAPE -> EXTRUSÃO MANIFOLD COM CURVAS LISAS
// ============================================================================

/**
 * Remove apenas vértices duplicados e pontos estritamente colineares (< 1°),
 * preservando integralmente as curvas lisas das letras e do selo botânico.
 */
function limparPoligono2D(pts: readonly THREE.Vector2[], tolDist = 1e-5): THREE.Vector2[] {
	const limpos: THREE.Vector2[] = [];
	for (const p of pts) {
		const ult = limpos[limpos.length - 1];
		if (!ult || ult.distanceToSquared(p) > tolDist * tolDist) {
			limpos.push(p.clone());
		}
	}
	if (limpos.length > 1 && limpos[0].distanceToSquared(limpos[limpos.length - 1]) <= tolDist * tolDist) {
		limpos.pop();
	}
	if (limpos.length <= 3) return limpos;

	const prox: THREE.Vector2[] = [];
	const n = limpos.length;
	for (let i = 0; i < n; i++) {
		const prev = limpos[(i - 1 + n) % n];
		const cur = limpos[i];
		const next = limpos[(i + 1) % n];
		const dx1 = cur.x - prev.x;
		const dy1 = cur.y - prev.y;
		const dx2 = next.x - cur.x;
		const dy2 = next.y - cur.y;
		const l1 = Math.hypot(dx1, dy1);
		const l2 = Math.hypot(dx2, dy2);
		if (l1 <= tolDist || l2 <= tolDist) continue;
		const dot = Math.max(-1, Math.min(1, (dx1 * dx2 + dy1 * dy2) / (l1 * l2)));
		const angGraus = (Math.acos(dot) * 180) / Math.PI;
		if (angGraus < 2.6 && n > 3) continue;
		prox.push(cur);
	}
	return prox.length >= 3 ? prox : limpos;
}

function areaPoligonoVec2(pts: readonly THREE.Vector2[]): number {
	let s = 0;
	for (let i = 0; i < pts.length; i++) {
		const a = pts[i];
		const b = pts[(i + 1) % pts.length];
		s += a.x * b.y - b.x * a.y;
	}
	return 0.5 * s;
}

function pontoNoPoligono2D(p: THREE.Vector2, poly: readonly THREE.Vector2[]): boolean {
	let dentro = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const xi = poly[i].x;
		const yi = poly[i].y;
		const xj = poly[j].x;
		const yj = poly[j].y;
		const cruza = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-18) + xi;
		if (cruza) dentro = !dentro;
	}
	return dentro;
}

function montarShapesDeContornos(
	contornosBrutos: readonly THREE.Vector2[][],
	tolDist = 1e-5,
): THREE.Shape[] {
	const polis: { pts: THREE.Vector2[]; area: number }[] = [];
	for (const raw of contornosBrutos) {
		const pts = limparPoligono2D(raw, tolDist);
		if (pts.length < 3) continue;
		const area = areaPoligonoVec2(pts);
		if (Math.abs(area) < tolDist * tolDist * 2) continue;
		polis.push({ pts, area });
	}

	const profundidade = polis.map((_, i) => {
		let d = 0;
		const amostra = polis[i].pts[0];
		for (let j = 0; j < polis.length; j++) {
			if (i === j) continue;
			if (Math.abs(polis[j].area) > Math.abs(polis[i].area) && pontoNoPoligono2D(amostra, polis[j].pts)) {
				d++;
			}
		}
		return d;
	});

	const externos: { idx: number; shape: THREE.Shape; poly: THREE.Vector2[]; absArea: number }[] = [];
	for (let i = 0; i < polis.length; i++) {
		if (profundidade[i] % 2 === 0) {
			const ptsCCW = polis[i].area > 0 ? polis[i].pts : [...polis[i].pts].reverse();
			const sh = new THREE.Shape();
			sh.moveTo(ptsCCW[0].x, ptsCCW[0].y);
			for (let k = 1; k < ptsCCW.length; k++) sh.lineTo(ptsCCW[k].x, ptsCCW[k].y);
			sh.closePath();
			externos.push({ idx: i, shape: sh, poly: ptsCCW, absArea: Math.abs(polis[i].area) });
		}
	}

	for (let i = 0; i < polis.length; i++) {
		if (profundidade[i] % 2 === 1) {
			const amostra = polis[i].pts[0];
			let pai: (typeof externos)[number] | null = null;
			for (const ext of externos) {
				if (ext.absArea > Math.abs(polis[i].area) && pontoNoPoligono2D(amostra, ext.poly)) {
					if (!pai || ext.absArea < pai.absArea) pai = ext;
				}
			}
			if (pai) {
				const ptsCW = polis[i].area < 0 ? polis[i].pts : [...polis[i].pts].reverse();
				const furo = new THREE.Path();
				furo.moveTo(ptsCW[0].x, ptsCW[0].y);
				for (let k = 1; k < ptsCW.length; k++) furo.lineTo(ptsCW[k].x, ptsCW[k].y);
				furo.closePath();
				pai.shape.holes.push(furo);
			}
		}
	}

	return externos.map((e) => e.shape);
}

function parseSvgParaShapes(
	d: string,
	sx: number,
	sy: number,
	xOff: number,
	yOff: number,
	curveSegs = 6,
): THREE.Shape[] {
	const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
	if (!tokens) return [];

	const contornos: THREE.Vector2[][] = [];
	let atual: THREE.Vector2[] | null = null;
	let cx = 0;
	let cy = 0;
	let startX = 0;
	let startY = 0;
	let cmd = '';
	let i = 0;

	const num = (): number => Number(tokens[i++]);
	const ehLetra = (s: string | undefined): boolean => Boolean(s && /^[a-zA-Z]$/.test(s));
	const pt = (x: number, y: number): THREE.Vector2 => new THREE.Vector2(xOff + x * sx, yOff + y * sy);

	const amostrarQuad = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) => {
		for (let k = 1; k <= curveSegs; k++) {
			const t = k / curveSegs;
			const mt = 1 - t;
			atual!.push(
				pt(
					mt * mt * x0 + 2 * mt * t * x1 + t * t * x2,
					mt * mt * y0 + 2 * mt * t * y1 + t * t * y2,
				),
			);
		}
	};

	const amostrarCubic = (
		x0: number,
		y0: number,
		x1: number,
		y1: number,
		x2: number,
		y2: number,
		x3: number,
		y3: number,
	) => {
		for (let k = 1; k <= curveSegs; k++) {
			const t = k / curveSegs;
			const mt = 1 - t;
			atual!.push(
				pt(
					mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3,
					mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3,
				),
			);
		}
	};

	while (i < tokens.length) {
		if (ehLetra(tokens[i])) cmd = tokens[i++];
		switch (cmd) {
			case 'M': {
				const x = num();
				const y = num();
				atual = [pt(x, y)];
				contornos.push(atual);
				cx = startX = x;
				cy = startY = y;
				cmd = 'L';
				break;
			}
			case 'm': {
				const x = cx + num();
				const y = cy + num();
				atual = [pt(x, y)];
				contornos.push(atual);
				cx = startX = x;
				cy = startY = y;
				cmd = 'l';
				break;
			}
			case 'L': {
				const x = num();
				const y = num();
				atual?.push(pt(x, y));
				cx = x;
				cy = y;
				break;
			}
			case 'l': {
				const x = cx + num();
				const y = cy + num();
				atual?.push(pt(x, y));
				cx = x;
				cy = y;
				break;
			}
			case 'H': {
				const x = num();
				atual?.push(pt(x, cy));
				cx = x;
				break;
			}
			case 'h': {
				const x = cx + num();
				atual?.push(pt(x, cy));
				cx = x;
				break;
			}
			case 'V': {
				const y = num();
				atual?.push(pt(cx, y));
				cy = y;
				break;
			}
			case 'v': {
				const y = cy + num();
				atual?.push(pt(cx, y));
				cy = y;
				break;
			}
			case 'Q': {
				const x1 = num();
				const y1 = num();
				const x2 = num();
				const y2 = num();
				if (atual) amostrarQuad(cx, cy, x1, y1, x2, y2);
				cx = x2;
				cy = y2;
				break;
			}
			case 'q': {
				const x1 = cx + num();
				const y1 = cy + num();
				const x2 = cx + num();
				const y2 = cy + num();
				if (atual) amostrarQuad(cx, cy, x1, y1, x2, y2);
				cx = x2;
				cy = y2;
				break;
			}
			case 'C': {
				const x1 = num();
				const y1 = num();
				const x2 = num();
				const y2 = num();
				const x3 = num();
				const y3 = num();
				if (atual) amostrarCubic(cx, cy, x1, y1, x2, y2, x3, y3);
				cx = x3;
				cy = y3;
				break;
			}
			case 'c': {
				const x1 = cx + num();
				const y1 = cy + num();
				const x2 = cx + num();
				const y2 = cy + num();
				const x3 = cx + num();
				const y3 = cy + num();
				if (atual) amostrarCubic(cx, cy, x1, y1, x2, y2, x3, y3);
				cx = x3;
				cy = y3;
				break;
			}
			case 'Z':
			case 'z': {
				cx = startX;
				cy = startY;
				cmd = '';
				break;
			}
			default:
				i++;
				break;
		}
	}

	return montarShapesDeContornos(contornos, Math.min(Math.abs(sx), Math.abs(sy)) * 0.2);
}

/** Amostra curva Bézier cúbica em `segs` segmentos (incluindo início e fim). */
function amostrarCubicaPts(p0: Pt2, p1: Pt2, p2: Pt2, p3: Pt2, segs: number): Pt2[] {
	const out: Pt2[] = [];
	for (let k = 0; k <= segs; k++) {
		const t = k / segs;
		const mt = 1 - t;
		out.push([
			mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
			mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
		]);
	}
	return out;
}

/** Amostra curva Bézier quadrática em `segs` segmentos (incluindo início e fim). */
function amostrarQuadraticaPts(p0: Pt2, p1: Pt2, p2: Pt2, segs: number): Pt2[] {
	const out: Pt2[] = [];
	for (let k = 0; k <= segs; k++) {
		const t = k / segs;
		const mt = 1 - t;
		out.push([
			mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
			mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
		]);
	}
	return out;
}

/**
 * Recorta uma polilinha aberta contra o limite direito `xMax`, devolvendo um ou mais sub-trechos
 * válidos inteiramente dentro de `x <= xMax` (evita esmagar vértices sobrepostos -> 0 bordas abertas!).
 */
function recortarPolilinhaXMax(pontos: readonly Pt2[], xMax: number): Pt2[][] {
	const trechos: Pt2[][] = [];
	let atual: Pt2[] = [];
	for (let i = 0; i < pontos.length; i++) {
		const p = pontos[i];
		const dentro = p[0] <= xMax;
		if (i > 0) {
			const prev = pontos[i - 1];
			const prevDentro = prev[0] <= xMax;
			if (prevDentro !== dentro) {
				const t = (xMax - prev[0]) / (p[0] - prev[0] || 1e-9);
				const inter: Pt2 = [xMax, prev[1] + (p[1] - prev[1]) * t];
				if (prevDentro) {
					atual.push(inter);
					if (atual.length >= 2) trechos.push(atual);
					atual = [];
				} else {
					atual = [inter];
				}
			}
		}
		if (dentro) atual.push(p);
	}
	if (atual.length >= 2) trechos.push(atual);
	const limparTrecho = (pts: Pt2[]): Pt2[] => {
		const out: Pt2[] = [];
		for (const p of pts) {
			const ult = out[out.length - 1];
			if (!ult || Math.hypot(p[0] - ult[0], p[1] - ult[1]) > 0.0006) {
				out.push(p);
			} else if (out.length >= 2) {
				// Substitui o último ponto se o ponto de corte está colado nele, preservando o recorte exato em xMax
				out[out.length - 1] = p;
			}
		}
		return out;
	};
	return trechos.map(limparTrecho).filter((t) => t.length >= 2);
}

/**
 * Converte uma polilinha aberta em fita sólida fechada de espessura uniforme `espessura`.
 */
function criarShapeFitaAberta(pontos: readonly Pt2[], espessura: number): THREE.Shape | null {
	if (pontos.length < 2) return null;
	const meia = espessura * 0.5;
	const esq: THREE.Vector2[] = [];
	const dir: THREE.Vector2[] = [];

	const segs: [number, number][] = [];
	for (let i = 0; i < pontos.length - 1; i++) {
		const dx = pontos[i + 1][0] - pontos[i][0];
		const dy = pontos[i + 1][1] - pontos[i][1];
		const l = Math.hypot(dx, dy) || 1;
		segs.push([-dy / l, dx / l]);
	}

	for (let i = 0; i < pontos.length; i++) {
		const [x, y] = pontos[i];
		let nx: number;
		let ny: number;
		let escala = meia;
		if (i === 0) {
			[nx, ny] = segs[0];
		} else if (i === pontos.length - 1) {
			[nx, ny] = segs[segs.length - 1];
		} else {
			const n0 = segs[i - 1];
			const n1 = segs[i];
			const sx = n0[0] + n1[0];
			const sy = n0[1] + n1[1];
			const sl = Math.hypot(sx, sy);
			if (sl < 0.2) {
				[nx, ny] = n1;
			} else {
				nx = sx / sl;
				ny = sy / sl;
				const cosMeio = Math.max(0.5, nx * n1[0] + ny * n1[1]);
				escala = Math.min(meia * 1.6, meia / cosMeio);
			}
		}
		esq.push(new THREE.Vector2(x + nx * escala, y + ny * escala));
		dir.push(new THREE.Vector2(x - nx * escala, y - ny * escala));
	}

	const contorno = [...esq, ...dir.reverse()];
	const shapes = montarShapesDeContornos([contorno], espessura * 0.04);
	return shapes[0] ?? null;
}

/**
 * Converte um contorno fechado simples (ex.: folha botânica) em anel contínuo de espessura constante
 * (exterior CCW + furo CW), sem auto-interseção nem arestas não-manifold.
 */
function criarShapeContornoFechado(
	pontosCCW: readonly Pt2[],
	espessura: number,
): THREE.Shape | null {
	const pts: Pt2[] = areaAssinada2D(pontosCCW) >= 0 ? [...pontosCCW] : [...pontosCCW].reverse();
	const n = pts.length;
	if (n < 3) return null;
	const meia = espessura * 0.5;

	const normaisOut: [number, number][] = [];
	for (let i = 0; i < n; i++) {
		const [x0, y0] = pts[i];
		const [x1, y1] = pts[(i + 1) % n];
		const dx = x1 - x0;
		const dy = y1 - y0;
		const l = Math.hypot(dx, dy) || 1;
		// Para polígono CCW, normal para fora é (dy/l, -dx/l)
		normaisOut.push([dy / l, -dx / l]);
	}

	const ext: THREE.Vector2[] = [];
	const int: THREE.Vector2[] = [];
	for (let i = 0; i < n; i++) {
		const n0 = normaisOut[(i - 1 + n) % n];
		const n1 = normaisOut[i];
		const sx = n0[0] + n1[0];
		const sy = n0[1] + n1[1];
		const sl = Math.hypot(sx, sy);
		const nx = sl > 0.15 ? sx / sl : n1[0];
		const ny = sl > 0.15 ? sy / sl : n1[1];
		const cosM = Math.max(0.45, nx * n1[0] + ny * n1[1]);
		const off = Math.min(meia * 1.65, meia / cosM);
		ext.push(new THREE.Vector2(pts[i][0] + nx * off, pts[i][1] + ny * off));
		int.push(new THREE.Vector2(pts[i][0] - nx * off, pts[i][1] - ny * off));
	}

	const shapes = montarShapesDeContornos([ext, int], espessura * 0.04);
	return shapes[0] ?? null;
}

function extrudarShapesSeparado(
	shapes: readonly THREE.Shape[],
	profundidade: number,
	corHex: string,
	corParedeHex: string,
): { frente: THREE.BufferGeometry[]; lados: THREE.BufferGeometry[] } {
	const frente: THREE.BufferGeometry[] = [];
	const lados: THREE.BufferGeometry[] = [];
	const cTopo = new THREE.Color(corHex);
	const cLado = new THREE.Color(corParedeHex);
	for (const s of shapes) {
		const raw = new THREE.ExtrudeGeometry(s, {
			depth: profundidade,
			bevelEnabled: false,
			curveSegments: 1,
			steps: 1,
		});
		const geo = raw.index ? raw.toNonIndexed() : raw;
		geo.deleteAttribute('uv');
		geo.computeVertexNormals();
		const pos = geo.attributes.position;
		const norm = geo.attributes.normal;
		const posF: number[] = [];
		const colF: number[] = [];
		const posL: number[] = [];
		const colL: number[] = [];
		for (let i = 0; i < pos.count; i += 3) {
			const nz = (norm.getZ(i) + norm.getZ(i + 1) + norm.getZ(i + 2)) / 3;
			const ehFrente = nz > 0.5;
			const c = ehFrente ? cTopo : cLado;
			const dstP = ehFrente ? posF : posL;
			const dstC = ehFrente ? colF : colL;
			for (let k = 0; k < 3; k++) {
				dstP.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
				dstC.push(c.r, c.g, c.b);
			}
		}
		if (posF.length > 0) {
			const gF = new THREE.BufferGeometry();
			gF.setAttribute('position', new THREE.Float32BufferAttribute(posF, 3));
			gF.setAttribute('color', new THREE.Float32BufferAttribute(colF, 3));
			gF.computeVertexNormals();
			frente.push(gF);
		}
		if (posL.length > 0) {
			const gL = new THREE.BufferGeometry();
			gL.setAttribute('position', new THREE.Float32BufferAttribute(posL, 3));
			gL.setAttribute('color', new THREE.Float32BufferAttribute(colL, 3));
			gL.computeVertexNormals();
			lados.push(gL);
		}
	}
	return { frente, lados };
}

function extrudarShapes(
	shapes: readonly THREE.Shape[],
	profundidade: number,
	corHex: string,
	corParedeHex: string,
): THREE.BufferGeometry[] {
	const { frente, lados } = extrudarShapesSeparado(shapes, profundidade, corHex, corParedeHex);
	return [...frente, ...lados];
}

/**
 * Plano vetorial frontal sem extrusão lateral (para LOD `simplificada` de longe:
 * mesma silhueta frontal da assinatura com ~4x menos triângulos e zero estalo na troca).
 */
function planarizarShapes(
	shapes: readonly THREE.Shape[],
	corHex: string,
): THREE.BufferGeometry[] {
	const out: THREE.BufferGeometry[] = [];
	for (const s of shapes) {
		const geo = new THREE.ShapeGeometry(s, 1);
		out.push(pintarConstante(geo, corHex));
	}
	return out;
}

function criarRetanguloShape(x0: number, y0: number, w: number, hRect: number): THREE.Shape {
	const s = new THREE.Shape();
	s.moveTo(x0, y0);
	s.lineTo(x0 + w, y0);
	s.lineTo(x0 + w, y0 + hRect);
	s.lineTo(x0, y0 + hRect);
	s.closePath();
	return s;
}

// ============================================================================
// 3. GLIFOS VETORIAIS AUTORAIS COM CURVAS LISAS (>= 12 SEGS POR BOJO NO TÍTULO,
//    >= 8 NO RESTO, LARGURA NATURAL SEM CONDENSAR)
// ============================================================================

interface GlifoSvg {
	readonly avanco: number;
	readonly d: string;
}

/**
 * Glifos serifados transicionais redesenhados da capa original ("Passaporte / de origem").
 * Bojos compostos por arcos contínuos subdivididos em >= 12 segmentos (sem quinas visíveis).
 */
const GLIFOS_SERIFA: Record<string, GlifoSvg> = {
	P: {
		avanco: 66,
		d:
			'M 4 0 L 4 6 L 14 8 L 14 92 L 4 94 L 4 100 L 40 100 ' +
			'C 54 100 63 93 65 82 C 66 75 66 70 65 64 C 63 53 54 46 39 46 L 26 46 L 26 8 L 37 6 L 37 0 Z ' +
			'M 26 54 L 37 54 C 46 54 51 59 52 68 C 52 72 52 74 52 78 C 51 87 46 92 37 92 L 26 92 Z',
	},
	a: {
		avanco: 56,
		d:
			'M 10 56 C 10 68 18 74 30 74 C 42 74 47 67 47 54 L 47 8 L 53 6 L 53 1 ' +
			'Q 44 -1 37 5 C 32 0 26 -1 20 -1 C 10 -1 5 6 5 17 C 5 31 15 37 28 40 ' +
			'L 36 42 L 36 53 C 36 62 32 66 26 66 C 21 66 18 62 18 55 Z ' +
			'M 36 35 L 28 33 C 20 31 17 26 17 17 C 17 10 21 6 26 6 C 31 6 34 9 36 13 Z',
	},
	s: {
		avanco: 48,
		d:
			'M 7 19 L 13 19 C 15 10 19 6 25 6 C 32 6 35 10 35 16 C 35 23 30 26 22 29 ' +
			'C 11 34 7 40 7 52 C 7 66 15 74 26 74 C 33 74 37 72 41 68 L 41 54 L 35 54 ' +
			'C 33 62 30 66 24 66 C 19 66 16 62 16 56 C 16 50 20 47 29 43 ' +
			'C 41 38 46 31 46 19 C 46 5 37 -1 25 -1 C 17 -1 11 1 7 5 Z',
	},
	p: {
		avanco: 64,
		d:
			'M 4 -30 L 4 -24 L 13 -22 L 13 62 L 5 64 L 5 70 L 23 73 L 24 64 ' +
			'C 29 71 34 74 41 74 C 54 74 60 58 60 36 C 60 13 53 -1 39 -1 ' +
			'C 32 -1 28 1 24 5 L 24 -22 L 34 -24 L 34 -30 Z ' +
			'M 24 12 C 28 8 32 6 37 6 C 44 6 47 18 47 36 C 47 55 44 65 37 65 C 31 65 27 62 24 57 Z',
	},
	o: {
		avanco: 56,
		d:
			'M 28 -1 C 46 -1 54 14 54 36 C 54 59 46 74 28 74 C 10 74 2 59 2 36 C 2 14 10 -1 28 -1 Z ' +
			'M 28 7 C 19 7 15 18 15 36 C 15 55 19 66 28 66 C 37 66 41 55 41 36 C 41 18 37 7 28 7 Z',
	},
	r: {
		avanco: 43,
		d:
			'M 4 0 L 4 6 L 13 8 L 13 62 L 5 64 L 5 70 L 23 73 L 24 59 ' +
			'C 28 69 32 74 38 74 C 42 74 44 71 44 66 C 44 61 41 58 36 58 ' +
			'C 32 58 30 60 28 61 C 25 57 24 52 24 47 L 24 8 L 35 6 L 35 0 Z',
	},
	t: {
		avanco: 39,
		d:
			'M 3 63 L 3 71 L 12 71 L 12 85 L 23 92 L 23 71 L 36 71 L 36 63 L 23 63 L 23 16 ' +
			'C 23 10 26 7 31 7 L 37 9 L 38 3 C 33 0 29 -1 24 -1 C 15 -1 12 5 12 16 L 12 63 Z',
	},
	e: {
		avanco: 52,
		d:
			'M 49 16 L 44 11 C 39 8 35 7 30 7 C 20 7 16 17 16 34 L 50 34 ' +
			'C 51 59 43 74 28 74 C 11 74 3 59 3 36 C 3 13 12 -1 29 -1 C 39 -1 45 3 49 10 Z ' +
			'M 16 42 C 17 58 21 66 28 66 C 35 66 39 58 39 42 Z',
	},
	d: {
		avanco: 61,
		d:
			'M 35 100 L 53 103 L 53 8 L 60 6 L 60 0 L 43 0 L 42 8 ' +
			'C 37 2 32 -1 25 -1 C 10 -1 3 14 3 36 C 3 59 11 74 26 74 ' +
			'C 33 74 38 71 42 66 L 42 93 L 35 95 Z ' +
			'M 42 58 C 38 63 34 65 29 65 C 20 65 16 55 16 36 C 16 18 20 7 29 7 C 35 7 39 10 42 15 Z',
	},
	i: {
		avanco: 32,
		d:
			'M 4 0 L 4 6 L 11 8 L 11 62 L 4 64 L 4 70 L 22 73 L 22 8 L 29 6 L 29 0 Z ' +
			'M 16 84 C 21 84 23 87 23 92 C 23 97 21 100 16 100 C 11 100 9 97 9 92 C 9 87 11 84 16 84 Z',
	},
	g: {
		avanco: 57,
		d:
			'M 27 25 C 41 25 48 34 48 49 C 48 54 47 59 45 62 L 55 62 L 55 71 L 40 70 ' +
			'C 36 73 32 74 27 74 C 13 74 7 64 7 49 C 7 39 11 33 16 29 ' +
			'C 11 25 9 20 9 14 C 9 9 11 5 16 3 C 8 -1 4 -6 4 -15 ' +
			'C 4 -26 14 -31 28 -31 C 45 -31 54 -24 54 -12 C 54 0 46 6 33 6 L 22 6 ' +
			'C 18 6 17 8 17 12 C 17 16 19 19 22 21 L 27 25 Z ' +
			'M 27 33 C 21 33 18 39 18 49 C 18 59 21 66 27 66 C 34 66 37 59 37 49 C 37 39 34 33 27 33 Z ' +
			'M 29 -4 C 39 -4 43 -7 43 -13 C 43 -20 38 -23 28 -23 C 19 -23 15 -20 15 -14 C 15 -8 18 -4 23 -4 Z',
	},
	m: {
		avanco: 90,
		d:
			'M 4 0 L 4 6 L 11 8 L 11 62 L 4 64 L 4 70 L 21 73 L 22 62 ' +
			'C 26 70 32 74 39 74 C 46 74 51 70 53 62 C 58 70 64 74 71 74 ' +
			'C 80 74 83 67 83 55 L 83 8 L 89 6 L 89 0 L 65 0 L 65 6 L 72 8 L 72 52 ' +
			'C 72 60 69 65 64 65 C 59 65 56 61 53 55 L 53 8 L 59 6 L 59 0 ' +
			'L 36 0 L 36 6 L 42 8 L 42 52 C 42 60 39 65 34 65 C 29 65 25 61 22 54 L 22 8 L 28 6 L 28 0 Z',
	},
	' ': { avanco: 26, d: '' },
};

/**
 * Glifos sem serifa geométricos com proporção aberta e traço leve fiel à capa original:
 * - "traceFarm": sem condensar, largura total natural u=[0.214..0.468]
 * - "RASTREABILIDADE COMPROVADA": caixas largas, traço leve (~11 un.), tracking generoso.
 */
const GLIFOS_SANS: Record<string, GlifoSvg> = {
	// Minúsculas abertas para "traceFarm" (traço firme ~14 un., não pontilha até 110 px)
	t: {
		avanco: 44,
		d: 'M 3 60 L 3 72 L 13 72 L 13 92 L 26 92 L 26 72 L 40 72 L 40 60 L 26 60 L 26 19 C 26 12 29 11 35 11 L 40 11 L 40 0 L 32 0 C 18 0 13 7 13 20 L 13 60 Z',
	},
	r: {
		avanco: 42,
		d: 'M 7 0 L 7 71 L 20 71 L 21 60 C 25 68 31 72 40 72 L 40 59 C 28 59 21 53 21 41 L 21 0 Z',
	},
	a: {
		avanco: 66,
		d:
			'M 32 -1 C 43 -1 50 4 53 10 L 54 0 L 65 0 L 65 71 L 52 71 L 52 61 ' +
			'C 48 68 41 72 31 72 C 13 72 3 57 3 35 C 3 13 13 -1 32 -1 Z ' +
			'M 34 11 C 23 11 17 20 17 35 C 17 50 23 60 34 60 C 45 60 52 50 52 35 C 52 20 45 11 34 11 Z',
	},
	c: {
		avanco: 61,
		d:
			'M 35 -1 C 48 -1 56 6 60 17 L 48 21 C 46 14 41 11 35 11 C 23 11 17 20 17 35 ' +
			'C 17 50 23 60 35 60 C 42 60 46 57 48 49 L 60 53 C 56 65 48 72 35 72 ' +
			'C 14 72 3 57 3 35 C 3 13 14 -1 35 -1 Z',
	},
	e: {
		avanco: 65,
		d:
			'M 35 -1 C 48 -1 56 5 61 15 L 49 19 C 46 13 42 11 35 11 C 23 11 18 18 17 29 L 63 29 ' +
			'C 64 57 52 72 34 72 C 13 72 3 57 3 35 C 3 13 14 -1 35 -1 Z ' +
			'M 18 41 C 19 53 25 60 34 60 C 43 60 49 53 50 41 Z',
	},
	m: {
		avanco: 98,
		d:
			'M 6 0 L 6 71 L 19 71 L 20 61 C 25 68 31 72 41 72 C 51 72 57 67 60 59 ' +
			'C 65 68 72 72 82 72 C 95 72 98 61 98 48 L 98 0 L 85 0 L 85 45 ' +
			'C 85 55 81 60 74 60 C 66 60 61 54 61 44 L 61 0 L 48 0 L 48 45 ' +
			'C 48 55 44 60 37 60 C 28 60 20 54 20 44 L 20 0 Z',
	},
	F: {
		avanco: 62,
		d: 'M 7 0 L 7 100 L 60 100 L 60 87 L 21 87 L 21 57 L 55 57 L 55 44 L 21 44 L 21 0 Z',
	},
	// Maiúsculas encorpadas para "RASTREABILIDADE COMPROVADA" (traço ~16 un., sem pontilhar até 110 px)
	R: {
		avanco: 72,
		d:
			'M 6 0 L 6 100 L 45 100 C 62 100 70 89 70 72 C 70 57 63 47 51 44 L 71 0 L 54 0 L 36 42 L 22 42 L 22 0 Z ' +
			'M 22 55 L 42 55 C 50 55 54 61 54 71 C 54 81 50 86 42 86 L 22 86 Z',
	},
	A: {
		avanco: 76,
		d:
			'M 2 0 L 30 100 L 46 100 L 74 0 L 58 0 L 51 24 L 25 24 L 18 0 Z ' +
			'M 29 38 L 47 38 L 38 74 Z',
	},
	S: {
		avanco: 68,
		d:
			'M 5 24 L 20 24 C 22 16 27 13 35 13 C 45 13 50 18 50 26 C 50 35 44 39 30 44 ' +
			'C 14 49 7 59 7 75 C 7 92 19 101 35 101 C 52 101 61 92 64 77 L 49 77 ' +
			'C 47 84 42 87 35 87 C 27 87 22 82 22 75 C 22 67 27 63 40 58 ' +
			'C 57 52 65 43 65 26 C 65 8 54 -1 35 -1 C 16 -1 7 8 5 24 Z',
	},
	T: {
		avanco: 66,
		d: 'M 2 86 L 25 86 L 25 0 L 41 0 L 41 86 L 64 86 L 64 100 L 2 100 Z',
	},
	E: {
		avanco: 64,
		d: 'M 6 0 L 6 100 L 60 100 L 60 86 L 22 86 L 22 58 L 55 58 L 55 44 L 22 44 L 22 14 L 61 14 L 61 0 Z',
	},
	B: {
		avanco: 70,
		d:
			'M 6 0 L 6 100 L 43 100 C 59 100 66 90 66 76 C 66 64 60 56 52 53 ' +
			'C 62 49 69 41 69 27 C 69 9 59 0 44 0 Z ' +
			'M 22 59 L 40 59 C 47 59 51 65 51 74 C 51 82 47 86 40 86 L 22 86 Z ' +
			'M 22 14 L 41 14 C 49 14 53 19 53 29 C 53 39 49 45 40 45 L 22 45 Z',
	},
	I: {
		avanco: 28,
		d: 'M 6 0 L 6 100 L 22 100 L 22 0 Z',
	},
	L: {
		avanco: 58,
		d: 'M 6 0 L 6 100 L 22 100 L 22 14 L 56 14 L 56 0 Z',
	},
	D: {
		avanco: 74,
		d:
			'M 6 0 L 6 100 L 38 100 C 61 100 72 83 72 50 C 72 17 61 0 38 0 Z ' +
			'M 22 14 L 36 14 C 49 14 56 26 56 50 C 56 74 49 86 36 86 L 22 86 Z',
	},
	C: {
		avanco: 72,
		d:
			'M 41 -1 C 57 -1 66 8 70 23 L 55 27 C 53 17 48 13 41 13 C 27 13 20 26 20 50 ' +
			'C 20 74 27 87 41 87 C 48 87 53 83 55 73 L 70 77 C 66 92 57 101 41 101 ' +
			'C 15 101 4 82 4 50 C 4 18 15 -1 41 -1 Z',
	},
	O: {
		avanco: 80,
		d:
			'M 40 -1 C 65 -1 77 18 77 50 C 77 82 65 101 40 101 C 15 101 3 82 3 50 C 3 18 15 -1 40 -1 Z ' +
			'M 40 13 C 26 13 19 26 19 50 C 19 74 26 87 40 87 C 54 87 61 74 61 50 C 61 26 54 13 40 13 Z',
	},
	M: {
		avanco: 88,
		d:
			'M 5 0 L 5 100 L 22 100 L 44 36 L 66 100 L 83 100 L 83 0 L 68 0 L 68 68 ' +
			'L 50 16 L 38 16 L 20 68 L 20 0 Z',
	},
	P: {
		avanco: 68,
		d:
			'M 6 0 L 6 100 L 43 100 C 60 100 68 89 68 69 C 68 49 60 37 43 37 L 22 37 L 22 0 Z ' +
			'M 22 51 L 41 51 C 49 51 53 58 53 69 C 53 80 49 86 41 86 L 22 86 Z',
	},
	V: {
		avanco: 72,
		d: 'M 2 100 L 18 100 L 36 26 L 54 100 L 70 100 L 44 0 L 28 0 Z',
	},
	' ': { avanco: 34, d: '' },
};

function criarTextoShapes(
	texto: string,
	mapa: Record<string, GlifoSvg>,
	xInicio: number,
	yBase: number,
	altCap: number,
	larguraAlvo: number,
	tracking = 0,
	curveSegs = 4,
	segsPorLetra?: Readonly<Record<string, number>>,
): THREE.Shape[] {
	let avancoTotal = 0;
	for (let i = 0; i < texto.length; i++) {
		const g = mapa[texto[i]];
		if (!g) continue;
		avancoTotal += g.avanco + (i < texto.length - 1 ? tracking : 0);
	}
	if (avancoTotal <= 0) return [];

	const sy = altCap / 100;
	const sx = larguraAlvo / avancoTotal;
	const shapes: THREE.Shape[] = [];

	let cursor = 0;
	for (let i = 0; i < texto.length; i++) {
		const ch = texto[i];
		const g = mapa[ch];
		if (!g) continue;
		if (g.d.length > 0) {
			const segs = segsPorLetra?.[ch] ?? curveSegs;
			shapes.push(...parseSvgParaShapes(g.d, sx, sy, xInicio + cursor * sx, yBase, segs));
		}
		cursor += g.avanco + tracking;
	}
	return shapes;
}

// ============================================================================
// 4. SÍMBOLOS DA CAPA: DOCUMENTO, HEXÁGONO PLANO NO TOPO, SELO BOTÂNICO 8X
// ============================================================================

function criarIconeDocumentoShapes(
	x0: number,
	yBase: number,
	larg: number,
	alt: number,
): THREE.Shape[] {
	const shapes: THREE.Shape[] = [];
	const sx = larg / 100;
	const sy = alt / 100;
	// Traço mais encorpado (9,4 vs 6,4) e 4 linhas limpas para não pontilhar em <= 110 px mantendo o contorno da capa real
	const esp = Math.min(sx, sy) * 9.4;
	const p = (u: number, v: number): Pt2 => [x0 + u * sx, yBase + v * sy];
	const addFita = (pts: Pt2[], e = esp) => {
		const sh = criarShapeFitaAberta(pts, e);
		if (sh) shapes.push(sh);
	};

	addFita([p(56, 3), p(5, 3), p(5, 97), p(62, 97), p(87, 74), p(87, 42)]);
	addFita([p(62, 93), p(62, 74), p(83, 74)]);

	const linhas: [number, number][] = [
		[82, 42],
		[64, 56],
		[46, 72],
		[28, 44],
	];
	for (const [vy, xFim] of linhas) addFita([p(18, vy), p(xFim, vy)], esp * 0.9);

	addFita([p(48, 25), p(66, 9), p(98, 46)], esp * 1.08);
	addFita([p(87, 17), p(87, 3), p(126, 3)], esp * 0.98);
	return shapes;
}

function criarShapeHexagonoTopoPlano(cx: number, cy: number, rExt: number, rInt: number): THREE.Shape {
	const shape = new THREE.Shape();
	for (let i = 0; i < 6; i++) {
		const ang = (i / 6) * Math.PI * 2;
		const x = cx + Math.cos(ang) * rExt;
		const y = cy + Math.sin(ang) * rExt;
		if (i === 0) shape.moveTo(x, y);
		else shape.lineTo(x, y);
	}
	shape.closePath();

	const furo = new THREE.Path();
	for (let i = 5; i >= 0; i--) {
		const ang = (i / 6) * Math.PI * 2;
		const x = cx + Math.cos(ang) * rInt;
		const y = cy + Math.sin(ang) * rInt;
		if (i === 5) furo.moveTo(x, y);
		else furo.lineTo(x, y);
	}
	furo.closePath();
	shape.holes.push(furo);
	return shape;
}

/**
 * Selo botânico circular redesenhado diretamente sobre o zoom 8x contrastado da capa original
 * (04-capa-original-tracefarm.png, 381×569, vinco em x=8, painel útil wPan=373):
 * - Anel circular verdadeiro com 48 segmentos (centro px 287, 458; raio 87,5 px), recortado rente à borda direita
 * - Caule central ligando a base do anel às duas folhas grandes no alto
 * - Duas folhas grandes superiores com 10 segmentos por lado e nervuras até o caule
 * - Ramos inferiores em S, folhas laterais com nervuras, base em curva e pequeno traço no topo
 * - Traço fino contínuo (~2,3 px = 0,40% H_capa) com encontros limpos e zero sobras
 */
function criarSeloBotanicoFielShapes(
	wPainel: number,
	hLivro: number,
	simplificado: boolean,
): THREE.Shape[] {
	const meiaH = hLivro * 0.5;
	const espFino = (2.25 / 569) * hLivro; // traço fino contínuo (~0,40% H_capa)
	const xMaxPlano = wPainel - CHANFRO_CAPA - espFino * 0.7;
	// Deslocamento fino +3,0 px em X alinhado exatamente ao relevo da capa original no zoom 4x/8x
	const dxRef = 3.0;
	const pxParaLocal = (px: number, py: number): Pt2 => [
		((px + dxRef - 8) / 373) * wPainel,
		meiaH - (py / 569) * hLivro,
	];

	const shapes: THREE.Shape[] = [];
	const addFitaPx = (ptsPx: readonly Pt2[], fatorEsp = 1.0) => {
		const ptsLoc = ptsPx.map(([x, y]) => pxParaLocal(x, y));
		const trechos = recortarPolilinhaXMax(ptsLoc, xMaxPlano);
		for (const tr of trechos) {
			const sh = criarShapeFitaAberta(tr, espFino * fatorEsp);
			if (sh) shapes.push(sh);
		}
	};

	// 1) Anel circular externo (48 segmentos na completa, 24 na simplificada), aberto na base para os caules
	// Centro e raio ajustados diretamente ao ajuste circular do relevo da capa original (288,94; 457,07; r=86,53 px)
	const cxPx = 286.0;
	const cyPx = 457.1;
	const rPx = 86.6;
	const segsAnel = simplificado ? 14 : 48;
	const angIni = (85.2 * Math.PI) / 180;
	const angFim = (-265.2 * Math.PI) / 180;
	const ptsAnel: Pt2[] = [];
	for (let i = 0; i <= segsAnel; i++) {
		const a = angIni + (angFim - angIni) * (i / segsAnel);
		ptsAnel.push([cxPx + Math.cos(a) * rPx, cyPx + Math.sin(a) * rPx]);
	}
	addFitaPx(ptsAnel, 1.05);

	// 2) Ramos centrais subindo da abertura inferior em curva em S (formam o caule central unido às folhas!)
	const segRamo = simplificado ? 2 : 6;
	const ramoEsq = [
		...amostrarCubicaPts([278.5, 543.5], [279.0, 514], [278.0, 491], [262, 474], segRamo),
		...amostrarCubicaPts([262, 474], [246, 463], [231, 452], [223, 424], segRamo).slice(1),
	];
	addFitaPx(ramoEsq, 0.96);

	const ramoDir = [
		...amostrarCubicaPts([291.5, 543.5], [291.0, 514], [293.0, 491], [308, 475], segRamo),
		...amostrarCubicaPts([308, 475], [327, 463], [346, 450], [350.5, 427], segRamo).slice(1),
	];
	addFitaPx(ramoDir, 0.96);

	// 3) Duas folhas grandes no alto nascendo do eixo central (10 segmentos por lado na completa!)
	const segFolha = simplificado ? 3 : 10;

	const supEsqTop = amostrarCubicaPts([247, 405], [257, 415], [275, 422], [284.5, 442], segFolha);
	const supEsqBot = amostrarCubicaPts([284.5, 457], [262, 460], [246, 443], [247, 405], segFolha);
	const shSupEsq = criarShapeContornoFechado(
		[...supEsqTop, [284.5, 457], ...supEsqBot.slice(1, -1)].map(([x, y]) => pxParaLocal(x, y)),
		espFino * 0.98,
	);
	if (shSupEsq) shapes.push(shSupEsq);

	const supDirTop = amostrarCubicaPts([287.5, 441], [295, 422], [314, 416], [332.5, 412], segFolha);
	const supDirBot = amostrarCubicaPts([332.5, 412], [332.5, 443], [314.5, 460], [287.5, 457], segFolha);
	const shSupDir = criarShapeContornoFechado(
		[...supDirTop, ...supDirBot.slice(1)].map(([x, y]) => pxParaLocal(x, y)),
		espFino * 0.98,
	);
	if (shSupDir) shapes.push(shSupDir);

	if (simplificado) {
		// Versão simplificada para o Quarto: anel, dois ramos centrais e duas folhas grandes (<= 1.200 tris!)
		return shapes;
	}

	// 4) Nervuras das duas folhas grandes chegando até o encontro do caule + conector central das folhas
	addFitaPx([[286.0, 443], [286.0, 460]], 0.92);
	addFitaPx(amostrarQuadraticaPts([284.5, 455], [273, 443], [262, 431], 2), 0.86);
	addFitaPx(amostrarQuadraticaPts([287.5, 455], [301, 443], [315, 431], 2), 0.86);

	// 5) Folhas menores nos lados (bordas externas acompanhando o círculo) + base em curva
	addFitaPx(amostrarCubicaPts([217, 461], [217, 493], [235, 519], [273, 521], 6), 0.92);
	addFitaPx(amostrarCubicaPts([353, 467], [347, 498], [327, 522], [295, 522], 6), 0.92);

	addFitaPx(amostrarQuadraticaPts([232, 519], [251, 530], [273, 530], 3), 0.86);
	addFitaPx(amostrarQuadraticaPts([295, 532], [308, 533], [321, 530], 2), 0.86);
	addFitaPx(amostrarQuadraticaPts([360, 480], [348, 520], [308, 540], 4), 0.84);

	// 6) Nervuras das folhas laterais conectadas aos ramos
	addFitaPx([[277, 517], [242, 480]], 0.84);
	addFitaPx([[262, 501], [262, 480]], 0.76);
	addFitaPx([[256, 496], [235, 494]], 0.76);
	addFitaPx(amostrarQuadraticaPts([266, 510], [253, 509], [241, 503], 2), 0.76);

	addFitaPx([[293, 518], [325, 484]], 0.84);
	addFitaPx([[306, 504], [308, 483]], 0.76);
	addFitaPx([[314, 496], [320, 482]], 0.76);
	addFitaPx([[312, 502], [338, 500]], 0.76);
	addFitaPx(amostrarQuadraticaPts([304, 512], [318, 513], [332, 509], 2), 0.76);

	// 7) Pequeno traço em arco no topo (11h)
	addFitaPx(amostrarQuadraticaPts([256, 396], [270, 391], [284, 389], 3), 0.86);

	return shapes;
}

/**
 * Selo antigo da Rodada 1 (usado APENAS pela sabotagem 'selo-rodada-1' do gate para provar
 * que a métrica por contorno reprova o selo deslocado e simplório da R1!).
 */
function criarSeloRodada1SabotagemShapes(cx: number, cy: number, raio: number): THREE.Shape[] {
	const shapes: THREE.Shape[] = [];
	const esp = raio * 0.056;
	const p = (nx: number, ny: number): Pt2 => [cx + nx * raio, cy + ny * raio];
	const addFita = (pts: Pt2[], e = esp) => {
		const sh = criarShapeFitaAberta(pts, e);
		if (sh) shapes.push(sh);
	};
	const ptsAnel: Pt2[] = [];
	for (let i = 0; i <= 16; i++) {
		const a = ((-81 + 342 * (i / 16)) * Math.PI) / 180;
		ptsAnel.push([cx + Math.cos(a) * raio, cy + Math.sin(a) * raio]);
	}
	addFita(ptsAnel, esp * 1.12);
	for (const s of [-1, 1] as const) {
		addFita([p(s * 0.14, -0.97), p(s * 0.11, -0.52), p(s * 0.28, -0.18), p(s * 0.62, 0.02), p(s * 0.82, 0.34)]);
		const sh = criarShapeContornoFechado(
			[p(s * 0.06, -0.04), p(s * 0.34, 0.0), p(s * 0.5, 0.25), p(s * 0.5, 0.56), p(s * 0.22, 0.46), p(s * 0.06, 0.22)],
			esp * 0.9,
		);
		if (sh) shapes.push(sh);
	}
	return shapes;
}

// ============================================================================
// 5. MATERIAIS DA CAPA FRONTAL (SEM INJEÇÃO POR SHADER; TEXTO CREME IDÊNTICO NOS 2 LODs)
// ============================================================================

/**
 * Material fosco padrão da capa frontal (placa verde, amarelo, selo e paredes laterais do relevo).
 */
function criarMaterialCapaFrontal(modoCor: ModoCor): THREE.Material {
	const mat = criarMaterialFabricado({ modoCor, vertexColors: true });
	mat.userData.excecaoRegra1 = 'texto-vetorial';
	return mat;
}

/**
 * Material padrão Three.js dedicado à face frontal do texto creme (#FFF4D2):
 * - em v0: emissive suave padrão (#FFF4D2, 0,24) idêntico em completa e simplificada -> L >= 0,92 sem shader customizado;
 * - em cinza/silhueta/id: material fosco puro idêntico à capa (relevo real 0,0022 H sem brilho artificial).
 */
function criarMaterialTextoCreme(modoCor: ModoCor): THREE.Material {
	if (modoCor !== 'v0') {
		return criarMaterialCapaFrontal(modoCor);
	}
	const mat = new THREE.MeshStandardMaterial({
		color: '#ffffff',
		vertexColors: true,
		emissive: new THREE.Color(PALETA_V0.luz),
		emissiveIntensity: 0.24,
		flatShading: false,
		roughness: 0.72,
		metalness: 0.0,
	});
	mat.userData.excecaoRegra1 = 'texto-vetorial';
	return mat;
}

// ============================================================================
// 6. MONTAGEM DO PASSAPORTE DE ORIGEM (OBJETO-SÍMBOLO)
// ============================================================================

export function criarPassaporte(opcoes: OpcoesPassaporte): THREE.Object3D {
	const [mataClaro, mataMedio, mataEscuro] = PALETA_V0.passaporteMata;
	const [pedraClaro] = PALETA_V0.pedraAbrigo;

	const idMode = opcoes.modoCor === 'id';
	const detalhe: QualidadeAssinatura = opcoes.detalhe ?? 'completa';
	const sabotagem = opcoes.sabotagem;

	const corBase = (hex: string): string => (idMode ? CORES_ID.passaporte : hex);
	const corAcento = (): string => (idMode ? CORES_ID.acento : PALETA_V0.acento);

	const H_LIVRO = PASSAPORTE.altura; // 0,34 H
	const W_LIVRO = PASSAPORTE.largura; // 0,24 H
	const T_FECHADO = PASSAPORTE.espessura; // 0,045 H
	const meiaH = H_LIVRO * 0.5;
	const meiaW = W_LIVRO * 0.5;
	const meiaT = T_FECHADO * 0.5;

	const wLombada = LARGURA_LOMBADA;
	const xDobradica = -meiaW + wLombada;
	const wPainel = W_LIVRO - wLombada - FOLGA_VINCO;
	const zTrasCentro = -meiaT + ESPESSURA_CAPA * 0.5;
	const zFrenteCentro = meiaT - ESPESSURA_CAPA * 0.5;

	const zMaxAbertura = zFrenteCentro + ESPESSURA_CAPA * 0.5 + wPainel * Math.sin(PASSAPORTE.aberturaCapaRad);
	const zCentroOffset = -(zMaxAbertura - meiaT) * 0.5;

	// ------------------------------------------------------------------------
	// A) CORPO FIXO DO LIVRO (INTACTO DA RODADA 1 APROVADA)
	// ------------------------------------------------------------------------
	const partesCorpo: THREE.BufferGeometry[] = [];

	const geoLombada = pintarConstante(
		criarPlacaChanfrada(criarContornoRetangular(-meiaW, xDobradica, -meiaH, meiaH), T_FECHADO, CHANFRO_FABRICADO),
		corBase(mataEscuro),
	);
	transformarGeometria(geoLombada, { pos: [0, 0, zCentroOffset] });
	partesCorpo.push(geoLombada);

	// Núcleo de encadernação/costura: fecha a raiz do vinco e das folhas perto da lombada em todos os azimutes (inclusive 90° e 315°)
	const zNucleoMin = -meiaT + ESPESSURA_CAPA * 0.62;
	const zNucleoMax = zFrenteCentro - ESPESSURA_CAPA * 0.5 - h(0.0006);
	const espNucleo = zNucleoMax - zNucleoMin;
	const zNucleoCentro = (zNucleoMin + zNucleoMax) * 0.5;
	const geoNucleoVinco = pintarConstante(
		criarPlacaChanfrada(
			criarContornoRetangular(xDobradica - h(0.0014), xDobradica + FOLGA_VINCO + h(0.0095), -(meiaH - h(0.0012)), meiaH - h(0.0012)),
			espNucleo,
			h(0.0012),
		),
		corBase(mataEscuro),
	);
	transformarGeometria(geoNucleoVinco, { pos: [0, 0, zNucleoCentro + zCentroOffset] });
	partesCorpo.push(geoNucleoVinco);

	const geoContraCapa = pintarConstante(
		criarPlacaChanfrada(criarContornoRetangular(xDobradica + FOLGA_VINCO, meiaW, -meiaH, meiaH), ESPESSURA_CAPA, CHANFRO_CAPA),
		corBase(mataMedio),
	);
	transformarGeometria(geoContraCapa, { pos: [0, 0, zTrasCentro + zCentroOffset] });
	partesCorpo.push(geoContraCapa);

	// Miolo fechado na raiz perto da lombada (folga mínima 0,45 mm > tolerância de solda, sem vãos vazados a 90°)
	const espMioloTotal = T_FECHADO - ESPESSURA_CAPA * 2 - h(0.0016);
	const recuoBordasMiolo = h(0.0068);
	const xMioloFim = meiaW - recuoBordasMiolo;
	const yMioloMeia = meiaH - recuoBordasMiolo;
	const xMioloIni = xDobradica + FOLGA_VINCO + h(0.0005);

	const espCadernoTras = espMioloTotal * 0.56;
	const zMioloTrasCentro = -meiaT + ESPESSURA_CAPA + h(0.0005) + espCadernoTras * 0.5;
	const geoMioloTras = pintarConstante(
		criarPlacaChanfrada(criarContornoRetangular(xMioloIni, xMioloFim, -yMioloMeia, yMioloMeia), espCadernoTras, h(0.0018)),
		corBase(pedraClaro),
	);
	transformarGeometria(geoMioloTras, {
		pos: [0, 0, zMioloTrasCentro + zCentroOffset],
	});
	partesCorpo.push(geoMioloTras);

	const espCadernoFrente = espMioloTotal * 0.40;
	const zMioloFrenteCentro = -meiaT + ESPESSURA_CAPA + h(0.0005) + espCadernoTras + h(0.0005) + espCadernoFrente * 0.5;
	const geoMioloFrente = pintarConstante(
		criarPlacaChanfrada(criarContornoRetangular(0, xMioloFim - xMioloIni, -yMioloMeia, yMioloMeia), espCadernoFrente, h(0.0014)),
		corBase(pedraClaro),
	);
	transformarGeometria(geoMioloFrente, {
		rot: [0, -(3.0 * Math.PI) / 180, 0],
		pos: [xMioloIni, 0, zMioloFrenteCentro + zCentroOffset],
	});
	partesCorpo.push(geoMioloFrente);

	if (sabotagem !== 'folha-escondida') {
		const espFolha = h(0.0048);
		const recuoFolhaX = -h(0.0022);
		const recuoFolhaTopo = -h(0.0008);
		const recuoFolhaBase = h(0.0014);
		// Raiz da folha entra no núcleo da lombada (x = +0,65% H < +0,95% H do núcleo): 0 vão em 90° e 0 vazamento amarelo em 315°!
		const recuoVincoFolha = h(0.0065);
		const wFolha = wPainel - recuoFolhaX - recuoVincoFolha;
		const yFolhaTopo = meiaH - recuoFolhaTopo;
		const yFolhaBase = -meiaH + recuoFolhaBase;
		const geoFolha = pintarConstante(
			criarPlacaChanfrada(criarContornoRetangular(recuoVincoFolha, recuoVincoFolha + wFolha, yFolhaBase, yFolhaTopo), espFolha, h(0.0014)),
			corAcento(),
		);
		transformarGeometria(geoFolha, {
			rot: [0, -(7.8 * Math.PI) / 180, 0],
			pos: [xDobradica + FOLGA_VINCO + h(0.0008), 0, zFrenteCentro - ESPESSURA_CAPA * 0.5 - espFolha * 0.5 - h(0.0012) + zCentroOffset],
		});
		partesCorpo.push(geoFolha);
	}

	// ------------------------------------------------------------------------
	// B) GRUPO DA DOBRADIÇA (`dobradica-capa`): CAPA FRONTAL + ASSINATURA R2
	// ------------------------------------------------------------------------
	const zAssinatura = ESPESSURA_CAPA * 0.5 + FOLGA_Z_ASSINATURA;
	const uParaX = (u: number): number => u * wPainel;
	const vParaY = (v: number): number => meiaH - v * H_LIVRO;
	const dySabotagemTitulo = sabotagem === 'titulo-deslocado' ? -0.03 * H_LIVRO : 0;

	// Texto claro em PALETA_V0.luz (#FFF4D2), fiel ao protótipo A3 aprovado e ao creme do estudo B
	const corTextoClaro = corBase(PALETA_V0.luz);
	const corSelo = corBase(mataClaro); // #466f49 (relevo chapado sutil legível a 1440x900)
	const corAmarelo = corAcento(); // #FFE100

	const construirGeometriaCapa = (nivel: QualidadeAssinatura): THREE.BufferGeometry => {
		const partesCapaBase: THREE.BufferGeometry[] = [];
		const partesTextoCreme: THREE.BufferGeometry[] = [];

		const geoCapaFrente = pintarConstante(
			criarPlacaChanfrada(criarContornoRetangular(0, wPainel, -meiaH, meiaH), ESPESSURA_CAPA, CHANFRO_CAPA),
			corBase(mataMedio),
		);
		partesCapaBase.push(geoCapaFrente);

		const adicionarFormas = (
			shapes: readonly THREE.Shape[],
			corHex: string,
			prof = PROFUNDIDADE_ASSINATURA,
			ehTextoCreme = false,
		) => {
			if (nivel === 'simplificada') {
				const geos = planarizarShapes(shapes, corHex);
				const alvo = ehTextoCreme ? partesTextoCreme : partesCapaBase;
				for (const g of geos) {
					// Alinhado exatamente ao plano frontal (+prof) da extrusão completa -> 0 estalo em 78, 84 e 90 px!
					transformarGeometria(g, { pos: [0, 0, zAssinatura + prof] });
					alvo.push(g);
				}
			} else if (ehTextoCreme) {
				const { frente, lados } = extrudarShapesSeparado(shapes, prof, corHex, corBase(mataMedio));
				for (const g of frente) {
					transformarGeometria(g, { pos: [0, 0, zAssinatura] });
					partesTextoCreme.push(g);
				}
				for (const g of lados) {
					transformarGeometria(g, { pos: [0, 0, zAssinatura] });
					partesCapaBase.push(g);
				}
			} else {
				const geos = extrudarShapes(shapes, prof, corHex, corBase(mataMedio));
				for (const g of geos) {
					transformarGeometria(g, { pos: [0, 0, zAssinatura] });
					partesCapaBase.push(g);
				}
			}
		};

		const ehSimp = nivel === 'simplificada';

		// 5) Logo superior: ícone do documento + "traceFarm" (mesmos segmentos nos textos de alto contraste -> 0 estalo LOD)
		const shapesDoc = criarIconeDocumentoShapes(
			uParaX(0.123),
			vParaY(0.165),
			(0.214 - 0.123) * wPainel,
			(0.165 - 0.098) * H_LIVRO,
		);
		adicionarFormas(shapesDoc, corTextoClaro, PROFUNDIDADE_ASSINATURA, true);

		const shapesMarca = criarTextoShapes(
			'traceFarm',
			GLIFOS_SANS,
			uParaX(0.218),
			vParaY(0.1565),
			0.0252 * H_LIVRO,
			(0.468 - 0.218) * wPainel,
			6,
			2,
			{ r: 1, t: 1, m: 1 },
		);
		adicionarFormas(shapesMarca, corTextoClaro, PROFUNDIDADE_ASSINATURA, true);

		// 6) Linha horizontal amarela (#FFE100)
		adicionarFormas(
			[criarRetanguloShape(uParaX(0.126), vParaY(0.221), (0.239 - 0.126) * wPainel, 0.0085 * H_LIVRO)],
			corAmarelo,
		);

		// 7) Título em serifa: "Passaporte" / "de origem" (mesmos segmentos na completa e simplificada -> 0 estalo em 78/84/90 px, simplificada <= 1200 tris)
		const altCapTitulo = 0.058 * H_LIVRO;
		const segsTitulo: Record<string, number> = { P: 3, a: 2, s: 2, p: 2, o: 3, r: 1, t: 1, e: 2, d: 2, i: 1, g: 2, m: 1 };
		const shapesTit1 = criarTextoShapes(
			'Passaporte',
			GLIFOS_SERIFA,
			uParaX(0.123),
			vParaY(0.3357) + dySabotagemTitulo,
			altCapTitulo,
			(0.743 - 0.123) * wPainel,
			2,
			2,
			segsTitulo,
		);
		adicionarFormas(shapesTit1, corTextoClaro, PROFUNDIDADE_ASSINATURA, true);

		const shapesTit2 = criarTextoShapes(
			'de origem',
			GLIFOS_SERIFA,
			uParaX(0.126),
			vParaY(0.4271) + dySabotagemTitulo,
			altCapTitulo,
			(0.694 - 0.126) * wPainel,
			2,
			2,
			segsTitulo,
		);
		adicionarFormas(shapesTit2, corTextoClaro, PROFUNDIDADE_ASSINATURA, true);

		// 8) Subtítulo amarelo: "RASTREABILIDADE" / "COMPROVADA" (traço encorpado + mesma silhueta 2D no LOD -> sem pontilhar até 110 px)
		const altCapSub = 0.0205 * H_LIVRO;
		const segsSub: Record<string, number> = { R: 2, S: 2, B: 2, D: 2, C: 2, O: 2, P: 2 };
		const shapesSub1 = criarTextoShapes(
			'RASTREABILIDADE',
			GLIFOS_SANS,
			uParaX(0.126),
			vParaY(0.499),
			altCapSub,
			(0.525 - 0.126) * wPainel,
			14,
			2,
			segsSub,
		);
		adicionarFormas(shapesSub1, corAmarelo);

		const shapesSub2 = criarTextoShapes(
			'COMPROVADA',
			GLIFOS_SANS,
			uParaX(0.128),
			vParaY(0.538),
			altCapSub,
			(0.432 - 0.128) * wPainel,
			14,
			2,
			segsSub,
		);
		adicionarFormas(shapesSub2, corAmarelo);

		// 9) Hexágono vazado de TOPO PLANO (#FFE100)
		const rHexExt = 0.0294 * H_LIVRO;
		adicionarFormas([criarShapeHexagonoTopoPlano(uParaX(0.146), vParaY(0.883), rHexExt, rHexExt * 0.74)], corAmarelo);

		// 10) Selo botânico circular fiel ao zoom 8x da capa original (relevo real 0,00187 H para ler em 1440×900 aproximacao-cinza!)
		const shapesSelo =
			sabotagem === 'selo-rodada-1'
				? criarSeloRodada1SabotagemShapes(uParaX(0.732), vParaY(0.79), 0.154 * H_LIVRO)
				: criarSeloBotanicoFielShapes(wPainel, H_LIVRO, ehSimp);
		adicionarFormas(shapesSelo, corSelo, PROFUNDIDADE_ASSINATURA * 0.85);

		const geoBase = mesclarGeometrias(partesCapaBase);
		const geoCreme = mesclarGeometrias(partesTextoCreme);
		const countBase = geoBase.attributes.position.count;
		const countCreme = geoCreme.attributes.position.count;
		const geoFinal = mesclarGeometrias([geoBase, geoCreme]);
		geoFinal.clearGroups();
		geoFinal.addGroup(0, countBase, 0);
		geoFinal.addGroup(countBase, countCreme, 1);
		return geoFinal;
	};

	// ------------------------------------------------------------------------
	// C) MONTAGEM FINAL (corpo + 1 capa visível com grupos [matCapa, matTextoCreme] idênticos nos 2 LODs)
	// ------------------------------------------------------------------------
	const matCorpo = criarMaterialFabricado({ modoCor: opcoes.modoCor, vertexColors: true });
	const matCapa = criarMaterialCapaFrontal(opcoes.modoCor);
	const matTextoCreme = criarMaterialTextoCreme(opcoes.modoCor);
	const matsCapa: THREE.Material | THREE.Material[] =
		opcoes.modoCor === 'v0' ? [matCapa, matTextoCreme] : matCapa;

	const meshCorpo = new THREE.Mesh(mesclarGeometrias(partesCorpo), matCorpo);
	meshCorpo.name = 'passaporte-corpo';
	meshCorpo.castShadow = true;
	meshCorpo.receiveShadow = true;

	const dobradicaCapa = new THREE.Group();
	dobradicaCapa.name = 'dobradica-capa';
	dobradicaCapa.position.set(xDobradica + FOLGA_VINCO, 0, zFrenteCentro + zCentroOffset);
	dobradicaCapa.rotation.set(0, -PASSAPORTE.aberturaCapaRad, 0);

	const grupo = new THREE.Group();
	grupo.name = 'passaporte';
	grupo.add(meshCorpo);
	grupo.add(dobradicaCapa);

	if (opcoes.habilitarLod) {
		const meshCapaCompleta = new THREE.Mesh(construirGeometriaCapa('completa'), matsCapa);
		meshCapaCompleta.name = 'passaporte-capa-frontal';
		meshCapaCompleta.castShadow = true;
		meshCapaCompleta.receiveShadow = true;
		meshCapaCompleta.visible = detalhe === 'completa';

		const meshCapaSimplificada = new THREE.Mesh(construirGeometriaCapa('simplificada'), matsCapa);
		meshCapaSimplificada.name = 'passaporte-capa-frontal-simplificada';
		meshCapaSimplificada.castShadow = true;
		meshCapaSimplificada.receiveShadow = true;
		meshCapaSimplificada.visible = detalhe === 'simplificada';

		dobradicaCapa.add(meshCapaCompleta);
		dobradicaCapa.add(meshCapaSimplificada);
		grupo.userData.capaCompleta = meshCapaCompleta;
		grupo.userData.capaSimplificada = meshCapaSimplificada;
		grupo.userData.lodHabilitado = true;
	} else {
		const meshCapaFrente = new THREE.Mesh(construirGeometriaCapa(detalhe), matsCapa);
		meshCapaFrente.name = 'passaporte-capa-frontal';
		meshCapaFrente.castShadow = true;
		meshCapaFrente.receiveShadow = true;
		dobradicaCapa.add(meshCapaFrente);
	}

	grupo.userData.espessuraFechada = T_FECHADO;
	grupo.userData.eixoDobra = dobradicaCapa;
	grupo.userData.detalheAssinatura = detalhe;
	return grupo;
}

/**
 * Alterna a visibilidade das duas capas pré-criadas do Passaporte (sem refazer geometria por quadro).
 */
export function definirDetalhePassaporte(
	passaporteObj: THREE.Object3D,
	detalhe: QualidadeAssinatura,
): boolean {
	const capaCompleta = passaporteObj.userData.capaCompleta as THREE.Mesh | undefined;
	const capaSimplificada = passaporteObj.userData.capaSimplificada as THREE.Mesh | undefined;
	if (!capaCompleta || !capaSimplificada) return false;
	const mudou = passaporteObj.userData.detalheAssinatura !== detalhe;
	capaCompleta.visible = detalhe === 'completa';
	capaSimplificada.visible = detalhe === 'simplificada';
	passaporteObj.userData.detalheAssinatura = detalhe;
	return mudou;
}

export function criarPeca(_semente: string | number = semente): THREE.Object3D {
	return criarPassaporte({ modoCor: 'v0', detalhe: 'completa' });
}

export function criarPecaSimplificada(_semente: string | number = semente): THREE.Object3D {
	return criarPassaporte({ modoCor: 'v0', detalhe: 'simplificada' });
}
