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
	canvas.width = 128;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		// u=1 (x=128) corresponde à borda -Z (lado que abre); u=0 (x=0) é o lado da dobradiça (+Z)
		const gradH = ctx.createLinearGradient(0, 0, 128, 0);
		gradH.addColorStop(0.0, 'rgba(244, 232, 206, 0.35)');
		gradH.addColorStop(0.55, 'rgba(255, 236, 184, 0.72)');
		gradH.addColorStop(0.84, 'rgba(255, 232, 162, 0.96)');
		gradH.addColorStop(1.0, 'rgba(255, 241, 194, 1.0)');
		ctx.fillStyle = gradH;
		ctx.fillRect(0, 0, 128, 64);

		// Suavização sutil nas extremidades superior e inferior do vão
		const gradV = ctx.createLinearGradient(0, 0, 0, 64);
		gradV.addColorStop(0.0, 'rgba(232, 214, 178, 0.22)');
		gradV.addColorStop(0.14, 'rgba(255, 244, 210, 0.0)');
		gradV.addColorStop(0.86, 'rgba(255, 244, 210, 0.0)');
		gradV.addColorStop(1.0, 'rgba(255, 236, 186, 0.12)');
		ctx.fillStyle = gradV;
		ctx.fillRect(0, 0, 128, 64);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

function criarTexturaBatenteLuz(): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		// u=0 (x=0) é fundo do vão (-X); u=1 (x=64) é quina da parede na sala (x=0), esvaindo a 0
		const gradH = ctx.createLinearGradient(0, 0, 64, 0);
		gradH.addColorStop(0.0, 'rgba(255, 234, 168, 1.0)');
		gradH.addColorStop(0.32, 'rgba(255, 228, 154, 0.82)');
		gradH.addColorStop(0.68, 'rgba(255, 224, 148, 0.36)');
		gradH.addColorStop(1.0, 'rgba(255, 224, 148, 0.0)');
		ctx.fillStyle = gradH;
		ctx.fillRect(0, 0, 64, 64);

		ctx.globalCompositeOperation = 'destination-in';
		const gradV = ctx.createLinearGradient(0, 0, 0, 64);
		gradV.addColorStop(0.0, 'rgba(255,255,255,0.45)');
		gradV.addColorStop(0.08, 'rgba(255,255,255,1.0)');
		gradV.addColorStop(0.92, 'rgba(255,255,255,1.0)');
		gradV.addColorStop(1.0, 'rgba(255,255,255,0.75)');
		ctx.fillStyle = gradV;
		ctx.fillRect(0, 0, 64, 64);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

function criarTexturaFeixePiso(): THREE.CanvasTexture {
	const w = 128;
	const h = 128;
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const img = ctx.createImageData(w, h);
		const d = img.data;
		// PlaneGeometry rotacionado -PI/2 em X:
		// u=0 -> x=+0.002 (soleira); u=1 -> x=+0.582 (piso da sala)
		// canvas y=0 -> z=-0.16 (borda direita da porta, longe da SETAC²); canvas y=h -> z=+0.24 (frente-esquerda)
		const smooth = (a: number, b: number, x: number): number => {
			const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
			return t * t * (3 - 2 * t);
		};
		for (let iy = 0; iy < h; iy++) {
			const fy = (iy + 0.5) / h;
			for (let ix = 0; ix < w; ix++) {
				const fx = (ix + 0.5) / w;
				// Origem junto à fresta -Z (fx=0, fy=0.14 => z=-0.104), derramando suavemente para +X e +Z
				const zCentro = 0.14 + fx * 0.44;
				const meiaLargEsq = 0.08 + fx * 0.34;
				const meiaLargDir = 0.055 + fx * 0.12;
				const deltaY = fy - zCentro;
				const distLat = deltaY >= 0 ? deltaY / meiaLargEsq : -deltaY / meiaLargDir;
				const perfilLat = 1 - smooth(0.14, 1.0, distLat);
				// Decaimento suave da soleira ao piso sem borda rígida
				const entrada = smooth(0.0, 0.025, fx);
				const queda = Math.exp(-fx * 1.45) * (1 - smooth(0.62, 1.0, fx));
				const bordaY = smooth(0.0, 0.08, fy) * (1 - smooth(0.88, 1.0, fy));
				const a = Math.max(0, Math.min(1, perfilLat * queda * entrada * bordaY));
				// Luz quente coerente com corSol (1.18, 1.07, 0.88) do Quarto
				const o = (iy * w + ix) * 4;
				d[o] = 255;
				d[o + 1] = Math.round(224 + 14 * fx);
				d[o + 2] = Math.round(138 + 44 * fx);
				d[o + 3] = Math.round(a * 255);
			}
		}
		ctx.putImageData(img, 0, 0);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

// Perfil escolhido (Opção 2 — Equilibrada): 15,5° de abertura, fresta quente limpa, feixe suave no piso
const PORTA_ANGULO_ABERTURA_RAD = 0.27;
const PORTA_OP_FRESTA = 0.94;
const PORTA_OP_BATENTE = 0.8;
const PORTA_OP_FEIXE_PISO = 0.62;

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

	// 1. Luz quente no fundo do vão, estritamente atrás da folha em toda a abertura (-0,118 < -0,1018)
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
	meshFresta.position.set(-0.118, -0.5 + PORTA_ALTURA * 0.5, 0);
	meshFresta.renderOrder = 3;
	grupo.add(meshFresta);

	// 2. Rebatimento suave no batente interno direito (-Z = -0,1290 < zMinFolha = -0,1248), voltado para a câmera (+Z)
	const texBatente = criarTexturaBatenteLuz();
	texs.push(texBatente);
	const matBatenteLuz = new THREE.MeshBasicMaterial({
		map: texBatente,
		transparent: true,
		opacity: 0.0,
		depthWrite: false,
	});
	mats.push(matBatenteLuz);
	const geomBatenteLuz = new THREE.PlaneGeometry(0.112, PORTA_ALTURA * 0.992);
	geoms.push(geomBatenteLuz);
	const meshBatenteLuz = new THREE.Mesh(geomBatenteLuz, matBatenteLuz);
	meshBatenteLuz.name = 'quarto-porta-batente-luz';
	meshBatenteLuz.position.set(-0.06, -0.5 + PORTA_ALTURA * 0.5, -PORTA_LARGURA * 0.496);
	meshBatenteLuz.renderOrder = 3;
	grupo.add(meshBatenteLuz);

	// 3. Feixe suave de luz quente no piso à frente da soleira (x >= +0,002 > xMaxFolha = -0,007)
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
	const geomFeixePiso = new THREE.PlaneGeometry(0.58, 0.4);
	geomFeixePiso.rotateX(-Math.PI / 2);
	geoms.push(geomFeixePiso);
	const meshFeixePiso = new THREE.Mesh(geomFeixePiso, matFeixePiso);
	meshFeixePiso.name = 'quarto-porta-feixe-piso';
	meshFeixePiso.position.set(0.292, -0.4986, 0.04);
	meshFeixePiso.renderOrder = 3;
	grupo.add(meshFeixePiso);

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
		matFresta.opacity = (0.03 + PORTA_OP_FRESTA * p) * opEntrada;
		matBatenteLuz.opacity = PORTA_OP_BATENTE * p * opEntrada;
		matFeixePiso.opacity = PORTA_OP_FEIXE_PISO * p * opEntrada;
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
