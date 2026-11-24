import * as THREE from 'three';

/**
 * Paleta v0 oficial da TraceFarm (docs/pranchas/tracefarm.md):
 * 6 famílias × 3 degraus [claro, médio, escuro] + acento #FFE100 + luz #FFF4D2 = 20 cores-base.
 */
export const PALETA_V0 = {
	folhagemOliva: ['#bcbe63', '#8fa255', '#658649'] as const,
	passaporteMata: ['#466f49', '#27553b', '#0b3c2d'] as const,
	melMadeira: ['#eecb4e', '#dca833', '#c1842b'] as const,
	terraCorte: ['#c39965', '#ab7649', '#8d5639'] as const,
	pedraAbrigo: ['#d8d0c1', '#b5b1a3', '#939386'] as const,
	aguaNascente: ['#9bc6d1', '#7aaabd', '#5d89a5'] as const,
	acento: '#FFE100',
	luz: '#FFF4D2',
} as const;

/** Cores de palco, base, vidro e modos de inspeção */
export const CORES_PALCO = {
	fundo: '#FAFAF8',
	piso: '#F5F3EE',
	baseBranca: '#FDFCF9', // branco quente de galeria (L >= 0,90 na frente sob a luz oficial)
	basePlaqueta: '#E9E4D9',
	basePlaquetaLetra: '#7A756B',
	casaCaiada: '#F2EEE4', // reboco caiado quase branco da Casa do Mel (R03)
	vidroPainel: '#EEF4F6',
	vidroAresta: '#98ACB6',
	vidroArestaCinza: '#9DA2A6',
	cinzaUnico: '#CFCFC9',
	silhuetaPreta: '#111211',
	sombraChao: '#3B4C5E',
	sombraTampo: '#27553B',
	sombraTampoCinza: '#40454A',
} as const;

/** Cores de identificação para o gate (?cor=id) — sem iluminação */
export const CORES_ID = {
	fundo: '#000000',
	miniMundo: '#204080',
	trilha: '#FF00FF',
	acento: '#FFFF00',
	passaporte: '#00AA66',
	base: '#404040',
} as const;

export type ModoCor = 'v0' | 'cinza' | 'silhueta' | 'id';
export type CategoriaId = 'miniMundo' | 'trilha' | 'acento' | 'passaporte' | 'base';

export interface OpcoesMaterial {
	modoCor: ModoCor;
	categoriaId?: CategoriaId;
	/** Em modo v0, usar vertexColors para reduzir chamadas de desenho mantendo 1 cor por face/peça */
	vertexColors?: boolean;
	corUnica?: string;
}

/**
 * Material para natureza (árvore, terreno, água, pedra, vegetação):
 * flatShading: true sempre (exceto silhueta/id unlit).
 */
export function criarMaterialNatureza(opcoes: OpcoesMaterial): THREE.Material {
	if (opcoes.modoCor === 'silhueta') {
		return new THREE.MeshBasicMaterial({ color: CORES_PALCO.silhuetaPreta });
	}
	if (opcoes.modoCor === 'id') {
		if (opcoes.vertexColors && !opcoes.categoriaId) {
			return new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true });
		}
		const hex = CORES_ID[opcoes.categoriaId ?? 'miniMundo'];
		return new THREE.MeshBasicMaterial({ color: hex });
	}
	if (opcoes.modoCor === 'cinza') {
		return new THREE.MeshStandardMaterial({
			color: CORES_PALCO.cinzaUnico,
			flatShading: true,
			roughness: 0.9,
			metalness: 0.0,
		});
	}
	return new THREE.MeshStandardMaterial({
		color: opcoes.vertexColors ? '#ffffff' : (opcoes.corUnica ?? PALETA_V0.folhagemOliva[1]),
		vertexColors: Boolean(opcoes.vertexColors),
		flatShading: true,
		roughness: 0.88,
		metalness: 0.0,
	});
}

/**
 * Material para objeto fabricado (colmeia, Casa do Mel, marcos, passaporte):
 * liso (flatShading: false com normais planas por face de chanfro).
 */
export function criarMaterialFabricado(opcoes: OpcoesMaterial): THREE.Material {
	if (opcoes.modoCor === 'silhueta') {
		return new THREE.MeshBasicMaterial({ color: CORES_PALCO.silhuetaPreta });
	}
	if (opcoes.modoCor === 'id') {
		if (opcoes.vertexColors && !opcoes.categoriaId) {
			return new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true });
		}
		const hex = CORES_ID[opcoes.categoriaId ?? 'miniMundo'];
		return new THREE.MeshBasicMaterial({ color: hex });
	}
	if (opcoes.modoCor === 'cinza') {
		return new THREE.MeshStandardMaterial({
			color: CORES_PALCO.cinzaUnico,
			flatShading: false,
			roughness: 0.78,
			metalness: 0.02,
		});
	}
	return new THREE.MeshStandardMaterial({
		color: opcoes.vertexColors ? '#ffffff' : (opcoes.corUnica ?? PALETA_V0.melMadeira[1]),
		vertexColors: Boolean(opcoes.vertexColors),
		flatShading: false,
		roughness: 0.74,
		metalness: 0.03,
	});
}

/**
 * Material para plano luminoso da janela da Casa do Mel (#FFF4D2).
 */
export function criarMaterialLuzJanela(modoCor: ModoCor): THREE.Material {
	if (modoCor === 'silhueta') {
		return new THREE.MeshBasicMaterial({ color: CORES_PALCO.silhuetaPreta });
	}
	if (modoCor === 'id') {
		return new THREE.MeshBasicMaterial({ color: CORES_ID.miniMundo });
	}
	if (modoCor === 'cinza') {
		return new THREE.MeshStandardMaterial({
			color: '#E6E6E0',
			emissive: '#D8D8D2',
			emissiveIntensity: 0.18,
			roughness: 0.65,
			metalness: 0.0,
		});
	}
	return new THREE.MeshStandardMaterial({
		color: PALETA_V0.luz,
		emissive: '#FFEBB3',
		emissiveIntensity: 0.28,
		roughness: 0.6,
		metalness: 0.0,
	});
}
