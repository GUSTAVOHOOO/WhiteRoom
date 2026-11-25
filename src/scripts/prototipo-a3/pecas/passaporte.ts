import * as THREE from 'three';
import { CHANFRO_FABRICADO, H, PASSAPORTE, h } from '../medidas';
import { CORES_ID, PALETA_V0, criarMaterialFabricado, type ModoCor } from '../paleta';
import { mesclarGeometrias, pintarConstante, transformarGeometria } from '../geometria-utils';

/**
 * Constante única para o gesto do estudo B (canto superior do lado da abertura cortado em bisel
 * como papel dobrado, revelando a folha interna #FFE100). Zerar esta constante devolve o canto reto.
 */
export const CORTE_CANTO_BISEL = h(0.036);

/** Espessura útil de cada capa rígida chanfrada (permite chanfro de 0,50% H conforme Regras 3 e 6) */
const ESPESSURA_CAPA = h(0.0114);
const CHANFRO_CAPA = h(0.005); // 0,50% H (dentro de 0,5–0,8% H)
const LARGURA_LOMBADA = h(0.0235);
const FOLGA_VINCO = h(0.0016); // folga > (ESPESSURA_CAPA/2)*sin(13°) = 0,128% H -> zero interpenetração na dobradiça!
const PROFUNDIDADE_ASSINATURA = h(0.0014); // relevo chapado fino (<= 0,2% H)
const FOLGA_Z_ASSINATURA = h(0.00055); // > tolerância de solda (1e-4) e zero z-fighting em dpr 1..3

export type QualidadeAssinatura = 'completa' | 'simplificada';
export type SabotagemPassaporte = 'titulo-deslocado' | 'folha-escondida';

export interface OpcoesPassaporte {
	modoCor: ModoCor;
	/** Qualidade da assinatura vetorial: 'completa' na aproximação (padrão) e 'simplificada' no Quarto */
	detalhe?: QualidadeAssinatura;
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
		'Corte diagonal em bisel (CORTE_CANTO_BISEL = 3,6% H) no canto superior da abertura com o mesmo chanfro de 0,50% H da capa, revelando a folha interna #FFE100 sobre o miolo creme recuado e contracapa reta lógica; capa frontal montada no grupo dobradica-capa (13°) pronta para a Passagem; assinatura vetorial em relevo chapado redesenhada da capa original.',
	excecoesMaterial: ['texto-vetorial'],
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
// 1. PRIMITIVA DE PLACA CONVEXA CHANFRADA (100% FECHADA, MANIFOLD, SEM FENDAS)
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

/**
 * Recua cada aresta de um polígono convexo CCW para dentro por distância uniforme `c`.
 * Funciona com exatidão para cantos de 90° e para o bisel diagonal de 45° (ângulos internos de 135°).
 */
function recuarPoligonoConvexoCCW(ptsCCW: readonly Pt2[], c: number): Pt2[] {
	const n = ptsCCW.length;
	const normais: [number, number][] = [];
	for (let i = 0; i < n; i++) {
		const [x0, y0] = ptsCCW[i];
		const [x1, y1] = ptsCCW[(i + 1) % n];
		const dx = x1 - x0;
		const dy = y1 - y0;
		const len = Math.hypot(dx, dy) || 1;
		// Para CCW em XY, a normal para dentro é (-dy/len, dx/len)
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

/**
 * Cria placa sólida convexa fechada com chanfro uniforme de 45° nas duas faces (+Z e -Z).
 * Todas as arestas ficam a 45° ou 90° (zero arestas na faixa proibida 3°–12°).
 */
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

	// 4 anéis de n vértices:
	// 0..n-1       : face frontal interna (z = +hz)
	// n..2n-1      : borda externa frontal (z = +(hz - c))
	// 2n..3n-1     : borda externa traseira (z = -(hz - c))
	// 3n..4n-1     : face traseira interna (z = -hz)
	const verts: number[] = [];
	for (const [x, y] of inner) verts.push(x, y, hz);
	for (const [x, y] of ptsCCW) verts.push(x, y, hz - c);
	for (const [x, y] of ptsCCW) verts.push(x, y, -(hz - c));
	for (const [x, y] of inner) verts.push(x, y, -hz);

	const idx: number[] = [];

	// Face frontal (+Z, CCW)
	for (let i = 1; i < n - 1; i++) {
		idx.push(0, i, i + 1);
	}

	// Chanfro frontal (conecta anel 0 -> anel 1, normal aponta para fora +Z)
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n;
		const a0 = i;
		const a1 = j;
		const b0 = n + i;
		const b1 = n + j;
		idx.push(a0, b0, b1);
		idx.push(a0, b1, a1);
	}

	// Borda lateral externa (conecta anel 1 -> anel 2)
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n;
		const a0 = n + i;
		const a1 = n + j;
		const b0 = 2 * n + i;
		const b1 = 2 * n + j;
		idx.push(a0, b0, b1);
		idx.push(a0, b1, a1);
	}

	// Chanfro traseiro (conecta anel 2 -> anel 3)
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n;
		const a0 = 2 * n + i;
		const a1 = 2 * n + j;
		const b0 = 3 * n + i;
		const b1 = 3 * n + j;
		idx.push(a0, b0, b1);
		idx.push(a0, b1, a1);
	}

	// Face traseira (-Z, CW)
	const offTras = 3 * n;
	for (let i = 1; i < n - 1; i++) {
		idx.push(offTras, offTras + i + 1, offTras + i);
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(idx);
	const out = geo.toNonIndexed();
	out.computeVertexNormals();
	return out;
}

/**
 * Contorno retangular [x0..x1] × [y0..y1] com corte opcional de bisel no canto superior direito (+X, +Y).
 */
function criarContornoCapa(
	x0: number,
	x1: number,
	y0: number,
	y1: number,
	corteBisel: number,
): Pt2[] {
	const corte = Math.max(0, Math.min(corteBisel, (x1 - x0) * 0.35, (y1 - y0) * 0.25));
	if (corte <= 1e-5) {
		return [
			[x0, y0],
			[x1, y0],
			[x1, y1],
			[x0, y1],
		];
	}
	return [
		[x0, y0],
		[x1, y0],
		[x1, y1 - corte],
		[x1 - corte, y1],
		[x0, y1],
	];
}

// ============================================================================
// 2. MOTOR VETORIAL SVG -> THREE.SHAPE -> EXTRUSÃO MANIFOLD SEM ÂNGULOS 3°–12°
// ============================================================================

/**
 * Remove vértices duplicados e vértices cujo giro angular caia na faixa proibida (3°–12°),
 * garantindo 0% de arestas em 3°–12°, zero degenerados e contagem enxuta de triângulos.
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

	// Remove vértices com giro entre 0° e 13,5° (evita arestas laterais em 3°–12°!)
	let atual = limpos;
	for (let passo = 0; passo < 3; passo++) {
		if (atual.length <= 3) break;
		const prox: THREE.Vector2[] = [];
		const n = atual.length;
		let removeu = false;
		for (let i = 0; i < n; i++) {
			const prev = atual[(i - 1 + n) % n];
			const cur = atual[i];
			const next = atual[(i + 1) % n];
			const dx1 = cur.x - prev.x;
			const dy1 = cur.y - prev.y;
			const dx2 = next.x - cur.x;
			const dy2 = next.y - cur.y;
			const l1 = Math.hypot(dx1, dy1);
			const l2 = Math.hypot(dx2, dy2);
			if (l1 <= tolDist || l2 <= tolDist) {
				removeu = true;
				continue;
			}
			const dot = Math.max(-1, Math.min(1, (dx1 * dx2 + dy1 * dy2) / (l1 * l2)));
			const angGraus = (Math.acos(dot) * 180) / Math.PI;
			// Mantém quinas reais (> 13,5°), descarta dobras rasas que cairiam em 3°–12°
			if (angGraus < 13.8 && atual.length - (removeu ? 1 : 0) > 3) {
				removeu = true;
				continue;
			}
			prox.push(cur);
		}
		atual = prox;
		if (!removeu) break;
	}
	return atual;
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

/**
 * Converte uma lista de subcaminhos 2D em THREE.Shape[] com orientação garantida (exterior CCW, furos CW)
 * e filtragem anti-3°–12°, pronta para ExtrudeGeometry 100% manifold.
 */
function montarShapesDeContornos(
	contornosBrutos: readonly THREE.Vector2[][],
	tolDist = 1e-5,
): THREE.Shape[] {
	const polis: { pts: THREE.Vector2[]; area: number }[] = [];
	for (const raw of contornosBrutos) {
		const pts = limparPoligono2D(raw, tolDist);
		if (pts.length < 3) continue;
		const area = areaPoligonoVec2(pts);
		if (Math.abs(area) < tolDist * tolDist * 4) continue;
		polis.push({ pts, area });
	}

	// Determina profundidade de aninhamento (par = exterior CCW, ímpar = furo CW)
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

	// Anexa cada furo ao menor polígono externo que o contém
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

/**
 * Parser minimalista de caminhos SVG (M/m, L/l, H/h, V/v, Q/q, C/c, Z/z) sem dependências externas.
 * Coordenadas são transformadas por (x, y) -> (xOff + x * sx, yOff + y * sy).
 */
function parseSvgParaShapes(
	d: string,
	sx: number,
	sy: number,
	xOff: number,
	yOff: number,
	curveSegs = 3,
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
			const x = mt * mt * x0 + 2 * mt * t * x1 + t * t * x2;
			const y = mt * mt * y0 + 2 * mt * t * y1 + t * t * y2;
			atual!.push(pt(x, y));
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
			const x =
				mt * mt * mt * x0 +
				3 * mt * mt * t * x1 +
				3 * mt * t * t * x2 +
				t * t * t * x3;
			const y =
				mt * mt * mt * y0 +
				3 * mt * mt * t * y1 +
				3 * mt * t * t * y2 +
				t * t * t * y3;
			atual!.push(pt(x, y));
		}
	};

	while (i < tokens.length) {
		if (ehLetra(tokens[i])) {
			cmd = tokens[i++];
		}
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

	return montarShapesDeContornos(contornos, Math.min(Math.abs(sx), Math.abs(sy)) * 0.25);
}

/**
 * Converte uma polilinha aberta em contorno fechado de espessura uniforme `espessura`,
 * útil para o ícone de documento, marca de visto, nervuras e arcos do selo botânico.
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
				const cosMeio = Math.max(0.45, nx * n1[0] + ny * n1[1]);
				escala = Math.min(meia * 1.8, meia / cosMeio);
			}
		}
		esq.push(new THREE.Vector2(x + nx * escala, y + ny * escala));
		dir.push(new THREE.Vector2(x - nx * escala, y - ny * escala));
	}

	const contorno = [...esq, ...dir.reverse()];
	const shapes = montarShapesDeContornos([contorno], espessura * 0.05);
	return shapes[0] ?? null;
}

/**
 * Constrói uma extrusão plana 100% fechada, manifold, com normal da face exata e cor chapada.
 */
function extrudarShapes(
	shapes: readonly THREE.Shape[],
	profundidade: number,
	corHex: string,
): THREE.BufferGeometry[] {
	const out: THREE.BufferGeometry[] = [];
	for (const s of shapes) {
		const geo = new THREE.ExtrudeGeometry(s, {
			depth: profundidade,
			bevelEnabled: false,
			curveSegments: 1, // pontos já amostrados e filtrados em montarShapesDeContornos
			steps: 1,
		});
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
// 3. GLIFOS VETORIAIS AUTORAIS (CAMINHOS SVG INTERNOS, SEM FONTE EXTERNA)
//    Coordenadas em caixa normalizada: y = 0 na linha de base, y > 0 para cima
//    (cap-height = 100, x-height = 72, descender = -30).
// ============================================================================

interface GlifoSvg {
	readonly avanco: number;
	readonly d: string;
}

/**
 * Glifos serifados transicionais redesenhados a partir da capa original ("Passaporte / de origem").
 * Espessuras, proporções, serifas e bojos fieis ao traço editorial da capa, sem fonte embutida.
 */
const GLIFOS_SERIFA: Record<string, GlifoSvg> = {
	P: {
		avanco: 66,
		d:
			'M 4 0 L 4 6 L 14 8 L 14 92 L 4 94 L 4 100 L 42 100 ' +
			'Q 64 100 64 73 Q 64 46 40 46 L 26 46 L 26 8 L 37 6 L 37 0 Z ' +
			'M 26 54 L 38 54 Q 51 54 51 73 Q 51 92 38 92 L 26 92 Z',
	},
	a: {
		avanco: 56,
		d:
			'M 10 56 Q 10 73 29 73 Q 47 73 47 54 L 47 8 L 53 6 L 53 1 Q 44 -1 37 5 ' +
			'Q 30 -1 20 -1 Q 6 -1 6 16 Q 6 35 28 40 L 36 42 L 36 53 Q 36 65 26 65 ' +
			'Q 19 65 18 55 Z ' +
			'M 36 35 L 28 33 Q 18 30 18 17 Q 18 7 26 7 Q 32 7 36 13 Z',
	},
	s: {
		avanco: 48,
		d:
			'M 7 19 L 13 19 Q 15 7 25 7 Q 34 7 34 16 Q 34 24 22 29 Q 7 35 7 52 ' +
			'Q 7 73 25 73 Q 34 73 40 68 L 40 53 L 34 53 Q 32 65 24 65 Q 17 65 17 56 ' +
			'Q 17 48 29 43 Q 45 37 45 19 Q 45 -1 25 -1 Q 14 -1 7 5 Z',
	},
	p: {
		avanco: 64,
		d:
			'M 4 -30 L 4 -24 L 13 -22 L 13 62 L 5 64 L 5 70 L 23 73 L 24 64 ' +
			'Q 31 73 41 73 Q 58 73 58 37 Q 58 -1 39 -1 Q 30 -1 24 5 L 24 -22 L 34 -24 L 34 -30 Z ' +
			'M 24 12 Q 29 7 36 7 Q 46 7 46 37 Q 46 64 36 64 Q 29 64 24 57 Z',
	},
	o: {
		avanco: 56,
		d:
			'M 29 -1 Q 55 -1 55 36 Q 55 73 29 73 Q 3 73 3 36 Q 3 -1 29 -1 Z ' +
			'M 29 8 Q 16 8 16 36 Q 16 64 29 64 Q 42 64 42 36 Q 42 8 29 8 Z',
	},
	r: {
		avanco: 43,
		d:
			'M 4 0 L 4 6 L 13 8 L 13 62 L 5 64 L 5 70 L 23 73 L 24 59 ' +
			'Q 29 73 38 73 Q 43 73 43 66 Q 43 58 36 58 Q 31 58 29 61 Q 25 56 24 47 ' +
			'L 24 8 L 35 6 L 35 0 Z',
	},
	t: {
		avanco: 39,
		d:
			'M 3 63 L 3 71 L 12 71 L 12 85 L 23 92 L 23 71 L 36 71 L 36 63 L 23 63 L 23 16 ' +
			'Q 23 8 30 8 Q 34 8 37 10 L 38 3 Q 32 -1 24 -1 Q 12 -1 12 16 L 12 63 Z',
	},
	e: {
		avanco: 52,
		d:
			'M 49 17 L 44 12 Q 38 8 30 8 Q 17 8 16 34 L 50 34 Q 51 73 28 73 ' +
			'Q 4 73 4 36 Q 4 -1 29 -1 Q 42 -1 49 10 Z ' +
			'M 16 42 Q 17 65 28 65 Q 38 65 39 42 Z',
	},
	d: {
		avanco: 61,
		d:
			'M 35 100 L 53 103 L 53 8 L 60 6 L 60 0 L 43 0 L 42 8 Q 35 -1 25 -1 ' +
			'Q 4 -1 4 36 Q 4 73 26 73 Q 35 73 42 66 L 42 93 L 35 95 Z ' +
			'M 42 58 Q 37 64 29 64 Q 17 64 17 36 Q 17 8 29 8 Q 37 8 42 15 Z',
	},
	i: {
		avanco: 32,
		d:
			'M 4 0 L 4 6 L 11 8 L 11 62 L 4 64 L 4 70 L 22 73 L 22 8 L 29 6 L 29 0 Z ' +
			'M 16 84 Q 23 84 23 92 Q 23 100 16 100 Q 9 100 9 92 Q 9 84 16 84 Z',
	},
	g: {
		avanco: 57,
		d:
			'M 27 25 Q 48 25 48 49 Q 48 56 45 62 L 55 62 L 55 71 L 40 70 Q 34 73 27 73 ' +
			'Q 7 73 7 49 Q 7 35 16 29 Q 9 23 9 14 Q 9 6 16 3 Q 4 -3 4 -15 ' +
			'Q 4 -31 28 -31 Q 54 -31 54 -12 Q 54 6 33 6 L 22 6 Q 17 6 17 12 Q 17 17 22 20 Q 25 25 27 25 Z ' +
			'M 27 33 Q 18 33 18 49 Q 18 65 27 65 Q 37 65 37 49 Q 37 33 27 33 Z ' +
			'M 29 -4 Q 43 -4 43 -13 Q 43 -23 28 -23 Q 15 -23 15 -14 Q 15 -4 23 -4 Z',
	},
	m: {
		avanco: 90,
		d:
			'M 4 0 L 4 6 L 11 8 L 11 62 L 4 64 L 4 70 L 21 73 L 22 62 ' +
			'Q 28 73 39 73 Q 49 73 53 62 Q 60 73 71 73 Q 83 73 83 55 L 83 8 L 89 6 L 89 0 ' +
			'L 65 0 L 65 6 L 72 8 L 72 52 Q 72 64 64 64 Q 57 64 53 55 L 53 8 L 59 6 L 59 0 ' +
			'L 36 0 L 36 6 L 42 8 L 42 52 Q 42 64 34 64 Q 27 64 22 54 L 22 8 L 28 6 L 28 0 Z',
	},
	' ': { avanco: 26, d: '' },
};

/**
 * Glifos sem serifa geométricos para "traceFarm" (caixa mista) e "RASTREABILIDADE COMPROVADA" (caixa alta).
 * Caixa normalizada: cap-height = 100, x-height = 72.
 */
const GLIFOS_SANS: Record<string, GlifoSvg> = {
	// Minúsculas para "traceFarm"
	t: {
		avanco: 40,
		d: 'M 4 60 L 4 70 L 13 70 L 13 88 L 25 88 L 25 70 L 38 70 L 38 60 L 25 60 L 25 18 Q 25 10 34 10 L 38 10 L 38 0 L 31 0 Q 13 0 13 18 L 13 60 Z',
	},
	r: {
		avanco: 39,
		d: 'M 8 0 L 8 70 L 19 70 L 20 58 Q 25 71 37 71 L 37 59 Q 21 59 20 42 L 20 0 Z',
	},
	a: {
		avanco: 60,
		d:
			'M 30 -1 Q 42 -1 49 9 L 50 0 L 60 0 L 60 70 L 49 70 L 49 61 Q 42 71 30 71 ' +
			'Q 5 71 5 35 Q 5 -1 30 -1 Z ' +
			'M 33 10 Q 17 10 17 35 Q 17 60 33 60 Q 49 60 49 35 Q 49 10 33 10 Z',
	},
	c: {
		avanco: 54,
		d:
			'M 32 -1 Q 47 -1 54 14 L 44 19 Q 39 10 31 10 Q 17 10 17 35 Q 17 60 31 60 ' +
			'Q 40 60 44 51 L 54 56 Q 47 71 32 71 Q 5 71 5 35 Q 5 -1 32 -1 Z',
	},
	e: {
		avanco: 58,
		d:
			'M 32 -1 Q 47 -1 54 12 L 44 17 Q 39 10 32 10 Q 18 10 17 30 L 56 30 ' +
			'Q 57 71 31 71 Q 5 71 5 35 Q 5 -1 32 -1 Z ' +
			'M 17 40 Q 19 60 31 60 Q 43 60 45 40 Z',
	},
	m: {
		avanco: 88,
		d:
			'M 7 0 L 7 70 L 18 70 L 19 60 Q 25 71 37 71 Q 49 71 54 59 Q 61 71 73 71 ' +
			'Q 88 71 88 50 L 88 0 L 76 0 L 76 47 Q 76 60 66 60 Q 56 60 56 46 L 56 0 ' +
			'L 44 0 L 44 47 Q 44 60 34 60 Q 24 60 20 46 L 20 0 Z',
	},
	F: {
		avanco: 56,
		d: 'M 8 0 L 8 100 L 55 100 L 55 88 L 21 88 L 21 56 L 50 56 L 50 44 L 21 44 L 21 0 Z',
	},
	// Maiúsculas para "RASTREABILIDADE COMPROVADA"
	R: {
		avanco: 66,
		d:
			'M 8 0 L 8 100 L 41 100 Q 62 100 62 72 Q 62 49 46 44 L 64 0 L 49 0 L 34 41 L 21 41 L 21 0 Z ' +
			'M 21 53 L 38 53 Q 49 53 49 72 Q 49 88 38 88 L 21 88 Z',
	},
	A: {
		avanco: 68,
		d:
			'M 3 0 L 28 100 L 42 100 L 67 0 L 53 0 L 47 26 L 23 26 L 17 0 Z ' +
			'M 26 38 L 44 38 L 35 80 Z',
	},
	S: {
		avanco: 62,
		d:
			'M 6 22 L 19 22 Q 21 11 32 11 Q 44 11 44 25 Q 44 36 28 43 Q 8 51 8 74 ' +
			'Q 8 101 32 101 Q 53 101 57 79 L 44 79 Q 41 89 32 89 Q 21 89 21 76 ' +
			'Q 21 65 36 58 Q 58 49 58 26 Q 58 -1 32 -1 Q 9 -1 6 22 Z',
	},
	T: {
		avanco: 60,
		d: 'M 3 88 L 24 88 L 24 0 L 38 0 L 38 88 L 59 88 L 59 100 L 3 100 Z',
	},
	E: {
		avanco: 58,
		d: 'M 8 0 L 8 100 L 55 100 L 55 88 L 21 88 L 21 56 L 50 56 L 50 44 L 21 44 L 21 12 L 56 12 L 56 0 Z',
	},
	B: {
		avanco: 65,
		d:
			'M 8 0 L 8 100 L 39 100 Q 59 100 59 75 Q 59 58 47 52 Q 62 46 62 26 Q 62 0 40 0 Z ' +
			'M 21 58 L 36 58 Q 46 58 46 74 Q 46 88 36 88 L 21 88 Z ' +
			'M 21 12 L 38 12 Q 49 12 49 27 Q 49 45 37 45 L 21 45 Z',
	},
	I: {
		avanco: 28,
		d: 'M 7 0 L 7 100 L 21 100 L 21 0 Z',
	},
	L: {
		avanco: 54,
		d: 'M 8 0 L 8 100 L 21 100 L 21 12 L 52 12 L 52 0 Z',
	},
	D: {
		avanco: 68,
		d:
			'M 8 0 L 8 100 L 35 100 Q 65 100 65 50 Q 65 0 35 0 Z ' +
			'M 21 12 L 34 12 Q 52 12 52 50 Q 52 88 34 88 L 21 88 Z',
	},
	C: {
		avanco: 65,
		d:
			'M 36 -1 Q 56 -1 63 22 L 50 26 Q 45 11 36 11 Q 19 11 19 50 Q 19 89 36 89 ' +
			'Q 46 89 50 75 L 63 79 Q 56 101 36 101 Q 6 101 6 50 Q 6 -1 36 -1 Z',
	},
	O: {
		avanco: 72,
		d:
			'M 36 -1 Q 68 -1 68 50 Q 68 101 36 101 Q 4 101 4 50 Q 4 -1 36 -1 Z ' +
			'M 36 11 Q 18 11 18 50 Q 18 89 36 89 Q 54 89 54 50 Q 54 11 36 11 Z',
	},
	M: {
		avanco: 82,
		d:
			'M 7 0 L 7 100 L 22 100 L 41 34 L 60 100 L 75 100 L 75 0 L 63 0 L 63 72 ' +
			'L 46 16 L 36 16 L 19 72 L 19 0 Z',
	},
	P: {
		avanco: 63,
		d:
			'M 8 0 L 8 100 L 40 100 Q 61 100 61 69 Q 61 38 40 38 L 21 38 L 21 0 Z ' +
			'M 21 50 L 38 50 Q 48 50 48 69 Q 48 88 38 88 L 21 88 Z',
	},
	V: {
		avanco: 66,
		d: 'M 2 100 L 16 100 L 33 21 L 50 100 L 64 100 L 40 0 L 26 0 Z',
	},
	' ': { avanco: 32, d: '' },
};

/**
 * Monta um texto inteiro como lista de THREE.Shape[] escalada exatamente para a largura/altura alvo
 * (x0..x1, linha de base em yBase, altura de maiúscula = altCap).
 */
function criarTextoShapes(
	texto: string,
	mapa: Record<string, GlifoSvg>,
	xInicio: number,
	yBase: number,
	altCap: number,
	larguraAlvo: number,
	tracking = 0,
	curveSegs = 3,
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
		const g = mapa[texto[i]];
		if (!g) continue;
		if (g.d.length > 0) {
			const gs = parseSvgParaShapes(g.d, sx, sy, xInicio + cursor * sx, yBase, curveSegs);
			shapes.push(...gs);
		}
		cursor += g.avanco + tracking;
	}
	return shapes;
}

// ============================================================================
// 4. SÍMBOLOS DA CAPA: ÍCONE DO DOCUMENTO, HEXÁGONO PLANO NO TOPO, SELO BOTÂNICO
// ============================================================================

/**
 * Ícone do documento da capa original (04-capa-original-tracefarm.png):
 * folha com canto superior direito dobrado, 6 linhas internas, visto (✓) no canto inferior direito
 * e base em L que se prolonga sob o "t" de traceFarm.
 */
function criarIconeDocumentoShapes(
	x0: number,
	yBase: number,
	larg: number,
	alt: number,
): THREE.Shape[] {
	const shapes: THREE.Shape[] = [];
	const sx = larg / 100;
	const sy = alt / 100;
	const esp = Math.min(sx, sy) * 6.8;
	const p = (u: number, v: number): Pt2 => [x0 + u * sx, yBase + v * sy];
	const addFita = (pts: Pt2[], e = esp) => {
		const sh = criarShapeFitaAberta(pts, e);
		if (sh) shapes.push(sh);
	};

	// Moldura do documento: canto inferior esquerdo -> topo -> dobra -> lateral direita (para antes do visto)
	addFita([p(56, 3), p(5, 3), p(5, 97), p(62, 97), p(87, 74), p(87, 42)]);
	// Dobra interna (dog-ear) no canto superior direito (recuada 2 un. para nunca colidir aresta com a moldura)
	addFita([p(62, 93), p(62, 74), p(83, 74)]);

	// 6 linhas horizontais internas (proporções medidas no zoom da capa original)
	const linhas: [number, number][] = [
		[84, 38],
		[74, 34],
		[62, 54],
		[50, 74],
		[38, 66],
		[26, 40],
	];
	for (const [vy, xFim] of linhas) {
		addFita([p(18, vy), p(xFim, vy)], esp * 0.85);
	}

	// Marca de visto (✓) atravessando a abertura inferior direita (folga limpa antes do "t" de traceFarm -> 0 não-manifold)
	addFita([p(48, 25), p(66, 9), p(98, 46)], esp * 1.05);

	// Canto inferior direito em L estendendo-se sob "t" de traceFarm
	addFita([p(87, 17), p(87, 3), p(128, 3)], esp * 0.92);

	return shapes;
}

/**
 * Hexágono vazado com TOPO PLANO (arestas horizontais no topo e na base, vértices à esquerda e à direita),
 * fiel à capa original (04-capa-original-tracefarm.png).
 */
function criarShapeHexagonoTopoPlano(cx: number, cy: number, rExt: number, rInt: number): THREE.Shape {
	const shape = new THREE.Shape();
	for (let i = 0; i < 6; i++) {
		const ang = (i / 6) * Math.PI * 2; // 0° = vértice à direita => arestas horizontais no topo e base!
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
 * Selo botânico circular em relevo chapado redesenhado em zoom da capa original:
 * - Anel circular externo (18 segmentos -> 20° por passo, zero arestas em 3°–12°) com abertura inferior
 *   onde nascem os dois caules simétricos
 * - Duas folhas externas inferiores em curva em S abraçando o broto, com nervura central e veias
 * - Duas folhas superiores apontadas em broto com nervura central
 * - Pequeno arco de destaque superior esquerdo
 */
function criarSeloBotanicoShapes(
	cx: number,
	cy: number,
	raio: number,
	simplificado: boolean,
): THREE.Shape[] {
	const shapes: THREE.Shape[] = [];
	const esp = raio * 0.056;
	const p = (nx: number, ny: number): Pt2 => [cx + nx * raio, cy + ny * raio];
	const addFita = (pts: Pt2[], e = esp) => {
		const sh = criarShapeFitaAberta(pts, e);
		if (sh) shapes.push(sh);
	};

	// Anel circular externo aberto na base (24 segmentos -> 14,25°/passo: circular nítido e 0% em 3°–12°!)
	const segsAnel = 24;
	const angIni = (-81 * Math.PI) / 180;
	const angFim = (261 * Math.PI) / 180;
	const ptsAnel: Pt2[] = [];
	for (let i = 0; i <= segsAnel; i++) {
		const a = angIni + (angFim - angIni) * (i / segsAnel);
		ptsAnel.push([cx + Math.cos(a) * raio, cy + Math.sin(a) * raio]);
	}
	addFita(ptsAnel, esp * 1.12);

	// Dois caules simétricos subindo da abertura inferior e abrindo nas folhas inferiores em S
	for (const s of [-1, 1] as const) {
		addFita([
			p(s * 0.14, -0.97),
			p(s * 0.11, -0.58),
			p(s * 0.19, -0.32),
			p(s * 0.36, -0.14),
			p(s * 0.62, 0.02),
			p(s * 0.82, 0.34),
		]);
		// Curva externa de apoio da folha inferior
		addFita([
			p(s * 0.14, -0.78),
			p(s * 0.44, -0.71),
			p(s * 0.68, -0.5),
			p(s * 0.82, -0.2),
			p(s * 0.86, 0.14),
		]);
	}

	// Duas folhas superiores centrais (broto) como anéis vazados fechados (exterior CCW + furo CW, 0 não-manifold)
	for (const s of [-1, 1] as const) {
		const extFolha: Pt2[] = [
			p(s * 0.06, -0.04),
			p(s * 0.24, -0.03),
			p(s * 0.41, 0.08),
			p(s * 0.5, 0.28),
			p(s * 0.5, 0.56),
			p(s * 0.3, 0.49),
			p(s * 0.14, 0.35),
			p(s * 0.06, 0.16),
		];
		const intFolha: Pt2[] = [
			p(s * 0.13, 0.04),
			p(s * 0.25, 0.05),
			p(s * 0.37, 0.13),
			p(s * 0.42, 0.27),
			p(s * 0.41, 0.45),
			p(s * 0.28, 0.4),
			p(s * 0.17, 0.29),
			p(s * 0.13, 0.16),
		];
		const shFolha = montarShapesDeContornos(
			[
				extFolha.map(([x, y]) => new THREE.Vector2(x, y)),
				intFolha.map(([x, y]) => new THREE.Vector2(x, y)),
			],
			esp * 0.05,
		);
		shapes.push(...shFolha);
	}

	if (!simplificado) {
		// Nervuras das folhas superiores e inferiores + arco superior esquerdo (detalhe fino fiel ao zoom)
		for (const s of [-1, 1] as const) {
			// Nervura central da folha superior
			addFita([p(s * 0.11, 0.06), p(s * 0.31, 0.3)], esp * 0.78);
			// Nervura principal da folha inferior
			addFita([p(s * 0.18, -0.58), p(s * 0.56, -0.24)], esp * 0.82);
			// Duas veias laterais
			addFita([p(s * 0.33, -0.44), p(s * 0.34, -0.2)], esp * 0.72);
			addFita([p(s * 0.44, -0.36), p(s * 0.63, -0.34)], esp * 0.72);
		}
		// Arco de destaque superior esquerdo (~11h)
		addFita([p(-0.26, 0.74), p(-0.1, 0.8), p(0.06, 0.82)], esp * 0.8);
	}

	return shapes;
}

// ============================================================================
// 5. MONTAGEM DO PASSAPORTE DE ORIGEM (OBJETO-SÍMBOLO)
// ============================================================================

/**
 * Passaporte de origem — Objeto-símbolo da TraceFarm (A4, estudo B + capa original):
 * - Dimensões canônicas: 34% H × 24% H × 4,5% H fechada; abertura de 13°.
 * - Livro de verdade: lombada vincada (#0b3c2d), duas capas com espessura e chanfro de 0,50% H,
 *   miolo creme recuado (#d8d0c1 / #b5b1a3), folha interna #FFE100 deslocada aparecendo pelo corte e abertura.
 * - O gesto do B: canto superior direito da capa frontal cortado em bisel (CORTE_CANTO_BISEL) com o mesmo chanfro,
 *   longe da assinatura; contracapa e miolo acompanham com lógica.
 * - Eixo da dobra como THREE.Group separado (`dobradica-capa`, exposto em `userData.eixoDobra`) para a Passagem.
 * - Duas qualidades da assinatura: `completa` (padrão) e `simplificada` (para o Quarto).
 */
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
	const xDobradica = -meiaW + wLombada; // eixo real da dobra
	const wPainel = W_LIVRO - wLombada - FOLGA_VINCO;
	const zTrasCentro = -meiaT + ESPESSURA_CAPA * 0.5;
	const zFrenteCentro = meiaT - ESPESSURA_CAPA * 0.5;

	// Centralização Z equivalente à da A3 (mantém enquadramento e pontos de amostra idênticos na Vitrine!)
	const zMaxAbertura = zFrenteCentro + ESPESSURA_CAPA * 0.5 + wPainel * Math.sin(PASSAPORTE.aberturaCapaRad);
	const zCentroOffset = -(zMaxAbertura - meiaT) * 0.5;

	// ------------------------------------------------------------------------
	// A) CORPO FIXO: lombada vincada + contracapa lógica + miolo recuado + folha amarela #FFE100
	// ------------------------------------------------------------------------
	const partesCorpo: THREE.BufferGeometry[] = [];

	// 1) Lombada vincada à esquerda (#0b3c2d) com chanfro fino em todas as bordas
	const geoLombada = pintarConstante(
		criarPlacaChanfrada(
			criarContornoCapa(-meiaW, xDobradica, -meiaH, meiaH, 0),
			T_FECHADO,
			CHANFRO_FABRICADO,
		),
		corBase(mataEscuro),
	);
	transformarGeometria(geoLombada, { pos: [0, 0, zCentroOffset] });
	partesCorpo.push(geoLombada);

	// 1b) Núcleo interno do vinco: fecha a luz de fundo entre lombada e capas ficando estritamente ATRÁS da capa frontal (zero interpenetração!)
	const zNucleoMin = -meiaT + h(0.003);
	const zNucleoMax = zFrenteCentro - ESPESSURA_CAPA * 0.5 - h(0.0018);
	const espNucleo = zNucleoMax - zNucleoMin;
	const zNucleoCentro = (zNucleoMin + zNucleoMax) * 0.5;
	const geoNucleoVinco = pintarConstante(
		criarPlacaChanfrada(
			criarContornoCapa(xDobradica - h(0.0018), xDobradica + FOLGA_VINCO + h(0.004), -(meiaH - h(0.005)), meiaH - h(0.005), 0),
			espNucleo,
			h(0.0018),
		),
		corBase(mataEscuro),
	);
	transformarGeometria(geoNucleoVinco, { pos: [0, 0, zNucleoCentro + zCentroOffset] });
	partesCorpo.push(geoNucleoVinco);

	// 2) Contracapa reta lógica (#0b3c2d) — sem dobra confusa perto da lombada
	const geoContraCapa = pintarConstante(
		criarPlacaChanfrada(
			criarContornoCapa(xDobradica + FOLGA_VINCO, meiaW, -meiaH, meiaH, 0),
			ESPESSURA_CAPA,
			CHANFRO_CAPA,
		),
		corBase(mataEscuro),
	);
	transformarGeometria(geoContraCapa, { pos: [0, 0, zTrasCentro + zCentroOffset] });
	partesCorpo.push(geoContraCapa);

	// 3) Miolo creme recuado (2 camadas sutis acompanhando a abertura; L=0,86 quente em #d8d0c1)
	const espMioloTotal = T_FECHADO - ESPESSURA_CAPA * 2 - h(0.0024);
	const recuoBordasMiolo = h(0.0082);
	const xMioloFim = meiaW - recuoBordasMiolo;
	const yMioloMeia = meiaH - recuoBordasMiolo;

	const espCadernoTras = espMioloTotal * 0.58;
	const geoMioloTras = pintarConstante(
		criarPlacaChanfrada(
			criarContornoCapa(xDobradica + FOLGA_VINCO, xMioloFim, -yMioloMeia, yMioloMeia, 0),
			espCadernoTras,
			h(0.0022),
		),
		corBase(pedraClaro),
	);
	transformarGeometria(geoMioloTras, {
		pos: [0, 0, -meiaT + ESPESSURA_CAPA + h(0.0012) + espCadernoTras * 0.5 + zCentroOffset],
	});
	partesCorpo.push(geoMioloTras);

	const espCadernoFrente = espMioloTotal * 0.34;
	const geoMioloFrente = pintarConstante(
		criarPlacaChanfrada(
			criarContornoCapa(0, xMioloFim - (xDobradica + FOLGA_VINCO), -yMioloMeia, yMioloMeia, 0),
			espCadernoFrente,
			h(0.0016),
		),
		corBase(pedraClaro),
	);
	transformarGeometria(geoMioloFrente, {
		rot: [0, -(3.2 * Math.PI) / 180, 0],
		pos: [
			xDobradica + FOLGA_VINCO,
			0,
			-meiaT + ESPESSURA_CAPA + h(0.0012) + espCadernoTras + espCadernoFrente * 0.5 + zCentroOffset,
		],
	});
	partesCorpo.push(geoMioloFrente);

	// 4) Folha interna #FFE100 deslocada: aparece claramente pelo corte em bisel do canto, pelo topo e pela abertura!
	if (sabotagem !== 'folha-escondida') {
		const espFolha = h(0.0046);
		const margemFolhaX = h(0.0026);
		const margemFolhaY = h(0.0014);
		const wFolha = wPainel - margemFolhaX;
		const hFolhaMeia = meiaH - margemFolhaY;
		// Pequeno chanfro harmonioso no canto superior direito (menor que o bisel da capa -> cunha #FFE100 limpa e viva!)
		const corteFolha = CORTE_CANTO_BISEL > 0 ? CORTE_CANTO_BISEL * 0.24 : 0;
		const geoFolha = pintarConstante(
			criarPlacaChanfrada(
				criarContornoCapa(0, wFolha, -hFolhaMeia, hFolhaMeia, corteFolha),
				espFolha,
				h(0.0014),
			),
			corAcento(),
		);
		// Pivota na dobradiça a 7,8° (abertura viva acompanhando a capa de 13°, folga limpa sem tocar a capa frontal)
		transformarGeometria(geoFolha, {
			rot: [0, -(7.8 * Math.PI) / 180, 0],
			pos: [xDobradica + FOLGA_VINCO + h(0.0008), 0, zFrenteCentro - ESPESSURA_CAPA * 0.5 - espFolha * 0.5 - h(0.0016) + zCentroOffset],
		});
		partesCorpo.push(geoFolha);
	}

	// ------------------------------------------------------------------------
	// B) GRUPO DA DOBRADIÇA (`dobradica-capa`): CAPA FRONTAL + ASSINATURA VETORIAL
	// ------------------------------------------------------------------------
	const partesCapaFrente: THREE.BufferGeometry[] = [];

	// Capa frontal verde-mata (#27553b) com corte em bisel CORTE_CANTO_BISEL e chanfro de 0,50% H
	const geoCapaFrente = pintarConstante(
		criarPlacaChanfrada(
			criarContornoCapa(0, wPainel, -meiaH, meiaH, CORTE_CANTO_BISEL),
			ESPESSURA_CAPA,
			CHANFRO_CAPA,
		),
		corBase(mataMedio),
	);
	partesCapaFrente.push(geoCapaFrente);

	// Sistema normalizado (u, v) da capa original (04-capa-original-tracefarm.png):
	// u in [0, 1] da dobra à borda direita da capa; v in [0, 1] do topo à base da capa.
	const zAssinatura = ESPESSURA_CAPA * 0.5 + FOLGA_Z_ASSINATURA;
	const uParaX = (u: number): number => u * wPainel;
	const vParaY = (v: number): number => meiaH - v * H_LIVRO;
	const dySabotagemTitulo = sabotagem === 'titulo-deslocado' ? -0.03 * H_LIVRO : 0;

	const adicionarFormas = (shapes: readonly THREE.Shape[], corHex: string, prof = PROFUNDIDADE_ASSINATURA) => {
		const geos = extrudarShapes(shapes, prof, corHex);
		for (const g of geos) {
			transformarGeometria(g, { pos: [0, 0, zAssinatura] });
			partesCapaFrente.push(g);
		}
	};

	const corTextoClaro = corBase(pedraClaro); // #d8d0c1 (L=0,86 -> claro na luz da Vitrine e PASS na Regra 11!)
	const corSelo = corBase(mataClaro); // #466f49 (relevo chapado fiel à capa)
	const corAmarelo = corAcento(); // #FFE100

	// 5) Logo superior: ícone do documento + "traceFarm"
	// Referência medida na capa original: docIcon u=[0.123..0.223], v=[0.098..0.165]; traceFarm u=[0.212..0.466], v=[0.132..0.163]
	if (detalhe === 'completa') {
		const shapesDoc = criarIconeDocumentoShapes(
			uParaX(0.123),
			vParaY(0.165),
			(0.214 - 0.123) * wPainel,
			(0.165 - 0.098) * H_LIVRO,
		);
		adicionarFormas(shapesDoc, corTextoClaro);

		const shapesMarca = criarTextoShapes(
			'traceFarm',
			GLIFOS_SANS,
			uParaX(0.222),
			vParaY(0.1565),
			0.0246 * H_LIVRO,
			(0.468 - 0.222) * wPainel,
			4,
			3,
		);
		adicionarFormas(shapesMarca, corTextoClaro);
	} else {
		// Versão simplificada para o Quarto (faixas + ícone compacto)
		adicionarFormas(
			[
				criarRetanguloShape(uParaX(0.123), vParaY(0.165), 0.088 * wPainel, 0.067 * H_LIVRO),
				criarRetanguloShape(uParaX(0.228), vParaY(0.156), 0.238 * wPainel, 0.025 * H_LIVRO),
			],
			corTextoClaro,
		);
	}

	// 6) Linha horizontal amarela (#FFE100) — u=[0.126..0.239], vCentro=0.217
	adicionarFormas(
		[
			criarRetanguloShape(
				uParaX(0.126),
				vParaY(0.221),
				(0.239 - 0.126) * wPainel,
				0.008 * H_LIVRO,
			),
		],
		corAmarelo,
	);

	// 7) Título em serifa editorial: "Passaporte" / "de origem"
	// Referência: Passaporte u=[0.123..0.743], capTop=0.278, baseline=0.3357; de origem u=[0.126..0.694], baseline=0.4271
	if (detalhe === 'completa') {
		const altCapTitulo = 0.058 * H_LIVRO;
		const shapesTit1 = criarTextoShapes(
			'Passaporte',
			GLIFOS_SERIFA,
			uParaX(0.123),
			vParaY(0.3357) + dySabotagemTitulo,
			altCapTitulo,
			(0.743 - 0.123) * wPainel,
			2,
			3,
		);
		adicionarFormas(shapesTit1, corTextoClaro);

		const shapesTit2 = criarTextoShapes(
			'de origem',
			GLIFOS_SERIFA,
			uParaX(0.126),
			vParaY(0.4271) + dySabotagemTitulo,
			altCapTitulo,
			(0.694 - 0.126) * wPainel,
			2,
			3,
		);
		adicionarFormas(shapesTit2, corTextoClaro);
	} else {
		adicionarFormas(
			[
				criarRetanguloShape(
					uParaX(0.123),
					vParaY(0.338) + dySabotagemTitulo,
					(0.743 - 0.123) * wPainel,
					0.056 * H_LIVRO,
				),
				criarRetanguloShape(
					uParaX(0.126),
					vParaY(0.43) + dySabotagemTitulo,
					(0.694 - 0.126) * wPainel,
					0.056 * H_LIVRO,
				),
			],
			corTextoClaro,
		);
	}

	// 8) Subtítulo amarelo: "RASTREABILIDADE" / "COMPROVADA"
	// Referência: linha 1 u=[0.126..0.523], v=[0.480..0.499]; linha 2 u=[0.131..0.432], v=[0.518..0.538]
	if (detalhe === 'completa') {
		const altCapSub = 0.0193 * H_LIVRO;
		const shapesSub1 = criarTextoShapes(
			'RASTREABILIDADE',
			GLIFOS_SANS,
			uParaX(0.126),
			vParaY(0.499),
			altCapSub,
			(0.523 - 0.126) * wPainel,
			9,
			2,
		);
		adicionarFormas(shapesSub1, corAmarelo);

		const shapesSub2 = criarTextoShapes(
			'COMPROVADA',
			GLIFOS_SANS,
			uParaX(0.126),
			vParaY(0.538),
			altCapSub,
			(0.427 - 0.126) * wPainel,
			9,
			2,
		);
		adicionarFormas(shapesSub2, corAmarelo);
	} else {
		adicionarFormas(
			[
				criarRetanguloShape(uParaX(0.126), vParaY(0.499), (0.523 - 0.126) * wPainel, 0.0193 * H_LIVRO),
				criarRetanguloShape(uParaX(0.126), vParaY(0.538), (0.427 - 0.126) * wPainel, 0.0193 * H_LIVRO),
			],
			corAmarelo,
		);
	}

	// 9) Hexágono vazado com TOPO PLANO (#FFE100) — u=[0.102..0.190], v=[0.858..0.909]
	const rHexExt = 0.0294 * H_LIVRO;
	const shapeHex = criarShapeHexagonoTopoPlano(
		uParaX(0.146),
		vParaY(0.883),
		rHexExt,
		rHexExt * 0.81,
	);
	adicionarFormas([shapeHex], corAmarelo);

	// 10) Selo botânico circular em relevo chapado (#466f49) — uCentro=0.739, vCentro=0.793, r=0.148*H_LIVRO
	// Mantém o anel 100% dentro da face plana interna ao chanfro direito (sem sobra no perfil) com desvio < 0,6% H_capa.
	const shapesSelo = criarSeloBotanicoShapes(
		uParaX(0.739),
		vParaY(0.793),
		0.148 * H_LIVRO,
		detalhe === 'simplificada',
	);
	adicionarFormas(shapesSelo, corSelo, PROFUNDIDADE_ASSINATURA * 0.85);

	// ------------------------------------------------------------------------
	// C) MONTAGEM FINAL (2 CHAMADAS DE DESENHO: corpo + capa frontal na dobradiça)
	// ------------------------------------------------------------------------
	const mat = criarMaterialFabricado({
		modoCor: opcoes.modoCor,
		vertexColors: true,
	});
	mat.userData.excecaoRegra1 = 'texto-vetorial';

	const meshCorpo = new THREE.Mesh(mesclarGeometrias(partesCorpo), mat);
	meshCorpo.name = 'passaporte-corpo';
	meshCorpo.castShadow = true;
	meshCorpo.receiveShadow = true;

	const meshCapaFrente = new THREE.Mesh(mesclarGeometrias(partesCapaFrente), mat);
	meshCapaFrente.name = 'passaporte-capa-frontal';
	meshCapaFrente.castShadow = true;
	meshCapaFrente.receiveShadow = true;

	const dobradicaCapa = new THREE.Group();
	dobradicaCapa.name = 'dobradica-capa';
	dobradicaCapa.position.set(xDobradica + FOLGA_VINCO, 0, zFrenteCentro + zCentroOffset);
	dobradicaCapa.rotation.set(0, -PASSAPORTE.aberturaCapaRad, 0);
	dobradicaCapa.add(meshCapaFrente);

	const grupo = new THREE.Group();
	grupo.name = 'passaporte';
	grupo.add(meshCorpo);
	grupo.add(dobradicaCapa);

	grupo.userData.espessuraFechada = T_FECHADO;
	grupo.userData.eixoDobra = dobradicaCapa;
	grupo.userData.corteCantoBisel = CORTE_CANTO_BISEL;
	grupo.userData.detalheAssinatura = detalhe;
	return grupo;
}

/**
 * Contrato da seção 4 do guia-low-poly.md (`criarPeca(semente)`).
 * Determinística por construção (zero PRNG/aleatoriedade).
 */
export function criarPeca(_semente: string | number = semente): THREE.Object3D {
	return criarPassaporte({ modoCor: 'v0', detalhe: 'completa' });
}
