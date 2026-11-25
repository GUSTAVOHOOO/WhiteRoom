import * as THREE from 'three';
import { smootherstep } from '../camera';
import type { EstadoLuz } from '../luz';
import type { UniformesLuzQuarto } from '../materiais';
import {
	calcularPosicaoEntradaSemColisao,
	COMPOSICAO_C,
	obterPosicoesComposicaoC,
	type PosicaoObraC,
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

export interface OpcoesCriarConjuntoVitrines {
	estadoLuz: EstadoLuz;
	futuras?: boolean;
	luzVitrines?: EstadoLuzVitrines;
}

export interface ConjuntoVitrinesQuarto {
	readonly grupo: THREE.Group;
	readonly instancias: Partial<Record<IdObra, InstanciaVitrine>>;
	readonly uniformesLuz: readonly UniformesLuzQuarto[];
	readonly elementoHtmlObras: HTMLElement | null;
	obterAtivas: () => InstanciaVitrine[];
	definirFuturas: (futuras: boolean) => boolean;
	obterFuturas: () => boolean;
	definirLuzVitrines: (novoEstado: EstadoLuzVitrines) => void;
	obterLuzVitrines: () => EstadoLuzVitrines;
	definirDestaque: (obraId: IdObra | null) => boolean;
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
		dpr?: number;
		direcaoSol: THREE.Vector3;
	}) => boolean;
	atualizarQuadroMiniMundos: (tempoSeg: number, obraEmFoco: IdObra | null) => void;
	reconectarListaObras: (novaLista?: HTMLElement | null) => HTMLElement | null;
	destruir: () => void;
}

// Janelas temporais de subida sólida a partir do piso (da porta/fundo para o visitante, inOut)
const JANELAS_SOBEM: Record<IdObra, readonly [number, number]> = {
	sobre: [0.96, 1.28],
	rastreabilidade: [0.99, 1.31],
	contato: [1.02, 1.34],
	setac2: [0.98, 1.30],
	clipes: [1.04, 1.36],
	pde: [1.09, 1.40],
	tracefarm: [1.14, 1.42],
};
// Pouso calmo do Passaporte: nasce crescendo sólido (sem transparência nem furar o vidro) e desce
// 0,34 m (≤ 0,45 m) em 0,38 s (≥ 0,34 s) com curva C² (smootherstep), última coisa a parar em 1,62 s.
const PASSAPORTE_POUSO_INICIO_S = 1.24;
const PASSAPORTE_POUSO_FIM_S = 1.62;
const PASSAPORTE_ALTURA_DESCIDA_M = 0.34;
const PASSAPORTE_ESCALA_FRACAO = 0.42;
const PASSAPORTE_SOMBRA_FRACAO = 0.55;

export const DURACAO_ENTRADA_VITRINES_S = PASSAPORTE_POUSO_FIM_S;

function obterListaHtmlObras(): HTMLElement | null {
	if (typeof document === 'undefined') return null;
	return document.querySelector<HTMLElement>('main [data-quarto-obras]');
}

function limparItensDinamicosListaObras(lista: HTMLElement | null): void {
	if (!lista) return;
	for (const item of lista.querySelectorAll('li[data-obra-dinamica="1"]')) {
		item.remove();
	}
}

function sincronizarListaHtmlObras(
	lista: HTMLElement | null,
	ativas: readonly InstanciaVitrine[],
): void {
	if (!lista) return;
	limparItensDinamicosListaObras(lista);

	const estaticas = new Map<string, HTMLLIElement>();
	for (const li of lista.querySelectorAll<HTMLLIElement>('li[data-obra-estatica="1"]')) {
		const titulo = (li.querySelector('h2')?.textContent ?? li.textContent ?? '').trim().toLowerCase();
		if (titulo) estaticas.set(titulo, li);
	}

	for (const inst of ativas) {
		const estatica = estaticas.get(inst.spec.nome.trim().toLowerCase());
		if (estatica) {
			if (!estatica.dataset.obraId) {
				estatica.dataset.obraId = inst.spec.id;
			}
			if (!estatica.dataset.tipo) {
				estatica.dataset.tipo = inst.spec.tipo;
			}
			continue;
		}
		const li = document.createElement('li');
		li.dataset.obraDinamica = '1';
		li.dataset.obraId = inst.spec.id;
		li.dataset.tipo = inst.spec.tipo;
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.dataset.obraBotao = inst.spec.id;
		btn.textContent = inst.spec.nome;
		li.appendChild(btn);
		lista.appendChild(li);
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
	let sombraForcadaSuja = true;
	let ultimaAssinaturaHtml = '';
	let obraDestacada: IdObra | null = null;
	const ACRESCIMO_LUZ_DESTAQUE = 0.34;

	interface CachePosicaoVitrine {
		readonly obraId: IdObra;
		readonly uMetros: number;
		readonly vMetros: number;
		readonly rotY: number;
		readonly meiaExtXU: number;
		readonly meiaExtZU: number;
	}
	interface EstadoAnteriorSombra {
		visivel: boolean;
		xMundo: number;
		zMundo: number;
		elevacaoBaseM: number;
		deslocYPassaporteM: number;
		escalaPassaporte: number;
		passaporteProjSombra: boolean;
	}
	let cachePosicoesRetrato: boolean | null = null;
	let cachePosicoesFuturas: boolean | null = null;
	let cachePosicoes: CachePosicaoVitrine[] = [];
	const estadoAnteriorSombra: Partial<Record<IdObra, EstadoAnteriorSombra>> = {};

	// Materiais compartilhados globalmente (sempre opacos nas barras → 0 recompilações na descida)
	const compartilhados: MateriaisCompartilhadosVitrines = {
		barras: criarMaterialBarrasVidro(opcoes.estadoLuz),
		vidro: criarMaterialVidroCompartilhado({
			direcaoSol: opcoes.estadoLuz.direcaoSol,
		}),
	};

	const instancias: Partial<Record<IdObra, InstanciaVitrine>> = {};
	const uniformesLuz: UniformesLuzQuarto[] = [];

	const reconstruirUniformesLuz = (): void => {
		uniformesLuz.length = 0;
		for (const pos of COMPOSICAO_C) {
			const inst = instancias[pos.obraId];
			if (inst) uniformesLuz.push(...inst.uniformesLuz);
		}
	};

	const garantirInstancia = (pos: PosicaoObraC): InstanciaVitrine => {
		const existente = instancias[pos.obraId];
		if (existente) return existente;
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
		const escala = estadoLuzVitrines.ativo ? estadoLuzVitrines.escalaGlobal : 0.0;
		const cfg = estadoLuzVitrines.porObra[pos.obraId];
		inst.aplicarLuzPropria(cfg.cor, cfg.intensidade * escala);
		reconstruirUniformesLuz();
		return inst;
	};

	// Vitrines futuras (5ª Obra e 2 da casa) só são criadas com ?futuras
	for (const pos of COMPOSICAO_C) {
		const spec = MAPA_ESPECIFICACOES_OBRAS[pos.obraId];
		if (spec.futura && !futurasAtivas) continue;
		garantirInstancia(pos);
	}

	let elementoHtmlObras: HTMLElement | null = obterListaHtmlObras();

	const aplicarLuzEmTodas = (): void => {
		const escala = estadoLuzVitrines.ativo ? estadoLuzVitrines.escalaGlobal : 0.0;
		for (const pos of COMPOSICAO_C) {
			const inst = instancias[pos.obraId];
			if (!inst) continue;
			const cfg = estadoLuzVitrines.porObra[pos.obraId];
			const bonus = obraDestacada === pos.obraId ? ACRESCIMO_LUZ_DESTAQUE : 0.0;
			inst.aplicarLuzPropria(cfg.cor, cfg.intensidade * escala + bonus);
		}
	};

	const definirDestaque = (obraId: IdObra | null): boolean => {
		if (obraDestacada === obraId) return false;
		obraDestacada = obraId;
		aplicarLuzEmTodas();
		return true;
	};

	const obterAtivas = (): InstanciaVitrine[] => {
		const out: InstanciaVitrine[] = [];
		for (const p of COMPOSICAO_C) {
			const inst = instancias[p.obraId];
			if (inst?.visivel) out.push(inst);
		}
		return out;
	};

	const sincronizarHtmlSeMudou = (): void => {
		if (elementoHtmlObras && !elementoHtmlObras.isConnected) {
			elementoHtmlObras = obterListaHtmlObras();
			ultimaAssinaturaHtml = '';
		}
		const ativas = obterAtivas();
		const assinatura = ativas.map((a) => `${a.spec.id}:${a.spec.nome}`).join('|');
		if (assinatura !== ultimaAssinaturaHtml) {
			ultimaAssinaturaHtml = assinatura;
			sincronizarListaHtmlObras(elementoHtmlObras, ativas);
		}
	};

	const reconectarListaObras = (novaLista?: HTMLElement | null): HTMLElement | null => {
		const alvo =
			novaLista?.isConnected
				? novaLista.matches('[data-quarto-obras]')
					? novaLista
					: novaLista.querySelector<HTMLElement>('[data-quarto-obras]')
				: obterListaHtmlObras();
		if (alvo !== elementoHtmlObras || (alvo && !alvo.querySelector('li[data-obra-id]') && obterAtivas().length > 0)) {
			elementoHtmlObras = alvo ?? null;
			ultimaAssinaturaHtml = '';
			sincronizarHtmlSeMudou();
		}
		return elementoHtmlObras;
	};

	const aquecerShaders: ConjuntoVitrinesQuarto['aquecerShaders'] = (
		renderer,
		scene,
		camera,
		aposCompilar,
	) => {
		const estadosAntes: Array<{
			inst: InstanciaVitrine;
			visible: boolean;
			visivelFlag: boolean;
			frustumAntes: Array<{ obj: THREE.Object3D; culled: boolean }>;
		}> = [];
		for (const p of COMPOSICAO_C) {
			const inst = instancias[p.obraId];
			if (!inst) continue;
			const frustumAntes: Array<{ obj: THREE.Object3D; culled: boolean }> = [];
			inst.grupo.traverse((obj) => {
				if (obj instanceof THREE.Mesh) {
					frustumAntes.push({ obj, culled: obj.frustumCulled });
					obj.frustumCulled = false;
				}
			});
			estadosAntes.push({
				inst,
				visible: inst.grupo.visible,
				visivelFlag: inst.visivel,
				frustumAntes,
			});
		}
		for (const item of estadosAntes) {
			renderer.initTexture(item.inst.texturaPlaqueta);
			item.inst.grupo.visible = true;
			item.inst.definirSombraContato(true);
			item.inst.aplicarFatorSombraContato(1.0);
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

	const atualizarCachePosicoes = (retrato: boolean): void => {
		if (cachePosicoesRetrato === retrato && cachePosicoesFuturas === futurasAtivas) return;
		cachePosicoesRetrato = retrato;
		cachePosicoesFuturas = futurasAtivas;
		const posicoes = obterPosicoesComposicaoC({ futuras: futurasAtivas, retrato });
		const mapaPos = new Map(posicoes.map((p) => [p.obraId, p]));
		const lista: CachePosicaoVitrine[] = [];

		for (const item of COMPOSICAO_C) {
			const pos = mapaPos.get(item.obraId) ?? null;
			const inst = pos ? garantirInstancia(item) : instancias[item.obraId];
			if (!inst) continue;
			if (!pos) {
				inst.visivel = false;
				inst.grupo.visible = false;
				inst.definirSombraContato(false);
				delete estadoAnteriorSombra[item.obraId];
				continue;
			}
			inst.visivel = true;
			inst.uMetros = pos.uMetros;
			inst.vMetros = pos.vMetros;
			const rotY = calcularRotYFrente(pos.uMetros, pos.vMetros, pos.alvoFrenteU, pos.alvoFrenteV);
			const cosR = Math.abs(Math.cos(rotY));
			const sinR = Math.abs(Math.sin(rotY));
			lista.push({
				obraId: item.obraId,
				uMetros: pos.uMetros,
				vMetros: pos.vMetros,
				rotY,
				meiaExtXU: (inst.larguraBaseM * 0.5 * cosR + inst.profundidadeBaseM * 0.5 * sinR) * U_POR_METRO,
				meiaExtZU: (inst.larguraBaseM * 0.5 * sinR + inst.profundidadeBaseM * 0.5 * cosR) * U_POR_METRO,
			});
		}
		cachePosicoes = lista;
		sombraForcadaSuja = true;
		sincronizarHtmlSeMudou();
	};

	const aplicarLayoutEPosicoes = (opts: {
		t: number;
		bordaMinInterna: number;
		bordaMaxInterna: number;
		retrato: boolean;
		dpr: number;
		direcaoSol: THREE.Vector3;
	}): boolean => {
		atualizarCachePosicoes(opts.retrato);

		compartilhados.barras.uniforms.uDirLuz.value.copy(opts.direcaoSol);
		// Em dpr 1 (e 1,25), engrossa levemente as barras de 7 mm para evitar quebras subpixel
		const dprSeguro = Math.max(1, opts.dpr);
		const fatorBaixoDpr = Math.max(0, Math.min(1, (1.5 - dprSeguro) / 0.5));
		compartilhados.barras.uniforms.uInflacaoM.value = 0.0024 * fatorBaixoDpr;
		compartilhados.vidro.uniforms.uDirLuz.value.copy(opts.direcaoSol);

		let mudouSombra = sombraForcadaSuja;
		sombraForcadaSuja = false;

		for (let i = 0; i < cachePosicoes.length; i++) {
			const c = cachePosicoes[i];
			const inst = instancias[c.obraId];
			if (!inst) continue;

			// Sobem sólidas do piso em onda da porta para o visitante (inOut)
			const [tIni, tFim] = JANELAS_SOBEM[c.obraId];
			const pSubida =
				opts.t <= tIni ? 0 : smootherstep((opts.t - tIni) / Math.max(1e-4, tFim - tIni));
			const elevacaoBaseM = -(1 - pSubida) * (inst.alturaCorpoSemPassaporteM + 0.02);
			const visivelNaEntrada =
				pSubida > 0.002 && elevacaoBaseM + inst.alturaCorpoSemPassaporteM > 0.004;

			if (!visivelNaEntrada) {
				if (inst.grupo.visible) {
					inst.grupo.visible = false;
					inst.definirSombraContato(false);
					inst.aplicarFatorSombraContato(0);
					mudouSombra = true;
				}
				if (inst.spec.passaporte) {
					inst.atualizarPoseMundo({
						xMundo: inst.obbMundo.cx,
						zMundo: inst.obbMundo.cz,
						rotY: c.rotY,
						elevacaoBaseM: -(inst.alturaCorpoSemPassaporteM + 0.02),
						deslocYPassaporteM: PASSAPORTE_ALTURA_DESCIDA_M,
						escalaPassaporte: 0,
						passaporteVisivel: false,
						passaporteProjSombra: false,
					});
				}
				const ant = estadoAnteriorSombra[c.obraId];
				if (ant && ant.visivel) {
					ant.visivel = false;
					mudouSombra = true;
				}
				continue;
			}

			const { xMundo, zMundo } = calcularPosicaoEntradaSemColisao({
				uFinalM: c.uMetros,
				vFinalM: c.vMetros,
				meiaExtensaoXU: c.meiaExtXU,
				meiaExtensaoZU: c.meiaExtZU,
				bordaMinInterna: opts.bordaMinInterna,
				bordaMaxInterna: opts.bordaMaxInterna,
			});

			// Passaporte pousa por último: cresce sólido acima do vidro (0→1 em 0,16 s) enquanto desce
			// suavemente 0,34 m em 0,38 s (C² contínuo), parando em 1,62 s sem sombra solta no ar.
			let passaporteVisivel = false;
			let passaporteProjSombra = false;
			let deslocYPassaporteM = 0;
			let escalaPassaporte = 1;
			if (inst.spec.passaporte) {
				const uPass = Math.max(
					0,
					Math.min(
						1,
						(opts.t - PASSAPORTE_POUSO_INICIO_S) /
							(PASSAPORTE_POUSO_FIM_S - PASSAPORTE_POUSO_INICIO_S),
					),
				);
				const pDescida = smootherstep(uPass);
				escalaPassaporte = smootherstep(uPass / PASSAPORTE_ESCALA_FRACAO);
				passaporteVisivel = escalaPassaporte > 0.002;
				passaporteProjSombra = pDescida >= PASSAPORTE_SOMBRA_FRACAO;
				deslocYPassaporteM = (1 - pDescida) * PASSAPORTE_ALTURA_DESCIDA_M;
			}

			inst.grupo.visible = true;
			inst.definirSombraContato(true);
			// A sombra de contato só pode existir sob corpo opaco (base + pedestal) que já cruzou o piso
			// com folga para o chanfro superior da base branca (8 mm), crescendo junto com ele.
			const alturaOpacaAcimaPisoM = elevacaoBaseM + inst.alturaBaseTotalM;
			const folgaChanfroM = 0.008;
			const fracCorpoOpaco =
				alturaOpacaAcimaPisoM <= folgaChanfroM
					? 0
					: (alturaOpacaAcimaPisoM - folgaChanfroM) /
						Math.max(0.05, inst.alturaBaseTotalM - folgaChanfroM);
			inst.aplicarFatorSombraContato(smootherstep(fracCorpoOpaco));
			inst.atualizarPoseMundo({
				xMundo,
				zMundo,
				rotY: c.rotY,
				elevacaoBaseM,
				deslocYPassaporteM,
				escalaPassaporte,
				passaporteVisivel,
				passaporteProjSombra,
			});

			let ant = estadoAnteriorSombra[c.obraId];
			if (!ant) {
				ant = {
					visivel: true,
					xMundo,
					zMundo,
					elevacaoBaseM,
					deslocYPassaporteM,
					escalaPassaporte,
					passaporteProjSombra,
				};
				estadoAnteriorSombra[c.obraId] = ant;
				mudouSombra = true;
			} else if (
				!ant.visivel ||
				Math.abs(ant.xMundo - xMundo) > 1e-4 ||
				Math.abs(ant.zMundo - zMundo) > 1e-4 ||
				Math.abs(ant.elevacaoBaseM - elevacaoBaseM) > 5e-4 ||
				Math.abs(ant.deslocYPassaporteM - deslocYPassaporteM) > 5e-4 ||
				Math.abs(ant.escalaPassaporte - escalaPassaporte) > 5e-4 ||
				ant.passaporteProjSombra !== passaporteProjSombra
			) {
				ant.visivel = true;
				ant.xMundo = xMundo;
				ant.zMundo = zMundo;
				ant.elevacaoBaseM = elevacaoBaseM;
				ant.deslocYPassaporteM = deslocYPassaporteM;
				ant.escalaPassaporte = escalaPassaporte;
				ant.passaporteProjSombra = passaporteProjSombra;
				mudouSombra = true;
			}
		}

		return mudouSombra;
	};

	const definirFuturas = (futuras: boolean): boolean => {
		if (futurasAtivas === futuras) return false;
		futurasAtivas = futuras;
		if (futuras) {
			for (const pos of COMPOSICAO_C) {
				if (MAPA_ESPECIFICACOES_OBRAS[pos.obraId].futura) {
					garantirInstancia(pos);
				}
			}
		} else {
			for (const pos of COMPOSICAO_C) {
				if (!MAPA_ESPECIFICACOES_OBRAS[pos.obraId].futura) continue;
				const inst = instancias[pos.obraId];
				if (!inst) continue;
				grupo.remove(inst.grupo);
				inst.destruir();
				delete instancias[pos.obraId];
				delete estadoAnteriorSombra[pos.obraId];
			}
			reconstruirUniformesLuz();
		}
		cachePosicoesFuturas = null;
		sombraForcadaSuja = true;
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
		dpr = 1,
		direcaoSol,
	}) =>
		aplicarLayoutEPosicoes({
			t,
			bordaMinInterna,
			bordaMaxInterna,
			retrato: altura > largura,
			dpr,
			direcaoSol,
		});

	const atualizarQuadroMiniMundos = (tempoSeg: number, obraEmFoco: IdObra | null): void => {
		for (const inst of obterAtivas()) {
			inst.miniMundo.quadro?.(tempoSeg, obraEmFoco === inst.spec.id);
		}
	};

	const destruir = (): void => {
		for (const pos of COMPOSICAO_C) {
			const inst = instancias[pos.obraId];
			if (inst) {
				grupo.remove(inst.grupo);
				inst.destruir();
				delete instancias[pos.obraId];
			}
		}
		uniformesLuz.length = 0;
		compartilhados.barras.dispose();
		compartilhados.vidro.dispose();
		limparItensDinamicosListaObras(elementoHtmlObras);
		elementoHtmlObras = null;
	};

	return {
		grupo,
		instancias,
		uniformesLuz,
		get elementoHtmlObras() {
			return elementoHtmlObras;
		},
		obterAtivas,
		definirFuturas,
		obterFuturas: () => futurasAtivas,
		definirLuzVitrines,
		obterLuzVitrines: () => clonarEstadoLuzVitrines(estadoLuzVitrines),
		definirDestaque,
		aquecerShaders,
		atualizarEntrada,
		atualizarQuadroMiniMundos,
		reconectarListaObras,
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
