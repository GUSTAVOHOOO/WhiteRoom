import * as THREE from 'three';
import { obterModoQuartoAtivo } from '../quarto/modo-quarto';
import { JANELA_ALTURA, JANELA_LARGURA, PORTA_ALTURA, PORTA_LARGURA } from '../quarto/parametros';
import { U_POR_METRO, Y_PISO_MUNDO, type IdObra } from '../quarto/vitrines/medidas';
import type { InstanciaQuarto } from '../quarto/quarto';
import { ehRotaQuarto, limparOpacidade, obterMain } from '../rotas/caminho';
import { pausarQuarto } from '../rotas/palco-ciclo';
import type { ContextoPassagem, ControlePassagem } from '../rotas/tipos';
import { garantirCssTraceFarm } from './exposicao-scroll';

const SEL_CONTROLES_NAV_VISIVEIS =
	'[data-nav-voltar][data-visivel="1"],[data-nav-barra-movel]:not([hidden]),[data-nav-etiqueta]:not([hidden])';

function obterControlesNavVisiveis(): HTMLElement[] {
	const raiz = document.querySelector<HTMLElement>('[data-quarto-nav]');
	return raiz && !raiz.hidden ? Array.from(raiz.querySelectorAll<HTMLElement>(SEL_CONTROLES_NAV_VISIVEIS)) : [];
}

function limparOpacidadeControlesNav(): void {
	for (const el of document.querySelectorAll<HTMLElement>('[data-nav-voltar],[data-nav-barra-movel],[data-nav-etiqueta]')) {
		limparOpacidade(el);
	}
}

function pausarQuartoForaDaPassagem(): void {
	const root = document.documentElement;
	const tinha = root.dataset.wrPassagem;
	delete root.dataset.wrPassagem;
	pausarQuarto();
	if (tinha !== undefined) root.dataset.wrPassagem = tinha;
}

const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sub = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const easeInOut = (x: number): number => {
	const t = clamp(x);
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const easeOut = (x: number): number => 1 - Math.pow(1 - clamp(x), 3);

function lerpHex(c1: string, c2: string, t: number): string {
	const k = clamp(t);
	const a = parseInt(c1.slice(1), 16);
	const b = parseInt(c2.slice(1), 16);
	const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, k));
	const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, k));
	const bl = Math.round(lerp(a & 255, b & 255, k));
	return `rgb(${r},${g},${bl})`;
}

type Pt2 = [number, number];
type Quad2 = [Pt2, Pt2, Pt2, Pt2];

function quadPoints(q: Quad2): string {
	return q.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function lerpQuad(a: Quad2, b: Quad2, t: number): Quad2 {
	return [
		[lerp(a[0][0], b[0][0], t), lerp(a[0][1], b[0][1], t)],
		[lerp(a[1][0], b[1][0], t), lerp(a[1][1], b[1][1], t)],
		[lerp(a[2][0], b[2][0], t), lerp(a[2][1], b[2][1], t)],
		[lerp(a[3][0], b[3][0], t), lerp(a[3][1], b[3][1], t)],
	];
}

function rectToQuad(r: { left: number; top: number; right: number; bottom: number }): Quad2 {
	return [
		[r.left, r.top],
		[r.right, r.top],
		[r.right, r.bottom],
		[r.left, r.bottom],
	];
}

function morphCubicPath(a: readonly Pt2[], b: readonly Pt2[], t: number): string {
	const p = (i: number): string =>
		`${lerp(a[i][0], b[i][0], t).toFixed(1)},${lerp(a[i][1], b[i][1], t).toFixed(1)}`;
	return `M${p(0)} C${p(1)} ${p(2)} ${p(3)} C${p(4)} ${p(5)} ${p(6)} C${p(7)} ${p(8)} ${p(9)}`;
}

// Contorno do cubo WhiteRoom (6 pts) -> contorno do documento TraceFarm (6 pts)
const MARK_WR: readonly Pt2[] = [
	[0.5, 0.06], [0.94, 0.3], [0.94, 0.74], [0.5, 0.96], [0.06, 0.74], [0.06, 0.3],
];
const MARK_TF: readonly Pt2[] = [
	[0.14, 0.08], [0.64, 0.08], [0.86, 0.3], [0.86, 0.92], [0.14, 0.92], [0.14, 0.08],
];

const WORD_WR = 'WhiteRoom';
const WORD_TF = 'traceFarm';

interface Proj3D {
	readonly w: number;
	readonly h: number;
	readonly glassEdges: readonly [Pt2, Pt2][];
	readonly quina: [Pt2, Pt2];
	readonly plaques: readonly { id: string; label: string; pos: Pt2 }[];
	readonly doorQuad: Quad2;
	readonly windowQuad: Quad2;
	readonly floorQuad: Quad2;
	readonly shadowContours: readonly (readonly Pt2[])[];
	readonly wrBrandRect: { left: number; top: number; width: number; height: number };
}

function projectPt(v: THREE.Vector3, cam: THREE.Camera, w: number, h: number): Pt2 {
	const p = v.clone().project(cam);
	return [(p.x * 0.5 + 0.5) * w, (-p.y * 0.5 + 0.5) * h];
}

function capturarProjecoesQuarto(quarto: InstanciaQuarto, w: number, h: number): Proj3D {
	const cam = quarto.camera;
	cam.updateMatrixWorld(true);
	cam.updateProjectionMatrix();

	const st = quarto.obterEstado().estado;
	const bMin = st.bordaMinInterna;
	const bMax = st.bordaMaxInterna;

	// 1. 12 arestas do vidro da TraceFarm
	const vitTF = quarto.vitrines?.instancias.tracefarm;
	const glassEdges: [Pt2, Pt2][] = [];
	if (vitTF) {
		const o = vitTF.obbMundo;
		const hw = vitTF.spec.larguraVidroM * 0.5 * U_POR_METRO;
		const hd = vitTF.spec.profundidadeVidroM * 0.5 * U_POR_METRO;
		const elev = vitTF.obterEstadoContato().elevacaoBaseM;
		const y0 = Y_PISO_MUNDO + (elev + vitTF.alturaBaseTotalM) * U_POR_METRO;
		const y1 = Y_PISO_MUNDO + (elev + vitTF.alturaBaseTotalM + vitTF.spec.alturaVidroM) * U_POR_METRO;
		const cantos: THREE.Vector3[] = [];
		for (const sx of [-1, 1]) {
			for (const sy of [y0, y1]) {
				for (const sz of [-1, 1]) {
					const lx = sx * hw;
					const lz = sz * hd;
					cantos.push(new THREE.Vector3(o.cx + lx * o.cosR + lz * o.sinR, sy, o.cz - lx * o.sinR + lz * o.cosR));
				}
			}
		}
		const c = cantos.map((v) => projectPt(v, cam, w, h));
		const pairs: [number, number][] = [
			[0, 1], [2, 3], [4, 5], [6, 7],
			[0, 2], [1, 3], [4, 6], [5, 7],
			[0, 4], [1, 5], [2, 6], [3, 7],
		];
		for (const [i, j] of pairs) {
			if (c[i] && c[j]) glassEdges.push([c[i], c[j]]);
		}
	}
	while (glassEdges.length < 12) {
		glassEdges.push([[w * 0.55, h * 0.45], [w * 0.72, h * 0.65]]);
	}

	// 2. Quina traseira do Quarto
	const quina: [Pt2, Pt2] = [
		projectPt(new THREE.Vector3(bMin, 0.5, bMin), cam, w, h),
		projectPt(new THREE.Vector3(bMin, Y_PISO_MUNDO, bMin), cam, w, h),
	];

	// 3. Placas das 4 Vitrines + Porta + Marco = 6 etapas do Caminho
	const ids: IdObra[] = ['tracefarm', 'clipes', 'pde', 'setac2'];
	const plaques: { id: string; label: string; pos: Pt2 }[] = [];
	for (const id of ids) {
		const inst = quarto.vitrines?.instancias[id];
		if (inst) {
			const yPlaq = Y_PISO_MUNDO + (inst.alturaPedestalM + inst.spec.alturaBaseBrancaM * 0.52) * U_POR_METRO;
			const pWorld = new THREE.Vector3(inst.obbMundo.cx, yPlaq, inst.obbMundo.cz);
			plaques.push({ id, label: inst.spec.nome, pos: projectPt(pWorld, cam, w, h) });
		}
	}
	const zPorta = st.zPortaCentro;
	const portaCenter = projectPt(new THREE.Vector3(bMin, Y_PISO_MUNDO + PORTA_ALTURA * 0.5, zPorta), cam, w, h);
	plaques.push({ id: 'porta', label: 'Contato', pos: portaCenter });
	const tfFloor = vitTF
		? projectPt(new THREE.Vector3(vitTF.obbMundo.cx, Y_PISO_MUNDO + 0.02, vitTF.obbMundo.cz), cam, w, h)
		: ([w * 0.62, h * 0.72] as Pt2);
	plaques.push({ id: 'dossie', label: 'Dossiê', pos: tfFloor });

	// 4. Porta de Contato (4 cantos reais na parede esquerda)
	const doorQuad: Quad2 = [
		projectPt(new THREE.Vector3(bMin, Y_PISO_MUNDO + PORTA_ALTURA, zPorta + PORTA_LARGURA * 0.5), cam, w, h),
		projectPt(new THREE.Vector3(bMin, Y_PISO_MUNDO + PORTA_ALTURA, zPorta - PORTA_LARGURA * 0.5), cam, w, h),
		projectPt(new THREE.Vector3(bMin, Y_PISO_MUNDO, zPorta - PORTA_LARGURA * 0.5), cam, w, h),
		projectPt(new THREE.Vector3(bMin, Y_PISO_MUNDO, zPorta + PORTA_LARGURA * 0.5), cam, w, h),
	];

	// 5. Janela (4 cantos reais na parede direita)
	const xJan = st.xJanelaCentro;
	const yJanBot = 0.025;
	const yJanTop = yJanBot + JANELA_ALTURA;
	const windowQuad: Quad2 = [
		projectPt(new THREE.Vector3(xJan - JANELA_LARGURA * 0.5, yJanTop, bMin), cam, w, h),
		projectPt(new THREE.Vector3(xJan + JANELA_LARGURA * 0.5, yJanTop, bMin), cam, w, h),
		projectPt(new THREE.Vector3(xJan + JANELA_LARGURA * 0.5, yJanBot, bMin), cam, w, h),
		projectPt(new THREE.Vector3(xJan - JANELA_LARGURA * 0.5, yJanBot, bMin), cam, w, h),
	];

	// 6. Piso do Quarto: horizonte projetado (quinas traseiras) até a base da tela (sem ponto atrás da câmera!)
	const pFloorBackL = projectPt(new THREE.Vector3(bMin, Y_PISO_MUNDO, bMin), cam, w, h);
	const pFloorBackR = projectPt(new THREE.Vector3(bMax, Y_PISO_MUNDO, bMin), cam, w, h);
	const yHoriz = clamp(Math.min(pFloorBackL[1], pFloorBackR[1]), h * 0.35, h * 0.65);
	const floorQuad: Quad2 = [
		[0, yHoriz + h * 0.09],
		[w, yHoriz + h * 0.09],
		[w, h],
		[0, h],
	];

	// 7. Sombra do sol no piso (4 faixas dentro do frustum visível)
	const shadowContours: Pt2[][] = [];
	for (let k = 0; k < 4; k++) {
		const yRow = lerp(h * 0.58, h * 0.92, k / 3);
		const pts: Pt2[] = [];
		for (let i = 0; i < 10; i++) {
			const u = i / 9;
			const x = lerp(w * 0.06, w * 0.94, u);
			const y = yRow - (u - 0.5) * h * 0.08 + (k % 2 === 0 ? 1 : -1) * 6;
			pts.push([x, y]);
		}
		shadowContours.push(pts);
	}

	const headerBrand = document.querySelector<HTMLElement>('body > header a[href="/"]');
	const br = headerBrand?.getBoundingClientRect();
	const wrBrandRect =
		br && br.width > 10
			? { left: br.left, top: br.top, width: br.width, height: br.height }
			: { left: Math.max(24, (w - 1024) * 0.5 + 24), top: 12, width: 148, height: 40 };

	return {
		w,
		h,
		glassEdges,
		quina,
		plaques,
		doorQuad,
		windowQuad,
		floorQuad,
		shadowContours,
		wrBrandRect,
	};
}

interface AlvosHtml {
	readonly passportRect: DOMRect;
	readonly ctaRect: DOMRect;
	readonly logoRect: DOMRect;
	readonly dividerLine: [Pt2, Pt2];
	readonly headerY: number;
	readonly containerL: number;
	readonly containerR: number;
	readonly railY: number;
	readonly railNodes: readonly Pt2[];
	readonly splitPanelQuad: Quad2;
	readonly targetContours: readonly (readonly Pt2[])[];
}

function medirAlvosHtml(mainEl: HTMLElement, w: number, h: number): AlvosHtml {
	const ppEl = mainEl.querySelector<HTMLElement>('#tf-hero-passport');
	const ctaEl = mainEl.querySelector<HTMLElement>('#tf-hero-cta');
	const logoEl = mainEl.querySelector<HTMLElement>('#tf-header-logo');
	const divEl = mainEl.querySelector<HTMLElement>('#tf-hero-divider');
	const headerEl = mainEl.querySelector<HTMLElement>('#tf-header');
	const gridEl = mainEl.querySelector<HTMLElement>('#tf-hero-grid');

	const ppRect = ppEl?.getBoundingClientRect();
	const passportRect =
		ppRect && ppRect.width > 20
			? ppRect
			: new DOMRect(w * 0.62, h * 0.25, Math.min(259, w * 0.34), Math.min(364, h * 0.5));

	const ctaR = ctaEl?.getBoundingClientRect();
	const ctaRect =
		ctaR && ctaR.width > 20
			? ctaR
			: new DOMRect(Math.max(24, w * 0.08), h * 0.66, 200, 46);

	const logoR = logoEl?.getBoundingClientRect();
	const logoRect =
		logoR && logoR.width > 20
			? logoR
			: new DOMRect(Math.max(120, w * 0.12), 14, 130, 34);

	const hRect = headerEl?.getBoundingClientRect();
	const headerY = hRect && hRect.height > 10 ? hRect.bottom : 68;

	const gRect = gridEl?.getBoundingClientRect();
	const containerL = gRect && gRect.width > 50 ? gRect.left : Math.max(16, (w - 1248) * 0.5);
	const containerR = gRect && gRect.width > 50 ? gRect.right : w - containerL;

	const dRect = divEl?.getBoundingClientRect();
	const dividerLine: [Pt2, Pt2] =
		dRect && dRect.height > 40
			? [[dRect.left, Math.max(headerY, dRect.top)], [dRect.left, Math.min(h - 16, dRect.bottom)]]
			: [[containerL, h * 0.52], [containerR, h * 0.52]];

	const railY = Math.min(h - 38, Math.max(ctaRect.bottom + 42, h * 0.88));
	const railNodes: Pt2[] = [];
	for (let i = 0; i < 6; i++) {
		const f = i / 5;
		railNodes.push([lerp(containerL + 28, containerR - 28, f), railY]);
	}

	const splitPanelQuad: Quad2 = [
		[containerL, headerY + 24],
		[containerR, headerY + 24],
		[containerR, Math.min(h - 24, railY - 18)],
		[containerL, Math.min(h - 24, railY - 18)],
	];

	const targetContours: Pt2[][] = [];
	for (let k = 0; k < 4; k++) {
		const yBase = lerp(h * 0.58, h * 0.94, k / 3);
		const amp = 24 + k * 9;
		const pts: Pt2[] = [];
		for (let i = 0; i < 10; i++) {
			const u = i / 9;
			const x = lerp(containerL - 30, containerR + 30, u);
			const y = yBase + Math.sin(u * Math.PI * 2.4 + k * 0.9) * amp;
			pts.push([x, y]);
		}
		targetContours.push(pts);
	}

	return {
		passportRect,
		ctaRect,
		logoRect,
		dividerLine,
		headerY,
		containerL,
		containerR,
		railY,
		railNodes,
		splitPanelQuad,
		targetContours,
	};
}

interface Passaporte3DCaptura {
	readonly grupoExterno: THREE.Object3D;
	readonly meshSimbolo: THREE.Object3D | null;
	readonly dobradica: THREE.Object3D | null;
	readonly parentOrig: THREE.Object3D | null;
	readonly posOrig: THREE.Vector3;
	readonly quatOrig: THREE.Quaternion;
	readonly scaleOrig: THREE.Vector3;
	readonly meshSimboloPosOrig: THREE.Vector3;
	readonly meshSimboloRotOrig: THREE.Euler;
	readonly dobradicaRotYOrig: number;
	readonly startWorldPos: THREE.Vector3;
	readonly startWorldQuat: THREE.Quaternion;
	readonly startWorldScale: THREE.Vector3;
	/** Altura e espessura LOCAIS reais da malha em metros (0,357 / 0,0462) */
	readonly alturaLocalM: number;
	readonly larguraLocalM: number;
	readonly espessuraLocalM: number;
}

function criarMorphOverlay(w: number, h: number): {
	raiz: HTMLDivElement;
	snapCanvas: HTMLCanvasElement;
	svg: SVGSVGElement;
	btnAbortar: HTMLButtonElement;
} {
	const raiz = document.createElement('div');
	raiz.className = 'tf-morph-overlay';
	raiz.setAttribute('data-tf-morph-overlay', '1');

	const snapCanvas = document.createElement('canvas');
	snapCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
	raiz.appendChild(snapCanvas);

	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(ns, 'svg');
	svg.setAttribute('class', 'tf-morph-svg');
	svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
	svg.setAttribute('preserveAspectRatio', 'none');
	svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
	raiz.appendChild(svg);

	const btnAbortar = document.createElement('button');
	btnAbortar.type = 'button';
	btnAbortar.className = 'tf-morph-abort';
	btnAbortar.textContent = '← Voltar ao Quarto';
	raiz.appendChild(btnAbortar);

	document.body.appendChild(raiz);
	return { raiz, snapCanvas, svg, btnAbortar };
}

function elSvg<K extends keyof SVGElementTagNameMap>(
	parent: SVGElement,
	tag: K,
	attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
	const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
	for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
	parent.appendChild(el);
	return el;
}

export function iniciarPassagemTraceFarm(ctx: ContextoPassagem): ControlePassagem {
	const indoParaTrace = ehRotaQuarto(ctx.origem) && ctx.obraDestino === 'tracefarm';
	const voltandoDeTrace = ctx.obraOrigem === 'tracefarm' && ehRotaQuarto(ctx.destino);
	const root = document.documentElement;

	let cancelado = false;
	let rafMorph = 0;
	let resolverTroca!: () => void;
	let resolverFim!: () => void;
	const promessaTroca = new Promise<void>((r) => (resolverTroca = r));
	const promessaFim = new Promise<void>((r) => (resolverFim = r));

	if (ctx.reduzido || ctx.transicaoSistema || (!indoParaTrace && !voltandoDeTrace)) {
		void (async () => {
			if (indoParaTrace) await garantirCssTraceFarm();
			resolverTroca();
			await ctx.aguardarTrocaDom;
			if (!cancelado) {
				if (indoParaTrace) pausarQuartoForaDaPassagem();
				const m = obterMain();
				if (m) m.style.opacity = '';
			}
			resolverFim();
		})();
		return {
			promessaTroca,
			promessaFim,
			cancelar: () => {
				cancelado = true;
				resolverTroca();
				resolverFim();
			},
		};
	}

	const estadoLimpeza: { fn: (() => void) | null } = { fn: null };

	void (async () => {
		const w = Math.max(1, window.innerWidth);
		const h = Math.max(1, window.innerHeight);

		// Garante o CSS da TraceFarm pronto ANTES de medir qualquer retângulo!
		await garantirCssTraceFarm();
		if (cancelado) {
			resolverTroca();
			return resolverFim();
		}

		// Na volta, rola ao topo e mede os retângulos reais da TraceFarm ANTES da troca do DOM
		let alvosVolta: AlvosHtml | null = null;
		if (voltandoDeTrace) {
			if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'auto' });
			const mainTrace = obterMain();
			if (mainTrace) alvosVolta = medirAlvosHtml(mainTrace, w, h);
		}

		let quarto: InstanciaQuarto | null = indoParaTrace ? (obterModoQuartoAtivo()?.quarto ?? null) : null;
		let proj3D: Proj3D | null = quarto ? capturarProjecoesQuarto(quarto, w, h) : null;

		resolverTroca();
		await ctx.aguardarTrocaDom;
		if (cancelado) return resolverFim();

		if (voltandoDeTrace) {
			quarto = obterModoQuartoAtivo()?.quarto ?? null;
			if (quarto) proj3D = capturarProjecoesQuarto(quarto, w, h);
		}

		const mainAtual = obterMain();
		if (!quarto || !proj3D || !mainAtual) {
			if (indoParaTrace) pausarQuartoForaDaPassagem();
			if (mainAtual) mainAtual.style.opacity = '';
			return resolverFim();
		}

		// Captura controles da UI do Quarto visíveis e header global para esmaecer em sincronia
		const headerGlobal = document.querySelector<HTMLElement>('body > header');
		const controlesNav = obterControlesNavVisiveis();
		if (voltandoDeTrace) {
			if (headerGlobal) headerGlobal.style.opacity = '0';
			for (const c of controlesNav) c.style.opacity = '0';
		}

		// Ativa classes ANTES de medir para desbloquear <main> do clip 1x1 e centralizar .tf-sticky!
		root.classList.add('tf-em-passagem');
		if (indoParaTrace) {
			root.classList.add('tf-exposicao-ativa');
			if (!ctx.reduzido) root.classList.add('tf-scroll-ativo');
			// Força reflow limpo para medir retângulos pixel-exatos do Hero da TraceFarm!
			void mainAtual.offsetHeight;
		}

		const alvos = indoParaTrace ? medirAlvosHtml(mainAtual, w, h) : alvosVolta ?? medirAlvosHtml(mainAtual, w, h);
		const ppDom = indoParaTrace ? mainAtual.querySelector<HTMLElement>('#tf-hero-passport') : null;

		const { raiz, snapCanvas, svg, btnAbortar } = criarMorphOverlay(w, h);
		const isMobileViewport = w <= 520;
		const dpr = isMobileViewport ? 0.5 : 0.75;
		snapCanvas.width = Math.max(1, Math.round(w * dpr));
		snapCanvas.height = Math.max(1, Math.round(h * dpr));

		const vitTF = quarto.vitrines?.instancias.tracefarm ?? null;
		const passExterno = vitTF?.grupo.getObjectByName('vitrine-tracefarm-passaporte-externo') ?? null;

		const visSalvas: Array<[THREE.Object3D, boolean]> = [];
		let capturaPP: Passaporte3DCaptura | null = null;
		const palco = quarto.palco;
		const canvasWebgl = palco.canvas;
		const prevCanvasZ = canvasWebgl.style.zIndex;
		const prevCanvasVis = canvasWebgl.style.visibility;
		const prevCanvasOp = canvasWebgl.style.opacity;
		const prevPixelRatio =
			quarto.obterQualidade().dprAlvo ||
			Math.min(Math.max(1, window.devicePixelRatio || 1), 3);

		// Em celular (dpr 3), reduz pixelRatio ANTES do snapshot (4x menos pixels no readback GPU->2D!)
		if (isMobileViewport && palco.renderer.getPixelRatio() > 1.5) {
			palco.renderer.setPixelRatio(1.5);
			palco.renderer.setSize(w, h, false);
		}
		quarto.camera.updateMatrixWorld(true);
		quarto.camera.updateProjectionMatrix();

		if (passExterno) {
			const prevVisPP = passExterno.visible;
			passExterno.visible = false;
			palco.renderer.render(quarto.scene, quarto.camera);
			const sctx = snapCanvas.getContext('2d');
			if (sctx) sctx.drawImage(canvasWebgl, 0, 0, snapCanvas.width, snapCanvas.height);
			passExterno.visible = prevVisPP;

			// CRÍTICO: pausa o laço do palco durante o morph para que sincronizarCena não reative piso/porta sobre o snapshot!
			palco.pausar();

			passExterno.updateWorldMatrix(true, true);
			const startWorldPos = new THREE.Vector3();
			const startWorldQuat = new THREE.Quaternion();
			const startWorldScale = new THREE.Vector3();
			passExterno.matrixWorld.decompose(startWorldPos, startWorldQuat, startWorldScale);

			const meshSimb = vitTF?.miniMundo.objetoSimbolo?.userData.meshSimbolo as THREE.Object3D | undefined;
			const dobradica = vitTF?.miniMundo.objetoSimbolo?.userData.dobradicaCapa as THREE.Object3D | undefined;
			const dimsM = vitTF?.miniMundo.objetoSimbolo?.userData.dimensoesPassaporteM as
				| { largura: number; altura: number; espessura: number }
				| undefined;

			capturaPP = {
				grupoExterno: passExterno,
				meshSimbolo: meshSimb ?? null,
				dobradica: dobradica ?? null,
				parentOrig: passExterno.parent,
				posOrig: passExterno.position.clone(),
				quatOrig: passExterno.quaternion.clone(),
				scaleOrig: passExterno.scale.clone(),
				meshSimboloPosOrig: meshSimb ? meshSimb.position.clone() : new THREE.Vector3(),
				meshSimboloRotOrig: meshSimb ? meshSimb.rotation.clone() : new THREE.Euler(),
				dobradicaRotYOrig: dobradica ? dobradica.rotation.y : -0.18,
				startWorldPos,
				startWorldQuat,
				startWorldScale,
				alturaLocalM: dimsM?.altura ?? 0.357,
				larguraLocalM: dimsM?.largura ?? 0.2541,
				espessuraLocalM: dimsM?.espessura ?? 0.0462,
			};

			for (const child of quarto.scene.children) {
				if (child === quarto.luz.direcional || child === quarto.luz.direcional.target) continue;
				visSalvas.push([child, child.visible]);
				child.visible = false;
			}
			quarto.scene.attach(passExterno);
			passExterno.visible = true;
		} else {
			palco.renderer.render(quarto.scene, quarto.camera);
			const sctx = snapCanvas.getContext('2d');
			if (sctx) sctx.drawImage(canvasWebgl, 0, 0, snapCanvas.width, snapCanvas.height);
			palco.pausar();
		}

		// WebGL transparente (só o Passaporte 3D!) fica acima do overlay (950) e do site real (952)
		canvasWebgl.style.visibility = 'visible';
		canvasWebgl.style.opacity = '0.995';
		canvasWebgl.style.zIndex = '956';

		// Pose 3D exata: resolve a perspectiva da FACE FRONTAL da capa para casar 0,0 px com #tf-hero-passport!
		const cam = quarto.camera;
		const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
		const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).normalize();
		const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).normalize();
		const dAlvo = w < 768 ? 0.26 : 0.50;
		const pr = alvos.passportRect;
		const ndcX = ((pr.left + pr.width * 0.5) / w) * 2 - 1;
		const ndcY = 1 - ((pr.top + pr.height * 0.5) / h) * 2;
		const effFovRad = THREE.MathUtils.degToRad(cam.getEffectiveFOV());
		const halfTan = Math.tan(effFovRad * 0.5);
		const kH = (pr.height / h) * 2 * halfTan;
		const halfEsp = (capturaPP?.espessuraLocalM ?? 0.0462) * 0.5;
		const endScaleScalar = capturaPP
			? (kH * dAlvo) / Math.max(1e-4, capturaPP.alturaLocalM + kH * halfEsp)
			: U_POR_METRO;
		const dFront = dAlvo - halfEsp * endScaleScalar;
		const visHFront = 2 * dFront * halfTan;
		const visWFront = visHFront * (w / h);
		const frontCenterPos = cam.position
			.clone()
			.addScaledVector(camForward, dFront)
			.addScaledVector(camRight, ndcX * visWFront * 0.5)
			.addScaledVector(camUp, ndcY * visHFront * 0.5);
		const endWorldPos = frontCenterPos.clone().addScaledVector(camForward, halfEsp * endScaleScalar);
		const endWorldQuat = cam.quaternion.clone();
		const endWorldScale = new THREE.Vector3(endScaleScalar, endScaleScalar, endScaleScalar);
		const midArcPos = capturaPP
			? capturaPP.startWorldPos.clone().lerp(endWorldPos, 0.5).addScaledVector(camUp, 0.05)
			: endWorldPos.clone();

		// --- PEÇAS VETORIAIS DO MORPH ---
		const paperQuadFull: Quad2 = [[0, 0], [w, 0], [w, h], [0, h]];
		const elPaper = elSvg(svg, 'polygon', {
			points: quadPoints(proj3D.floorQuad),
			fill: '#f4f4f4',
			opacity: '0',
		});

		const elWinDark = elSvg(svg, 'polygon', {
			points: quadPoints(proj3D.windowQuad),
			fill: '#243535',
			opacity: '0',
		});
		const elWinLight = elSvg(svg, 'polygon', {
			points: quadPoints(proj3D.windowQuad),
			fill: '#f4f4f4',
			stroke: '#324646',
			'stroke-width': '1',
			opacity: '0',
		});

		const elContours = proj3D.shadowContours.map((pts) =>
			elSvg(svg, 'path', {
				d: morphCubicPath(pts, pts, 0),
				fill: 'none',
				stroke: '#324646',
				'stroke-width': '1.35',
				'stroke-opacity': '0',
			}),
		);

		const targetGridEdges: [Pt2, Pt2][] = [
			[[0, alvos.headerY], [w, alvos.headerY]],
			[[alvos.containerL, alvos.headerY], [alvos.containerL, h]],
			[[alvos.containerR, alvos.headerY], [alvos.containerR, h]],
			[[alvos.containerL, alvos.railY], [alvos.containerR, alvos.railY]],
			[[alvos.containerL, alvos.ctaRect.top - 22], [alvos.dividerLine[0][0], alvos.ctaRect.top - 22]],
			[[pr.left, pr.top], [pr.right, pr.top]],
			[[pr.right, pr.top], [pr.right, pr.bottom]],
			[[pr.right, pr.bottom], [pr.left, pr.bottom]],
			[[pr.left, pr.bottom], [pr.left, pr.top]],
			[[alvos.containerL, alvos.headerY + 28], [alvos.containerR, alvos.headerY + 28]],
			[[alvos.containerL, h - 18], [alvos.containerR, h - 18]],
			[[alvos.ctaRect.left, alvos.ctaRect.bottom + 12], [alvos.ctaRect.right, alvos.ctaRect.bottom + 12]],
		];
		const elGlassLines = proj3D.glassEdges.map(([p1, p2]) =>
			elSvg(svg, 'line', {
				x1: p1[0].toFixed(1),
				y1: p1[1].toFixed(1),
				x2: p2[0].toFixed(1),
				y2: p2[1].toFixed(1),
				stroke: '#324646',
				'stroke-width': '1.1',
				'stroke-opacity': '0',
			}),
		);

		const elQuina = elSvg(svg, 'line', {
			x1: proj3D.quina[0][0].toFixed(1),
			y1: proj3D.quina[0][1].toFixed(1),
			x2: proj3D.quina[1][0].toFixed(1),
			y2: proj3D.quina[1][1].toFixed(1),
			stroke: '#171717',
			'stroke-width': '1.5',
			'stroke-opacity': '0',
		});

		const elOchreRail = elSvg(svg, 'line', {
			x1: proj3D.doorQuad[1][0].toFixed(1),
			y1: proj3D.doorQuad[1][1].toFixed(1),
			x2: proj3D.doorQuad[2][0].toFixed(1),
			y2: proj3D.doorQuad[2][1].toFixed(1),
			stroke: '#cd9016',
			'stroke-width': '3.5',
			'stroke-opacity': '0',
		});

		const elStageNodes = proj3D.plaques.map((pl, i) => {
			const g = elSvg(svg, 'g', { opacity: '0' });
			const rect = elSvg(g, 'rect', {
				x: '-22',
				y: '-12',
				width: '44',
				height: '24',
				fill: '#f4f4f4',
				stroke: '#243535',
				'stroke-width': '1.5',
			});
			const txt = elSvg(g, 'text', {
				x: '0',
				y: '4',
				'text-anchor': 'middle',
				'font-family': 'Archivo, Arial, sans-serif',
				'font-size': '11',
				'font-weight': '700',
				fill: '#243535',
			});
			txt.textContent = `0${i + 1}`;
			return { g, rect, txt, start: pl.pos, end: alvos.railNodes[i] ?? pl.pos };
		});

		const ctaQuad = rectToQuad(alvos.ctaRect);
		const elDoorCta = elSvg(svg, 'polygon', {
			points: quadPoints(proj3D.doorQuad),
			fill: '#efeee8',
			stroke: '#243535',
			'stroke-width': '1.2',
			opacity: '0',
		});
		const elDoorLabel = elSvg(svg, 'text', {
			x: (alvos.ctaRect.left + 16).toFixed(1),
			y: (alvos.ctaRect.top + alvos.ctaRect.height * 0.56).toFixed(1),
			'font-family': 'Archivo, Arial, sans-serif',
			'font-size': '14',
			'font-weight': '600',
			fill: '#243535',
			opacity: '0',
		});
		elDoorLabel.textContent = 'Percorrer as 6 etapas ↓';

		// Marca: Cubo WhiteRoom -> Documento+Check TraceFarm + letras que se refazem traço a traço!
		const elBrandGroup = elSvg(svg, 'g', { opacity: '0' });
		const elBrandMark = elSvg(elBrandGroup, 'polygon', {
			points: '0,0',
			fill: 'none',
			stroke: '#171717',
			'stroke-width': '2',
			'stroke-linejoin': 'miter',
		});
		const elBrandCheck = elSvg(elBrandGroup, 'path', {
			d: 'M0,0',
			fill: 'none',
			stroke: '#243535',
			'stroke-width': '2.4',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round',
			opacity: '0',
		});
		// 9 letras individuais com traço + preenchimento progressivo: "WhiteRoom" -> "traceFarm"
		const elLetters = Array.from({ length: 9 }, (_, i) => {
			const g = elSvg(elBrandGroup, 'g', {});
			const tWr = elSvg(g, 'text', {
				x: '0',
				y: '0',
				'font-family': 'Archivo, system-ui, sans-serif',
				'font-size': '20',
				'font-weight': '600',
				fill: 'none',
				stroke: '#171717',
				'stroke-width': '1',
			});
			tWr.textContent = WORD_WR[i];
			const tTf = elSvg(g, 'text', {
				x: '0',
				y: '0',
				'font-family': 'Archivo, system-ui, sans-serif',
				'font-size': '20',
				'font-weight': '500',
				fill: 'none',
				stroke: '#243535',
				'stroke-width': '1',
				opacity: '0',
			});
			tTf.textContent = WORD_TF[i];
			return { g, tWr, tTf };
		});

		const tmpPos = new THREE.Vector3();
		const tmpPos2 = new THREE.Vector3();
		const tmpQuat = new THREE.Quaternion();
		const tmpScale = new THREE.Vector3();
		const zeroVec = new THREE.Vector3(0, 0, 0);
		let prevWinVis = true;
		let prevContVis = true;
		let prevStagesVis = true;
		let prevLogoVis = true;

		const renderizarMorph = (rawT: number): void => {
			const t = clamp(rawT, 0, 1);

			// 0. Esmaece controles do Quarto (etiqueta, barra móvel, botão Voltar) e header global em sincronia
			const uiQuartoOp = indoParaTrace
				? 1 - easeInOut(sub(t, 0.0, 0.20))
				: 1 - easeInOut(sub(t, 0.0, 0.24));
			const uiOpStr = uiQuartoOp.toFixed(3);
			for (const c of controlesNav) c.style.opacity = uiOpStr;
			if (headerGlobal) headerGlobal.style.opacity = uiOpStr;

			// 1. Piso -> Papel #f4f4f4 (na ida, elPaper some suavemente em t=0.72..0.92 enquanto mainAtual assume!)
			const pFloor = easeInOut(sub(t, 0.14, 0.62));
			const qFloor = lerpQuad(proj3D.floorQuad, paperQuadFull, pFloor);
			elPaper.setAttribute('points', quadPoints(qFloor));
			const paperFadeOut = indoParaTrace ? 1 - easeOut(sub(t, 0.72, 0.92)) : 1;
			elPaper.setAttribute('opacity', (clamp(sub(t, 0.06, 0.24), 0, 1) * paperFadeOut).toFixed(3));
			snapCanvas.style.opacity = (1 - easeInOut(sub(t, 0.20, 0.58))).toFixed(3);

			// 2. Janela -> Painel claro/escuro
			const winFade = clamp(sub(t, 0.08, 0.22), 0, 1) * (1 - sub(t, 0.70, 0.88));
			if (winFade > 0.002) {
				prevWinVis = true;
				const pWin = easeInOut(sub(t, 0.16, 0.62));
				const qWin = lerpQuad(proj3D.windowQuad, alvos.splitPanelQuad, pWin);
				const midTopX = lerp(qWin[0][0], qWin[1][0], 0.5);
				const midBotX = lerp(qWin[3][0], qWin[2][0], 0.5);
				const qWinLeft: Quad2 = [qWin[0], [midTopX, qWin[0][1]], [midBotX, qWin[3][1]], qWin[3]];
				const qWinRight: Quad2 = [[midTopX, qWin[1][1]], qWin[1], qWin[2], [midBotX, qWin[2][1]]];
				elWinDark.setAttribute('points', quadPoints(qWinLeft));
				elWinDark.setAttribute('opacity', (winFade * 0.22).toFixed(3));
				elWinLight.setAttribute('points', quadPoints(qWinRight));
				elWinLight.setAttribute('opacity', (winFade * 0.52).toFixed(3));
			} else if (prevWinVis) {
				prevWinVis = false;
				elWinDark.setAttribute('opacity', '0');
				elWinLight.setAttribute('opacity', '0');
			}

			// 3. Sombra do sol -> Curvas topográficas
			const contOp = clamp(sub(t, 0.08, 0.24), 0, 1) * (1 - sub(t, 0.76, 0.94));
			if (contOp > 0.002) {
				prevContVis = true;
				const pCont = easeInOut(sub(t, 0.14, 0.76));
				const contStroke = lerpHex('#8f8e88', '#324646', pCont);
				const cOpStr = (contOp * 0.34).toFixed(3);
				elContours.forEach((path, i) => {
					path.setAttribute('d', morphCubicPath(proj3D.shadowContours[i], alvos.targetContours[i], pCont));
					path.setAttribute('stroke', contStroke);
					path.setAttribute('stroke-opacity', cOpStr);
				});
			} else if (prevContVis) {
				prevContVis = false;
				elContours.forEach((path) => path.setAttribute('stroke-opacity', '0'));
			}

			// 4. 12 Arestas do vidro -> Fios de 1 px da grade do site
			const pGlass = easeInOut(sub(t, 0.08, 0.78));
			const glassOp = clamp(sub(t, 0.02, 0.14), 0, 1) * (1 - sub(t, 0.82, 0.96));
			elGlassLines.forEach((ln, i) => {
				const s = proj3D.glassEdges[i];
				const e = targetGridEdges[i];
				ln.setAttribute('x1', lerp(s[0][0], e[0][0], pGlass).toFixed(1));
				ln.setAttribute('y1', lerp(s[0][1], e[0][1], pGlass).toFixed(1));
				ln.setAttribute('x2', lerp(s[1][0], e[1][0], pGlass).toFixed(1));
				ln.setAttribute('y2', lerp(s[1][1], e[1][1], pGlass).toFixed(1));
				ln.setAttribute('stroke-opacity', (glassOp * 0.55).toFixed(3));
			});

			// 5. Quina da sala -> Coluna vertebral vertical
			const pQuina = easeInOut(sub(t, 0.08, 0.76));
			const quinaOp = clamp(sub(t, 0.03, 0.15), 0, 1) * (1 - sub(t, 0.84, 0.97));
			elQuina.setAttribute('x1', lerp(proj3D.quina[0][0], alvos.dividerLine[0][0], pQuina).toFixed(1));
			elQuina.setAttribute('y1', lerp(proj3D.quina[0][1], alvos.dividerLine[0][1], pQuina).toFixed(1));
			elQuina.setAttribute('x2', lerp(proj3D.quina[1][0], alvos.dividerLine[1][0], pQuina).toFixed(1));
			elQuina.setAttribute('y2', lerp(proj3D.quina[1][1], alvos.dividerLine[1][1], pQuina).toFixed(1));
			elQuina.setAttribute('stroke', lerpHex('#171717', '#324646', pQuina));
			elQuina.setAttribute('stroke-opacity', (quinaOp * 0.72).toFixed(3));

			// 6. Agulha ocre -> Amarelo #ffe100
			const pOchre = easeInOut(sub(t, 0.10, 0.76));
			const ochreOp = clamp(sub(t, 0.04, 0.16), 0, 1) * (1 - sub(t, 0.82, 0.95));
			elOchreRail.setAttribute('x1', lerp(proj3D.doorQuad[1][0], alvos.containerL + 28, pOchre).toFixed(1));
			elOchreRail.setAttribute('y1', lerp(proj3D.doorQuad[1][1], alvos.railY, pOchre).toFixed(1));
			elOchreRail.setAttribute('x2', lerp(proj3D.doorQuad[2][0], alvos.containerR - 28, pOchre).toFixed(1));
			elOchreRail.setAttribute('y2', lerp(proj3D.doorQuad[2][1], alvos.railY, pOchre).toFixed(1));
			elOchreRail.setAttribute('stroke', lerpHex('#cd9016', '#ffe100', pOchre));
			elOchreRail.setAttribute('stroke-opacity', ochreOp.toFixed(3));

			// 7. 4 Placas + Porta + Marco -> 6 Etapas do Caminho
			const stagesOp = clamp(sub(t, 0.08, 0.22), 0, 1) * (1 - sub(t, 0.82, 0.95));
			if (stagesOp > 0.002) {
				prevStagesVis = true;
				const pStages = easeInOut(sub(t, 0.14, 0.78));
				const nodeW = lerp(52, 34, pStages);
				const nodeH = lerp(18, 34, pStages);
				const stOpStr = stagesOp.toFixed(3);
				const fillR = lerpHex('#f7f6f1', '#243535', sub(pStages, 0.5, 1));
				const fillT = lerpHex('#171717', '#ffe100', sub(pStages, 0.5, 1));
				elStageNodes.forEach((n) => {
					const nx = lerp(n.start[0], n.end[0], pStages);
					const ny = lerp(n.start[1], n.end[1], pStages);
					n.g.setAttribute('transform', `translate(${nx.toFixed(1)},${ny.toFixed(1)})`);
					n.g.setAttribute('opacity', stOpStr);
					n.rect.setAttribute('x', (-nodeW * 0.5).toFixed(1));
					n.rect.setAttribute('y', (-nodeH * 0.5).toFixed(1));
					n.rect.setAttribute('width', nodeW.toFixed(1));
					n.rect.setAttribute('height', nodeH.toFixed(1));
					n.rect.setAttribute('fill', fillR);
					n.txt.setAttribute('fill', fillT);
				});
			} else if (prevStagesVis) {
				prevStagesVis = false;
				elStageNodes.forEach((n) => n.g.setAttribute('opacity', '0'));
			}

			// 8. Porta de Contato -> Botão amarelo (#tf-hero-cta) — encerra antes de mainAtual assumir (0 dupla exposição!)
			const pDoor = easeInOut(sub(t, 0.12, 0.74));
			const doorOp = clamp(sub(t, 0.04, 0.18), 0, 1) * (1 - sub(t, 0.68, 0.80));
			elDoorCta.setAttribute('points', quadPoints(lerpQuad(proj3D.doorQuad, ctaQuad, pDoor)));
			elDoorCta.setAttribute(
				'fill',
				pDoor < 0.45
					? lerpHex('#efeee8', '#cd9016', pDoor / 0.45)
					: lerpHex('#cd9016', '#ffe100', (pDoor - 0.45) / 0.55),
			);
			elDoorCta.setAttribute('opacity', doorOp.toFixed(3));
			elDoorLabel.setAttribute('opacity', (sub(pDoor, 0.60, 0.90) * (1 - sub(t, 0.68, 0.80))).toFixed(3));

			// 9. Letras "WhiteRoom" + cubo -> Logotipo "traceFarm" — encerra antes do header DOM revelar
			const logoOp = clamp(sub(t, 0.04, 0.16), 0, 1) * (1 - sub(t, 0.66, 0.78));
			if (logoOp > 0.002) {
				prevLogoVis = true;
				const pLogo = easeInOut(sub(t, 0.12, 0.78));
				elBrandGroup.setAttribute('opacity', logoOp.toFixed(3));
				const bx = lerp(proj3D.wrBrandRect.left, alvos.logoRect.left, pLogo);
				const by = lerp(proj3D.wrBrandRect.top, alvos.logoRect.top, pLogo);
				const bh = lerp(proj3D.wrBrandRect.height, alvos.logoRect.height, pLogo);
				const markS = bh * 0.78;
				const markPts = MARK_WR.map((pt, i) => [
					bx + lerp(pt[0], MARK_TF[i][0], pLogo) * markS,
					by + (bh - markS) * 0.5 + lerp(pt[1], MARK_TF[i][1], pLogo) * markS,
				]);
				elBrandMark.setAttribute('points', markPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
				elBrandMark.setAttribute('stroke', lerpHex('#171717', '#243535', pLogo));
				elBrandCheck.setAttribute(
					'd',
					`M${(bx + markS * 0.44).toFixed(1)},${(by + bh * 0.62).toFixed(1)} L${(bx + markS * 0.60).toFixed(1)},${(by + bh * 0.78).toFixed(1)} L${(bx + markS * 0.96).toFixed(1)},${(by + bh * 0.42).toFixed(1)}`,
				);
				elBrandCheck.setAttribute('opacity', sub(pLogo, 0.52, 0.92).toFixed(3));

				const wordStartX = bx + markS + 10;
				const wordBaseY = by + bh * 0.68;
				const stepX = Math.max(9.5, (lerp(proj3D.wrBrandRect.width, alvos.logoRect.width, pLogo) - markS - 12) / 9);
				elLetters.forEach(({ g, tWr, tTf }, idx) => {
					const lx = wordStartX + idx * stepX;
					const localP = clamp((pLogo - idx * 0.045) / 0.55, 0, 1);
					const rotY = localP < 0.5 ? lerp(0, 82, localP * 2) : lerp(-82, 0, (localP - 0.5) * 2);
					const scaleX = Math.max(0.12, Math.cos((rotY * Math.PI) / 180));
					g.setAttribute('transform', `translate(${lx.toFixed(1)},${wordBaseY.toFixed(1)}) scale(${scaleX.toFixed(3)},1)`);
					const showTf = localP >= 0.5;
					tWr.setAttribute('opacity', showTf ? '0' : '1');
					tWr.setAttribute('fill', localP < 0.2 ? '#171717' : 'none');
					tTf.setAttribute('opacity', showTf ? '1' : '0');
					tTf.setAttribute('fill', localP > 0.8 ? '#243535' : 'none');
				});
			} else if (prevLogoVis) {
				prevLogoVis = false;
				elBrandGroup.setAttribute('opacity', '0');
			}

			// 10. Passaporte 3D voando de cima do vidro até pousar 0 px em #tf-hero-passport!
			if (capturaPP) {
				const pPP = easeInOut(sub(t, 0.04, 0.86));
				tmpPos.copy(capturaPP.startWorldPos).lerp(midArcPos, pPP);
				tmpPos2.copy(midArcPos).lerp(endWorldPos, pPP);
				capturaPP.grupoExterno.position.copy(tmpPos).lerp(tmpPos2, pPP);
				tmpQuat.copy(capturaPP.startWorldQuat).slerp(endWorldQuat, pPP);
				capturaPP.grupoExterno.quaternion.copy(tmpQuat);
				tmpScale.copy(capturaPP.startWorldScale).lerp(endWorldScale, pPP);
				capturaPP.grupoExterno.scale.copy(tmpScale);

				if (capturaPP.meshSimbolo) {
					capturaPP.meshSimbolo.position.lerpVectors(capturaPP.meshSimboloPosOrig, zeroVec, pPP);
					capturaPP.meshSimbolo.rotation.set(
						lerp(capturaPP.meshSimboloRotOrig.x, 0, pPP),
						lerp(capturaPP.meshSimboloRotOrig.y, 0, pPP),
						lerp(capturaPP.meshSimboloRotOrig.z, 0, pPP),
						'YXZ',
					);
				}
				if (capturaPP.dobradica) {
					capturaPP.dobradica.rotation.y = lerp(capturaPP.dobradicaRotYOrig, 0, pPP);
				}

				if (indoParaTrace) {
					// Passaporte segue 3D dentro da página: sem crossfade para HTML, sem borrão em t=0,92!
					if (ppDom) ppDom.style.opacity = '0';
					canvasWebgl.style.opacity = '0.995';
				} else {
					canvasWebgl.style.opacity = '0.995';
				}
				palco.renderer.render(quarto.scene, quarto.camera);
			}

			// 11. Site real da TraceFarm revelado com nitidez (z-index 948 abaixo dos fios 950 e Passaporte 956)
			if (indoParaTrace) {
				const pSite = easeOut(sub(t, 0.70, 0.92));
				mainAtual.style.opacity = Math.min(0.995, pSite).toFixed(3);
				mainAtual.style.zIndex = '948';
				const abortOp = 1 - sub(t, 0.74, 0.86);
				btnAbortar.style.opacity = abortOp.toFixed(3);
				btnAbortar.style.pointerEvents = abortOp < 0.05 ? 'none' : 'auto';
			}
		};

		if (!indoParaTrace) {
			btnAbortar.hidden = true;
		}

		const restaurarCena3D = (opacidadeFinal: string): void => {
			if (capturaPP) {
				if (capturaPP.parentOrig) {
					capturaPP.parentOrig.add(capturaPP.grupoExterno);
				}
				capturaPP.grupoExterno.position.copy(capturaPP.posOrig);
				capturaPP.grupoExterno.quaternion.copy(capturaPP.quatOrig);
				capturaPP.grupoExterno.scale.copy(capturaPP.scaleOrig);
				if (capturaPP.meshSimbolo) {
					capturaPP.meshSimbolo.position.copy(capturaPP.meshSimboloPosOrig);
					capturaPP.meshSimbolo.rotation.copy(capturaPP.meshSimboloRotOrig);
				}
				if (capturaPP.dobradica) {
					capturaPP.dobradica.rotation.y = capturaPP.dobradicaRotYOrig;
				}
			}
			for (const [obj, vis] of visSalvas) {
				obj.visible = vis;
			}
			canvasWebgl.style.zIndex = prevCanvasZ;
			canvasWebgl.style.visibility = prevCanvasVis || 'visible';
			canvasWebgl.style.opacity = opacidadeFinal;
			// Só restaura pixelRatio ao voltar para o Quarto (na ida o passaporte 3D herda o mesmo buffer sem realocar!)
			if (opacidadeFinal !== '0') {
				const qQual = quarto.obterQualidade();
				const dprFinal = qQual.dprCheio || qQual.dprAlvo || prevPixelRatio;
				const wCur = Math.max(1, window.innerWidth);
				const hCur = Math.max(1, window.innerHeight);
				const fw = Math.floor(wCur * dprFinal);
				const fh = Math.floor(hCur * dprFinal);
				if (
					Math.abs(palco.renderer.getPixelRatio() - dprFinal) > 1e-4 ||
					canvasWebgl.width !== fw ||
					canvasWebgl.height !== fh
				) {
					palco.renderer.setPixelRatio(dprFinal);
					palco.renderer.setSize(wCur, hCur, false);
					palco.renderer.setViewport(0, 0, (fw + 1e-3) / dprFinal, (fh + 1e-3) / dprFinal);
					palco.renderer.setScissor(0, 0, (fw + 1e-3) / dprFinal, (fh + 1e-3) / dprFinal);
				}
			}
		};

		const limparTudo = (concluiuEmTrace: boolean, cancelada: boolean): void => {
			if (rafMorph) {
				cancelAnimationFrame(rafMorph);
				rafMorph = 0;
			}
			delete (window as Window & { __tfMorphDebug?: unknown }).__tfMorphDebug;
			raiz.remove();
			root.classList.remove('tf-em-passagem');
			if (!concluiuEmTrace) {
				root.classList.remove('tf-exposicao-ativa', 'tf-scroll-ativo');
			}
			if (ppDom) ppDom.style.opacity = '';
			mainAtual.style.opacity = '';
			mainAtual.style.zIndex = '';
			limparOpacidade(headerGlobal);
			limparOpacidadeControlesNav();
			const noQuartoFinal = cancelada ? ehRotaQuarto(location.pathname) : !concluiuEmTrace;
			restaurarCena3D(concluiuEmTrace ? '0' : noQuartoFinal ? '1' : prevCanvasOp);
			if (concluiuEmTrace) {
				pausarQuartoForaDaPassagem();
				window.dispatchEvent(new Event('wr:tf-passagem-fim'));
			} else if (noQuartoFinal) {
				if (quarto.palco.estaPausado()) quarto.palco.retomar();
				else quarto.palco.renderer.render(quarto.scene, quarto.camera);
			}
		};

		estadoLimpeza.fn = () => limparTudo(false, true);

		btnAbortar.addEventListener('click', () => {
			if (cancelado) return;
			if (window.history.length > 1) window.history.back();
			else window.__wrRotas?.navegarPara('/');
		});

		const stateObj = { t: indoParaTrace ? 0 : 1 };
		renderizarMorph(stateObj.t);

		let resolverManual: (() => void) | null = null;
		const wDbg = window as Window & {
			__tfMorphTravar?: boolean;
			__tfMorphDebug?: {
				setProgress: (t: number) => void;
				finish: () => void;
				direcao: 'ida' | 'volta';
				getProgress: () => number;
				medirDeltaPassaportePx: () => number;
			};
		};
		wDbg.__tfMorphDebug = {
			setProgress(t: number) {
				if (rafMorph) {
					cancelAnimationFrame(rafMorph);
					rafMorph = 0;
				}
				stateObj.t = clamp(t, 0, 1);
				renderizarMorph(stateObj.t);
			},
			finish() {
				if (rafMorph) {
					cancelAnimationFrame(rafMorph);
					rafMorph = 0;
				}
				resolverManual?.();
			},
			direcao: indoParaTrace ? 'ida' : 'volta',
			getProgress: () => stateObj.t,
			medirDeltaPassaportePx() {
				if (!capturaPP || !ppDom) return -1;
				const domR = ppDom.getBoundingClientRect();
				capturaPP.grupoExterno.updateWorldMatrix(true, true);
				const refObj = capturaPP.meshSimbolo ?? capturaPP.grupoExterno;
				refObj.updateWorldMatrix(true, true);
				const hw = capturaPP.larguraLocalM * 0.5;
				const hh = capturaPP.alturaLocalM * 0.5;
				const hz = capturaPP.espessuraLocalM * 0.5;
				const corners = [
					new THREE.Vector3(-hw, -hh, hz),
					new THREE.Vector3(hw, -hh, hz),
					new THREE.Vector3(hw, hh, hz),
					new THREE.Vector3(-hw, hh, hz),
				].map((p) => refObj.localToWorld(p));
				let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
				for (const c of corners) {
					const [sx, sy] = projectPt(c, cam, w, h);
					minX = Math.min(minX, sx); maxX = Math.max(maxX, sx);
					minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
				}
				const dCenter = Math.hypot((minX + maxX) * 0.5 - (domR.left + domR.width * 0.5), (minY + maxY) * 0.5 - (domR.top + domR.height * 0.5));
				const dH = Math.abs((maxY - minY) - domR.height);
				return Number(Math.max(dCenter, dH).toFixed(1));
			},
		};
		if (window.__tfProduto) {
			window.__tfProduto.setMorphProgress = wDbg.__tfMorphDebug.setProgress;
		}

		await new Promise<void>((resolve) => {
			resolverManual = resolve;
			if (wDbg.__tfMorphTravar) return;
			const durMs = indoParaTrace ? 2350 : 1550;
			const de = indoParaTrace ? 0 : 1;
			const para = indoParaTrace ? 1 : 0;
			let ultMs = 0;
			let decorrido = 0;
			const passo = (agora: number): void => {
				rafMorph = 0;
				if (cancelado) {
					resolve();
					return;
				}
				if (ultMs > 0) {
					// Suaviza picos isolados de setup/fonte (como lagSmoothing) para não pular o morph
					decorrido += Math.min(50, Math.max(0, agora - ultMs));
				}
				ultMs = agora;
				const f = clamp(decorrido / durMs, 0, 1);
				stateObj.t = de + (para - de) * f;
				renderizarMorph(stateObj.t);
				if (f >= 1) resolve();
				else rafMorph = requestAnimationFrame(passo);
			};
			rafMorph = requestAnimationFrame(passo);
		});

		if (!cancelado) {
			limparTudo(indoParaTrace, false);
			estadoLimpeza.fn = null;
		}
		resolverFim();
	})();

	return {
		promessaTroca,
		promessaFim,
		gerenciaPalco: true,
		cancelar: () => {
			if (cancelado) return;
			cancelado = true;
			estadoLimpeza.fn?.();
			estadoLimpeza.fn = null;
			resolverTroca();
			resolverFim();
		},
	};
}
