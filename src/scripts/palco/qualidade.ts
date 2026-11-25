export type DegrauQualidade = 'cheio' | 'movimento-2' | 'movimento-1.5' | 'sombra-leve';

export type NivelQualidadeMovimento = 0 | 1 | 2;

export interface OpcoesMovimentoPalco {
	/** Trava o degrau atual durante a entrada inicial (4,3 s) para não mudar resolução no meio. */
	travarDegrau?: boolean;
	/** Evita desenho síncrono imediato quando o chamador já vai renderizar no mesmo turno. */
	semDesenhoInicial?: boolean;
	/** Assenta no próximo quadro sem aguardar debounce de 50 ms (fim definitivo de entrada). */
	imediato?: boolean;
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
}

export type ResultadoAmostraQualidade = readonly [
	mudouDpr: boolean,
	mudouSombra: boolean,
	dprAlvo: number,
];

export type ControladorQualidade = readonly [
	estaAtiva: (largura: number, altura: number) => boolean,
	obterDprAlvo: (largura: number, altura: number, dprDispositivo: number) => number,
	definirMovimento: (ativo: boolean, travar?: boolean) => void,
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
const DPR_MOVIMENTO_INICIAL = 2;
const QUADROS_SEGUIDOS_QUEDA = 3;
const DURACAO_LENTO_DPR_MS = 400;

export function ehDispositivoCelular(largura: number, altura: number): boolean {
	if (Math.min(largura, altura) > LARGURA_MAX_CELULAR) return false;
	return typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
}

const cap = (d: number, max: number): number => Math.min(Math.max(1, d || 1), max);
const cmp = (x: number, y: number): number => x - y;
const NADA: ResultadoAmostraQualidade = [false, false, 0];

function mediana(a: readonly number[]): number {
	const n = a.length;
	if (!n) return 0;
	const s = a.slice().sort(cmp);
	const m = n >> 1;
	return n & 1 ? s[m] : (s[m - 1] + s[m]) * 0.5;
}

export function criarControladorQualidade(): ControladorQualidade {
	let emMovimento = false;
	let travarDegrau = false;
	let nivel: NivelQualidadeMovimento = 0;
	let trocasDegrau = 0;
	let trocasDpr = 0;
	let subiu = false;
	let movsBons = 0;
	let movSoma = 0;

	let ultMs = 0;
	let ultTroca = -Infinity;
	let iniLento = -1;
	let segLentos = 0;
	const jan: number[] = [];
	const movDts: number[] = [];

	const limpar = (t = 0): void => {
		jan.length = segLentos = 0;
		ultMs = t;
		iniLento = -1;
	};

	const obterDprAlvo = (largura: number, altura: number, dprDispositivo: number): number => {
		if (!ehDispositivoCelular(largura, altura) || !emMovimento) {
			return cap(dprDispositivo, 3);
		}
		return cap(dprDispositivo, nivel ? 1.5 : DPR_MOVIMENTO_INICIAL);
	};

	const registrarQuadro = (
		t: number,
		w: number,
		h: number,
		d: number,
	): ResultadoAmostraQualidade => {
		if (!ehDispositivoCelular(w, h) || !emMovimento || travarDegrau) return NADA;
		const dt = ultMs > 0 ? t - ultMs : 0;
		if (dt <= 0 || dt > 500) {
			limpar(t);
			return NADA;
		}
		ultMs = t;
		if (jan.push(dt) > 5) jan.shift();
		if (nivel && !subiu) {
			movDts.push(dt);
			movSoma += dt;
		}

		if (nivel < 2) {
			const lim = nivel ? 28 : 20;
			const dur = nivel ? 500 : DURACAO_LENTO_DPR_MS;
			const medLenta = jan.length >= 5 && mediana(jan) > lim;
			segLentos = dt > lim ? segLentos + 1 : 0;
			if (dt > lim || medLenta) {
				if (iniLento < 0) iniLento = t;
				if (t - ultTroca >= 500 && (segLentos >= QUADROS_SEGUIDOS_QUEDA || medLenta) && t - iniLento >= dur) {
					const antes = cap(d, nivel ? 1.5 : DPR_MOVIMENTO_INICIAL);
					const sombra = nivel === 1;
					nivel = (nivel + 1) as NivelQualidadeMovimento;
					movDts.push(999);
					movsBons = 0;
					trocasDegrau++;
					ultTroca = t;
					limpar(t);
					const d2 = cap(d, 1.5);
					return [Math.abs(d2 - antes) > 1e-4, sombra, d2];
				}
			} else iniLento = -1;
		}

		return NADA;
	};

	const obterEstado = (w: number, h: number, d: number): EstadoQualidade => {
		const ativo = ehDispositivoCelular(w, h);
		const cheio = cap(d, 3);
		const mov = ativo ? cap(d, nivel ? 1.5 : DPR_MOVIMENTO_INICIAL) : cheio;
		const em = ativo && emMovimento;
		return {
			ativo,
			emMovimento,
			travarDegrau,
			degrau: em ? (['movimento-2', 'movimento-1.5', 'sombra-leve'] as const)[nivel] : 'cheio',
			nivelMovimento: ativo ? nivel : 0,
			dprAlvo: em ? mov : cheio,
			dprMovimento: mov,
			dprCheio: cheio,
			sombraLeve: em && nivel > 1,
			trocasDegrau: ativo ? trocasDegrau : 0,
			trocasDpr: ativo ? trocasDpr : 0,
		};
	};

	return [
		ehDispositivoCelular,
		obterDprAlvo,
		(ativo, travar = false) => {
			if (ativo !== emMovimento) {
				if (ativo && nivel && !subiu && movsBons >= 3 && !travar) {
					nivel = (nivel - 1) as NivelQualidadeMovimento;
					subiu = true;
					movsBons = 0;
					trocasDegrau++;
				} else if (!ativo && nivel && !subiu && movDts.length) {
					const n = movDts.sort(cmp).length;
					movsBons =
						movDts[n - 1] > 34
							? 0
							: n < 5
								? movsBons
								: movSoma / n <= 17.2 && movDts[Math.ceil(n * 0.95) - 1] <= 20
									? movsBons + 1
									: 0;
				}
				movDts.length = movSoma = 0;
			}
			emMovimento = ativo;
			travarDegrau = ativo && travar;
			limpar();
		},
		() => limpar(),
		registrarQuadro,
		() => {
			trocasDpr++;
		},
		obterEstado,
	];
}
