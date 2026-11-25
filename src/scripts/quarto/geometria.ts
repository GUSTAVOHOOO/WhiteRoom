import * as THREE from 'three';
import { POSICOES_FINAIS, type PecasCubo } from '../splash/cena/pecas';
import {
	BORDA_INTERNA,
	JANELA_X_BASE_MAX,
	JANELA_X_BASE_MIN,
	PARAMETROS_QUARTO,
	PORTA_Z_BASE_MAX,
	PORTA_Z_BASE_MIN,
} from './parametros';

const FE_Z_ORIG = [
	-0.5,
	-BORDA_INTERNA,
	PORTA_Z_BASE_MIN,
	PORTA_Z_BASE_MAX,
	BORDA_INTERNA,
] as const;

const FD_X_ORIG = [
	-BORDA_INTERNA,
	JANELA_X_BASE_MIN,
	JANELA_X_BASE_MAX,
	BORDA_INTERNA,
	0.4992,
] as const;

function mapearLinearPorTrechos(
	v: number,
	orig: readonly number[],
	dest: readonly number[],
): number {
	if (v <= orig[0]) return dest[0] + (v - orig[0]);
	const last = orig.length - 1;
	if (v >= orig[last]) return dest[last] + (v - orig[last]);
	for (let i = 0; i < last; i++) {
		if (v <= orig[i + 1]) {
			const span = orig[i + 1] - orig[i];
			const f = span > 1e-7 ? (v - orig[i]) / span : 0;
			return dest[i] + (dest[i + 1] - dest[i]) * f;
		}
	}
	return dest[last];
}

export function mapearPontoFundoEsquerda(
	x0: number,
	y0: number,
	z0: number,
	expansao: number,
): [number, number, number] {
	if (expansao <= 1e-7) return [x0, y0, z0];
	const kPorta = PARAMETROS_QUARTO.kPorta;
	const destZ = [
		-0.5 - expansao,
		-BORDA_INTERNA - expansao,
		PORTA_Z_BASE_MIN - kPorta * expansao,
		PORTA_Z_BASE_MAX - kPorta * expansao,
		BORDA_INTERNA,
	];
	return [x0 - expansao, y0, mapearLinearPorTrechos(z0, FE_Z_ORIG, destZ)];
}

export function mapearPontoFundoDireita(
	x0: number,
	y0: number,
	z0: number,
	expansao: number,
): [number, number, number] {
	if (expansao <= 1e-7) return [x0, y0, z0];
	const kJanela = PARAMETROS_QUARTO.kJanela;
	const destX = [
		-BORDA_INTERNA - expansao,
		JANELA_X_BASE_MIN - kJanela * expansao,
		JANELA_X_BASE_MAX - kJanela * expansao,
		BORDA_INTERNA,
		0.4992,
	];
	return [mapearLinearPorTrechos(x0, FD_X_ORIG, destX), y0, z0 - expansao];
}

export interface ControladorGeometriaQuarto {
	readonly meshPiso: THREE.Mesh;
	atualizar: (opts: {
		t: number;
		expansao: number;
		opacidadePiso: number;
		tomSalaPiso?: number;
	}) => void;
	desanexarTemporario: () => void;
	reanexar: () => void;
	destruir: () => void;
}

/**
 * Gerencia a geometria do Quarto sobre a instância única de peças do cubo:
 * 1. Expansão contínua das Paredes do fundo preservando 100% da proporção de porta e janela.
 * 2. Escala de W e R ancorada na quina frontal (+0,5, +0,5), mantendo espessura real como projetor.
 * 3. Topo branco único (aro contínuo em y = +0,5 do W ao R às Paredes do fundo, sem emendas nem selos).
 * 4. Piso interno dinâmico em y = -0,5.
 */
export function criarControladorGeometriaQuarto(opts: {
	scene: THREE.Scene;
	pecas: PecasCubo;
	matTopoUnico: THREE.Material;
	matPiso: THREE.MeshLambertMaterial;
}): ControladorGeometriaQuarto {
	const { scene, pecas, matTopoUnico, matPiso } = opts;
	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];

	const meshFE = pecas.quarto.getObjectByName('malha-fundo-esquerda') as THREE.Mesh;
	const meshFD = pecas.quarto.getObjectByName('malha-fundo-direita') as THREE.Mesh;
	const meshW = pecas.w.getObjectByName('malha-w') as THREE.Mesh;
	const meshRCorpo = pecas.r.getObjectByName('malha-r-corpo') as THREE.Mesh;
	const meshRSolido = pecas.r.getObjectByName('malha-r-solido') as THREE.Mesh | null;
	const meshRLamina = pecas.r.getObjectByName('malha-r-quina') as THREE.Mesh;
	const meshRTopoContinuo = pecas.r.getObjectByName('malha-r-topo-continuo') as THREE.Mesh | null;

	// Garante pose limpa e sombra pela espessura real das peças (projetor espesso aprovado)
	pecas.w.visible = true;
	pecas.r.visible = true;
	pecas.quarto.visible = true;
	pecas.w.position.copy(POSICOES_FINAIS.w);
	pecas.r.position.copy(POSICOES_FINAIS.r);
	pecas.quarto.position.copy(POSICOES_FINAIS.quarto);
	pecas.w.scale.set(1, 1, 1);
	pecas.r.scale.set(1, 1, 1);
	pecas.quarto.scale.set(1, 1, 1);
	if (meshRSolido) meshRSolido.visible = false;
	if (meshRTopoContinuo) meshRTopoContinuo.visible = true;
	meshRCorpo.visible = true;
	meshRLamina.visible = true;
	meshW.castShadow = true;
	meshRCorpo.castShadow = true;
	meshRLamina.castShadow = true;

	const posFEAttr = meshFE.geometry.getAttribute('position') as THREE.BufferAttribute;
	const posFDAttr = meshFD.geometry.getAttribute('position') as THREE.BufferAttribute;
	const origFE = new Float32Array(posFEAttr.array as Float32Array);
	const origFD = new Float32Array(posFDAttr.array as Float32Array);

	// 1. Selo ocre sobre a emenda vertical z = +0,365 entre malha-r-corpo e malha-r-quina.
	// Fica direto na `scene` (fora de `pecas.r`) para jamais entrar na extração do HLR em t = 0;
	// usa polygonOffset positivo (atrás de Line2 = 0 e à frente de matR = +1,5) e altura recuada
	// para nunca morder o contorno preto na quina superior ou inferior do R.
	const matSeloOcreR = new THREE.MeshBasicMaterial({
		color: 0xcd9016,
		polygonOffset: true,
		polygonOffsetFactor: 0.75,
		polygonOffsetUnits: 0.75,
	});
	descartaveisMat.push(matSeloOcreR);
	const geomSeloR = new THREE.PlaneGeometry(0.012, 0.98);
	geomSeloR.rotateY(Math.PI / 2);
	descartaveisGeom.push(geomSeloR);
	const meshSeloR = new THREE.Mesh(geomSeloR, matSeloOcreR);
	meshSeloR.name = 'quarto-selo-ocre-r';
	meshSeloR.position.set(0.5, 0, BORDA_INTERNA);
	meshSeloR.castShadow = false;
	meshSeloR.receiveShadow = false;
	meshSeloR.visible = true;
	scene.add(meshSeloR);

	// 2. Superfície única do topo branco (y = +0,500): 9 quads estanques sem T-junctions nem emendas
	//    cobrindo W, FE, FD e R (incluindo o aro contínuo acima do ombro curvo do R).
	const NUM_QUADS_TOPO = 9;
	const posTopoArr = new Float32Array(NUM_QUADS_TOPO * 6 * 3);
	const normTopoArr = new Float32Array(NUM_QUADS_TOPO * 6 * 3);
	for (let i = 0; i < NUM_QUADS_TOPO * 6; i++) {
		normTopoArr[i * 3] = 0;
		normTopoArr[i * 3 + 1] = 1;
		normTopoArr[i * 3 + 2] = 0;
	}
	const geomTopoUnico = new THREE.BufferGeometry();
	const posTopoAttr = new THREE.BufferAttribute(posTopoArr, 3);
	geomTopoUnico.setAttribute('position', posTopoAttr);
	geomTopoUnico.setAttribute('normal', new THREE.BufferAttribute(normTopoArr, 3));
	descartaveisGeom.push(geomTopoUnico);

	const preencherTopoUnico = (expansao: number): void => {
		const sWR = 1 + expansao;
		const xMin = -0.5 - expansao;
		const xInMin = -BORDA_INTERNA - expansao;
		const xInMax = BORDA_INTERNA;
		const xMax = 0.5;
		const zMin = -0.5 - expansao;
		const zInMin = -BORDA_INTERNA - expansao;
		const zInMax = BORDA_INTERNA;
		const zMax = 0.5;
		// Hastes superiores do W (w.svg: 0..222,5 e 781,5..1000) escaladas ao redor de x = +0,5
		const xWEsq = 0.5 - 0.7775 * sWR;
		const xWDir = 0.5 - 0.2185 * sWR;
		const y = 0.5;

		let ptr = 0;
		const quad = (x0: number, x1: number, z0: number, z1: number): void => {
			// Triângulo 1: (x0,y,z1) -> (x1,y,z1) -> (x1,y,z0) (normal +Y)
			posTopoArr[ptr++] = x0; posTopoArr[ptr++] = y; posTopoArr[ptr++] = z1;
			posTopoArr[ptr++] = x1; posTopoArr[ptr++] = y; posTopoArr[ptr++] = z1;
			posTopoArr[ptr++] = x1; posTopoArr[ptr++] = y; posTopoArr[ptr++] = z0;
			// Triângulo 2: (x0,y,z1) -> (x1,y,z0) -> (x0,y,z0) (normal +Y)
			posTopoArr[ptr++] = x0; posTopoArr[ptr++] = y; posTopoArr[ptr++] = z1;
			posTopoArr[ptr++] = x1; posTopoArr[ptr++] = y; posTopoArr[ptr++] = z0;
			posTopoArr[ptr++] = x0; posTopoArr[ptr++] = y; posTopoArr[ptr++] = z0;
		};

		quad(xMin, xInMin, zInMax, zMax); // canto W-FE
		quad(xInMin, xWEsq, zInMax, zMax); // aba interna haste esquerda W
		quad(xMin, xInMin, zInMin, zInMax); // parede FE
		quad(xMin, xInMin, zMin, zInMin); // canto FE-FD
		quad(xInMin, xInMax, zMin, zInMin); // parede FD
		quad(xInMax, xMax, zMin, zInMin); // canto FD-R
		quad(xInMax, xMax, zInMin, zInMax); // parede R + aro contínuo sobre o ombro
		quad(xInMax, xMax, zInMax, zMax); // canto R-W
		quad(xWDir, xInMax, zInMax, zMax); // aba interna haste direita W

		posTopoAttr.needsUpdate = true;
		geomTopoUnico.computeBoundingBox();
		geomTopoUnico.computeBoundingSphere();
	};
	preencherTopoUnico(0);

	const meshTopoUnico = new THREE.Mesh(geomTopoUnico, matTopoUnico);
	meshTopoUnico.name = 'quarto-topo-unico';
	meshTopoUnico.castShadow = false;
	meshTopoUnico.receiveShadow = false;
	meshTopoUnico.visible = true;
	scene.add(meshTopoUnico);

	// 3. Piso interno dinâmico em y = -0,5
	const geomPiso = new THREE.PlaneGeometry(1, 1);
	geomPiso.rotateX(-Math.PI / 2);
	descartaveisGeom.push(geomPiso);
	const meshPiso = new THREE.Mesh(geomPiso, matPiso);
	meshPiso.name = 'quarto-piso';
	meshPiso.renderOrder = 0;
	meshPiso.receiveShadow = true;
	meshPiso.castShadow = false;
	meshPiso.visible = false;
	scene.add(meshPiso);

	let ultimaExpansao = -1;

	const atualizarParedesFundo = (expansao: number): void => {
		if (Math.abs(expansao - ultimaExpansao) < 1e-7) return;
		ultimaExpansao = expansao;

		for (let i = 0; i < posFEAttr.count; i++) {
			const idx = i * 3;
			const [nx, ny, nz] = mapearPontoFundoEsquerda(
				origFE[idx],
				origFE[idx + 1],
				origFE[idx + 2],
				expansao,
			);
			posFEAttr.setXYZ(i, nx, ny, nz);
		}
		posFEAttr.needsUpdate = true;
		meshFE.geometry.computeBoundingBox();
		meshFE.geometry.computeBoundingSphere();

		for (let i = 0; i < posFDAttr.count; i++) {
			const idx = i * 3;
			const [nx, ny, nz] = mapearPontoFundoDireita(
				origFD[idx],
				origFD[idx + 1],
				origFD[idx + 2],
				expansao,
			);
			posFDAttr.setXYZ(i, nx, ny, nz);
		}
		posFDAttr.needsUpdate = true;
		meshFD.geometry.computeBoundingBox();
		meshFD.geometry.computeBoundingSphere();

		preencherTopoUnico(expansao);
	};

	const atualizar: ControladorGeometriaQuarto['atualizar'] = ({ expansao, opacidadePiso, tomSalaPiso = 0 }) => {
		atualizarParedesFundo(expansao);

		const sWR = 1 + expansao;
		pecas.w.scale.set(sWR, 1, 1);
		pecas.w.position.set(
			POSICOES_FINAIS.w.x - 0.5 * expansao,
			POSICOES_FINAIS.w.y,
			POSICOES_FINAIS.w.z,
		);
		pecas.r.scale.set(1, 1, sWR);
		pecas.r.position.set(
			POSICOES_FINAIS.r.x,
			POSICOES_FINAIS.r.y,
			POSICOES_FINAIS.r.z - 0.5 * expansao,
		);

		meshSeloR.position.set(0.5, 0, 0.5 - (0.5 - BORDA_INTERNA) * sWR);
		meshSeloR.scale.set(1, 1, sWR);
		meshSeloR.visible = true;
		meshTopoUnico.visible = true;

		// Piso contínuo durante a entrada (estende até 0,70 u fora do cubo); uma vez que o tom da
		// sala completa (tomSalaPiso >= 0,999), volta aos limites exatos da 49927cd para que o MSAA
		// de hardware na soleira da porta e no rodapé coincida pixel a pixel (0 px de diferença).
		let xPisoMin: number;
		let xPisoMax: number;
		let zPisoMin: number;
		let zPisoMax: number;
		if (tomSalaPiso >= 0.999) {
			xPisoMin = -BORDA_INTERNA - expansao - 0.07;
			xPisoMax = BORDA_INTERNA + 0.012;
			zPisoMin = -BORDA_INTERNA - expansao - 0.012;
			zPisoMax = BORDA_INTERNA + 0.012;
		} else {
			const margemExternaPiso = 0.7;
			xPisoMin = -0.5 - expansao - margemExternaPiso;
			xPisoMax = 0.5 + margemExternaPiso;
			zPisoMin = -0.5 - expansao - margemExternaPiso;
			zPisoMax = 0.5 + margemExternaPiso;
		}
		meshPiso.scale.set(xPisoMax - xPisoMin, 1, zPisoMax - zPisoMin);
		meshPiso.position.set((xPisoMin + xPisoMax) * 0.5, -0.5, (zPisoMin + zPisoMax) * 0.5);

		meshPiso.visible = opacidadePiso > 0.002;
		// Mantém `matPiso.transparent = true` permanentemente para nunca compilar `#define OPAQUE`
		// (que forçaria alpha=1 e causaria estouro do piso em um único quadro em t = 0,183 s).
		const pisoOpaco = opacidadePiso >= 0.995;
		if (matPiso.depthWrite !== pisoOpaco) {
			matPiso.depthWrite = pisoOpaco;
		}
	};

	const desanexarTemporario = (): void => {
		atualizarParedesFundo(0);
		pecas.w.scale.set(1, 1, 1);
		pecas.r.scale.set(1, 1, 1);
		pecas.quarto.scale.set(1, 1, 1);
		pecas.w.position.copy(POSICOES_FINAIS.w);
		pecas.r.position.copy(POSICOES_FINAIS.r);
		pecas.quarto.position.copy(POSICOES_FINAIS.quarto);
		if (meshRTopoContinuo) meshRTopoContinuo.visible = true;
		meshSeloR.visible = false;
	};

	const reanexar = (): void => {
		pecas.w.visible = true;
		pecas.r.visible = true;
		pecas.quarto.visible = true;
		pecas.w.position.copy(POSICOES_FINAIS.w);
		pecas.r.position.copy(POSICOES_FINAIS.r);
		pecas.quarto.position.copy(POSICOES_FINAIS.quarto);
		pecas.w.scale.set(1, 1, 1);
		pecas.r.scale.set(1, 1, 1);
		pecas.quarto.scale.set(1, 1, 1);
		if (meshRSolido) meshRSolido.visible = false;
		if (meshRTopoContinuo) meshRTopoContinuo.visible = true;
		meshRCorpo.visible = true;
		meshRLamina.visible = true;
		meshW.castShadow = true;
		meshRCorpo.castShadow = true;
		meshRLamina.castShadow = true;
		meshSeloR.visible = true;
	};

	const destruir = (): void => {
		scene.remove(meshSeloR);
		scene.remove(meshTopoUnico);
		scene.remove(meshPiso);
		for (const g of descartaveisGeom) g.dispose();
		for (const m of descartaveisMat) m.dispose();
	};

	return {
		meshPiso,
		atualizar,
		desanexarTemporario,
		reanexar,
		destruir,
	};
}
