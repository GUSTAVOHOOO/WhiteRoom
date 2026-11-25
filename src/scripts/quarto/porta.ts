import * as THREE from 'three';
import { smootherstep } from './camera';
import type { EstadoLuz } from './luz';
import { PORTA_ALTURA, PORTA_LARGURA } from './parametros';

/**
 * Gancho de integração para a Q4: se registrado e retornar `true`, a Q4 assume
 * o acionamento da porta "Contato"; caso contrário, navega direto para `/contato/`.
 */
export type GanchoPortaContato = () => boolean | void;

export interface PortaInterativa {
	readonly grupo: THREE.Group;
	readonly hitbox: THREE.Mesh;
	readonly texturaPlaqueta: THREE.CanvasTexture;
	definirHover: (ativo: boolean) => boolean;
	definirFoco: (ativo: boolean) => boolean;
	estaAtiva: () => boolean;
	estaVisivel: () => boolean;
	obterProgresso: () => number;
	sincronizarEntrada: (opts: {
		t: number;
		expansaoQuarto: number;
		bordaMinInterna: number;
		zPortaCentro: number;
		estadoLuz: EstadoLuz;
	}) => void;
	atualizarAnimacao: (dtS: number, imediato?: boolean) => boolean;
	aquecer: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => void;
	destruir: () => void;
}

const PORTA_ENTRADA_INICIO_S = 0.78;
const PORTA_ENTRADA_FIM_S = 1.24;

let ganchoPortaGlobal: GanchoPortaContato | null = null;

export function registrarGanchoPortaContato(gancho: GanchoPortaContato | null): () => void {
	ganchoPortaGlobal = gancho;
	return () => {
		if (ganchoPortaGlobal === gancho) ganchoPortaGlobal = null;
	};
}

export function acionarDestinoPortaContato(): void {
	if (ganchoPortaGlobal?.() === true) return;
	const rotas = (window as Window & { __wrRotas?: { navegarPara?: (url: string) => void } })
		.__wrRotas;
	if (rotas?.navegarPara) rotas.navegarPara('/contato/');
	else window.location.assign('/contato/');
}

function criarTexturaPlaquetaContato(): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 128;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#F7F6F1';
		ctx.fillRect(0, 0, 512, 128);
		ctx.strokeStyle = 'rgba(23, 23, 23, 0.34)';
		ctx.lineWidth = 5;
		ctx.strokeRect(6, 6, 500, 116);
		ctx.fillStyle = '#171717';
		ctx.font = '700 56px "Segoe UI", system-ui, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText('Contato', 256, 67);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.magFilter = THREE.LinearFilter;
	tex.anisotropy = 4;
	return tex;
}

function criarTexturaFrestaLuz(): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 4;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		// Gradiente suave de luz quente arquitetônica: núcleo claro na fresta (+Z, x=0) esvaindo para o interior
		const grad = ctx.createLinearGradient(0, 0, 64, 0);
		grad.addColorStop(0.0, '#ffe6a3');
		grad.addColorStop(0.28, '#ffefb8');
		grad.addColorStop(0.65, '#f6dfb0');
		grad.addColorStop(1.0, '#e8dbc2');
		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, 64, 4);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

/**
 * Cria a porta interativa "Contato" encaixada no vão da parede fundo-esquerda:
 * - Invisível em t = 0 (preserva 0,0000% da chegada da splash e início da descida).
 * - Fresta de luz quente que acende e folha que entreabre suavemente no hover ou foco.
 * - Plaqueta "Contato" na altura do olhar; zero shaders extras (reaproveita MeshBasicMaterial).
 */
export function criarPortaContato(_estadoLuz: EstadoLuz): PortaInterativa {
	const grupo = new THREE.Group();
	grupo.name = 'quarto-porta-contato';
	grupo.visible = false;

	const geoms: THREE.BufferGeometry[] = [];
	const mats: THREE.Material[] = [];
	const texs: THREE.Texture[] = [];

	// 1. Luz quente no fundo do vão (suave e arquitetônica, sem barra chapada)
	const texFresta = criarTexturaFrestaLuz();
	texs.push(texFresta);
	const matFresta = new THREE.MeshBasicMaterial({
		map: texFresta,
		transparent: true,
		opacity: 0.0,
		depthWrite: false,
	});
	mats.push(matFresta);
	const geomFresta = new THREE.PlaneGeometry(PORTA_LARGURA * 0.99, PORTA_ALTURA * 0.994);
	geomFresta.rotateY(Math.PI / 2);
	geoms.push(geomFresta);
	const meshFresta = new THREE.Mesh(geomFresta, matFresta);
	meshFresta.position.set(-0.046, -0.5 + PORTA_ALTURA * 0.5, 0);
	meshFresta.renderOrder = 2;
	grupo.add(meshFresta);

	// 2. Filete luminoso fino na borda de abertura (+Z)
	const matFilete = new THREE.MeshBasicMaterial({
		color: 0xffdf8c,
		transparent: true,
		opacity: 0.0,
		depthWrite: false,
	});
	mats.push(matFilete);
	const geomFilete = new THREE.PlaneGeometry(0.018, PORTA_ALTURA * 0.99);
	geomFilete.rotateY(Math.PI / 2);
	geoms.push(geomFilete);
	const meshFilete = new THREE.Mesh(geomFilete, matFilete);
	meshFilete.position.set(-0.011, -0.5 + PORTA_ALTURA * 0.5, PORTA_LARGURA * 0.472);
	meshFilete.renderOrder = 3;
	grupo.add(meshFilete);

	// 3. Folha da porta articulada na dobradiça (-Z)
	const pivoFolha = new THREE.Group();
	pivoFolha.position.set(-0.018, -0.5, -PORTA_LARGURA * 0.49);

	const corFolhaRepouso = new THREE.Color(0xe6e7e8);
	const corFolhaHover = new THREE.Color(0xefeae0);
	const matFolha = new THREE.MeshBasicMaterial({
		color: corFolhaRepouso.clone(),
		transparent: true,
		opacity: 0.0,
	});
	mats.push(matFolha);
	const geomFolha = new THREE.BoxGeometry(0.018, PORTA_ALTURA * 0.988, PORTA_LARGURA * 0.968);
	geomFolha.translate(0, PORTA_ALTURA * 0.494, PORTA_LARGURA * 0.484);
	geoms.push(geomFolha);
	pivoFolha.add(new THREE.Mesh(geomFolha, matFolha));

	// 4. Maçaneta vertical limpa
	const matMacaneta = new THREE.MeshBasicMaterial({ color: 0x2a2a27, transparent: true, opacity: 0.0 });
	mats.push(matMacaneta);
	const geomMacaneta = new THREE.BoxGeometry(0.012, 0.058, 0.008);
	geoms.push(geomMacaneta);
	const meshMacaneta = new THREE.Mesh(geomMacaneta, matMacaneta);
	meshMacaneta.position.set(0.014, 0.21, PORTA_LARGURA * 0.85);
	pivoFolha.add(meshMacaneta);

	// 5. Plaqueta "Contato" na altura do olhar
	const texturaPlaqueta = criarTexturaPlaquetaContato();
	texs.push(texturaPlaqueta);
	const matPlaqueta = new THREE.MeshBasicMaterial({
		map: texturaPlaqueta,
		transparent: true,
		opacity: 0.0,
	});
	mats.push(matPlaqueta);
	const geomPlaqueta = new THREE.PlaneGeometry(0.132, 0.033);
	geomPlaqueta.rotateY(Math.PI / 2);
	geoms.push(geomPlaqueta);
	const meshPlaqueta = new THREE.Mesh(geomPlaqueta, matPlaqueta);
	meshPlaqueta.position.set(0.011, 0.465, PORTA_LARGURA * 0.484);
	pivoFolha.add(meshPlaqueta);

	grupo.add(pivoFolha);

	// 6. Hitbox estrita ao vão da porta (nunca alcança janela nem recortes W/R)
	const geomHit = new THREE.BoxGeometry(0.06, PORTA_ALTURA, PORTA_LARGURA);
	geomHit.translate(-0.01, -0.5 + PORTA_ALTURA * 0.5, 0);
	geoms.push(geomHit);
	const matHit = new THREE.MeshBasicMaterial({ visible: false });
	mats.push(matHit);
	const hitbox = new THREE.Mesh(geomHit, matHit);
	hitbox.name = 'quarto-hitbox-porta';
	hitbox.userData.tipoAlvo = 'porta';
	grupo.add(hitbox);

	let hoverAtivo = false;
	let focoAtivo = false;
	let progresso = 0;
	let opEntrada = 0;

	const aplicarVisual = (): void => {
		matFresta.opacity = (0.05 + 0.88 * progresso) * opEntrada;
		matFilete.opacity = (0.1 + 0.82 * progresso) * opEntrada;
		matFolha.opacity = opEntrada;
		matFolha.color.copy(corFolhaRepouso).lerp(corFolhaHover, progresso);
		matMacaneta.opacity = opEntrada;
		matPlaqueta.opacity = 0.96 * opEntrada;
		pivoFolha.rotation.y = -0.145 * progresso;
	};

	return {
		grupo,
		hitbox,
		texturaPlaqueta,
		definirHover(ativo: boolean): boolean {
			if (hoverAtivo === ativo) return false;
			hoverAtivo = ativo;
			return true;
		},
		definirFoco(ativo: boolean): boolean {
			if (focoAtivo === ativo) return false;
			focoAtivo = ativo;
			return true;
		},
		estaAtiva: () => hoverAtivo || focoAtivo,
		estaVisivel: () => grupo.visible && opEntrada > 0.5,
		obterProgresso: () => progresso,
		sincronizarEntrada({ t, expansaoQuarto, bordaMinInterna, zPortaCentro }) {
			grupo.position.set(bordaMinInterna, 0, zPortaCentro);
			if (expansaoQuarto < 0.01 || t < PORTA_ENTRADA_INICIO_S) {
				opEntrada = 0;
				grupo.visible = false;
				aplicarVisual();
				return;
			}
			opEntrada = smootherstep(
				(t - PORTA_ENTRADA_INICIO_S) / (PORTA_ENTRADA_FIM_S - PORTA_ENTRADA_INICIO_S),
			);
			grupo.visible = opEntrada > 0.004;
			aplicarVisual();
		},
		atualizarAnimacao(dtS: number, imediato = false): boolean {
			const alvo = hoverAtivo || focoAtivo ? 1 : 0;
			if (imediato) {
				const mudou = Math.abs(progresso - alvo) > 1e-4;
				progresso = alvo;
				aplicarVisual();
				return mudou;
			}
			const k = 1 - Math.exp(-Math.max(0.001, dtS) * 14);
			progresso += (alvo - progresso) * k;
			if (Math.abs(alvo - progresso) < 0.002) {
				progresso = alvo;
				aplicarVisual();
				return false;
			}
			aplicarVisual();
			return true;
		},
		aquecer(renderer, scene, camera) {
			const visAntes = grupo.visible;
			const opAntes = opEntrada;
			for (const t of texs) renderer.initTexture(t);
			opEntrada = 1;
			grupo.visible = true;
			aplicarVisual();
			renderer.compile(scene, camera);
			opEntrada = opAntes;
			grupo.visible = visAntes;
			aplicarVisual();
		},
		destruir() {
			for (const g of geoms) g.dispose();
			for (const m of mats) m.dispose();
			for (const t of texs) t.dispose();
		},
	};
}

export interface ControladorInteracaoPorta {
	destruir: () => void;
}

/**
 * Anexa interação de ponteiro e teclado na porta "Contato" enquanto o Quarto está ativo.
 * Na integração com a Q4 (`navegacao/gestos.ts`), pode ser substituído consumindo `quarto.obterPorta()`.
 */
export function anexarInteracaoPorta(opts: {
	obterQuarto: () => import('./quarto').InstanciaQuarto | null;
	reduzido: () => boolean;
}): ControladorInteracaoPorta {
	const raycaster = new THREE.Raycaster();
	const ndc = new THREE.Vector2();
	const boxTmp = new THREE.Box3();
	const hitBoxTmp = new THREE.Vector3();

	let rafAnim = 0;
	let ultimoTickMs = 0;
	let cursorAtivo = false;
	let downNaPorta = false;
	let downX = 0;
	let downY = 0;
	let destruido = false;

	const aplicarCursor = (ativo: boolean): void => {
		if (cursorAtivo === ativo) return;
		cursorAtivo = ativo;
		if (ativo) {
			document.body.style.cursor = 'pointer';
		} else if (document.body.style.cursor === 'pointer') {
			document.body.style.removeProperty('cursor');
			if (document.body.getAttribute('style') === '') document.body.removeAttribute('style');
		}
	};

	const quartoInterativo = (): boolean => {
		const r = document.documentElement.classList;
		return r.contains('quarto-ativo') && !r.contains('splash-ativa') && !r.contains('quarto-entrada-header');
	};

	const ehUi = (target: EventTarget | null): boolean =>
		target instanceof Element &&
		Boolean(target.closest('header, [data-menu-obras-painel], [data-splash-overlay], a, button, summary'));

	const agendar = (): void => {
		if (destruido) return;
		const q = opts.obterQuarto();
		const porta = q?.obterPorta();
		if (!q || !porta) return;
		if (opts.reduzido()) {
			if (rafAnim) {
				window.cancelAnimationFrame(rafAnim);
				rafAnim = 0;
			}
			if (porta.atualizarAnimacao(0, true) && quartoInterativo()) q.palco.desenharAgora();
			return;
		}
		if (rafAnim) return;
		ultimoTickMs = performance.now();
		const passo = (agora: number): void => {
			rafAnim = 0;
			if (destruido) return;
			const qA = opts.obterQuarto();
			const pA = qA?.obterPorta();
			if (!qA || !pA || !quartoInterativo()) return;
			const dtS = Math.min(0.05, Math.max(0.001, (agora - ultimoTickMs) / 1000));
			ultimoTickMs = agora;
			const cont = pA.atualizarAnimacao(dtS, false);
			qA.palco.desenharAgora();
			if (cont) rafAnim = window.requestAnimationFrame(passo);
		};
		rafAnim = window.requestAnimationFrame(passo);
	};

	const acertaPorta = (cx: number, cy: number): boolean => {
		if (!quartoInterativo()) return false;
		const q = opts.obterQuarto();
		const porta = q?.obterPorta();
		if (!q || !porta || !porta.estaVisivel()) return false;
		const rect = q.palco.canvas.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return false;
		ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1));
		q.camera.updateMatrixWorld(true);
		raycaster.setFromCamera(ndc, q.camera);
		const hits = raycaster.intersectObject(porta.hitbox, false);
		if (hits.length === 0) return false;
		const dPorta = hits[0].distance;
		if (q.vitrines) {
			for (const inst of q.vitrines.obterAtivas()) {
				if (!inst.grupo.visible) continue;
				boxTmp.setFromObject(inst.grupoCorpo);
				if (raycaster.ray.intersectBox(boxTmp, hitBoxTmp) && hitBoxTmp.distanceTo(q.camera.position) < dPorta - 0.01) {
					return false;
				}
			}
		}
		return true;
	};

	const limparHover = (): void => {
		aplicarCursor(false);
		const p = opts.obterQuarto()?.obterPorta();
		if (p && p.definirHover(false)) agendar();
	};

	const onMove = (ev: PointerEvent): void => {
		if (!quartoInterativo() || ehUi(ev.target)) return limparHover();
		const ok = acertaPorta(ev.clientX, ev.clientY);
		aplicarCursor(ok);
		const p = opts.obterQuarto()?.obterPorta();
		if (p && p.definirHover(ok)) agendar();
	};
	const onDown = (ev: PointerEvent): void => {
		downNaPorta = false;
		if ((ev.pointerType === 'mouse' && ev.button !== 0) || !quartoInterativo() || ehUi(ev.target)) return;
		if (acertaPorta(ev.clientX, ev.clientY)) {
			downNaPorta = true;
			downX = ev.clientX;
			downY = ev.clientY;
		}
	};
	const onUp = (ev: PointerEvent): void => {
		if (!downNaPorta) return;
		downNaPorta = false;
		if (!quartoInterativo() || ehUi(ev.target)) return;
		if (Math.hypot(ev.clientX - downX, ev.clientY - downY) <= 6 && acertaPorta(ev.clientX, ev.clientY)) {
			limparHover();
			acionarDestinoPortaContato();
		}
	};
	const onLeave = (): void => {
		downNaPorta = false;
		limparHover();
	};
	const onFocus = (ativo: boolean) => (ev: FocusEvent): void => {
		if (!(ev.target instanceof Element) || !ev.target.matches('[data-porta-contato-link]')) return;
		if (ativo && !quartoInterativo()) return;
		const p = opts.obterQuarto()?.obterPorta();
		if (p && p.definirFoco(ativo)) agendar();
	};
	const onFocusIn = onFocus(true);
	const onFocusOut = onFocus(false);
	const onNavFim = (): void => {
		downNaPorta = false;
		aplicarCursor(false);
		const p = opts.obterQuarto()?.obterPorta();
		if (p) {
			p.definirHover(false);
			p.definirFoco(false);
			p.atualizarAnimacao(0, true);
		}
	};

	window.addEventListener('pointermove', onMove, { passive: true });
	window.addEventListener('pointerdown', onDown, { passive: true });
	window.addEventListener('pointerup', onUp, { passive: true });
	window.addEventListener('pointercancel', onLeave, { passive: true });
	document.addEventListener('mouseleave', onLeave);
	document.addEventListener('focusin', onFocusIn);
	document.addEventListener('focusout', onFocusOut);
	window.addEventListener('wr:navegacao-fim', onNavFim);
	window.addEventListener('pagehide', onLeave);

	return {
		destruir() {
			if (destruido) return;
			destruido = true;
			if (rafAnim) window.cancelAnimationFrame(rafAnim);
			aplicarCursor(false);
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerdown', onDown);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onLeave);
			document.removeEventListener('mouseleave', onLeave);
			document.removeEventListener('focusin', onFocusIn);
			document.removeEventListener('focusout', onFocusOut);
			window.removeEventListener('wr:navegacao-fim', onNavFim);
			window.removeEventListener('pagehide', onLeave);
		},
	};
}
