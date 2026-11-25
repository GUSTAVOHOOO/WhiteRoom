import * as THREE from 'three';
import { obterPalco, type CenaPalco, type Palco } from '../../palco';
import { atualizarEnquadramentoCamera, criarCameraCubo } from './camera';
import { criarLinhasHLR, type LinhasHLR } from './linhas';
import { criarLuzCena, type LuzCena } from './luz';
import { criarPecasCubo, type PecasCubo } from './pecas';

export type { LinhasHLR } from './linhas';
export type { LuzCena } from './luz';
export type { PecasCubo } from './pecas';

export interface OpcoesCriarCena {
	registrarNoPalco?: boolean;
}

export interface CenaCubo {
	palco: Palco;
	renderer: THREE.WebGLRenderer;
	scene: THREE.Scene;
	camera: THREE.OrthographicCamera;
	luz: LuzCena;
	pecas: PecasCubo;
	linhas: LinhasHLR;
	renderizar: () => void;
	redimensionar: (largura: number, altura: number, dpr?: number) => void;
	obterPecasEmprestadas: () => {
		pecas: PecasCubo;
		geometrias: THREE.BufferGeometry[];
		materiaisSplash: THREE.Material[];
	};
	transferirPecas: () => {
		pecas: PecasCubo;
		geometrias: THREE.BufferGeometry[];
		materiaisSplash: THREE.Material[];
		linhasHlr: { linhas: LinhasHLR; camera: THREE.OrthographicCamera };
	};
	destruir: () => void;
}

export function criarCena(
	canvas: HTMLCanvasElement,
	svgLinhas: SVGSVGElement,
	opcoes?: OpcoesCriarCena,
): CenaCubo {
	const palco = obterPalco(canvas);
	const { renderer } = palco;
	renderer.shadowMap.autoUpdate = true;

	const scene = new THREE.Scene();
	const camera = criarCameraCubo();

	const luz = criarLuzCena();
	scene.add(luz.direcional);
	scene.add(luz.direcional.target);

	const construcao = criarPecasCubo(luz.direcaoNormalizada);
	scene.add(construcao.pecas.quarto);
	scene.add(construcao.pecas.w);
	scene.add(construcao.pecas.r);

	const linhas = criarLinhasHLR(construcao.pecas, camera, svgLinhas);

	let destruida = false;
	let pecasTransferidas = false;

	const desenharInterno = (): void => {
		if (destruida || palco.estaContextoPerdido()) return;
		renderer.shadowMap.autoUpdate = true;
		renderer.render(scene, camera);
		linhas.atualizar();
	};

	const aplicarDimensoesInterno = (largura: number, altura: number, dpr?: number): void => {
		if (destruida) return;
		const w = Math.max(1, Math.round(largura));
		const h = Math.max(1, Math.round(altura));
		const ratio = Math.min(dpr ?? (window.devicePixelRatio || 1), 3);

		palco.aplicarTamanho(w, h, ratio);
		atualizarEnquadramentoCamera(camera, w, h);
		linhas.definirDimensoes(w, h);
		desenharInterno();
	};

	let cenaPalco: CenaPalco | null = null;
	if (opcoes?.registrarNoPalco !== false) {
		cenaPalco = {
			nome: 'splash-estatica',
			quadro: () => {
				desenharInterno();
			},
			redimensionar: (w, h) => {
				if (destruida) return;
				atualizarEnquadramentoCamera(camera, w, h);
				linhas.definirDimensoes(w, h);
				desenharInterno();
			},
			aoRestaurarContexto: () => {
				renderer.shadowMap.autoUpdate = true;
				renderer.shadowMap.needsUpdate = true;
			},
			destruir: () => {
				destruir();
			},
		};
		palco.definirCena(cenaPalco, { redimensionar: false });
	}

	const renderizar = (): void => {
		if (destruida) return;
		if (cenaPalco && palco.obterCenaAtiva() === cenaPalco) {
			palco.desenharAgora();
		} else {
			desenharInterno();
		}
	};

	const redimensionar = (largura: number, altura: number, dpr?: number): void => {
		aplicarDimensoesInterno(largura, altura, dpr);
	};

	const obterPecasEmprestadas = () => ({
		pecas: construcao.pecas,
		geometrias: construcao.descartaveis.geometrias,
		materiaisSplash: construcao.descartaveis.materiais,
	});

	const transferirPecas = () => {
		pecasTransferidas = true;
		return {
			pecas: construcao.pecas,
			geometrias: construcao.descartaveis.geometrias,
			materiaisSplash: construcao.descartaveis.materiais,
			linhasHlr: { linhas, camera },
		};
	};

	const destruir = (): void => {
		if (destruida) return;
		destruida = true;

		if (cenaPalco && palco.obterCenaAtiva() === cenaPalco) {
			palco.definirCena(null, { destruirAnterior: false });
		}

		if (!pecasTransferidas) {
			linhas.destruir();
			for (const geom of construcao.descartaveis.geometrias) {
				geom.dispose();
			}
			for (const mat of construcao.descartaveis.materiais) {
				mat.dispose();
			}
		}
		luz.direcional.shadow.map?.dispose();
		luz.direcional.shadow.map = null;
		luz.direcional.dispose();
		// Nunca libera o renderer compartilhado do palco
	};

	return {
		palco,
		renderer,
		scene,
		camera,
		luz,
		pecas: construcao.pecas,
		linhas,
		renderizar,
		redimensionar,
		obterPecasEmprestadas,
		transferirPecas,
		destruir,
	};
}
