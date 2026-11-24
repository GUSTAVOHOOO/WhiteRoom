import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import rSvgRaw from '../../assets/logo/perfis/r.svg?raw';
import wSvgRaw from '../../assets/logo/perfis/w.svg?raw';
import { ESCALA_SVG, ESPESSURA_PAREDE, SEGMENTOS_CURVA_R } from '../splash/cena/constantes';
import { POSICOES_FINAIS, type PecasCubo } from '../splash/cena/pecas';
import { BORDA_INTERNA, clamp01 } from './cinematica';
import { PARAMETROS_P1, type PresetSalaP1 } from './parametros';

export const PORTA_LARGURA = 0.26; // z: -0.105 .. +0.155
export const PORTA_ALTURA = 0.675; // y: -0.500 .. +0.175
export const PORTA_RAZAO_HW = PORTA_ALTURA / PORTA_LARGURA;

export const JANELA_LARGURA = 0.38; // x: -0.190 .. +0.190
export const JANELA_ALTURA = 0.3; // y: +0.025 .. +0.325
export const JANELA_RAZAO_WH = JANELA_LARGURA / JANELA_ALTURA;

// Layout das 6 Vitrines (régua de escala, briefing-r3b.md) em metros a partir do canto do fundo (0, 0):
// Cada vitrine: 1,15 m largura × 0,90 m prof. × 1,75 m altura total (base 0,95 m + vidro 0,80 m).
// Passagem mínima entre todas as duplas ≥ 1,65 m (meta ≥ 1,5 m) e primeiro plano amplo vazio.
export interface SpecVitrineMetrica {
	id: string;
	rotulo: string;
	uMetros: number;
	vMetros: number;
	rotY: number;
}

export const DIMENSOES_VITRINE_M = {
	largura: 1.15,
	profundidade: 0.9,
	alturaBase: 0.95,
	alturaVidro: 0.8,
	alturaTotal: 1.75,
} as const;

export const LAYOUT_VITRINES_M: readonly SpecVitrineMetrica[] = [
	{ id: 'obra-1', rotulo: 'Obra 1', uMetros: 1.9, vMetros: 4.7, rotY: Math.PI / 2 },
	{ id: 'obra-2', rotulo: 'Obra 2', uMetros: 1.8, vMetros: 1.9, rotY: Math.PI / 4 },
	{ id: 'obra-3', rotulo: 'Obra 3', uMetros: 4.6, vMetros: 1.8, rotY: 0 },
	{ id: 'obra-4', rotulo: 'Obra 4', uMetros: 7.4, vMetros: 1.9, rotY: 0 },
	{ id: 'obra-5', rotulo: '5ª Obra', uMetros: 4.7, vMetros: 4.6, rotY: Math.PI / 4 },
	{ id: 'obra-casa', rotulo: 'Obra da casa', uMetros: 1.9, vMetros: 7.5, rotY: Math.PI / 2 },
];

export function mapearLinearPorTrechos(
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

const FE_Z_ORIG = [-0.5, -BORDA_INTERNA, -0.105, 0.155, BORDA_INTERNA] as const;
const FD_X_ORIG = [-BORDA_INTERNA, -0.19, 0.19, BORDA_INTERNA, 0.4992] as const;

export function mapearPontoFundoEsquerda(
	x0: number,
	y0: number,
	z0: number,
	expansao: number,
	kPorta: number,
): [number, number, number] {
	if (expansao <= 1e-7) return [x0, y0, z0];
	const destZ = [
		-0.5 - expansao,
		-BORDA_INTERNA - expansao,
		-0.105 - kPorta * expansao,
		0.155 - kPorta * expansao,
		BORDA_INTERNA,
	];
	return [x0 - expansao, y0, mapearLinearPorTrechos(z0, FE_Z_ORIG, destZ)];
}

export function mapearPontoFundoDireita(
	x0: number,
	y0: number,
	z0: number,
	expansao: number,
	kJanela: number,
): [number, number, number] {
	if (expansao <= 1e-7) return [x0, y0, z0];
	const destX = [
		-BORDA_INTERNA - expansao,
		-0.19 - kJanela * expansao,
		0.19 - kJanela * expansao,
		BORDA_INTERNA,
		0.4992,
	];
	return [mapearLinearPorTrechos(x0, FD_X_ORIG, destX), y0, z0 - expansao];
}

export interface ControladorGeometriaSala {
	atualizar: (opts: {
		t: number;
		expansao: number;
		preset: PresetSalaP1;
		projetorFinoAtivo: boolean;
		fatorProjetorFino: number;
		vitrinesVisiveis: boolean;
		opacidadeVitrines: number;
	}) => void;
	medirAberturas: (expansao: number, preset: PresetSalaP1) => {
		portaLargura: number;
		portaAltura: number;
		portaErroRazaoPct: number;
		janelaLargura: number;
		janelaAltura: number;
		janelaErroRazaoPct: number;
	};
	obterCentrosVitrinesMundo: (expansao: number, preset: PresetSalaP1) => Array<{
		spec: SpecVitrineMetrica;
		centro: THREE.Vector3;
		topo: THREE.Vector3;
		base: THREE.Vector3;
		passagemMinMetros: number;
	}>;
	destruir: () => void;
}

function extrudarSvgPuro(svgRaw: string, curveSegments: number): THREE.BufferGeometry {
	const loader = new SVGLoader();
	const parsed = loader.parse(svgRaw);
	const shapes: THREE.Shape[] = [];
	for (const p of parsed.paths) {
		shapes.push(...p.toShapes());
	}
	const geom = new THREE.ExtrudeGeometry(shapes, {
		depth: ESPESSURA_PAREDE / ESCALA_SVG,
		bevelEnabled: false,
		curveSegments,
	});
	geom.scale(ESCALA_SVG, ESCALA_SVG, ESCALA_SVG);
	geom.rotateX(Math.PI);
	return geom;
}

/**
 * Gerencia:
 * 1. Expansão contínua da sala ancorada na quina frontal (+0,5, +0,5) preservando
 *    exatamente a proporção da porta e da janela (0,00% de distorção).
 * 2. Selos anti-fresta na face ocre do R e nas 5 emendas coplanares do topo branco (item 5).
 * 3. Projetores finos invisíveis (layer 1, só shadowMap) de W e R com o perfil real dos SVGs.
 * 4. Régua opcional das 6 Vitrines em escala humana real (?vitrines).
 */
export function criarControladorGeometriaSala(opts: {
	scene: THREE.Scene;
	pecas: PecasCubo;
	matR: THREE.Material;
	matTopoSelo: THREE.Material;
	matPedestalVitrine: THREE.Material;
}): ControladorGeometriaSala {
	const { scene, pecas, matR, matTopoSelo, matPedestalVitrine } = opts;
	const descartaveisGeom: THREE.BufferGeometry[] = [];
	const descartaveisMat: THREE.Material[] = [];

	const meshFE = pecas.quarto.getObjectByName('malha-fundo-esquerda') as THREE.Mesh;
	const meshFD = pecas.quarto.getObjectByName('malha-fundo-direita') as THREE.Mesh;
	const meshW = pecas.w.getObjectByName('malha-w') as THREE.Mesh;
	const meshRCorpo = pecas.r.getObjectByName('malha-r-corpo') as THREE.Mesh;
	const meshRLamina = pecas.r.getObjectByName('malha-r-quina') as THREE.Mesh;

	const posFEAttr = meshFE.geometry.getAttribute('position') as THREE.BufferAttribute;
	const posFDAttr = meshFD.geometry.getAttribute('position') as THREE.BufferAttribute;
	const origFE = new Float32Array(posFEAttr.array as Float32Array);
	const origFD = new Float32Array(posFDAttr.array as Float32Array);

	// === 1. Selos anti-fresta (item 5 do briefing-r3: elimina pontilhado nas emendas coplanares) ===
	// 1a. Selo ocre sobre a emenda vertical z = +0,365 entre malha-r-corpo e malha-r-quina
	// Usa polygonOffset negativo para cobrir exclusivamente a fresta T-junction sem z-fighting.
	const matSeloOcreR = new THREE.MeshBasicMaterial({
		color: 0xcd9016,
		polygonOffset: true,
		polygonOffsetFactor: -1.5,
		polygonOffsetUnits: -1.5,
	});
	descartaveisMat.push(matSeloOcreR);
	const geomSeloR = new THREE.PlaneGeometry(0.014, 0.996);
	geomSeloR.rotateY(Math.PI / 2);
	geomSeloR.translate(0.5, 0, BORDA_INTERNA);
	descartaveisGeom.push(geomSeloR);
	const meshSeloR = new THREE.Mesh(geomSeloR, matSeloOcreR);
	meshSeloR.name = 'p1-selo-ocre-r';
	meshSeloR.castShadow = false;
	meshSeloR.receiveShadow = false;
	meshSeloR.visible = false;
	const conteudoR = pecas.r.getObjectByName('peca-r-conteudo') ?? pecas.r;
	conteudoR.add(meshSeloR);

	// 1b. Selos coplanares do topo branco (y = +0,500 com polygonOffset negativo sobre as 5 junções)
	const grupoSelosTopo = new THREE.Group();
	grupoSelosTopo.name = 'p1-selos-topo';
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

	// === 2. Projetores finos invisíveis (layer 1: só shadowMap, nunca renderizados pela câmera) ===
	const matSombraPuro = new THREE.MeshBasicMaterial({ color: 0x000000 });
	descartaveisMat.push(matSombraPuro);

	// Projetor W: pivot em (x = +0,5, y = 0, z = +BORDA_INTERNA), local x ∈ [-1, 0], z ∈ [0, +ESPESSURA_PAREDE]
	const geomProjW = extrudarSvgPuro(wSvgRaw, 12);
	// Após extrudarSvgPuro: X ∈ [0, 1], Y ∈ [-1, 0], Z ∈ [-0.135, 0]
	// Queremos local X ∈ [-1, 0], Y ∈ [-0.5, +0.5], Z ∈ [0, +0.135]
	geomProjW.translate(-1.0, 0.5, ESPESSURA_PAREDE);
	// Estende 0,008 abaixo da base do piso para eliminar qualquer vazamento no rodapé
	{
		const p = geomProjW.getAttribute('position') as THREE.BufferAttribute;
		for (let i = 0; i < p.count; i++) {
			if (p.getY(i) < -0.495) p.setY(i, -0.508);
		}
		p.needsUpdate = true;
	}
	descartaveisGeom.push(geomProjW);
	const meshProjW = new THREE.Mesh(geomProjW, matSombraPuro);
	meshProjW.name = 'p1-projetor-w';
	meshProjW.position.set(0.5, 0, BORDA_INTERNA);
	meshProjW.castShadow = true;
	meshProjW.receiveShadow = false;
	meshProjW.layers.set(1);
	meshProjW.visible = false;
	scene.add(meshProjW);

	// Projetor R: pivot em (x = +BORDA_INTERNA, y = 0, z = +0,5), local x ∈ [0, +0.135], z ∈ [-1, 0]
	const geomProjR = extrudarSvgPuro(rSvgRaw, SEGMENTOS_CURVA_R);
	// Após extrudarSvgPuro: X ∈ [0, 1], Y ∈ [-1, 0], Z ∈ [-0.135, 0]
	// rotateY(PI/2): (x,y,z) → (z, y, -x) ⇒ X ∈ [-0.135, 0], Y ∈ [-1, 0], Z ∈ [-1, 0]
	geomProjR.rotateY(Math.PI / 2);
	geomProjR.translate(ESPESSURA_PAREDE, 0.5, 0);
	{
		const p = geomProjR.getAttribute('position') as THREE.BufferAttribute;
		for (let i = 0; i < p.count; i++) {
			if (p.getY(i) < -0.495) p.setY(i, -0.508);
		}
		p.needsUpdate = true;
	}
	descartaveisGeom.push(geomProjR);
	const meshProjR = new THREE.Mesh(geomProjR, matSombraPuro);
	meshProjR.name = 'p1-projetor-r';
	meshProjR.position.set(BORDA_INTERNA, 0, 0.5);
	meshProjR.castShadow = true;
	meshProjR.receiveShadow = false;
	meshProjR.layers.set(1);
	meshProjR.visible = false;
	scene.add(meshProjR);

	// === 3. Régua das 6 Vitrines (?vitrines) ===
	const grupoVitrines = new THREE.Group();
	grupoVitrines.name = 'p1-vitrines';
	grupoVitrines.visible = false;

	const geomBase = new THREE.BoxGeometry(
		DIMENSOES_VITRINE_M.largura,
		DIMENSOES_VITRINE_M.alturaBase,
		DIMENSOES_VITRINE_M.profundidade,
	);
	geomBase.translate(0, DIMENSOES_VITRINE_M.alturaBase / 2, 0);
	const geomVidro = new THREE.BoxGeometry(
		DIMENSOES_VITRINE_M.largura * 0.96,
		DIMENSOES_VITRINE_M.alturaVidro,
		DIMENSOES_VITRINE_M.profundidade * 0.96,
	);
	geomVidro.translate(
		0,
		DIMENSOES_VITRINE_M.alturaBase + DIMENSOES_VITRINE_M.alturaVidro / 2,
		0,
	);
	const geomArestasVidro = new THREE.EdgesGeometry(geomVidro);
	const geomArestasBase = new THREE.EdgesGeometry(geomBase);
	// Bloco escultórico neutro dentro do vidro (só para leitura imediata de escala)
	const geomObra = new THREE.BoxGeometry(0.42, 0.44, 0.36);
	geomObra.translate(0, DIMENSOES_VITRINE_M.alturaBase + 0.24, 0);
	descartaveisGeom.push(geomBase, geomVidro, geomArestasVidro, geomArestasBase, geomObra);

	const matVidro = new THREE.MeshBasicMaterial({
		color: 0xdce7ee,
		transparent: true,
		opacity: 0.26,
		depthWrite: false,
		side: THREE.DoubleSide,
	});
	const matLinhaVidro = new THREE.LineBasicMaterial({
		color: 0x3b4248,
		transparent: true,
		opacity: 0.52,
	});
	const matLinhaBase = new THREE.LineBasicMaterial({
		color: 0x4b4a46,
		transparent: true,
		opacity: 0.36,
	});
	const matObra = new THREE.MeshBasicMaterial({
		color: 0x7e7d78,
		transparent: true,
		opacity: 1,
	});
	descartaveisMat.push(matVidro, matLinhaVidro, matLinhaBase, matObra);

	const nosVitrines: THREE.Group[] = [];
	for (const spec of LAYOUT_VITRINES_M) {
		const g = new THREE.Group();
		g.name = `vitrine-${spec.id}`;
		const mBase = new THREE.Mesh(geomBase, matPedestalVitrine);
		mBase.castShadow = true;
		mBase.receiveShadow = true;
		const mObra = new THREE.Mesh(geomObra, matObra);
		mObra.castShadow = false;
		mObra.receiveShadow = false;
		const mVidro = new THREE.Mesh(geomVidro, matVidro);
		mVidro.renderOrder = 3;
		const lBase = new THREE.LineSegments(geomArestasBase, matLinhaBase);
		const lVidro = new THREE.LineSegments(geomArestasVidro, matLinhaVidro);
		lVidro.renderOrder = 4;
		g.add(mBase, mObra, mVidro, lBase, lVidro);
		grupoVitrines.add(g);
		nosVitrines.push(g);
	}
	scene.add(grupoVitrines);

	let ultimaExpansao = -1;
	let ultimoKP = -1;
	let ultimoKJ = -1;

	const atualizarParedesFundo = (expansao: number, kPorta: number, kJanela: number): void => {
		if (
			Math.abs(expansao - ultimaExpansao) < 1e-7 &&
			kPorta === ultimoKP &&
			kJanela === ultimoKJ
		) {
			return;
		}
		ultimaExpansao = expansao;
		ultimoKP = kPorta;
		ultimoKJ = kJanela;

		// Atualiza malha-fundo-esquerda preservando 100% da proporção da porta
		for (let i = 0; i < posFEAttr.count; i++) {
			const idx = i * 3;
			const [nx, ny, nz] = mapearPontoFundoEsquerda(
				origFE[idx],
				origFE[idx + 1],
				origFE[idx + 2],
				expansao,
				kPorta,
			);
			posFEAttr.setXYZ(i, nx, ny, nz);
		}
		posFEAttr.needsUpdate = true;
		meshFE.geometry.computeBoundingBox();
		meshFE.geometry.computeBoundingSphere();

		// Atualiza malha-fundo-direita preservando 100% da proporção da janela
		for (let i = 0; i < posFDAttr.count; i++) {
			const idx = i * 3;
			const [nx, ny, nz] = mapearPontoFundoDireita(
				origFD[idx],
				origFD[idx + 1],
				origFD[idx + 2],
				expansao,
				kJanela,
			);
			posFDAttr.setXYZ(i, nx, ny, nz);
		}
		posFDAttr.needsUpdate = true;
		meshFD.geometry.computeBoundingBox();
		meshFD.geometry.computeBoundingSphere();
	};

	const obterCentrosVitrinesMundo = (expansao: number, preset: PresetSalaP1) => {
		const uPorMetro = preset.hOlhosFinal / PARAMETROS_P1.alturaOlhosMetros;
		const bMin = -BORDA_INTERNA - expansao;
		const bMax = BORDA_INTERNA;
		const margem = 0.62 * uPorMetro;
		const maxCoord = bMax - margem;

		const centros = LAYOUT_VITRINES_M.map((spec) => {
			const x = Math.min(maxCoord, bMin + spec.uMetros * uPorMetro);
			const z = Math.min(maxCoord, bMin + spec.vMetros * uPorMetro);
			return {
				spec,
				x,
				z,
			};
		});

		return centros.map((item, idx) => {
			let minDistM = Infinity;
			for (let j = 0; j < centros.length; j++) {
				if (j === idx) continue;
				const dxM = (item.x - centros[j].x) / uPorMetro;
				const dzM = (item.z - centros[j].z) / uPorMetro;
				// Desconta a maior largura da vitrine (1,15 m) como estimativa conservadora de passagem
				const passagem = Math.hypot(dxM, dzM) - DIMENSOES_VITRINE_M.largura;
				if (passagem < minDistM) minDistM = passagem;
			}
			const hMetade = (DIMENSOES_VITRINE_M.alturaTotal * 0.5) * uPorMetro;
			const hTotal = DIMENSOES_VITRINE_M.alturaTotal * uPorMetro;
			return {
				spec: item.spec,
				centro: new THREE.Vector3(item.x, -0.5 + hMetade, item.z),
				topo: new THREE.Vector3(item.x, -0.5 + hTotal, item.z),
				base: new THREE.Vector3(item.x, -0.5, item.z),
				passagemMinMetros: Number(minDistM.toFixed(2)),
			};
		});
	};

	const atualizar: ControladorGeometriaSala['atualizar'] = ({
		t,
		expansao,
		preset,
		projetorFinoAtivo,
		fatorProjetorFino,
		vitrinesVisiveis,
		opacidadeVitrines,
	}) => {
		// 1. Paredes do fundo
		atualizarParedesFundo(expansao, preset.kPorta, preset.kJanela);

		// 2. Paredes W e R acompanham a expansão ancoradas na quina frontal (+0,5, +0,5)
		const sWR = 1 + expansao;
		pecas.w.scale.set(sWR, 1, 1);
		pecas.w.position.set(POSICOES_FINAIS.w.x - 0.5 * expansao, POSICOES_FINAIS.w.y, POSICOES_FINAIS.w.z);
		pecas.r.scale.set(1, 1, sWR);
		pecas.r.position.set(POSICOES_FINAIS.r.x, POSICOES_FINAIS.r.y, POSICOES_FINAIS.r.z - 0.5 * expansao);

		// 3. Selos anti-fresta (desligados em t=0 para preservar 0% pixelmatch com a splash)
		const selosAtivos = t > 0.018;
		meshSeloR.visible = selosAtivos;
		grupoSelosTopo.visible = selosAtivos;
		if (selosAtivos) {
			const xEsqCentro = -BORDA_INTERNA - expansao - ESPESSURA_PAREDE * 0.5;
			const zFundoCentro = -BORDA_INTERNA - expansao - ESPESSURA_PAREDE * 0.5;
			const xDirCentro = BORDA_INTERNA + ESPESSURA_PAREDE * 0.5;
			seloTopoWFE.position.set(xEsqCentro, ySeloTopo, BORDA_INTERNA);
			seloTopoFEFD.position.set(-BORDA_INTERNA - expansao, ySeloTopo, zFundoCentro);
			seloTopoFDR.position.set(xDirCentro, ySeloTopo, -BORDA_INTERNA - expansao);
			// Emenda entre meshRCorpo e meshRTopoContinuo em z = 0,5 - 0,34 * sWR (0,16 em E=0)
			const zOmbro = 0.5 - 0.34 * sWR;
			seloTopoR1.position.set(xDirCentro, ySeloTopo, zOmbro);
			seloTopoRW.position.set(xDirCentro, ySeloTopo, BORDA_INTERNA);
		}

		// 4. Projetores finos de W e R (t >= projetorTrocaS quando modo fino está ativo)
		const usarProjetorSeparado = projetorFinoAtivo && t >= PARAMETROS_P1.projetorTrocaS;
		meshW.castShadow = !usarProjetorSeparado;
		meshRCorpo.castShadow = !usarProjetorSeparado;
		meshRLamina.castShadow = !usarProjetorSeparado;
		meshProjW.visible = usarProjetorSeparado;
		meshProjR.visible = usarProjetorSeparado;
		if (usarProjetorSeparado) {
			const espAtual = THREE.MathUtils.lerp(
				ESPESSURA_PAREDE,
				PARAMETROS_P1.espessuraProjetorFino,
				clamp01(fatorProjetorFino),
			);
			const fEsp = espAtual / ESPESSURA_PAREDE;
			meshProjW.scale.set(sWR, 1, fEsp);
			meshProjR.scale.set(fEsp, 1, sWR);
		}

		// 5. Régua das 6 Vitrines (?vitrines)
		const opV = vitrinesVisiveis ? clamp01(opacidadeVitrines) : 0;
		grupoVitrines.visible = opV > 0.01;
		if (grupoVitrines.visible) {
			const uPorMetro = preset.hOlhosFinal / PARAMETROS_P1.alturaOlhosMetros;
			const centros = obterCentrosVitrinesMundo(expansao, preset);
			matVidro.opacity = 0.26 * opV;
			matLinhaVidro.opacity = 0.52 * opV;
			matLinhaBase.opacity = 0.36 * opV;
			matObra.opacity = opV;
			for (let i = 0; i < nosVitrines.length; i++) {
				const no = nosVitrines[i];
				const c = centros[i];
				no.position.set(c.base.x, -0.5, c.base.z);
				no.rotation.set(0, c.spec.rotY, 0);
				no.scale.setScalar(uPorMetro);
			}
		}
	};

	const medirAberturas: ControladorGeometriaSala['medirAberturas'] = (expansao, preset) => {
		const [, yP0, zP0] = mapearPontoFundoEsquerda(-BORDA_INTERNA, -0.5, -0.105, expansao, preset.kPorta);
		const [, yP1, zP1] = mapearPontoFundoEsquerda(-BORDA_INTERNA, 0.175, 0.155, expansao, preset.kPorta);
		const pL = Math.abs(zP1 - zP0);
		const pA = Math.abs(yP1 - yP0);
		const pErro = Math.abs(pA / pL - PORTA_RAZAO_HW) / PORTA_RAZAO_HW * 100;

		const [xJ0, yJ0] = mapearPontoFundoDireita(-0.19, 0.025, -BORDA_INTERNA, expansao, preset.kJanela);
		const [xJ1, yJ1] = mapearPontoFundoDireita(0.19, 0.325, -BORDA_INTERNA, expansao, preset.kJanela);
		const jL = Math.abs(xJ1 - xJ0);
		const jA = Math.abs(yJ1 - yJ0);
		const jErro = Math.abs(jL / jA - JANELA_RAZAO_WH) / JANELA_RAZAO_WH * 100;

		return {
			portaLargura: Number(pL.toFixed(5)),
			portaAltura: Number(pA.toFixed(5)),
			portaErroRazaoPct: Number(pErro.toFixed(4)),
			janelaLargura: Number(jL.toFixed(5)),
			janelaAltura: Number(jA.toFixed(5)),
			janelaErroRazaoPct: Number(jErro.toFixed(4)),
		};
	};

	const destruir = (): void => {
		for (const g of descartaveisGeom) g.dispose();
		for (const m of descartaveisMat) m.dispose();
	};

	return {
		atualizar,
		medirAberturas,
		obterCentrosVitrinesMundo,
		destruir,
	};
}
