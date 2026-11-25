import * as THREE from 'three';
import { ESPESSURA_PAREDE } from '../splash/cena/constantes';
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
	atualizar: (opts: { t: number; expansao: number; opacidadePiso: number }) => void;
	desanexarTemporario: () => void;
	reanexar: () => void;
	destruir: () => void;
}

/**
 * Gerencia a geometria do Quarto sobre a instância única de peças do cubo:
 * 1. Expansão contínua das Paredes do fundo preservando 100% da proporção de porta e janela.
 * 2. Escala de W e R ancorada na quina frontal (+0,5, +0,5), mantendo espessura real como projetor.
 * 3. Selos anti-fresta na face ocre do R e nas 5 emendas coplanares do topo branco.
 * 4. Piso interno dinâmico em y = -0,5.
 */
export function criarControladorGeometriaQuarto(opts: {
	scene: THREE.Scene;
	pecas: PecasCubo;
	matTopoSelo: THREE.Material;
	matPiso: THREE.MeshLambertMaterial;
}): ControladorGeometriaQuarto {
	const { scene, pecas, matTopoSelo, matPiso } = opts;
	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];

	const meshFE = pecas.quarto.getObjectByName('malha-fundo-esquerda') as THREE.Mesh;
	const meshFD = pecas.quarto.getObjectByName('malha-fundo-direita') as THREE.Mesh;
	const meshW = pecas.w.getObjectByName('malha-w') as THREE.Mesh;
	const meshRCorpo = pecas.r.getObjectByName('malha-r-corpo') as THREE.Mesh;
	const meshRSolido = pecas.r.getObjectByName('malha-r-solido') as THREE.Mesh | null;
	const meshRLamina = pecas.r.getObjectByName('malha-r-quina') as THREE.Mesh;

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
	meshRCorpo.visible = true;
	meshRLamina.visible = true;
	meshW.castShadow = true;
	meshRCorpo.castShadow = true;
	meshRLamina.castShadow = true;

	const posFEAttr = meshFE.geometry.getAttribute('position') as THREE.BufferAttribute;
	const posFDAttr = meshFD.geometry.getAttribute('position') as THREE.BufferAttribute;
	const origFE = new Float32Array(posFEAttr.array as Float32Array);
	const origFD = new Float32Array(posFDAttr.array as Float32Array);

	// 1. Selo ocre sobre a emenda vertical z = +0,365 entre malha-r-corpo e malha-r-quina
	// Usa polygonOffset positivo (atrás de Line2 = 0 e à frente de matR = +1,5) e altura recuada
	// para nunca morder o contorno preto na quina superior ou inferior do R.
	const matSeloOcreR = new THREE.MeshBasicMaterial({
		color: 0xcd9016,
		polygonOffset: true,
		polygonOffsetFactor: 1.0,
		polygonOffsetUnits: 1.0,
	});
	descartaveisMat.push(matSeloOcreR);
	const geomSeloR = new THREE.PlaneGeometry(0.012, 0.98);
	geomSeloR.rotateY(Math.PI / 2);
	geomSeloR.translate(0.5, 0, BORDA_INTERNA);
	descartaveisGeom.push(geomSeloR);
	const meshSeloR = new THREE.Mesh(geomSeloR, matSeloOcreR);
	meshSeloR.name = 'quarto-selo-ocre-r';
	meshSeloR.castShadow = false;
	meshSeloR.receiveShadow = false;
	meshSeloR.visible = true;
	const conteudoR = pecas.r.getObjectByName('peca-r-conteudo') ?? pecas.r;
	conteudoR.add(meshSeloR);

	// 2. Selos coplanares do topo branco (y = +0,500)
	const grupoSelosTopo = new THREE.Group();
	grupoSelosTopo.name = 'quarto-selos-topo';
	const criarSeloTopo = (nome: string, w: number, d: number): THREE.Mesh => {
		const g = new THREE.PlaneGeometry(w, d);
		g.rotateX(-Math.PI / 2);
		descartaveisGeom.push(g);
		const m = new THREE.Mesh(g, matTopoSelo);
		m.name = nome;
		m.castShadow = false;
		m.receiveShadow = false;
		grupoSelosTopo.add(m);
		return m;
	};
	const ySeloTopo = 0.5;
	const seloTopoWFE = criarSeloTopo('selo-topo-w-fe', ESPESSURA_PAREDE - 0.008, 0.016);
	const seloTopoFEFD = criarSeloTopo('selo-topo-fe-fd', 0.016, ESPESSURA_PAREDE - 0.008);
	const seloTopoFDR = criarSeloTopo('selo-topo-fd-r', ESPESSURA_PAREDE - 0.008, 0.016);
	const seloTopoR1 = criarSeloTopo('selo-topo-r-ombro', ESPESSURA_PAREDE - 0.008, 0.016);
	const seloTopoRW = criarSeloTopo('selo-topo-r-w', ESPESSURA_PAREDE - 0.008, 0.016);
	grupoSelosTopo.visible = false;
	scene.add(grupoSelosTopo);

	// 3. Piso interno dinâmico em y = -0,5
	const geomPiso = new THREE.PlaneGeometry(1, 1);
	geomPiso.rotateX(-Math.PI / 2);
	descartaveisGeom.push(geomPiso);
	const meshPiso = new THREE.Mesh(geomPiso, matPiso);
	meshPiso.name = 'quarto-piso';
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
	};

	const atualizar: ControladorGeometriaQuarto['atualizar'] = ({ t, expansao, opacidadePiso }) => {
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

		const selosAtivos = t > 0.018;
		meshSeloR.visible = true;
		grupoSelosTopo.visible = selosAtivos;
		if (selosAtivos) {
			const xEsqCentro = -BORDA_INTERNA - expansao - ESPESSURA_PAREDE * 0.5;
			const zFundoCentro = -BORDA_INTERNA - expansao - ESPESSURA_PAREDE * 0.5;
			const xDirCentro = BORDA_INTERNA + ESPESSURA_PAREDE * 0.5;
			seloTopoWFE.position.set(xEsqCentro, ySeloTopo, BORDA_INTERNA);
			seloTopoFEFD.position.set(-BORDA_INTERNA - expansao, ySeloTopo, zFundoCentro);
			seloTopoFDR.position.set(xDirCentro, ySeloTopo, -BORDA_INTERNA - expansao);
			const zOmbro = 0.5 - 0.34 * sWR;
			seloTopoR1.position.set(xDirCentro, ySeloTopo, zOmbro);
			seloTopoRW.position.set(xDirCentro, ySeloTopo, BORDA_INTERNA);
		}

		// Piso dinâmico (estende 0,012 sob as paredes e 0,07 na soleira da porta)
		const xPisoMin = -BORDA_INTERNA - expansao - 0.07;
		const xPisoMax = BORDA_INTERNA + 0.012;
		const zPisoMin = -BORDA_INTERNA - expansao - 0.012;
		const zPisoMax = BORDA_INTERNA + 0.012;
		meshPiso.scale.set(xPisoMax - xPisoMin, 1, zPisoMax - zPisoMin);
		meshPiso.position.set((xPisoMin + xPisoMax) * 0.5, -0.5, (zPisoMin + zPisoMax) * 0.5);

		meshPiso.visible = opacidadePiso > 0.002;
		const pisoOpaco = opacidadePiso >= 0.995;
		if (matPiso.depthWrite !== pisoOpaco) {
			matPiso.depthWrite = pisoOpaco;
			matPiso.transparent = !pisoOpaco;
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
		meshSeloR.visible = false;
		meshSeloR.removeFromParent();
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
		meshRCorpo.visible = true;
		meshRLamina.visible = true;
		meshW.castShadow = true;
		meshRCorpo.castShadow = true;
		meshRLamina.castShadow = true;
		if (meshSeloR.parent !== conteudoR) {
			conteudoR.add(meshSeloR);
		}
	};

	const destruir = (): void => {
		conteudoR.remove(meshSeloR);
		scene.remove(grupoSelosTopo);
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
