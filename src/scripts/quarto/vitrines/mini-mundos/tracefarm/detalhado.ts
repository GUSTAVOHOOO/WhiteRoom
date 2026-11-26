import * as THREE from 'three';
import {
	ABRIGO_POS_FRAC,
	ARVORE_POS_FRAC,
	COLMEIAS_POS_FRAC,
	H,
	PEDRAS_POS_FRAC,
	alturaTerreno,
} from './medidas';
import { criarAbrigo } from './pecas/abrigo';
import { criarAgua } from './pecas/agua';
import { criarArvore } from './pecas/arvore';
import { criarColmeia } from './pecas/colmeia';
import { criarPedra } from './pecas/pedra';
import { criarTerreno } from './pecas/terreno';
import { criarTrilha } from './pecas/trilha';
import { criarVegetacao } from './pecas/vegetacao';

export interface ResultadoTraceFarmDetalhado {
	readonly geomCorpo: THREE.BufferGeometry;
	readonly triangulos: number;
}

export interface ConstrutorTraceFarmDetalhado {
	readonly etapas: readonly (() => void)[];
	finalizar: () => ResultadoTraceFarmDetalhado;
	descartarParcial: () => void;
}

function normalizarParte(
	geoOrig: THREE.BufferGeometry,
	matriz: THREE.Matrix4,
	forcarFlat: boolean,
	corFallbackHex?: string,
): THREE.BufferGeometry {
	const geo = geoOrig.index ? geoOrig.toNonIndexed() : geoOrig.clone();
	if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
	geo.applyMatrix4(matriz);
	if (forcarFlat || !geo.getAttribute('normal')) {
		geo.computeVertexNormals();
	}
	if (!geo.getAttribute('color')) {
		const n = geo.getAttribute('position').count;
		const cores = new Float32Array(n * 3);
		const c = new THREE.Color(corFallbackHex ?? '#ffffff');
		for (let i = 0; i < n; i++) {
			cores[i * 3] = c.r;
			cores[i * 3 + 1] = c.g;
			cores[i * 3 + 2] = c.b;
		}
		geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
	}
	return geo;
}

function mesclarGeos(partes: THREE.BufferGeometry[]): THREE.BufferGeometry {
	let totalVerts = 0;
	for (const g of partes) {
		totalVerts += g.getAttribute('position').count;
	}
	const posDst = new Float32Array(totalVerts * 3);
	const normDst = new Float32Array(totalVerts * 3);
	const colDst = new Float32Array(totalVerts * 3);
	let off = 0;
	for (const g of partes) {
		const p = g.getAttribute('position');
		const n = g.getAttribute('normal');
		const c = g.getAttribute('color');
		const len = p.count * 3;
		posDst.set(p.array as Float32Array, off);
		normDst.set(n.array as Float32Array, off);
		colDst.set(c.array as Float32Array, off);
		off += len;
		g.dispose();
	}
	const out = new THREE.BufferGeometry();
	out.setAttribute('position', new THREE.BufferAttribute(posDst, 3));
	out.setAttribute('normal', new THREE.BufferAttribute(normDst, 3));
	out.setAttribute('color', new THREE.BufferAttribute(colDst, 3));
	out.computeBoundingBox();
	out.computeBoundingSphere();
	return out;
}

function coletarObjeto(
	obj: THREE.Object3D,
	escala: number,
	partesCorpo: THREE.BufferGeometry[],
): void {
	if (Math.abs(escala - 1) > 1e-4) {
		obj.scale.multiplyScalar(escala);
	}
	obj.updateMatrixWorld(true);
	const matsDescartar = new Set<THREE.Material>();
	const geosDescartar = new Set<THREE.BufferGeometry>();

	obj.traverse((no) => {
		if (!(no instanceof THREE.Mesh)) return;
		const mat = no.material;
		const forcarFlat =
			!Array.isArray(mat) &&
			'flatShading' in mat &&
			Boolean((mat as THREE.MeshStandardMaterial).flatShading);
		const corFallback = no.name === 'abrigo-janela-luz' ? '#FFF4D2' : undefined;
		partesCorpo.push(normalizarParte(no.geometry, no.matrixWorld, forcarFlat, corFallback));
		geosDescartar.add(no.geometry);
		if (Array.isArray(mat)) {
			for (const m of mat) matsDescartar.add(m);
		} else if (mat) {
			matsDescartar.add(mat);
		}
	});

	for (const g of geosDescartar) g.dispose();
	for (const m of matsDescartar) m.dispose();
}

/**
 * Constrói o Mini-mundo colorido aprovado da TraceFarm (ipê, colmeias, pedras, Casa do Mel,
 * terreno em 3 patamares, água, trilha e vegetação) em fatias curtas por rAF, fundindo tudo em
 * 1 malha opaca (reutilizando o material da Vitrine — 0 shaders extras e contagem estável de geometrias).
 */
export function criarConstrutorMiniMundoTraceFarmDetalhado(
	escalaH: number,
): ConstrutorTraceFarmDetalhado {
	const escala = escalaH / H;
	const partesCorpo: THREE.BufferGeometry[] = [];
	let geomCorpo: THREE.BufferGeometry | null = null;

	let meshesColTemp: THREE.Mesh[] = [];
	const etapas: Array<() => void> = [
		() => {
			coletarObjeto(criarTerreno({ modoCor: 'v0' }), escala, partesCorpo);
		},
		() => {
			coletarObjeto(criarAgua({ modoCor: 'v0' }), escala, partesCorpo);
		},
		() => {
			coletarObjeto(criarTrilha({ modoCor: 'v0' }), escala, partesCorpo);
		},
		() => {
			const arvore = criarArvore({ modoCor: 'v0' });
			const xArv = ARVORE_POS_FRAC.x * H;
			const zArv = ARVORE_POS_FRAC.z * H;
			arvore.position.set(xArv, alturaTerreno(xArv, zArv), zArv);
			coletarObjeto(arvore, escala, partesCorpo);
		},
		() => {
			const colBase = criarColmeia({ modoCor: 'v0', nome: 'colmeia-base' });
			colBase.traverse((n) => {
				if (n instanceof THREE.Mesh) meshesColTemp.push(n);
			});
		},
		() => {
			const mInst = new THREE.Matrix4();
			const qRot = new THREE.Quaternion();
			const vPos = new THREE.Vector3();
			const vEsc = new THREE.Vector3(escala, escala, escala);
			const eixoY = new THREE.Vector3(0, 1, 0);
			for (const cPos of COLMEIAS_POS_FRAC) {
				const cx = cPos.x * H;
				const cz = cPos.z * H;
				const cy = alturaTerreno(cx, cz);
				vPos.set(cx * escala, cy * escala, cz * escala);
				qRot.setFromAxisAngle(eixoY, cPos.rotY);
				mInst.compose(vPos, qRot, vEsc);
				for (const m of meshesColTemp) {
					m.updateMatrixWorld(true);
					const mTotal = mInst.clone().multiply(m.matrixWorld);
					partesCorpo.push(normalizarParte(m.geometry, mTotal, false));
				}
			}
			for (const m of meshesColTemp) {
				m.geometry.dispose();
				if (Array.isArray(m.material)) {
					for (const mt of m.material) mt.dispose();
				} else {
					m.material.dispose();
				}
			}
			meshesColTemp = [];
		},
		() => {
			const abrigo = criarAbrigo({ modoCor: 'v0' });
			const xAbr = ABRIGO_POS_FRAC.x * H;
			const zAbr = ABRIGO_POS_FRAC.z * H;
			abrigo.position.set(xAbr, alturaTerreno(xAbr, zAbr), zAbr);
			abrigo.rotation.y = ABRIGO_POS_FRAC.rotY;
			coletarObjeto(abrigo, escala, partesCorpo);
		},
		...PEDRAS_POS_FRAC.map((pPos) => () => {
			const pedra = criarPedra({
				modoCor: 'v0',
				escala: pPos.escala,
				semente: `tracefarm/${pPos.id}`,
				nome: pPos.id,
			});
			const px = pPos.x * H;
			const pz = pPos.z * H;
			pedra.position.set(px, alturaTerreno(px, pz), pz);
			pedra.rotation.y = pPos.rotY;
			coletarObjeto(pedra, escala, partesCorpo);
		}),
		() => {
			coletarObjeto(criarVegetacao({ modoCor: 'v0' }), escala, partesCorpo);
		},
		() => {
			geomCorpo = mesclarGeos(partesCorpo);
			partesCorpo.length = 0;
		},
	];

	return {
		etapas,
		finalizar(): ResultadoTraceFarmDetalhado {
			if (!geomCorpo) {
				geomCorpo = mesclarGeos(partesCorpo);
				partesCorpo.length = 0;
			}
			const triangulos = Math.round(geomCorpo.getAttribute('position').count / 3);
			const res: ResultadoTraceFarmDetalhado = { geomCorpo, triangulos };
			geomCorpo = null;
			return res;
		},
		descartarParcial(): void {
			for (const g of partesCorpo) g.dispose();
			partesCorpo.length = 0;
			for (const m of meshesColTemp) {
				m.geometry.dispose();
				if (Array.isArray(m.material)) {
					for (const mt of m.material) mt.dispose();
				} else {
					m.material.dispose();
				}
			}
			meshesColTemp = [];
			geomCorpo?.dispose();
			geomCorpo = null;
		},
	};
}
