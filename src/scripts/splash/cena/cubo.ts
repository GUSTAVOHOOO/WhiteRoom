import * as THREE from 'three';
import { obterPalco, type Palco } from '../../palco';
import { criarCameraCubo } from './camera';
import { criarLinhasHLR, type LinhasHLR } from './linhas';
import { criarLuzCena, type LuzCena } from './luz';
import { criarPecasCubo, type PecasCubo } from './pecas';

export type { LinhasHLR } from './linhas';
export type { LuzCena } from './luz';
export type { PecasCubo } from './pecas';

export interface CenaCubo {
	palco: Palco;
	renderer: THREE.WebGLRenderer;
	scene: THREE.Scene;
	camera: THREE.OrthographicCamera;
	luz: LuzCena;
	pecas: PecasCubo;
	linhas: LinhasHLR;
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

export function criarCena(canvas: HTMLCanvasElement, svgLinhas: SVGSVGElement): CenaCubo {
	const palco = obterPalco(canvas);
	const { renderer } = palco;
	renderer.shadowMap.autoUpdate = true;

	const scene = new THREE.Scene();
	const camera = criarCameraCubo();

	const luz = criarLuzCena();
	scene.add(luz.direcional, luz.direcional.target);

	const construcao = criarPecasCubo(luz.direcaoNormalizada);
	scene.add(construcao.pecas.quarto, construcao.pecas.w, construcao.pecas.r);

	const linhas = criarLinhasHLR(construcao.pecas, camera, svgLinhas);

	let destruida = false;
	let pecasTransferidas = false;

	const obterPecasEmprestadas = () => ({
		pecas: construcao.pecas,
		geometrias: construcao.descartaveis.geometrias,
		materiaisSplash: construcao.descartaveis.materiais,
	});

	const transferirPecas = () => {
		pecasTransferidas = true;
		return { ...obterPecasEmprestadas(), linhasHlr: { linhas, camera } };
	};

	const destruir = (): void => {
		if (destruida) return;
		destruida = true;
		if (!pecasTransferidas) {
			linhas.destruir();
			for (const geom of construcao.descartaveis.geometrias) geom.dispose();
			for (const mat of construcao.descartaveis.materiais) mat.dispose();
		}
		luz.direcional.shadow.map?.dispose();
		luz.direcional.shadow.map = null;
		luz.direcional.dispose();
	};

	return {
		palco,
		renderer,
		scene,
		camera,
		luz,
		pecas: construcao.pecas,
		linhas,
		obterPecasEmprestadas,
		transferirPecas,
		destruir,
	};
}
