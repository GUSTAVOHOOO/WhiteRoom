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

export type ResultadoAmostraQualidade = readonly [
	mudouDpr: boolean,
	mudouSombra: boolean,
	dprAlvo: number,
];

export type ControladorQualidade = readonly [
	estaAtiva: (largura: number, altura: number) => boolean,
	obterDprAlvo: (largura: number, altura: number, dprDispositivo: number) => number,
	definirMovimento: (ativo: boolean, travar?: boolean, manterSessao?: boolean) => void,
	reiniciarJanela: () => void,
	registrarQuadro: (
		tempoMs: number,
		largura: number,
		altura: number,
		dprDispositivo: number,
	) => ResultadoAmostraQualidade,
	registrarTrocaDpr: () => void,
	obterEstado: (largura: number, altura: number, dprDispositivo: number) => EstadoQualidade,
];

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
	return typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
}

const normDpr = (d: number): number => Math.max(1, d || 1);

function calcularMediana(a: readonly number[]): number {
	const n = a.length;
	if (!n) return 0;
	const s = a.slice().sort((x, y) => x - y);
	const m = n >> 1;
	return n & 1 ? s[m] : (s[m - 1] + s[m]) * 0.5;
}

export function criarControladorQualidade(): ControladorQualidade {
	let emMovimento = false;
	let travarDegrau = false;
	let nivel: NivelQualidadeMovimento = 0;
	let trocasDegrau = 0;
	let trocasDpr = 0;
	let recuperacoes = 0;

	let ultMs = 0;
	let ultQ = 0;
	let ultTroca = -Infinity;
	let iniLento = -1;
	let iniEstavel = -1;
	let segLentos = 0;
	const jan: number[] = [];

	const limpar = (): void => {
		jan.length = ultMs = segLentos = 0;
		iniLento = iniEstavel = -1;
	};

	const dprMov = (d: number): number =>
		Math.min(normDpr(d), nivel === 0 ? DPR_MOVIMENTO_INICIAL : DPR_MOVIMENTO_REDUZIDO);

	const obterDprAlvo = (largura: number, altura: number, dprDispositivo: number): number => {
		const cheio = Math.min(normDpr(dprDispositivo), DPR_MAX_CHEIO);
		if (!ehDispositivoCelular(largura, altura) || !emMovimento) {
			return cheio;
		}
		return dprMov(dprDispositivo);
	};

	const trocar = (
		novo: NivelQualidadeMovimento,
		t: number,
		d: number,
		sombra: boolean,
		rec = false,
	): ResultadoAmostraQualidade => {
		const antes = dprMov(d);
		nivel = novo;
		if (rec) recuperacoes++;
		trocasDegrau++;
		ultTroca = t;
		limpar();
		ultMs = t;
		const depois = dprMov(d);
		return [Math.abs(depois - antes) > 1e-4, sombra, depois];
	};

	const registrarQuadro = (
		t: number,
		w: number,
		h: number,
		d: number,
	): ResultadoAmostraQualidade => {
		if (!ehDispositivoCelular(w, h) || !emMovimento || travarDegrau) {
			return [false, false, obterDprAlvo(w, h, d)];
		}
		const dm = dprMov(d);
		if (ultMs <= 0) {
			ultMs = t;
			return [false, false, dm];
		}
		const dt = t - ultMs;
		ultMs = t;
		if (dt <= 0 || dt > DT_MAX_VALIDO_MS) {
			limpar();
			ultMs = t;
			return [false, false, dm];
		}

		ultQ = dt;
		jan.push(dt);
		if (jan.length > JANELA_CURTA) jan.shift();

		const med = calcularMediana(jan);
		const pode = t - ultTroca >= HISTERESE_TROCA_MS;
		const cheia = jan.length >= JANELA_CURTA;

		if (nivel < 2) {
			const lim = nivel === 0 ? LIMIAR_QUEDA_DPR_MS : LIMIAR_QUEDA_SOMBRA_MS;
			const dur = nivel === 0 ? DURACAO_LENTO_DPR_MS : DURACAO_LENTO_SOMBRA_MS;
			segLentos = dt > lim ? segLentos + 1 : 0;
			if (dt > lim || (cheia && med > lim)) {
				if (iniLento < 0) iniLento = t;
				if (
					pode &&
					(segLentos >= QUADROS_SEGUIDOS_QUEDA || (cheia && med > lim)) &&
					t - iniLento >= dur
				) {
					return trocar((nivel + 1) as NivelQualidadeMovimento, t, d, nivel === 1);
				}
			} else {
				iniLento = -1;
			}
		}

		if (nivel > 0 && !recuperacoes && dt <= LIMIAR_RECUPERACAO_MS && med <= LIMIAR_RECUPERACAO_MS) {
			if (iniEstavel < 0) iniEstavel = t;
			if (pode && cheia && t - iniEstavel >= DURACAO_ESTAVEL_RECUPERACAO_MS) {
				return trocar((nivel - 1) as NivelQualidadeMovimento, t, d, nivel === 2, true);
			}
		} else {
			iniEstavel = -1;
		}

		return [false, false, dm];
	};

	const obterEstado = (w: number, h: number, d: number): EstadoQualidade => {
		const ativo = ehDispositivoCelular(w, h);
		const dprCheio = Math.min(normDpr(d), DPR_MAX_CHEIO);
		const dprMovimento = ativo ? dprMov(d) : dprCheio;
		const degrau: DegrauQualidade =
			!ativo || !emMovimento
				? 'cheio'
				: (['movimento-2', 'movimento-1.5', 'sombra-leve'] as const)[nivel];
		return {
			ativo,
			emMovimento,
			travarDegrau,
			degrau,
			nivelMovimento: ativo ? nivel : 0,
			dprAlvo: ativo && emMovimento ? dprMovimento : dprCheio,
			dprMovimento,
			dprCheio,
			sombraLeve: ativo && emMovimento && nivel >= 2,
			trocasDegrau: ativo ? trocasDegrau : 0,
			trocasDpr: ativo ? trocasDpr : 0,
			medianaMs: +calcularMediana(jan).toFixed(2),
			ultimoQuadroMs: +ultQ.toFixed(2),
		};
	};

	return [
		ehDispositivoCelular,
		obterDprAlvo,
		(ativo, travar = false, manterSessao = false) => {
			if (ativo && !emMovimento && !manterSessao) recuperacoes = 0;
			emMovimento = ativo;
			travarDegrau = ativo && travar;
			limpar();
		},
		limpar,
		registrarQuadro,
		() => {
			trocasDpr++;
		},
		obterEstado,
	];
}
