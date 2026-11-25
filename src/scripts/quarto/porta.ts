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
	acionar: () => void;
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

function criarTexCanvas(
	w: number,
	h: number,
	desenhar: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (ctx) desenhar(ctx, w, h);
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

function criarTexturaPlaquetaContato(): THREE.CanvasTexture {
	const tex = criarTexCanvas(512, 128, (ctx) => {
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
	});
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.magFilter = THREE.LinearFilter;
	tex.anisotropy = 4;
	return tex;
}

const sm = (a: number, b: number, x: number): number => {
	const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

function criarTexturaFrestaLuz(): THREE.CanvasTexture {
	return criarTexCanvas(128, 64, (ctx, w, h) => {
		const gH = ctx.createLinearGradient(0, 0, w, 0);
		gH.addColorStop(0, 'rgba(248,218,154,.44)');
		gH.addColorStop(0.45, 'rgba(255,214,122,.82)');
		gH.addColorStop(0.82, 'rgba(255,216,118,.98)');
		gH.addColorStop(1, '#ffebb3');
		ctx.fillStyle = gH;
		ctx.fillRect(0, 0, w, h);
		const gV = ctx.createLinearGradient(0, 0, 0, h);
		gV.addColorStop(0, 'rgba(232,196,132,.24)');
		gV.addColorStop(0.14, 'rgba(255,232,168,0)');
		gV.addColorStop(0.86, 'rgba(255,232,168,0)');
		gV.addColorStop(1, 'rgba(255,222,142,.16)');
		ctx.fillStyle = gV;
		ctx.fillRect(0, 0, w, h);
	});
}

function criarTexturaBatenteLuz(): THREE.CanvasTexture {
	return criarTexCanvas(64, 64, (ctx, w, h) => {
		const gH = ctx.createLinearGradient(0, 0, w, 0);
		gH.addColorStop(0, '#ffe49a');
		gH.addColorStop(0.35, 'rgba(255,208,108,.92)');
		gH.addColorStop(0.72, 'rgba(255,198,96,.52)');
		gH.addColorStop(1, 'rgba(255,210,126,0)');
		ctx.fillStyle = gH;
		ctx.fillRect(0, 0, w, h);
		ctx.globalCompositeOperation = 'destination-in';
		const gV = ctx.createLinearGradient(0, 0, 0, h);
		gV.addColorStop(0, 'rgba(255,255,255,.55)');
		gV.addColorStop(0.08, '#fff');
		gV.addColorStop(0.92, '#fff');
		gV.addColorStop(1, 'rgba(255,255,255,.85)');
		ctx.fillStyle = gV;
		ctx.fillRect(0, 0, w, h);
	});
}

function criarTexturaFeixePiso(): THREE.CanvasTexture {
	return criarTexCanvas(128, 128, (ctx, w, h) => {
		const img = ctx.createImageData(w, h);
		const d = img.data;
		for (let iy = 0; iy < h; iy++) {
			const fy = (iy + 0.5) / h;
			const z = -0.44 + fy * 0.84;
			const by = sm(0, 0.09, fy) * (1 - sm(0.91, 1, fy));
			for (let ix = 0; ix < w; ix++) {
				const fx = (ix + 0.5) / w;
				const x = 0.002 + fx * 0.86;
				const dz = z - (-0.055 + 0.16 * x);
				const dist = dz < 0 ? -dz / (0.08 + 0.34 * x) : dz / (0.1 + 0.38 * x);
				const perfil = 1 - sm(0.22, 1, dist);
				const queda = Math.exp(-fx * 1.48) * (1 - sm(0.68, 1, fx)) * sm(0, 0.02, fx);
				// Respeita a Vitrine da SETAC² (sem vazar por baixo ou atraves do pedestal)
				const maskSetac = sm(0.72, 1.32, Math.hypot((x - 0.651) / 0.17, (z - 0.098) / 0.15));
				const a = perfil * queda * maskSetac * by * 0.82;
				const o = (iy * w + ix) * 4;
				d[o] = 255;
				d[o + 1] = Math.round(202 + 28 * fx);
				d[o + 2] = Math.round(94 + 58 * fx);
				d[o + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
			}
		}
		ctx.putImageData(img, 0, 0);
	});
}

function criarTexturaParedeLuz(): THREE.CanvasTexture {
	return criarTexCanvas(64, 128, (ctx, w, h) => {
		const img = ctx.createImageData(w, h);
		const d = img.data;
		for (let iy = 0; iy < h; iy++) {
			const fy = (iy + 0.5) / h;
			const baseV = 0.74 + 0.26 * sm(0.16, 0.9, fy);
			const vBot = 1 - sm(0.985, 1, fy);
			for (let ix = 0; ix < w; ix++) {
				const fx = (ix + 0.5) / w;
				const hFall = sm(0, 0.04, fx) * (1 / (1 + 4.8 * fx + 8.5 * fx * fx)) * (1 - sm(0.66, 1, fx));
				const vTop = sm(0.05, 0.27 + 0.12 * fx, fy);
				const a = hFall * vTop * vBot * baseV * 0.84;
				const o = (iy * w + ix) * 4;
				d[o] = 255;
				d[o + 1] = Math.round(208 + 24 * fx);
				d[o + 2] = Math.round(106 + 50 * fx);
				d[o + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
			}
		}
		ctx.putImageData(img, 0, 0);
	});
}

// Perfil Mais forte que a Opção 3: 24,6° de abertura, fresta ampla, derramamento quente no piso e borda da parede
const PORTA_ANGULO_ABERTURA_RAD = 0.43;
const PORTA_OP_FRESTA = 1.0;
const PORTA_OP_BATENTE = 1.0;
const PORTA_OP_FEIXE_PISO = 0.94;
const PORTA_OP_PAREDE_LUZ = 0.76;

/**
 * Cria a porta interativa "Contato" encaixada no vão da parede fundo-esquerda:
 * - Invisível em t = 0 (preserva 0,0000% da chegada da splash e início da descida).
 * - Folha neutra da cor da parede; quem convida é a fresta vertical na borda -Z que abre,
 *   o rebatimento quente no batente visível e o feixe suave no piso, sem atravessamento.
 * - Plaqueta "Contato" na altura do olhar; zero shaders extras (reaproveita MeshBasicMaterial).
 */
export function criarPortaContato(_estadoLuz: EstadoLuz): PortaInterativa {
	const grupo = new THREE.Group();
	grupo.name = 'quarto-porta-contato';
	grupo.visible = false;

	const geoms: THREE.BufferGeometry[] = [];
	const mats: THREE.Material[] = [];
	const texs: THREE.Texture[] = [];

	// 1. Luz quente no fundo do vão, estritamente atrás da folha em toda a abertura (-0,146 < -0,1272)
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
	meshFresta.name = 'quarto-porta-fresta';
	meshFresta.position.set(-0.146, -0.5 + PORTA_ALTURA * 0.5, 0);
	meshFresta.renderOrder = 3;
	grupo.add(meshFresta);

	// 2. Rebatimento no batente interno direito (-Z = -0,1290 < zMinFolha = -0,1248), voltado para a câmera (+Z)
	const texBatente = criarTexturaBatenteLuz();
	texs.push(texBatente);
	const matBatenteLuz = new THREE.MeshBasicMaterial({
		map: texBatente,
		transparent: true,
		opacity: 0.0,
		depthWrite: false,
	});
	mats.push(matBatenteLuz);
	const geomBatenteLuz = new THREE.PlaneGeometry(0.142, PORTA_ALTURA * 0.992);
	geoms.push(geomBatenteLuz);
	const meshBatenteLuz = new THREE.Mesh(geomBatenteLuz, matBatenteLuz);
	meshBatenteLuz.name = 'quarto-porta-batente-luz';
	meshBatenteLuz.position.set(-0.075, -0.5 + PORTA_ALTURA * 0.5, -PORTA_LARGURA * 0.496);
	meshBatenteLuz.renderOrder = 3;
	grupo.add(meshBatenteLuz);

	// 3. Feixe quente derramando no piso (respeita a Vitrine da SETAC² e a quina -Z)
	const texFeixePiso = criarTexturaFeixePiso();
	texs.push(texFeixePiso);
	const matFeixePiso = new THREE.MeshBasicMaterial({
		map: texFeixePiso,
		transparent: true,
		opacity: 0.0,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -1,
	});
	mats.push(matFeixePiso);
	const geomFeixePiso = new THREE.PlaneGeometry(0.86, 0.84);
	geomFeixePiso.rotateX(-Math.PI / 2);
	geoms.push(geomFeixePiso);
	const meshFeixePiso = new THREE.Mesh(geomFeixePiso, matFeixePiso);
	meshFeixePiso.name = 'quarto-porta-feixe-piso';
	meshFeixePiso.position.set(0.432, -0.4986, -0.02);
	meshFeixePiso.renderOrder = 3;
	grupo.add(meshFeixePiso);

	// 3b. Derramamento quente subindo pela borda direita (-Z) da parede, encerrando bem antes da quina
	const texParedeLuz = criarTexturaParedeLuz();
	texs.push(texParedeLuz);
	const matParedeLuz = new THREE.MeshBasicMaterial({
		map: texParedeLuz,
		transparent: true,
		opacity: 0.0,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -1,
	});
	mats.push(matParedeLuz);
	const geomParedeLuz = new THREE.PlaneGeometry(0.42, 0.8);
	geomParedeLuz.rotateY(Math.PI / 2);
	geoms.push(geomParedeLuz);
	const meshParedeLuz = new THREE.Mesh(geomParedeLuz, matParedeLuz);
	meshParedeLuz.name = 'quarto-porta-parede-luz';
	meshParedeLuz.position.set(0.0025, -0.1, -PORTA_LARGURA * 0.5 - 0.212);
	meshParedeLuz.renderOrder = 3;
	grupo.add(meshParedeLuz);

	// 4. Folha da porta articulada na dobradiça esquerda (+Z); abre na borda -Z para dentro (-X)
	const pivoFolha = new THREE.Group();
	pivoFolha.position.set(-0.015, -0.5, PORTA_LARGURA * 0.488);

	const corFolhaRepouso = new THREE.Color(0xe7e8ea);
	const corFolhaHover = new THREE.Color(0xe9e9e8);
	const matFolha = new THREE.MeshBasicMaterial({
		color: corFolhaRepouso.clone(),
		transparent: true,
		opacity: 0.0,
		depthWrite: true,
	});
	mats.push(matFolha);
	const geomFolha = new THREE.BoxGeometry(0.016, PORTA_ALTURA * 0.988, PORTA_LARGURA * 0.968);
	geomFolha.translate(0, PORTA_ALTURA * 0.494, -PORTA_LARGURA * 0.484);
	geoms.push(geomFolha);
	const meshFolha = new THREE.Mesh(geomFolha, matFolha);
	meshFolha.renderOrder = 1;
	pivoFolha.add(meshFolha);

	// 5. Maçaneta vertical limpa na borda que abre (-Z)
	const matMacaneta = new THREE.MeshBasicMaterial({ color: 0x2a2a27, transparent: true, opacity: 0.0 });
	mats.push(matMacaneta);
	const geomMacaneta = new THREE.BoxGeometry(0.012, 0.058, 0.008);
	geoms.push(geomMacaneta);
	const meshMacaneta = new THREE.Mesh(geomMacaneta, matMacaneta);
	meshMacaneta.position.set(0.013, 0.21, -PORTA_LARGURA * 0.85);
	meshMacaneta.renderOrder = 2;
	pivoFolha.add(meshMacaneta);

	// 6. Plaqueta "Contato" na altura do olhar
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
	meshPlaqueta.position.set(0.01, 0.465, -PORTA_LARGURA * 0.484);
	meshPlaqueta.renderOrder = 2;
	pivoFolha.add(meshPlaqueta);

	grupo.add(pivoFolha);

	// 7. Hitbox estrita ao vão da porta (nunca alcança janela nem recortes W/R)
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
		const p = smootherstep(progresso);
		const luzVis = p * opEntrada > 1e-4;
		matFresta.opacity = (0.03 + PORTA_OP_FRESTA * p) * opEntrada;
		matBatenteLuz.opacity = PORTA_OP_BATENTE * p * opEntrada;
		matFeixePiso.opacity = PORTA_OP_FEIXE_PISO * p * opEntrada;
		matParedeLuz.opacity = PORTA_OP_PAREDE_LUZ * p * opEntrada;
		meshBatenteLuz.visible = meshFeixePiso.visible = meshParedeLuz.visible = luzVis;
		matFolha.opacity = opEntrada;
		matFolha.color.copy(corFolhaRepouso).lerp(corFolhaHover, p);
		matMacaneta.opacity = opEntrada;
		matPlaqueta.opacity = 0.96 * opEntrada;
		pivoFolha.rotation.y = PORTA_ANGULO_ABERTURA_RAD * p;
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
		acionar: acionarDestinoPortaContato,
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
			grupo.visible = meshBatenteLuz.visible = meshFeixePiso.visible = meshParedeLuz.visible = true;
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
