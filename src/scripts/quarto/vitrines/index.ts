import * as THREE from 'three';
import { smootherstep } from '../camera';
import type { EstadoLuz } from '../luz';
import type { UniformesLuzQuarto } from '../materiais';
import {
	calcularPosicaoEntradaSemColisao,
	COMPOSICAO_C,
	obterPosicoesComposicaoC,
} from './composicao';
import {
	clonarEstadoLuzVitrines,
	criarEstadoLuzVitrinesPadrao,
	criarMaterialBarrasVidro,
	type EstadoLuzVitrines,
} from './luz';
import {
	calcularRotYFrente,
	MAPA_ESPECIFICACOES_OBRAS,
	U_POR_METRO,
	type IdObra,
} from './medidas';
import {
	criarMaterialVidroCompartilhado,
	criarVitrine,
	type CaixaObb2D,
	type InstanciaVitrine,
	type MateriaisCompartilhadosVitrines,
} from './vitrine';

export type ModoSabotagemVitrines =
	| 'nenhuma'
	| 'sem-sombra-contato'
	| 'base-flutuando-3cm'
	| 'luz-propria-3x'
	| 'obra-atras-da-outra';

export interface OpcoesCriarConjuntoVitrines {
	estadoLuz: EstadoLuz;
	futuras?: boolean;
	luzVitrines?: EstadoLuzVitrines;
	largura?: number;
	altura?: number;
}

export interface ConjuntoVitrinesQuarto {
	readonly grupo: THREE.Group;
	readonly instancias: Record<IdObra, InstanciaVitrine>;
	readonly uniformesLuz: readonly UniformesLuzQuarto[];
	readonly elementoHtmlObras: HTMLElement | null;
	obterAtivas: () => InstanciaVitrine[];
	definirFuturas: (futuras: boolean) => boolean;
	obterFuturas: () => boolean;
	definirLuzVitrines: (novoEstado: EstadoLuzVitrines) => void;
	obterLuzVitrines: () => EstadoLuzVitrines;
	definirSabotagem: (modo: ModoSabotagemVitrines) => boolean;
	obterSabotagem: () => ModoSabotagemVitrines;
	atualizarEntrada: (opts: {
		t: number;
		expansaoQuarto: number;
		bordaMinInterna: number;
		bordaMaxInterna: number;
		largura: number;
		altura: number;
		direcaoSol: THREE.Vector3;
	}) => boolean;
	atualizarQuadroMiniMundos: (tempoSeg: number, obraEmFoco: IdObra | null) => void;
	destruir: () => void;
}

// Janela suave de entrada das Vitrines (invisíveis até 0,96 s → 0% em t=0 e 0 furos na parede)
const VITRINES_ENTRADA_INICIO_S = 0.96;
const VITRINES_ENTRADA_FIM_S = 1.44;

function criarListaHtmlObras(): HTMLElement | null {
	if (typeof document === 'undefined' || !document.body) return null;
	const existente = document.querySelector<HTMLElement>('[data-quarto-obras]');
	if (existente) existente.remove();

	const nav = document.createElement('nav');
	nav.setAttribute('data-quarto-obras', '1');
	nav.setAttribute('aria-label', 'Obras no Quarto');
	nav.style.position = 'fixed';
	nav.style.width = '1px';
	nav.style.height = '1px';
	nav.style.overflow = 'hidden';
	nav.style.clipPath = 'inset(50%)';
	nav.style.whiteSpace = 'nowrap';
	nav.style.pointerEvents = 'none';

	const ul = document.createElement('ul');
	nav.appendChild(ul);
	document.body.appendChild(nav);
	return nav;
}

function sincronizarListaHtmlObras(nav: HTMLElement | null, ativas: readonly InstanciaVitrine[]): void {
	if (!nav) return;
	const ul = nav.querySelector('ul');
	if (!ul) return;
	ul.innerHTML = '';
	for (const inst of ativas) {
		const li = document.createElement('li');
		li.dataset.obraId = inst.spec.id;
		li.dataset.tipo = inst.spec.tipo;
		li.textContent = inst.spec.nome;
		ul.appendChild(li);
	}
}

export function criarConjuntoVitrinesQuarto(
	opcoes: OpcoesCriarConjuntoVitrines,
): ConjuntoVitrinesQuarto {
	const grupo = new THREE.Group();
	grupo.name = 'quarto-vitrines';

	const estadoLuzVitrines = opcoes.luzVitrines
		? clonarEstadoLuzVitrines(opcoes.luzVitrines)
		: criarEstadoLuzVitrinesPadrao();

	let futurasAtivas = Boolean(opcoes.futuras);
	let sabotagemAtual: ModoSabotagemVitrines = 'nenhuma';
	let ultimaAssinaturaSombra = '';

	// Materiais compartilhados globalmente entre todas as Vitrines (corte drástico de trocas de estado WebGL)
	const compartilhados: MateriaisCompartilhadosVitrines = {
		barras: criarMaterialBarrasVidro(opcoes.estadoLuz),
		vidro: criarMaterialVidroCompartilhado({
			direcaoSol: opcoes.estadoLuz.direcaoSol,
		}),
	};

	const instancias = {} as Record<IdObra, InstanciaVitrine>;
	const uniformesLuz: UniformesLuzQuarto[] = [];

	for (const pos of COMPOSICAO_C) {
		const spec = MAPA_ESPECIFICACOES_OBRAS[pos.obraId];
		const inst = criarVitrine({
			spec,
			alturaPedestalM: pos.alturaPedestalM,
			estadoLuz: opcoes.estadoLuz,
			luzPropria: estadoLuzVitrines.porObra[pos.obraId],
			compartilhados,
		});
		inst.grupo.visible = false;
		grupo.add(inst.grupo);
		instancias[pos.obraId] = inst;
		uniformesLuz.push(...inst.uniformesLuz);
	}

	const elementoHtmlObras = criarListaHtmlObras();

	const aplicarLuzEmTodas = (): void => {
		const fatorSabotagem = sabotagemAtual === 'luz-propria-3x' ? 3.0 : 1.0;
		const escala = estadoLuzVitrines.ativo ? estadoLuzVitrines.escalaGlobal * fatorSabotagem : 0.0;
		for (const pos of COMPOSICAO_C) {
			const cfg = estadoLuzVitrines.porObra[pos.obraId];
			instancias[pos.obraId].aplicarLuzPropria(cfg.cor, cfg.intensidade * escala);
		}
	};

	const obterAtivas = (): InstanciaVitrine[] =>
		COMPOSICAO_C.map((p) => instancias[p.obraId]).filter((i) => i.visivel);

	const aplicarLayoutEPosicoes = (opts: {
		t: number;
		bordaMinInterna: number;
		bordaMaxInterna: number;
		retrato: boolean;
		direcaoSol: THREE.Vector3;
	}): boolean => {
		const opacidadeEntrada =
			opts.t <= VITRINES_ENTRADA_INICIO_S
				? 0
				: smootherstep(
						(opts.t - VITRINES_ENTRADA_INICIO_S) /
							(VITRINES_ENTRADA_FIM_S - VITRINES_ENTRADA_INICIO_S),
					);
		const visivelNaEntrada = opacidadeEntrada > 0.005;

		// Atualiza materiais compartilhados 1 única vez por quadro
		compartilhados.barras.uniforms.uDirLuz.value.copy(opts.direcaoSol);
		compartilhados.barras.uniforms.uOpacidadeEntrada.value = opacidadeEntrada;
		const barrasPrecisaBlend = opacidadeEntrada < 0.995;
		if (compartilhados.barras.transparent !== barrasPrecisaBlend) {
			compartilhados.barras.transparent = barrasPrecisaBlend;
			compartilhados.barras.needsUpdate = true;
		}
		compartilhados.vidro.uniforms.uDirLuz.value.copy(opts.direcaoSol);
		compartilhados.vidro.uniforms.uOpacidadeEntrada.value = opacidadeEntrada;

		const posicoes = obterPosicoesComposicaoC({
			futuras: futurasAtivas,
			retrato: opts.retrato,
		});

		if (sabotagemAtual === 'obra-atras-da-outra') {
			const tfIdx = posicoes.findIndex((p) => p.obraId === 'tracefarm');
			const pdeIdx = posicoes.findIndex((p) => p.obraId === 'pde');
			if (tfIdx >= 0 && pdeIdx >= 0) {
				const tf = posicoes[tfIdx];
				posicoes[pdeIdx] = {
					...posicoes[pdeIdx],
					uMetros: tf.uMetros - 1.35,
					vMetros: tf.vMetros - 1.35,
				};
			}
		}

		const mapaPos = new Map(posicoes.map((p) => [p.obraId, p]));
		const elevacaoBaseM = sabotagemAtual === 'base-flutuando-3cm' ? 0.03 : 0.0;
		const sombraContatoAtiva = sabotagemAtual !== 'sem-sombra-contato';

		const assinaturaPartes: string[] = [
			visivelNaEntrada ? '1' : '0',
			futurasAtivas ? '7' : '4',
			sabotagemAtual,
			opts.retrato ? 'R' : 'P',
		];

		for (const item of COMPOSICAO_C) {
			const inst = instancias[item.obraId];
			const pos = mapaPos.get(item.obraId) ?? null;

			if (!pos) {
				inst.visivel = false;
				inst.grupo.visible = false;
				inst.definirSombraContato(false);
				continue;
			}

			inst.visivel = true;
			inst.uMetros = pos.uMetros;
			inst.vMetros = pos.vMetros;
			inst.grupo.visible = visivelNaEntrada;
			inst.aplicarOpacidadeEntrada(opacidadeEntrada);
			inst.definirSombraContato(visivelNaEntrada && sombraContatoAtiva);

			const rotY = calcularRotYFrente(pos.uMetros, pos.vMetros, pos.alvoFrenteU, pos.alvoFrenteV);
			const cosR = Math.abs(Math.cos(rotY));
			const sinR = Math.abs(Math.sin(rotY));
			const meiaExtXU =
				(inst.larguraBaseM * 0.5 * cosR + inst.profundidadeBaseM * 0.5 * sinR) * U_POR_METRO;
			const meiaExtZU =
				(inst.larguraBaseM * 0.5 * sinR + inst.profundidadeBaseM * 0.5 * cosR) * U_POR_METRO;

			const { xMundo, zMundo } = calcularPosicaoEntradaSemColisao({
				uFinalM: pos.uMetros,
				vFinalM: pos.vMetros,
				meiaExtensaoXU: meiaExtXU,
				meiaExtensaoZU: meiaExtZU,
				bordaMinInterna: opts.bordaMinInterna,
				bordaMaxInterna: opts.bordaMaxInterna,
			});

			inst.atualizarPoseMundo({
				xMundo,
				zMundo,
				rotY,
				elevacaoBaseM,
			});

			if (visivelNaEntrada) {
				assinaturaPartes.push(
					`${item.obraId}:${xMundo.toFixed(4)},${zMundo.toFixed(4)},${elevacaoBaseM.toFixed(3)}`,
				);
			}
		}

		aplicarLuzEmTodas();
		sincronizarListaHtmlObras(elementoHtmlObras, obterAtivas());

		const novaAssinatura = assinaturaPartes.join('|');
		const mudouSombra = novaAssinatura !== ultimaAssinaturaSombra;
		ultimaAssinaturaSombra = novaAssinatura;
		return mudouSombra;
	};

	const definirFuturas = (futuras: boolean): boolean => {
		if (futurasAtivas === futuras) return false;
		futurasAtivas = futuras;
		ultimaAssinaturaSombra = '';
		return true;
	};

	const definirLuzVitrines = (novoEstado: EstadoLuzVitrines): void => {
		estadoLuzVitrines.ativo = novoEstado.ativo;
		estadoLuzVitrines.escalaGlobal = novoEstado.escalaGlobal;
		for (const pos of COMPOSICAO_C) {
			const src = novoEstado.porObra[pos.obraId];
			if (!src) continue;
			estadoLuzVitrines.porObra[pos.obraId].cor.copy(src.cor);
			estadoLuzVitrines.porObra[pos.obraId].intensidade = src.intensidade;
		}
		aplicarLuzEmTodas();
	};

	const definirSabotagem = (modo: ModoSabotagemVitrines): boolean => {
		if (sabotagemAtual === modo) return false;
		sabotagemAtual = modo;
		ultimaAssinaturaSombra = '';
		aplicarLuzEmTodas();
		return true;
	};

	const atualizarEntrada: ConjuntoVitrinesQuarto['atualizarEntrada'] = ({
		t,
		bordaMinInterna,
		bordaMaxInterna,
		largura,
		altura,
		direcaoSol,
	}) =>
		aplicarLayoutEPosicoes({
			t,
			bordaMinInterna,
			bordaMaxInterna,
			retrato: altura > largura,
			direcaoSol,
		});

	const atualizarQuadroMiniMundos = (tempoSeg: number, obraEmFoco: IdObra | null): void => {
		for (const inst of obterAtivas()) {
			inst.miniMundo.quadro?.(tempoSeg, obraEmFoco === inst.spec.id);
		}
	};

	const destruir = (): void => {
		for (const pos of COMPOSICAO_C) {
			instancias[pos.obraId].destruir();
		}
		compartilhados.barras.dispose();
		compartilhados.vidro.dispose();
		elementoHtmlObras?.remove();
	};

	return {
		grupo,
		instancias,
		uniformesLuz,
		elementoHtmlObras,
		obterAtivas,
		definirFuturas,
		obterFuturas: () => futurasAtivas,
		definirLuzVitrines,
		obterLuzVitrines: () => clonarEstadoLuzVitrines(estadoLuzVitrines),
		definirSabotagem,
		obterSabotagem: () => sabotagemAtual,
		atualizarEntrada,
		atualizarQuadroMiniMundos,
		destruir,
	};
}

/** Distância exata em unidades de mundo de um ponto 2D até uma OBB orientada. */
export function distanciaPontoParaObb2D(px: number, pz: number, obb: CaixaObb2D): number {
	const dx = px - obb.cx;
	const dz = pz - obb.cz;
	const lx = dx * obb.cosR - dz * obb.sinR;
	const lz = dx * obb.sinR + dz * obb.cosR;
	const ex = Math.abs(lx) - obb.meiaLargura;
	const ez = Math.abs(lz) - obb.meiaProfundidade;
	if (ex <= 0 && ez <= 0) return Math.max(ex, ez);
	return Math.hypot(Math.max(ex, 0), Math.max(ez, 0));
}

/** Distância mínima exata (em metros) entre as projeções 2D de duas Vitrines. */
export function distanciaEntreObbMetros(a: CaixaObb2D, b: CaixaObb2D): number {
	const cantos = (o: CaixaObb2D): Array<[number, number]> => {
		const res: Array<[number, number]> = [];
		for (const sx of [-1, 1]) {
			for (const sz of [-1, 1]) {
				const lx = sx * o.meiaLargura;
				const lz = sz * o.meiaProfundidade;
				res.push([o.cx + lx * o.cosR + lz * o.sinR, o.cz - lx * o.sinR + lz * o.cosR]);
			}
		}
		return res;
	};
	const expandir = (pts: Array<[number, number]>): Array<[number, number]> => {
		const pares: Array<[number, number]> = [
			[0, 1],
			[1, 3],
			[3, 2],
			[2, 0],
		];
		const out: Array<[number, number]> = [...pts];
		for (const [i, j] of pares) {
			for (let k = 1; k <= 3; k++) {
				const f = k / 4;
				out.push([
					pts[i][0] + (pts[j][0] - pts[i][0]) * f,
					pts[i][1] + (pts[j][1] - pts[i][1]) * f,
				]);
			}
		}
		return out;
	};

	let menorU = Infinity;
	for (const [x, z] of expandir(cantos(a))) {
		const d = distanciaPontoParaObb2D(x, z, b);
		if (d < menorU) menorU = d;
	}
	for (const [x, z] of expandir(cantos(b))) {
		const d = distanciaPontoParaObb2D(x, z, a);
		if (d < menorU) menorU = d;
	}
	return menorU / U_POR_METRO;
}

export {
	clonarEstadoLuzVitrines,
	criarEstadoLuzVitrinesPadrao,
	type ConfigLuzPropriaVitrine,
	type EstadoLuzVitrines,
} from './luz';
export {
	ESPECIFICACOES_OBRAS,
	IDS_OBRAS_LANCAMENTO,
	MAPA_ESPECIFICACOES_OBRAS,
	U_POR_METRO,
	type EspecificacaoObra,
	type IdObra,
} from './medidas';
export {
	REGISTRO_MINI_MUNDOS,
	type DefinicaoMiniMundo,
	type FichaMiniMundo,
	type InstanciaMiniMundo,
} from './mini-mundos';
export type { CaixaObb2D, InstanciaVitrine } from './vitrine';
