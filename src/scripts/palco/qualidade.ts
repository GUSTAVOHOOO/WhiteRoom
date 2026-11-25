export type DegrauQualidade = 'cheio' | 'movimento-2' | 'movimento-1.5' | 'sombra-leve';

export type NivelQualidadeMovimento = 0 | 1 | 2;

export interface OpcoesMovimentoPalco {
	/** Trava o degrau atual durante a entrada inicial (4,3 s) para não mudar resolução no meio. */
	travarDegrau?: boolean;
	/** Evita desenho síncrono imediato quando o chamador já vai renderizar no mesmo turno. */
	semDesenhoInicial?: boolean;
	/** Chamado após o quadro único em dpr cheio quando o palco entra em repouso. */
	aoAssentarParado?: () => void;
}

export interface EstadoQualidade {
	readonly ativo: boolean;
	readonly emMovimento: boolean;
	readonly travarDegrau: boolean;
	readonly degrau: DegrauQualidade;
	readonly nivelMovimento: NivelQualidadeMovimento;
	readonly dprAlvo: number;
	readonly dprMovimento: number;
	readonly dprCheio: number;
	readonly sombraLeve: boolean;
	readonly trocasDegrau: number;
	readonly trocasDpr: number;
	readonly medianaMs: number;
	readonly ultimoQuadroMs: number;
}

export interface ResultadoAmostraQualidade {
	readonly mudouDpr: boolean;
	readonly mudouSombra: boolean;
	readonly dprAlvo: number;
}

export interface ControladorQualidade {
	estaAtiva: (largura: number, altura: number) => boolean;
	obterDprAlvo: (largura: number, altura: number, dprDispositivo: number) => number;
	obterDprCheio: (dprDispositivo: number) => number;
	definirMovimento: (
		ativo: boolean,
		opcoes?: { travarDegrau?: boolean; manterSessao?: boolean },
	) => boolean;
	reiniciarJanela: () => void;
	registrarQuadro: (
		tempoMs: number,
		largura: number,
		altura: number,
		dprDispositivo: number,
	) => ResultadoAmostraQualidade;
	registrarTrocaDpr: () => void;
	obterEstado: (largura: number, altura: number, dprDispositivo: number) => EstadoQualidade;
}

const LARGURA_MAX_CELULAR = 500;
const DPR_MAX_CHEIO = 3;
const DPR_MOVIMENTO_INICIAL = 2;
const DPR_MOVIMENTO_REDUZIDO = 1.5;

const LIMIAR_QUEDA_DPR_MS = 20;
const LIMIAR_QUEDA_SOMBRA_MS = 28;
const LIMIAR_RECUPERACAO_MS = 16.5;
const JANELA_CURTA = 5;
const QUADROS_SEGUIDOS_QUEDA = 3;
const HISTERESE_TROCA_MS = 500;
const DURACAO_LENTO_DPR_MS = 400;
const DURACAO_LENTO_SOMBRA_MS = 500;
const DURACAO_ESTAVEL_RECUPERACAO_MS = 2000;
const DT_MAX_VALIDO_MS = 500;

export function ehDispositivoCelular(largura: number, altura: number): boolean {
	if (Math.min(largura, altura) > LARGURA_MAX_CELULAR) return false;
	if (typeof window === 'undefined') return false;
	const ponteiroGrosso =
		typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
	const temToque = typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
	return ponteiroGrosso || temToque;
}

function normalizarDpr(dprDispositivo: number): number {
	return Math.max(1, dprDispositivo || 1);
}

function calcularMediana(amostras: readonly number[]): number {
	const n = amostras.length;
	if (n === 0) return 0;
	const ordenadas = amostras.slice().sort((a, b) => a - b);
	const meio = n >> 1;
	return n % 2 === 1 ? ordenadas[meio] : (ordenadas[meio - 1] + ordenadas[meio]) * 0.5;
}

export function criarControladorQualidade(): ControladorQualidade {
	let emMovimento = false;
	let travarDegrau = false;
	let nivelMovimento: NivelQualidadeMovimento = 0;
	let trocasDegrau = 0;
	let trocasDpr = 0;
	let recuperacoesNaSessao = 0;

	let ultimoTempoMs = 0;
	let ultimoQuadroMs = 0;
	let ultimaTrocaDegrauMs = -Infinity;
	let inicioLentoDprMs: number | null = null;
	let inicioLentoSombraMs: number | null = null;
	let inicioEstavelMs: number | null = null;
	let seguidosAcima20 = 0;
	let seguidosAcima28 = 0;
	const janela: number[] = [];

	const limparJanela = (): void => {
		janela.length = 0;
		ultimoTempoMs = 0;
		seguidosAcima20 = 0;
		seguidosAcima28 = 0;
		inicioLentoDprMs = null;
		inicioLentoSombraMs = null;
		inicioEstavelMs = null;
	};

	const estaAtiva = (largura: number, altura: number): boolean =>
		ehDispositivoCelular(largura, altura);

	const obterDprCheio = (dprDispositivo: number): number =>
		Math.min(normalizarDpr(dprDispositivo), DPR_MAX_CHEIO);

	const obterDprMovimento = (dprDispositivo: number): number => {
		const teto = nivelMovimento === 0 ? DPR_MOVIMENTO_INICIAL : DPR_MOVIMENTO_REDUZIDO;
		return Math.min(normalizarDpr(dprDispositivo), teto);
	};

	const obterDprAlvo = (largura: number, altura: number, dprDispositivo: number): number => {
		const cheio = obterDprCheio(dprDispositivo);
		if (!estaAtiva(largura, altura) || !emMovimento) {
			return cheio;
		}
		return obterDprMovimento(dprDispositivo);
	};

	const obterDegrauAtual = (ativo: boolean): DegrauQualidade => {
		if (!ativo || !emMovimento) return 'cheio';
		if (nivelMovimento === 0) return 'movimento-2';
		if (nivelMovimento === 1) return 'movimento-1.5';
		return 'sombra-leve';
	};

	const definirMovimento = (
		ativo: boolean,
		opcoes?: { travarDegrau?: boolean; manterSessao?: boolean },
	): boolean => {
		const novaTrava = ativo ? Boolean(opcoes?.travarDegrau) : false;
		const iniciouSessao = ativo && !emMovimento && !opcoes?.manterSessao;
		const mudou = emMovimento !== ativo || travarDegrau !== novaTrava;
		emMovimento = ativo;
		travarDegrau = novaTrava;
		if (iniciouSessao) {
			recuperacoesNaSessao = 0;
		}
		limparJanela();
		return mudou;
	};

	const registrarQuadro = (
		tempoMs: number,
		largura: number,
		altura: number,
		dprDispositivo: number,
	): ResultadoAmostraQualidade => {
		const ativo = estaAtiva(largura, altura);
		if (!ativo || !emMovimento || travarDegrau) {
			return {
				mudouDpr: false,
				mudouSombra: false,
				dprAlvo: obterDprAlvo(largura, altura, dprDispositivo),
			};
		}

		if (ultimoTempoMs <= 0) {
			ultimoTempoMs = tempoMs;
			return {
				mudouDpr: false,
				mudouSombra: false,
				dprAlvo: obterDprMovimento(dprDispositivo),
			};
		}

		const dtMs = tempoMs - ultimoTempoMs;
		ultimoTempoMs = tempoMs;

		// Ignora saltos inválidos (aba oculta, retomada, pausa externa)
		if (dtMs <= 0 || dtMs > DT_MAX_VALIDO_MS) {
			limparJanela();
			ultimoTempoMs = tempoMs;
			return {
				mudouDpr: false,
				mudouSombra: false,
				dprAlvo: obterDprMovimento(dprDispositivo),
			};
		}

		ultimoQuadroMs = dtMs;
		janela.push(dtMs);
		if (janela.length > JANELA_CURTA) {
			janela.shift();
		}

		seguidosAcima20 = dtMs > LIMIAR_QUEDA_DPR_MS ? seguidosAcima20 + 1 : 0;
		seguidosAcima28 = dtMs > LIMIAR_QUEDA_SOMBRA_MS ? seguidosAcima28 + 1 : 0;

		const mediana = calcularMediana(janela);
		const podeTrocar = tempoMs - ultimaTrocaDegrauMs >= HISTERESE_TROCA_MS;
		const janelaCheia = janela.length >= JANELA_CURTA;

		if (nivelMovimento === 0) {
			const estaAcima20 =
				dtMs > LIMIAR_QUEDA_DPR_MS || (janelaCheia && mediana > LIMIAR_QUEDA_DPR_MS);
			if (estaAcima20) {
				if (inicioLentoDprMs === null) {
					inicioLentoDprMs = tempoMs;
				}
				const duracaoLenta = tempoMs - inicioLentoDprMs;
				const confirmado =
					seguidosAcima20 >= QUADROS_SEGUIDOS_QUEDA ||
					(janelaCheia && mediana > LIMIAR_QUEDA_DPR_MS);
				if (podeTrocar && confirmado && duracaoLenta >= DURACAO_LENTO_DPR_MS) {
					const dprAntes = obterDprMovimento(dprDispositivo);
					nivelMovimento = 1;
					trocasDegrau += 1;
					ultimaTrocaDegrauMs = tempoMs;
					limparJanela();
					ultimoTempoMs = tempoMs;
					const dprDepois = obterDprMovimento(dprDispositivo);
					return {
						mudouDpr: Math.abs(dprDepois - dprAntes) > 1e-4,
						mudouSombra: false,
						dprAlvo: dprDepois,
					};
				}
			} else {
				inicioLentoDprMs = null;
			}
		} else {
			if (nivelMovimento === 1) {
				const estaAcima28 =
					dtMs > LIMIAR_QUEDA_SOMBRA_MS || (janelaCheia && mediana > LIMIAR_QUEDA_SOMBRA_MS);
				if (estaAcima28) {
					if (inicioLentoSombraMs === null) {
						inicioLentoSombraMs = tempoMs;
					}
					const duracaoLenta = tempoMs - inicioLentoSombraMs;
					const confirmado =
						seguidosAcima28 >= QUADROS_SEGUIDOS_QUEDA ||
						(janelaCheia && mediana > LIMIAR_QUEDA_SOMBRA_MS);
					if (podeTrocar && confirmado && duracaoLenta >= DURACAO_LENTO_SOMBRA_MS) {
						nivelMovimento = 2;
						trocasDegrau += 1;
						ultimaTrocaDegrauMs = tempoMs;
						limparJanela();
						ultimoTempoMs = tempoMs;
						return {
							mudouDpr: false,
							mudouSombra: true,
							dprAlvo: obterDprMovimento(dprDispositivo),
						};
					}
				} else {
					inicioLentoSombraMs = null;
				}
			}

			// Recuperação de 1 degrau após estabilidade sustentada (no máx. 1 por sessão de movimento)
			if (recuperacoesNaSessao === 0 && dtMs <= LIMIAR_RECUPERACAO_MS && mediana <= LIMIAR_RECUPERACAO_MS) {
				if (inicioEstavelMs === null) {
					inicioEstavelMs = tempoMs;
				}
				if (
					podeTrocar &&
					janelaCheia &&
					tempoMs - inicioEstavelMs >= DURACAO_ESTAVEL_RECUPERACAO_MS
				) {
					const dprAntes = obterDprMovimento(dprDispositivo);
					const eraSombraLeve = nivelMovimento === 2;
					nivelMovimento = (nivelMovimento - 1) as NivelQualidadeMovimento;
					recuperacoesNaSessao += 1;
					trocasDegrau += 1;
					ultimaTrocaDegrauMs = tempoMs;
					limparJanela();
					ultimoTempoMs = tempoMs;
					const dprDepois = obterDprMovimento(dprDispositivo);
					return {
						mudouDpr: Math.abs(dprDepois - dprAntes) > 1e-4,
						mudouSombra: eraSombraLeve,
						dprAlvo: dprDepois,
					};
				}
			} else {
				inicioEstavelMs = null;
			}
		}

		return {
			mudouDpr: false,
			mudouSombra: false,
			dprAlvo: obterDprMovimento(dprDispositivo),
		};
	};

	const registrarTrocaDpr = (): void => {
		trocasDpr += 1;
	};

	const obterEstado = (largura: number, altura: number, dprDispositivo: number): EstadoQualidade => {
		const ativo = estaAtiva(largura, altura);
		const dprCheio = obterDprCheio(dprDispositivo);
		const dprMovimento = ativo ? obterDprMovimento(dprDispositivo) : dprCheio;
		return {
			ativo,
			emMovimento,
			travarDegrau,
			degrau: obterDegrauAtual(ativo),
			nivelMovimento: ativo ? nivelMovimento : 0,
			dprAlvo: ativo && emMovimento ? dprMovimento : dprCheio,
			dprMovimento,
			dprCheio,
			sombraLeve: ativo && emMovimento && nivelMovimento >= 2,
			trocasDegrau: ativo ? trocasDegrau : 0,
			trocasDpr: ativo ? trocasDpr : 0,
			medianaMs: Number(calcularMediana(janela).toFixed(2)),
			ultimoQuadroMs: Number(ultimoQuadroMs.toFixed(2)),
		};
	};

	return {
		estaAtiva,
		obterDprAlvo,
		obterDprCheio,
		definirMovimento,
		reiniciarJanela: limparJanela,
		registrarQuadro,
		registrarTrocaDpr,
		obterEstado,
	};
}
