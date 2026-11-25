import type { EstadoLuz } from './luz';
import type { EstadoLuzVitrines } from './vitrines/luz';
import type { IdObra } from './vitrines/medidas';

/**
 * Modelo puro de iluminação por hora do dia (Q7), sem DOM nem Three.js em runtime.
 * Quatro climas contínuos em 24 h (manhã 08:00, meio-dia P1 12:30, fim de tarde 17:45,
 * noite branca 23:00), interpolados por Hermite cúbica monótona cíclica (PCHIP).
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

export const HORA_ANCORA_MEIO_DIA = 12.5;
export const SOL_P1_AZIMUTE_GRAUS = 51;
export const SOL_P1_ELEVACAO_GRAUS = 41;
export const TAN_RAIO_SOLAR_P1 = 0.0155;
export const DURACAO_CHEGADA_LUZ_S = 1.5;

const RAD = Math.PI / 180;
const IDS_OBRAS: readonly IdObra[] = [
	'tracefarm',
	'pde',
	'clipes',
	'setac2',
	'rastreabilidade',
	'sobre',
	'contato',
];

function norm3(x: number, y: number, z: number): Vetor3Puro {
	const l = Math.hypot(x, y, z) || 1;
	return { x: x / l, y: y / l, z: z / l };
}

/** Direção exata da splash (`DIRECAO_LUZ_RAW = (-0.335, 1.0, 0.26)` normalizada). */
export const SOL_SPLASH_PURO: Readonly<Vetor3Puro> = norm3(-0.335, 1.0, 0.26);

export function direcaoDeAngulosGraus(azimuteGraus: number, elevacaoGraus: number): Vetor3Puro {
	const az = azimuteGraus * RAD;
	const el = elevacaoGraus * RAD;
	const c = Math.cos(el);
	return norm3(c * Math.cos(az), Math.sin(el), c * Math.sin(az));
}

// Perfis de luz interna das Vitrines (ordem = IDS_OBRAS; cada entrada = [r, g, b, intensidade])
// 0: P1 dia, 1: manhã, 2: tarde, 3: crepúsculo/alvorada, 4: noite branca
const PERFIS_VIT: readonly (readonly (readonly [number, number, number, number])[])[] = [
	[
		[1.03, 0.995, 0.94, 1.18],
		[0.97, 0.99, 1.03, 0.94],
		[1.02, 0.995, 0.95, 0.34],
		[0.98, 1, 1.02, 0],
		[1.02, 0.995, 0.95, 0.16],
		[1, 0.99, 0.96, 0.28],
		[1.03, 0.99, 0.93, 0.5],
	],
	[
		[1.01, 0.995, 0.96, 1.06],
		[0.96, 0.99, 1.04, 0.94],
		[1.01, 0.995, 0.97, 0.46],
		[0.97, 1, 1.03, 0.16],
		[1.01, 0.995, 0.97, 0.24],
		[0.99, 0.995, 0.98, 0.32],
		[1.02, 0.995, 0.95, 0.52],
	],
	[
		[1.05, 1.01, 0.9, 1.18],
		[0.98, 0.995, 1.02, 1.08],
		[1.04, 1.005, 0.91, 0.68],
		[0.99, 1, 1, 0.36],
		[1.04, 1, 0.92, 0.44],
		[1.02, 1, 0.94, 0.5],
		[1.05, 1, 0.9, 0.68],
	],
	[
		[1.04, 1, 0.9, 1.42],
		[0.97, 0.995, 1.04, 1.68],
		[1.04, 0.995, 0.91, 1.38],
		[0.97, 1.01, 1.03, 1.32],
		[1.04, 0.995, 0.92, 1.32],
		[1.02, 0.995, 0.94, 1.34],
		[1.05, 0.995, 0.9, 1.42],
	],
	[
		[1.05, 1, 0.89, 1.62],
		[0.97, 0.995, 1.04, 2.38],
		[1.05, 0.995, 0.9, 2.08],
		[0.97, 1.01, 1.03, 2.18],
		[1.04, 0.995, 0.92, 1.98],
		[1.03, 0.995, 0.93, 2],
		[1.05, 0.995, 0.9, 2.04],
	],
];

// [hora, az, el, solR, solG, solB, iSol, ceuR, ceuG, ceuB, iCeu, rebR, rebG, rebB, iReb, cavR, cavG, cavB, tan, fNoite, idxVit]
const TABELA_CLIMAS: readonly (readonly number[])[] = [
	[2, 48, 39, 0.8, 0.88, 1.04, 0.24, 0.66, 0.77, 1.02, 0.25, 0.72, 0.78, 0.9, 0.09, 0.185, 0.208, 0.252, 0.0145, 1, 4],
	[5.5, 43, 36, 0.98, 1, 1.02, 0.34, 0.73, 0.84, 1.05, 0.36, 0.87, 0.9, 0.95, 0.17, 0.3, 0.335, 0.39, 0.015, 0.45, 3],
	[8, 41, 36, 1.11, 1.09, 1, 0.46, 0.78, 0.9, 1.07, 0.45, 1.01, 1.01, 0.96, 0.25, 0.42, 0.455, 0.515, 0.0155, 0, 1],
	[12.5, 51, 41, 1.18, 1.07, 0.88, 0.48, 0.81, 0.89, 1.03, 0.44, 1.1, 1, 0.85, 0.27, 0.44, 0.47, 0.515, 0.0155, 0, 0],
	[15.75, 56, 37, 1.22, 1.09, 0.8, 0.47, 0.79, 0.87, 1.03, 0.41, 1.13, 1.02, 0.8, 0.26, 0.425, 0.45, 0.495, 0.016, 0, 0],
	[17.75, 59, 33, 1.26, 1.11, 0.68, 0.46, 0.73, 0.82, 1.02, 0.37, 1.16, 1.05, 0.72, 0.25, 0.385, 0.405, 0.455, 0.0168, 0.08, 2],
	[20, 53, 36, 0.98, 0.97, 0.94, 0.32, 0.69, 0.79, 1.02, 0.3, 0.86, 0.86, 0.86, 0.15, 0.275, 0.302, 0.355, 0.0155, 0.62, 3],
	[23, 49, 39, 0.8, 0.88, 1.04, 0.24, 0.66, 0.77, 1.02, 0.25, 0.72, 0.78, 0.9, 0.09, 0.185, 0.208, 0.252, 0.0145, 1, 4],
];

const N_QUADROS = TABELA_CLIMAS.length;
const N_CANAIS = 19 + IDS_OBRAS.length * 4;

interface CachePchip {
	readonly passos: readonly number[];
	readonly valores: readonly (readonly number[])[];
	readonly tangentes: readonly (readonly number[])[];
}

let cachePchip: CachePchip | null = null;
let cacheBaseP1: EstadoHoraDiaPuro | null = null;

function obterCachePchip(): CachePchip {
	if (cachePchip) return cachePchip;
	const passos = TABELA_CLIMAS.map((q, i) => {
		const dt = TABELA_CLIMAS[(i + 1) % N_QUADROS][0] - q[0];
		return dt > 0 ? dt : dt + 24;
	});
	const matriz: number[][] = Array.from({ length: N_CANAIS }, () => new Array<number>(N_QUADROS));
	for (let i = 0; i < N_QUADROS; i++) {
		const row = TABELA_CLIMAS[i];
		for (let c = 0; c < 19; c++) matriz[c][i] = row[c + 1];
		const vit = PERFIS_VIT[row[20]];
		for (let o = 0; o < IDS_OBRAS.length; o++) {
			const base = 19 + o * 4;
			matriz[base][i] = vit[o][0];
			matriz[base + 1][i] = vit[o][1];
			matriz[base + 2][i] = vit[o][2];
			matriz[base + 3][i] = vit[o][3];
		}
	}
	const tangentes = matriz.map((vals) => {
		const d = vals.map((v, i) => (vals[(i + 1) % N_QUADROS] - v) / passos[i]);
		return vals.map((_, i) => {
			const prev = (i - 1 + N_QUADROS) % N_QUADROS;
			const d0 = d[prev];
			const d1 = d[i];
			if (d0 * d1 <= 0) return 0;
			const w1 = 2 * passos[i] + passos[prev];
			const w2 = passos[i] + 2 * passos[prev];
			return (w1 + w2) / (w1 / d0 + w2 / d1);
		});
	});
	cachePchip = { passos, valores: matriz, tangentes };
	return cachePchip;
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
	if (h >= 10.5 && h < 16) return 'meio-dia';
	if (h >= 16 && h < 19.5) return 'fim-de-tarde';
	return 'noite';
}

/** Interpreta `?hora=HH:MM` (ou `HH:MM:SS`) apenas para gates e comparação. */
export function interpretarParametroHora(valor: string | null | undefined): number | null {
	if (typeof valor !== 'string') return null;
	const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(valor.trim());
	if (!m) return null;
	const hh = Number(m[1]);
	const mm = Number(m[2]);
	const ss = m[3] ? Number(m[3]) : 0;
	if (hh === 24 && mm === 0 && ss === 0) return 0;
	if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
	return hh + mm / 60 + ss / 3600;
}

/** Lê `?hora=HH:MM` de uma query string (`location.search`) sem acessar DOM. */
export function lerHoraDaQuery(search: string): number | null {
	return search ? interpretarParametroHora(new URLSearchParams(search).get('hora')) : null;
}

/** Lê a hora local do relógio do aparelho (`new Date()`), nunca geolocalização. */
export function obterHoraDoRelogio(data: Date = new Date()): number {
	return normalizarHora(data.getHours() + data.getMinutes() / 60 + data.getSeconds() / 3600);
}

/** Avalia o estado completo de iluminação do Quarto e das Vitrines para `hora ∈ [0, 24)`. */
export function avaliarHoraDia(hora: number): EstadoHoraDiaPuro {
	const hNorm = normalizarHora(hora);
	const { passos, valores, tangentes } = obterCachePchip();

	let i0 = 0;
	let h = passos[0];
	let u = 0;
	for (let i = 0; i < N_QUADROS; i++) {
		let dt = hNorm - TABELA_CLIMAS[i][0];
		if (dt < 0) dt += 24;
		if (dt < passos[i] || i === N_QUADROS - 1) {
			i0 = i;
			h = passos[i];
			u = Math.max(0, Math.min(1, dt / h));
			break;
		}
	}
	const i1 = (i0 + 1) % N_QUADROS;
	const u2 = u * u;
	const u3 = u2 * u;
	const h00 = 2 * u3 - 3 * u2 + 1;
	const h10 = (u3 - 2 * u2 + u) * h;
	const h01 = -2 * u3 + 3 * u2;
	const h11 = (u3 - u2) * h;

	const ev = (c: number): number =>
		h00 * valores[c][i0] + h10 * tangentes[c][i0] + h01 * valores[c][i1] + h11 * tangentes[c][i1];

	const az = ev(0);
	const el = ev(1);
	const porObra = {} as Record<IdObra, ConfigLuzVitrinePura>;
	for (let o = 0; o < IDS_OBRAS.length; o++) {
		const b = 19 + o * 4;
		porObra[IDS_OBRAS[o]] = {
			cor: { r: ev(b), g: ev(b + 1), b: ev(b + 2) },
			intensidade: Math.max(0, ev(b + 3)),
		};
	}

	return {
		hora: hNorm,
		clima: classificarClimaHora(hNorm),
		fatorNoite: Math.max(0, Math.min(1, ev(18))),
		luz: {
			direcaoSol: direcaoDeAngulosGraus(az, el),
			azimuteGraus: az,
			elevacaoGraus: el,
			corSol: { r: ev(2), g: ev(3), b: ev(4) },
			intensidadeSol: ev(5),
			corCeu: { r: ev(6), g: ev(7), b: ev(8) },
			intensidadeCeu: ev(9),
			corRebatimento: { r: ev(10), g: ev(11), b: ev(12) },
			intensidadeRebatimento: ev(13),
			corCavidade: { r: ev(14), g: ev(15), b: ev(16) },
			tanRaioSolar: ev(17),
		},
		vitrines: { ativo: true, escalaGlobal: 1, porObra },
	};
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerpCor = (a: CorRgbPura, b: CorRgbPura, t: number): CorRgbPura => ({
	r: lerp(a.r, b.r, t),
	g: lerp(a.g, b.g, t),
	b: lerp(a.b, b.b, t),
});

/** Curva de chegada solar (idêntica a `avaliarDirecaoSol` em `camera.ts`: 0 em `t <= 0,12 s`, 1 em `t >= 1,425 s`). */
export function calcularProgressoChegadaLuz(
	tSeg: number,
	duracaoS = DURACAO_CHEGADA_LUZ_S,
): number {
	const u = Math.max(0, Math.min(1, tSeg / Math.max(1e-6, duracaoS)));
	const x = Math.max(0, Math.min(1, (u - 0.08) / 0.87));
	return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Mistura da chegada (`0..1,5 s`): `t = 0` idêntico à splash `0981091` em qualquer hora. */
export function misturarChegadaHoraDia(
	estadoAlvo: EstadoHoraDiaPuro,
	tSeg: number,
	duracaoS = DURACAO_CHEGADA_LUZ_S,
): EstadoHoraDiaPuro {
	const s = calcularProgressoChegadaLuz(tSeg, duracaoS);
	const base = (cacheBaseP1 ??= avaliarHoraDia(HORA_ANCORA_MEIO_DIA));
	const a = SOL_SPLASH_PURO;
	const b = estadoAlvo.luz.direcaoSol;
	let direcaoSol: Vetor3Puro;
	if (s <= 0) direcaoSol = { x: a.x, y: a.y, z: a.z };
	else if (s >= 1) direcaoSol = { x: b.x, y: b.y, z: b.z };
	else {
		const omega = Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)));
		if (omega < 1e-5) direcaoSol = norm3(lerp(a.x, b.x, s), lerp(a.y, b.y, s), lerp(a.z, b.z, s));
		else {
			const sinO = Math.sin(omega);
			const fa = Math.sin((1 - s) * omega) / sinO;
			const fb = Math.sin(s * omega) / sinO;
			direcaoSol = norm3(a.x * fa + b.x * fb, a.y * fa + b.y * fb, a.z * fa + b.z * fb);
		}
	}

	const porObra = {} as Record<IdObra, ConfigLuzVitrinePura>;
	for (const id of IDS_OBRAS) {
		const va = base.vitrines.porObra[id];
		const vb = estadoAlvo.vitrines.porObra[id];
		porObra[id] = { cor: lerpCor(va.cor, vb.cor, s), intensidade: lerp(va.intensidade, vb.intensidade, s) };
	}

	return {
		hora: estadoAlvo.hora,
		clima: estadoAlvo.clima,
		fatorNoite: lerp(base.fatorNoite, estadoAlvo.fatorNoite, s),
		luz: {
			direcaoSol,
			azimuteGraus: Math.atan2(direcaoSol.z, direcaoSol.x) / RAD,
			elevacaoGraus: Math.asin(Math.max(-1, Math.min(1, direcaoSol.y))) / RAD,
			corSol: lerpCor(base.luz.corSol, estadoAlvo.luz.corSol, s),
			intensidadeSol: lerp(base.luz.intensidadeSol, estadoAlvo.luz.intensidadeSol, s),
			corCeu: lerpCor(base.luz.corCeu, estadoAlvo.luz.corCeu, s),
			intensidadeCeu: lerp(base.luz.intensidadeCeu, estadoAlvo.luz.intensidadeCeu, s),
			corRebatimento: lerpCor(base.luz.corRebatimento, estadoAlvo.luz.corRebatimento, s),
			intensidadeRebatimento: lerp(base.luz.intensidadeRebatimento, estadoAlvo.luz.intensidadeRebatimento, s),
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

/** Copia `EstadoLuzPuro` para `EstadoLuz` (Three.js) in-place, zero alocações por quadro. */
export function aplicarLuzPuraEmEstadoLuz(origem: EstadoLuzPuro, destino: EstadoLuz): EstadoLuz {
	destino.direcaoSol.set(origem.direcaoSol.x, origem.direcaoSol.y, origem.direcaoSol.z).normalize();
	destino.corSol.setRGB(origem.corSol.r, origem.corSol.g, origem.corSol.b);
	destino.intensidadeSol = origem.intensidadeSol;
	destino.corCeu.setRGB(origem.corCeu.r, origem.corCeu.g, origem.corCeu.b);
	destino.intensidadeCeu = origem.intensidadeCeu;
	destino.corRebatimento.setRGB(origem.corRebatimento.r, origem.corRebatimento.g, origem.corRebatimento.b);
	destino.intensidadeRebatimento = origem.intensidadeRebatimento;
	destino.corCavidade.setRGB(origem.corCavidade.r, origem.corCavidade.g, origem.corCavidade.b);
	destino.tanRaioSolar = origem.tanRaioSolar;
	return destino;
}

/** Copia `EstadoLuzVitrinesPuro` para `EstadoLuzVitrines` (Three.js) in-place, zero alocações. */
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
