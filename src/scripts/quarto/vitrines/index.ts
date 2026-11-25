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

/**
 * Modos de entrada das Vitrines (mantidos temporariamente para comparação do dono via `?vitrines=sobem|esmaecem`):
 * - `sobem` (padrão): sobem sólidas do piso com recorte no plano do chão, sombra crescendo junto,
 *   em onda da porta/fundo para o visitante (inOut, prontas até 1,46 s), com o Passaporte pousando por último.
 * - `esmaecem`: esmaecimento em opacidade sem recompilação de shader.
 */
export type ModoEntradaVitrines = 'sobem' | 'esmaecem';

export interface OpcoesCriarConjuntoVitrines {
	estadoLuz: EstadoLuz;
	futuras?: boolean;
	modoEntrada?: ModoEntradaVitrines;
	luzVitrines?: EstadoLuzVitrines;
	largura?: number;
	altura?: number;
}

export interface ConjuntoVitrinesQuarto {
	readonly grupo: THREE.Group;
	readonly instancias: Record<IdObra, InstanciaVitrine>;
	readonly uniformesLuz: readonly UniformesLuzQuarto[];
	readonly elementoHtmlObras: HTMLElement | null;
	readonly modoEntrada: ModoEntradaVitrines;
	obterAtivas: () => InstanciaVitrine[];
	definirFuturas: (futuras: boolean) => boolean;
	obterFuturas: () => boolean;
	definirLuzVitrines: (novoEstado: EstadoLuzVitrines) => void;
	obterLuzVitrines: () => EstadoLuzVitrines;
	aquecerShaders: (
		renderer: THREE.WebGLRenderer,
		scene: THREE.Scene,
		camera: THREE.Camera,
		aposCompilar?: () => void,
	) => void;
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

// Janelas temporais do modo esmaecem
const ESMAECEM_INICIO_S = 0.96;
const ESMAECEM_FIM_S = 1.44;

// Janelas temporais do modo sobem (da porta/fundo para o visitante, inOut, prontas até 1,46 s)
const JANELAS_SOBEM: Record<IdObra, readonly [number, number]> = {
	sobre: [0.96, 1.28],
	rastreabilidade: [0.99, 1.31],
	contato: [1.02, 1.34],
	setac2: [0.98, 1.30],
	clipes: [1.04, 1.36],
	pde: [1.09, 1.40],
	tracefarm: [1.14, 1.42],
};
const PASSAPORTE_POUSO_INICIO_S = 1.28;
const PASSAPORTE_POUSO_FIM_S = 1.46;
// Altura extra de descida do Passaporte (acima do topo do quadro em 1440×900 e 390×844, dentro dos 5,71 m)
const PASSAPORTE_ALTURA_DESCIDA_M = 2.25;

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

	const modoEntrada: ModoEntradaVitrines = opcoes.modoEntrada ?? 'sobem';
	const usarEsmaecimento = modoEntrada === 'esmaecem';

	const estadoLuzVitrines = opcoes.luzVitrines
		? clonarEstadoLuzVitrines(opcoes.luzVitrines)
		: criarEstadoLuzVitrinesPadrao();

	let futurasAtivas = Boolean(opcoes.futuras);
	let ultimaAssinaturaSombra = '';
	let ultimaAssinaturaHtml = '';

	// Materiais compartilhados globalmente (transparent fixo desde a criação → 0 recompilações na descida)
	const compartilhados: MateriaisCompartilhadosVitrines = {
		barras: criarMaterialBarrasVidro(opcoes.estadoLuz, usarEsmaecimento),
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
			usarEsmaecimento,
		});
		inst.grupo.visible = false;
		grupo.add(inst.grupo);
		instancias[pos.obraId] = inst;
		uniformesLuz.push(...inst.uniformesLuz);
	}

	const elementoHtmlObras = criarListaHtmlObras();

	const aplicarLuzEmTodas = (): void => {
		const escala = estadoLuzVitrines.ativo ? estadoLuzVitrines.escalaGlobal : 0.0;
		for (const pos of COMPOSICAO_C) {
			const cfg = estadoLuzVitrines.porObra[pos.obraId];
			instancias[pos.obraId].aplicarLuzPropria(cfg.cor, cfg.intensidade * escala);
		}
	};

	const obterAtivas = (): InstanciaVitrine[] =>
		COMPOSICAO_C.map((p) => instancias[p.obraId]).filter((i) => i.visivel);

	const sincronizarHtmlSeMudou = (): void => {
		const ativas = obterAtivas();
		const assinatura = ativas.map((a) => `${a.spec.id}:${a.spec.nome}`).join('|');
		if (assinatura !== ultimaAssinaturaHtml) {
			ultimaAssinaturaHtml = assinatura;
			sincronizarListaHtmlObras(elementoHtmlObras, ativas);
		}
	};

	const aquecerShaders: ConjuntoVitrinesQuarto['aquecerShaders'] = (
		renderer,
		scene,
		camera,
		aposCompilar,
	) => {
		const estadosAntes = COMPOSICAO_C.map((p) => {
			const inst = instancias[p.obraId];
			const frustumAntes: Array<{ obj: THREE.Object3D; culled: boolean }> = [];
			inst.grupo.traverse((obj) => {
				if (obj instanceof THREE.Mesh) {
					frustumAntes.push({ obj, culled: obj.frustumCulled });
					obj.frustumCulled = false;
				}
			});
			return {
				inst,
				visible: inst.grupo.visible,
				visivelFlag: inst.visivel,
				frustumAntes,
			};
		});
		for (const item of estadosAntes) {
			renderer.initTexture(item.inst.texturaPlaqueta);
			item.inst.grupo.visible = true;
			item.inst.definirSombraContato(true);
		}
		renderer.compile(scene, camera);
		aposCompilar?.();
		for (const item of estadosAntes) {
			for (const entry of item.frustumAntes) {
				entry.obj.frustumCulled = entry.culled;
			}
			item.inst.grupo.visible = item.visible;
			item.inst.visivel = item.visivelFlag;
		}
	};

	const aplicarLayoutEPosicoes = (opts: {
		t: number;
		bordaMinInterna: number;
		bordaMaxInterna: number;
		retrato: boolean;
		direcaoSol: THREE.Vector3;
	}): boolean => {
		const posicoes = obterPosicoesComposicaoC({
			futuras: futurasAtivas,
			retrato: opts.retrato,
		});
		const mapaPos = new Map(posicoes.map((p) => [p.obraId, p]));

		const opacidadeEsmaecem =
			opts.t <= ESMAECEM_INICIO_S
				? 0
				: smootherstep((opts.t - ESMAECEM_INICIO_S) / (ESMAECEM_FIM_S - ESMAECEM_INICIO_S));

		compartilhados.barras.uniforms.uDirLuz.value.copy(opts.direcaoSol);
		compartilhados.barras.uniforms.uOpacidadeEntrada.value = usarEsmaecimento
			? opacidadeEsmaecem
			: 1.0;
		compartilhados.vidro.uniforms.uDirLuz.value.copy(opts.direcaoSol);
		compartilhados.vidro.uniforms.uOpacidadeEntrada.value = usarEsmaecimento
			? opacidadeEsmaecem
			: 1.0;

		const assinaturaPartes: string[] = [
			modoEntrada,
			futurasAtivas ? '7' : '4',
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

			if (usarEsmaecimento) {
				const visivelNaEntrada = opacidadeEsmaecem > 0.005;
				inst.grupo.visible = visivelNaEntrada;
				inst.aplicarOpacidadeEntrada(opacidadeEsmaecem);
				inst.definirSombraContato(visivelNaEntrada);
				inst.atualizarPoseMundo({
					xMundo,
					zMundo,
					rotY,
					elevacaoBaseM: 0,
					deslocYPassaporteM: 0,
					passaporteVisivel: visivelNaEntrada,
				});
				if (visivelNaEntrada) {
					assinaturaPartes.push(`${item.obraId}:${xMundo.toFixed(4)},${zMundo.toFixed(4)}`);
				}
			} else {
				// Modo "sobem": surgem sólidas do piso em onda da porta para o visitante (inOut, até 1,46 s)
				const [tIni, tFim] = JANELAS_SOBEM[item.obraId];
				const pSubida =
					opts.t <= tIni ? 0 : smootherstep((opts.t - tIni) / Math.max(1e-4, tFim - tIni));
				const visivelNaEntrada = pSubida > 0.002;
				const elevacaoBaseM = -(1 - pSubida) * (inst.alturaCorpoSemPassaporteM + 0.02);

				// Passaporte pousa por último vindo de cima do quadro (1,28 → 1,46 s, inOut)
				let passaporteVisivel = false;
				let deslocYPassaporteM = 0;
				if (inst.spec.passaporte) {
					const pPass =
						opts.t <= PASSAPORTE_POUSO_INICIO_S
							? 0
							: smootherstep(
									(opts.t - PASSAPORTE_POUSO_INICIO_S) /
										(PASSAPORTE_POUSO_FIM_S - PASSAPORTE_POUSO_INICIO_S),
								);
					passaporteVisivel = pPass > 0.002;
					deslocYPassaporteM = (1 - pPass) * PASSAPORTE_ALTURA_DESCIDA_M;
				}

				inst.grupo.visible = visivelNaEntrada;
				inst.aplicarOpacidadeEntrada(1.0);
				// Sombra de contato cresce junto conforme a Vitrine emerge do piso
				inst.definirSombraContato(visivelNaEntrada);
				inst.aplicarFatorSombraContato(smootherstep(pSubida / 0.45));
				inst.atualizarPoseMundo({
					xMundo,
					zMundo,
					rotY,
					elevacaoBaseM,
					deslocYPassaporteM,
					passaporteVisivel,
				});

				if (visivelNaEntrada) {
					assinaturaPartes.push(
						`${item.obraId}:${xMundo.toFixed(4)},${zMundo.toFixed(4)},${elevacaoBaseM.toFixed(3)},${deslocYPassaporteM.toFixed(3)},${passaporteVisivel ? 1 : 0}`,
					);
				}
			}
		}

		aplicarLuzEmTodas();
		sincronizarHtmlSeMudou();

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
		modoEntrada,
		obterAtivas,
		definirFuturas,
		obterFuturas: () => futurasAtivas,
		definirLuzVitrines,
		obterLuzVitrines: () => clonarEstadoLuzVitrines(estadoLuzVitrines),
		aquecerShaders,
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
