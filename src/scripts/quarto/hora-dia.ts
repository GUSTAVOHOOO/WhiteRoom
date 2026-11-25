import type { EstadoLuz } from './luz';
import type { EstadoLuzVitrines } from './vitrines/luz';
import type { IdObra } from './vitrines/medidas';

/**
 * Modelo puro de iluminação por hora do dia (Q7):
 * sem dependência de DOM nem Three.js em tempo de execução.
 *
 * Quatro climas contínuos em ciclo periódico de 24 h:
 * - Manhã (08:00): luz fria e limpa, sombras diagonais nítidas pelo lado do R.
 * - Meio-dia (12:30): âncora exata da P1 aprovada (azimute 51°, elevação 41°).
 * - Fim de tarde (17:45): dourado arquitetônico com sombra fria, sem filtro laranja.
 * - Noite (23:00): Quarto branco em meia-luz azulada, lua desenhando W/R no piso
 *   e todos os Mini-mundos acesos por dentro (inclusive SETAC²).
 */

export interface Vetor3Puro {
	x: number;
	y: number;
	z: number;
}

export interface CorRgbPura {
	r: number;
	g: number;
	b: number;
}

export type NomeClimaHora = 'manha' | 'meio-dia' | 'fim-de-tarde' | 'noite';

export interface ConfigLuzVitrinePura {
	cor: CorRgbPura;
	intensidade: number;
}

export interface EstadoLuzPuro {
	direcaoSol: Vetor3Puro;
	azimuteGraus: number;
	elevacaoGraus: number;
	corSol: CorRgbPura;
	intensidadeSol: number;
	corCeu: CorRgbPura;
	intensidadeCeu: number;
	corRebatimento: CorRgbPura;
	intensidadeRebatimento: number;
	corCavidade: CorRgbPura;
	tanRaioSolar: number;
}

export interface EstadoLuzVitrinesPuro {
	ativo: boolean;
	escalaGlobal: number;
	porObra: Record<IdObra, ConfigLuzVitrinePura>;
}

export interface EstadoHoraDiaPuro {
	hora: number;
	clima: NomeClimaHora;
	fatorNoite: number;
	luz: EstadoLuzPuro;
	vitrines: EstadoLuzVitrinesPuro;
}

export interface QuadroChaveHoraDia {
	readonly hora: number;
	readonly azimuteGraus: number;
	readonly elevacaoGraus: number;
	readonly corSol: readonly [number, number, number];
	readonly intensidadeSol: number;
	readonly corCeu: readonly [number, number, number];
	readonly intensidadeCeu: number;
	readonly corRebatimento: readonly [number, number, number];
	readonly intensidadeRebatimento: number;
	readonly corCavidade: readonly [number, number, number];
	readonly tanRaioSolar: number;
	readonly fatorNoite: number;
	readonly vitrines: Readonly<
		Record<IdObra, readonly [r: number, g: number, b: number, intensidade: number]>
	>;
}

export const HORA_ANCORA_MEIO_DIA = 12.5;
export const SOL_P1_AZIMUTE_GRAUS = 51;
export const SOL_P1_ELEVACAO_GRAUS = 41;
export const TAN_RAIO_SOLAR_P1 = 0.0155;
export const DURACAO_CHEGADA_LUZ_S = 1.5;

const GRAUS_PARA_RAD = Math.PI / 180;

const IDS_OBRAS: readonly IdObra[] = [
	'tracefarm',
	'pde',
	'clipes',
	'setac2',
	'rastreabilidade',
	'sobre',
	'contato',
];

function normalizarVetor3(x: number, y: number, z: number): Vetor3Puro {
	const comp = Math.hypot(x, y, z) || 1;
	return { x: x / comp, y: y / comp, z: z / comp };
}

/** Direção exata da splash (`DIRECAO_LUZ_RAW = (-0.335, 1.0, 0.26)` normalizada). */
export const SOL_SPLASH_PURO: Readonly<Vetor3Puro> = normalizarVetor3(-0.335, 1.0, 0.26);

export function direcaoDeAngulosGraus(azimuteGraus: number, elevacaoGraus: number): Vetor3Puro {
	const az = azimuteGraus * GRAUS_PARA_RAD;
	const el = elevacaoGraus * GRAUS_PARA_RAD;
	const cosEl = Math.cos(el);
	return normalizarVetor3(cosEl * Math.cos(az), Math.sin(el), cosEl * Math.sin(az));
}

// Padrão diurno exato da P1 (`criarEstadoLuzVitrinesPadrao` em `vitrines/luz.ts`)
const VITRINES_DIA_P1: QuadroChaveHoraDia['vitrines'] = {
	tracefarm: [1.03, 0.995, 0.94, 1.18],
	pde: [0.97, 0.99, 1.03, 0.94],
	clipes: [1.02, 0.995, 0.95, 0.34],
	setac2: [0.98, 1.0, 1.02, 0.0],
	rastreabilidade: [1.02, 0.995, 0.95, 0.16],
	sobre: [1.0, 0.99, 0.96, 0.28],
	contato: [1.03, 0.99, 0.93, 0.5],
};

// Manhã fria e limpa: TraceFarm/PDE seguem discretas, SETAC² levemente acordada
const VITRINES_MANHA: QuadroChaveHoraDia['vitrines'] = {
	tracefarm: [1.01, 0.995, 0.96, 1.06],
	pde: [0.96, 0.99, 1.04, 0.94],
	clipes: [1.01, 0.995, 0.97, 0.46],
	setac2: [0.97, 1.0, 1.03, 0.16],
	rastreabilidade: [1.01, 0.995, 0.97, 0.24],
	sobre: [0.99, 0.995, 0.98, 0.32],
	contato: [1.02, 0.995, 0.95, 0.52],
};

// Fim de tarde dourado: luz de museu levemente aquecida mantém volume nas Vitrines em sombra longa
const VITRINES_TARDE: QuadroChaveHoraDia['vitrines'] = {
	tracefarm: [1.05, 1.01, 0.9, 1.18],
	pde: [0.98, 0.995, 1.02, 1.08],
	clipes: [1.04, 1.005, 0.91, 0.68],
	setac2: [0.99, 1.0, 1.0, 0.36],
	rastreabilidade: [1.04, 1.0, 0.92, 0.44],
	sobre: [1.02, 1.0, 0.94, 0.5],
	contato: [1.05, 1.0, 0.9, 0.68],
};

// Crepúsculo / alvorada: Mini-mundos começam a assumir o papel de pontos de luz do Quarto
const VITRINES_CREPUSCULO: QuadroChaveHoraDia['vitrines'] = {
	tracefarm: [1.04, 1.0, 0.9, 1.42],
	pde: [0.97, 0.995, 1.04, 1.68],
	clipes: [1.04, 0.995, 0.91, 1.38],
	setac2: [0.97, 1.01, 1.03, 1.32],
	rastreabilidade: [1.04, 0.995, 0.92, 1.32],
	sobre: [1.02, 0.995, 0.94, 1.34],
	contato: [1.05, 0.995, 0.9, 1.42],
};

// Noite branca: todos os Mini-mundos acesos por dentro com luminância equilibrada (spread <= 10%)
const VITRINES_NOITE: QuadroChaveHoraDia['vitrines'] = {
	tracefarm: [1.05, 1.0, 0.89, 1.62],
	pde: [0.97, 0.995, 1.04, 2.38],
	clipes: [1.05, 0.995, 0.9, 2.08],
	setac2: [0.97, 1.01, 1.03, 2.18],
	rastreabilidade: [1.04, 0.995, 0.92, 1.98],
	sobre: [1.03, 0.995, 0.93, 2.0],
	contato: [1.05, 0.995, 0.9, 2.04],
};

/**
 * Quadros-chave ordenados em [0, 24) h, interpolados por Hermite cúbica monótona cíclica (PCHIP):
 * - C¹ contínuo em todo o ciclo, inclusive em 23:59 → 00:00.
 * - Zero overshoot (cores e intensidades nunca saem da envoltória dos quadros-chave).
 * - Exato nas 4 âncoras (08:00, 12:30, 17:45, 23:00), preservando 100% a P1 em 12:30.
 */
export const QUADROS_CHAVE_HORA_DIA: readonly QuadroChaveHoraDia[] = [
	{
		// Madrugada estável: continuidade perfeita através da meia-noite
		hora: 2.0,
		azimuteGraus: 48,
		elevacaoGraus: 39,
		corSol: [0.8, 0.88, 1.04],
		intensidadeSol: 0.24,
		corCeu: [0.66, 0.77, 1.02],
		intensidadeCeu: 0.25,
		corRebatimento: [0.72, 0.78, 0.9],
		intensidadeRebatimento: 0.09,
		corCavidade: [0.185, 0.208, 0.252],
		tanRaioSolar: 0.0145,
		fatorNoite: 1.0,
		vitrines: VITRINES_NOITE,
	},
	{
		// Alvorada: transição suave da meia-luz azulada para a manhã limpa
		hora: 5.5,
		azimuteGraus: 43,
		elevacaoGraus: 36,
		corSol: [0.98, 1.0, 1.02],
		intensidadeSol: 0.34,
		corCeu: [0.73, 0.84, 1.05],
		intensidadeCeu: 0.36,
		corRebatimento: [0.87, 0.9, 0.95],
		intensidadeRebatimento: 0.17,
		corCavidade: [0.3, 0.335, 0.39],
		tanRaioSolar: 0.015,
		fatorNoite: 0.45,
		vitrines: VITRINES_CREPUSCULO,
	},
	{
		// Manhã (08:00): fria, clara e arquitetônica, sombras W/R nítidas pelo lado do R
		hora: 8.0,
		azimuteGraus: 41,
		elevacaoGraus: 36,
		corSol: [1.11, 1.09, 1.0],
		intensidadeSol: 0.46,
		corCeu: [0.78, 0.9, 1.07],
		intensidadeCeu: 0.45,
		corRebatimento: [1.01, 1.01, 0.96],
		intensidadeRebatimento: 0.25,
		corCavidade: [0.42, 0.455, 0.515],
		tanRaioSolar: 0.0155,
		fatorNoite: 0.0,
		vitrines: VITRINES_MANHA,
	},
	{
		// Meio-dia (12:30): idêntico à P1 aprovada (azimute 51°, elevação 41°)
		hora: HORA_ANCORA_MEIO_DIA,
		azimuteGraus: SOL_P1_AZIMUTE_GRAUS,
		elevacaoGraus: SOL_P1_ELEVACAO_GRAUS,
		corSol: [1.18, 1.07, 0.88],
		intensidadeSol: 0.48,
		corCeu: [0.81, 0.89, 1.03],
		intensidadeCeu: 0.44,
		corRebatimento: [1.1, 1.0, 0.85],
		intensidadeRebatimento: 0.27,
		corCavidade: [0.44, 0.47, 0.515],
		tanRaioSolar: TAN_RAIO_SOLAR_P1,
		fatorNoite: 0.0,
		vitrines: VITRINES_DIA_P1,
	},
	{
		// Tarde: transição gradual do meio-dia P1 para o dourado do fim de tarde
		hora: 15.75,
		azimuteGraus: 56,
		elevacaoGraus: 37,
		corSol: [1.22, 1.09, 0.8],
		intensidadeSol: 0.47,
		corCeu: [0.79, 0.87, 1.03],
		intensidadeCeu: 0.41,
		corRebatimento: [1.13, 1.02, 0.8],
		intensidadeRebatimento: 0.26,
		corCavidade: [0.425, 0.45, 0.495],
		tanRaioSolar: 0.016,
		fatorNoite: 0.0,
		vitrines: VITRINES_DIA_P1,
	},
	{
		// Fim de tarde dourado (17:45): luz dourada champanhe com sombra azul-ardósia, sem rosa nem filtro laranja
		hora: 17.75,
		azimuteGraus: 59,
		elevacaoGraus: 33,
		corSol: [1.26, 1.11, 0.68],
		intensidadeSol: 0.46,
		corCeu: [0.73, 0.82, 1.02],
		intensidadeCeu: 0.37,
		corRebatimento: [1.16, 1.05, 0.72],
		intensidadeRebatimento: 0.25,
		corCavidade: [0.385, 0.405, 0.455],
		tanRaioSolar: 0.0168,
		fatorNoite: 0.08,
		vitrines: VITRINES_TARDE,
	},
	{
		// Hora azul / crepúsculo: esfria e desce suavemente sem degrau > 18 sRGB por hora
		hora: 20.0,
		azimuteGraus: 53,
		elevacaoGraus: 36,
		corSol: [0.98, 0.97, 0.94],
		intensidadeSol: 0.32,
		corCeu: [0.69, 0.79, 1.02],
		intensidadeCeu: 0.3,
		corRebatimento: [0.86, 0.86, 0.86],
		intensidadeRebatimento: 0.15,
		corCavidade: [0.275, 0.302, 0.355],
		tanRaioSolar: 0.0155,
		fatorNoite: 0.62,
		vitrines: VITRINES_CREPUSCULO,
	},
	{
		// Noite (23:00): Quarto branco em meia-luz azulada + sombra lunar W/R + Vitrines acesas
		hora: 23.0,
		azimuteGraus: 49,
		elevacaoGraus: 39,
		corSol: [0.8, 0.88, 1.04],
		intensidadeSol: 0.24,
		corCeu: [0.66, 0.77, 1.02],
		intensidadeCeu: 0.25,
		corRebatimento: [0.72, 0.78, 0.9],
		intensidadeRebatimento: 0.09,
		corCavidade: [0.185, 0.208, 0.252],
		tanRaioSolar: 0.0145,
		fatorNoite: 1.0,
		vitrines: VITRINES_NOITE,
	},
];

const N_QUADROS = QUADROS_CHAVE_HORA_DIA.length;
const PASSOS_H: readonly number[] = QUADROS_CHAVE_HORA_DIA.map((q, i) => {
	const prox = QUADROS_CHAVE_HORA_DIA[(i + 1) % N_QUADROS];
	const dt = prox.hora - q.hora;
	return dt > 0 ? dt : dt + 24;
});

function calcularTangentesCiclicas(valores: readonly number[]): readonly number[] {
	const d: number[] = new Array(N_QUADROS);
	for (let i = 0; i < N_QUADROS; i++) {
		d[i] = (valores[(i + 1) % N_QUADROS] - valores[i]) / PASSOS_H[i];
	}
	const m: number[] = new Array(N_QUADROS);
	for (let i = 0; i < N_QUADROS; i++) {
		const prev = (i - 1 + N_QUADROS) % N_QUADROS;
		const d0 = d[prev];
		const d1 = d[i];
		if (d0 * d1 <= 0) {
			m[i] = 0;
		} else {
			const w1 = 2 * PASSOS_H[i] + PASSOS_H[prev];
			const w2 = PASSOS_H[i] + 2 * PASSOS_H[prev];
			m[i] = (w1 + w2) / (w1 / d0 + w2 / d1);
		}
	}
	return m;
}

interface CanalCiclico {
	readonly valores: readonly number[];
	readonly tangentes: readonly number[];
}

function criarCanal(extrair: (q: QuadroChaveHoraDia) => number): CanalCiclico {
	const valores = QUADROS_CHAVE_HORA_DIA.map(extrair);
	return { valores, tangentes: calcularTangentesCiclicas(valores) };
}

const CANAIS_LUZ = {
	azimute: criarCanal((q) => q.azimuteGraus),
	elevacao: criarCanal((q) => q.elevacaoGraus),
	solR: criarCanal((q) => q.corSol[0]),
	solG: criarCanal((q) => q.corSol[1]),
	solB: criarCanal((q) => q.corSol[2]),
	intSol: criarCanal((q) => q.intensidadeSol),
	ceuR: criarCanal((q) => q.corCeu[0]),
	ceuG: criarCanal((q) => q.corCeu[1]),
	ceuB: criarCanal((q) => q.corCeu[2]),
	intCeu: criarCanal((q) => q.intensidadeCeu),
	rebR: criarCanal((q) => q.corRebatimento[0]),
	rebG: criarCanal((q) => q.corRebatimento[1]),
	rebB: criarCanal((q) => q.corRebatimento[2]),
	intReb: criarCanal((q) => q.intensidadeRebatimento),
	cavR: criarCanal((q) => q.corCavidade[0]),
	cavG: criarCanal((q) => q.corCavidade[1]),
	cavB: criarCanal((q) => q.corCavidade[2]),
	tanSol: criarCanal((q) => q.tanRaioSolar),
	fatorNoite: criarCanal((q) => q.fatorNoite),
} as const;

interface CanaisVitrine {
	readonly r: CanalCiclico;
	readonly g: CanalCiclico;
	readonly b: CanalCiclico;
	readonly intensidade: CanalCiclico;
}

const CANAIS_VITRINES = Object.fromEntries(
	IDS_OBRAS.map((id) => [
		id,
		{
			r: criarCanal((q) => q.vitrines[id][0]),
			g: criarCanal((q) => q.vitrines[id][1]),
			b: criarCanal((q) => q.vitrines[id][2]),
			intensidade: criarCanal((q) => q.vitrines[id][3]),
		} satisfies CanaisVitrine,
	]),
) as Record<IdObra, CanaisVitrine>;

function localizarSegmento(horaNorm: number): { i0: number; i1: number; h: number; u: number } {
	for (let i = 0; i < N_QUADROS; i++) {
		const t0 = QUADROS_CHAVE_HORA_DIA[i].hora;
		const h = PASSOS_H[i];
		let dt = horaNorm - t0;
		if (dt < 0) dt += 24;
		if (dt < h || i === N_QUADROS - 1) {
			const u = Math.max(0, Math.min(1, dt / h));
			return { i0: i, i1: (i + 1) % N_QUADROS, h, u };
		}
	}
	return { i0: 0, i1: 1, h: PASSOS_H[0], u: 0 };
}

function avaliarCanal(canal: CanalCiclico, i0: number, i1: number, h: number, u: number): number {
	const u2 = u * u;
	const u3 = u2 * u;
	const h00 = 2 * u3 - 3 * u2 + 1;
	const h10 = u3 - 2 * u2 + u;
	const h01 = -2 * u3 + 3 * u2;
	const h11 = u3 - u2;
	return (
		h00 * canal.valores[i0] +
		h10 * h * canal.tangentes[i0] +
		h01 * canal.valores[i1] +
		h11 * h * canal.tangentes[i1]
	);
}

/** Normaliza qualquer número finito de horas para `[0, 24)`. */
export function normalizarHora(hora: number): number {
	if (!Number.isFinite(hora)) return HORA_ANCORA_MEIO_DIA;
	const resto = ((hora % 24) + 24) % 24;
	return resto >= 24 ? 0 : resto;
}

/** Formata horas decimais em `HH:MM` (sem nunca retornar `24:00` ou `XX:60`). */
export function formatarHora(hora: number): string {
	const totalMin = Math.round(normalizarHora(hora) * 60) % 1440;
	const hh = Math.floor(totalMin / 60);
	const mm = totalMin % 60;
	return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Classifica a hora no clima dominante para rótulos acessíveis e telemetria. */
export function classificarClimaHora(hora: number): NomeClimaHora {
	const h = normalizarHora(hora);
	if (h >= 6 && h < 10.5) return 'manha';
	if (h >= 10.5 && h < 16.0) return 'meio-dia';
	if (h >= 16.0 && h < 19.5) return 'fim-de-tarde';
	return 'noite';
}

/**
 * Interpreta o valor de `?hora=HH:MM` (ou `HH:MM:SS`) usado apenas por gates e comparação.
 * Aceita `00:00` até `23:59` (e `24:00` como `0`). Retorna `null` se inválido.
 */
export function interpretarParametroHora(valor: string | null | undefined): number | null {
	if (typeof valor !== 'string') return null;
	const limpo = valor.trim();
	const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(limpo);
	if (!m) return null;
	const hh = Number(m[1]);
	const mm = Number(m[2]);
	const ss = m[3] ? Number(m[3]) : 0;
	if (!Number.isInteger(hh) || !Number.isInteger(mm) || !Number.isInteger(ss)) return null;
	if (hh === 24 && mm === 0 && ss === 0) return 0;
	if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
	return hh + mm / 60 + ss / 3600;
}

/** Lê `?hora=HH:MM` de uma query string (`location.search`) sem acessar DOM. */
export function lerHoraDaQuery(search: string): number | null {
	if (!search) return null;
	const params = new URLSearchParams(search);
	return interpretarParametroHora(params.get('hora'));
}

/** Lê a hora local do relógio do aparelho (`new Date()`), nunca geolocalização. */
export function obterHoraDoRelogio(data: Date = new Date()): number {
	return normalizarHora(data.getHours() + data.getMinutes() / 60 + data.getSeconds() / 3600);
}

/** Avalia o estado completo de iluminação do Quarto e das Vitrines para `hora ∈ [0, 24)`. */
export function avaliarHoraDia(hora: number): EstadoHoraDiaPuro {
	const hNorm = normalizarHora(hora);
	const { i0, i1, h, u } = localizarSegmento(hNorm);

	const azimuteGraus = avaliarCanal(CANAIS_LUZ.azimute, i0, i1, h, u);
	const elevacaoGraus = avaliarCanal(CANAIS_LUZ.elevacao, i0, i1, h, u);
	const fatorNoite = Math.max(0, Math.min(1, avaliarCanal(CANAIS_LUZ.fatorNoite, i0, i1, h, u)));

	const luz: EstadoLuzPuro = {
		direcaoSol: direcaoDeAngulosGraus(azimuteGraus, elevacaoGraus),
		azimuteGraus,
		elevacaoGraus,
		corSol: {
			r: avaliarCanal(CANAIS_LUZ.solR, i0, i1, h, u),
			g: avaliarCanal(CANAIS_LUZ.solG, i0, i1, h, u),
			b: avaliarCanal(CANAIS_LUZ.solB, i0, i1, h, u),
		},
		intensidadeSol: avaliarCanal(CANAIS_LUZ.intSol, i0, i1, h, u),
		corCeu: {
			r: avaliarCanal(CANAIS_LUZ.ceuR, i0, i1, h, u),
			g: avaliarCanal(CANAIS_LUZ.ceuG, i0, i1, h, u),
			b: avaliarCanal(CANAIS_LUZ.ceuB, i0, i1, h, u),
		},
		intensidadeCeu: avaliarCanal(CANAIS_LUZ.intCeu, i0, i1, h, u),
		corRebatimento: {
			r: avaliarCanal(CANAIS_LUZ.rebR, i0, i1, h, u),
			g: avaliarCanal(CANAIS_LUZ.rebG, i0, i1, h, u),
			b: avaliarCanal(CANAIS_LUZ.rebB, i0, i1, h, u),
		},
		intensidadeRebatimento: avaliarCanal(CANAIS_LUZ.intReb, i0, i1, h, u),
		corCavidade: {
			r: avaliarCanal(CANAIS_LUZ.cavR, i0, i1, h, u),
			g: avaliarCanal(CANAIS_LUZ.cavG, i0, i1, h, u),
			b: avaliarCanal(CANAIS_LUZ.cavB, i0, i1, h, u),
		},
		tanRaioSolar: avaliarCanal(CANAIS_LUZ.tanSol, i0, i1, h, u),
	};

	const porObra = {} as Record<IdObra, ConfigLuzVitrinePura>;
	for (const id of IDS_OBRAS) {
		const c = CANAIS_VITRINES[id];
		porObra[id] = {
			cor: {
				r: avaliarCanal(c.r, i0, i1, h, u),
				g: avaliarCanal(c.g, i0, i1, h, u),
				b: avaliarCanal(c.b, i0, i1, h, u),
			},
			intensidade: Math.max(0, avaliarCanal(c.intensidade, i0, i1, h, u)),
		};
	}

	return {
		hora: hNorm,
		clima: classificarClimaHora(hNorm),
		fatorNoite,
		luz,
		vitrines: {
			ativo: true,
			escalaGlobal: 1.0,
			porObra,
		},
	};
}

function smootherstep(x: number): number {
	const t = Math.max(0, Math.min(1, x));
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

function lerpCor(a: CorRgbPura, b: CorRgbPura, t: number): CorRgbPura {
	return {
		r: lerp(a.r, b.r, t),
		g: lerp(a.g, b.g, t),
		b: lerp(a.b, b.b, t),
	};
}

function slerpVetor3(a: Vetor3Puro, b: Vetor3Puro, t: number): Vetor3Puro {
	if (t <= 0) return { x: a.x, y: a.y, z: a.z };
	if (t >= 1) return { x: b.x, y: b.y, z: b.z };
	const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
	const omega = Math.acos(dot);
	if (omega < 1e-5) {
		return normalizarVetor3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
	}
	const sinO = Math.sin(omega);
	const fa = Math.sin((1 - t) * omega) / sinO;
	const fb = Math.sin(t * omega) / sinO;
	return normalizarVetor3(a.x * fa + b.x * fb, a.y * fa + b.y * fb, a.z * fa + b.z * fb);
}

/**
 * Curva de progresso da chegada solar (idêntica a `avaliarDirecaoSol` em `camera.ts`):
 * 0 em `t <= 0,12 s` (garantindo 0,0000% na troca da splash) até 1 em `t >= 1,425 s`.
 */
export function calcularProgressoChegadaLuz(
	tSeg: number,
	duracaoS = DURACAO_CHEGADA_LUZ_S,
): number {
	const u = Math.max(0, Math.min(1, tSeg / Math.max(1e-6, duracaoS)));
	return smootherstep((u - 0.08) / 0.87);
}

const ESTADO_BASE_CHEGADA_P1 = avaliarHoraDia(HORA_ANCORA_MEIO_DIA);

/**
 * Mistura da chegada (`0..1,5 s`):
 * - `t = 0`: direção `SOL_SPLASH_PURO` e atmosfera base P1 (idêntico à splash `0981091` em qualquer hora).
 * - `t >= 1,5 s`: estado integral da hora atual (`estadoAlvo`).
 */
export function misturarChegadaHoraDia(
	estadoAlvo: EstadoHoraDiaPuro,
	tSeg: number,
	duracaoS = DURACAO_CHEGADA_LUZ_S,
): EstadoHoraDiaPuro {
	const s = calcularProgressoChegadaLuz(tSeg, duracaoS);
	const base = ESTADO_BASE_CHEGADA_P1;

	const direcaoSol = slerpVetor3(SOL_SPLASH_PURO, estadoAlvo.luz.direcaoSol, s);
	const azimuteGraus = Math.atan2(direcaoSol.z, direcaoSol.x) / GRAUS_PARA_RAD;
	const elevacaoGraus = Math.asin(Math.max(-1, Math.min(1, direcaoSol.y))) / GRAUS_PARA_RAD;

	const porObra = {} as Record<IdObra, ConfigLuzVitrinePura>;
	for (const id of IDS_OBRAS) {
		const a = base.vitrines.porObra[id];
		const b = estadoAlvo.vitrines.porObra[id];
		porObra[id] = {
			cor: lerpCor(a.cor, b.cor, s),
			intensidade: lerp(a.intensidade, b.intensidade, s),
		};
	}

	return {
		hora: estadoAlvo.hora,
		clima: estadoAlvo.clima,
		fatorNoite: lerp(base.fatorNoite, estadoAlvo.fatorNoite, s),
		luz: {
			direcaoSol,
			azimuteGraus,
			elevacaoGraus,
			corSol: lerpCor(base.luz.corSol, estadoAlvo.luz.corSol, s),
			intensidadeSol: lerp(base.luz.intensidadeSol, estadoAlvo.luz.intensidadeSol, s),
			corCeu: lerpCor(base.luz.corCeu, estadoAlvo.luz.corCeu, s),
			intensidadeCeu: lerp(base.luz.intensidadeCeu, estadoAlvo.luz.intensidadeCeu, s),
			corRebatimento: lerpCor(base.luz.corRebatimento, estadoAlvo.luz.corRebatimento, s),
			intensidadeRebatimento: lerp(
				base.luz.intensidadeRebatimento,
				estadoAlvo.luz.intensidadeRebatimento,
				s,
			),
			corCavidade: lerpCor(base.luz.corCavidade, estadoAlvo.luz.corCavidade, s),
			tanRaioSolar: lerp(base.luz.tanRaioSolar, estadoAlvo.luz.tanRaioSolar, s),
		},
		vitrines: {
			ativo: estadoAlvo.vitrines.ativo,
			escalaGlobal: lerp(base.vitrines.escalaGlobal, estadoAlvo.vitrines.escalaGlobal, s),
			porObra,
		},
	};
}

/**
 * Copia `EstadoLuzPuro` para um `EstadoLuz` (Three.js) já alocado, com zero alocações por quadro.
 */
export function aplicarLuzPuraEmEstadoLuz(origem: EstadoLuzPuro, destino: EstadoLuz): EstadoLuz {
	destino.direcaoSol.set(origem.direcaoSol.x, origem.direcaoSol.y, origem.direcaoSol.z).normalize();
	destino.corSol.setRGB(origem.corSol.r, origem.corSol.g, origem.corSol.b);
	destino.intensidadeSol = origem.intensidadeSol;
	destino.corCeu.setRGB(origem.corCeu.r, origem.corCeu.g, origem.corCeu.b);
	destino.intensidadeCeu = origem.intensidadeCeu;
	destino.corRebatimento.setRGB(
		origem.corRebatimento.r,
		origem.corRebatimento.g,
		origem.corRebatimento.b,
	);
	destino.intensidadeRebatimento = origem.intensidadeRebatimento;
	destino.corCavidade.setRGB(origem.corCavidade.r, origem.corCavidade.g, origem.corCavidade.b);
	destino.tanRaioSolar = origem.tanRaioSolar;
	return destino;
}

/**
 * Copia `EstadoLuzVitrinesPuro` para um `EstadoLuzVitrines` (Three.js) já alocado, com zero alocações.
 */
export function aplicarVitrinesPurasEmEstado(
	origem: EstadoLuzVitrinesPuro,
	destino: EstadoLuzVitrines,
): EstadoLuzVitrines {
	destino.ativo = origem.ativo;
	destino.escalaGlobal = origem.escalaGlobal;
	for (const id of IDS_OBRAS) {
		const src = origem.porObra[id];
		const dst = destino.porObra[id];
		if (!src || !dst) continue;
		dst.cor.setRGB(src.cor.r, src.cor.g, src.cor.b);
		dst.intensidade = src.intensidade;
	}
	return destino;
}
