import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
	aplicarLuzPuraEmEstadoLuz,
	aplicarVitrinesPurasEmEstado,
	avaliarHoraDia,
	calcularProgressoChegadaLuz,
	formatarHora,
	HORA_ANCORA_MEIO_DIA,
	interpretarParametroHora,
	lerHoraDaQuery,
	misturarChegadaHoraDia,
	normalizarHora,
	obterHoraDoRelogio,
	SOL_P1_AZIMUTE_GRAUS,
	SOL_P1_ELEVACAO_GRAUS,
	SOL_SPLASH_PURO,
	TAN_RAIO_SOLAR_P1,
} from '../../src/scripts/quarto/hora-dia.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HORA_DIA_PATH = path.resolve(__dirname, '../../src/scripts/quarto/hora-dia.ts');

function linearParaSrgb255(c) {
	const x = Math.max(0, Math.min(1, c));
	const s = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
	return s * 255;
}

function estimarParedeSrgb(luz) {
	const fCeu = 0.3;
	const fPiso = 0.24;
	const forcaPiso = Math.max(0.25, Math.min(1.0, luz.direcaoSol.y * 1.15));
	const ao = 0.94;
	const albedo = [0.955, 0.948, 0.93];
	const r =
		albedo[0] *
		(luz.corCavidade.r +
			luz.corCeu.r * luz.intensidadeCeu * fCeu +
			luz.corRebatimento.r * luz.intensidadeRebatimento * forcaPiso * fPiso * 0.65) *
		ao;
	const g =
		albedo[1] *
		(luz.corCavidade.g +
			luz.corCeu.g * luz.intensidadeCeu * fCeu +
			luz.corRebatimento.g * luz.intensidadeRebatimento * forcaPiso * fPiso * 0.65) *
		ao;
	const b =
		albedo[2] *
		(luz.corCavidade.b +
			luz.corCeu.b * luz.intensidadeCeu * fCeu +
			luz.corRebatimento.b * luz.intensidadeRebatimento * forcaPiso * fPiso * 0.65) *
		ao;
	return [linearParaSrgb255(r), linearParaSrgb255(g), linearParaSrgb255(b)];
}

function estimarPisoSrgb(luz, sombra) {
	const fCeu = 0.55;
	const ao = 0.96;
	const albedo = [0.975, 0.968, 0.948];
	const ndotl = Math.max(0, luz.direcaoSol.y);
	const solFator = luz.intensidadeSol * ndotl * (1 - sombra);
	const r = albedo[0] * ((luz.corCavidade.r + luz.corCeu.r * luz.intensidadeCeu * fCeu) * ao + luz.corSol.r * solFator);
	const g = albedo[1] * ((luz.corCavidade.g + luz.corCeu.g * luz.intensidadeCeu * fCeu) * ao + luz.corSol.g * solFator);
	const b = albedo[2] * ((luz.corCavidade.b + luz.corCeu.b * luz.intensidadeCeu * fCeu) * ao + luz.corSol.b * solFator);
	return [linearParaSrgb255(r), linearParaSrgb255(g), linearParaSrgb255(b)];
}

function lumSrgb([r, g, b]) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('pureza: sem import de runtime do Three.js, sem DOM e sem geolocalização', () => {
	const fonte = fs.readFileSync(HORA_DIA_PATH, 'utf8');
	assert.equal(/^\s*import\s+(?!type\b).*['"]three['"]/m.test(fonte), false, 'Não pode importar Three.js em runtime');
	assert.equal(/\b(window|document)\b/.test(fonte), false, 'Não pode referenciar window ou document');
	assert.equal(/geolocation/i.test(fonte), false, 'Nunca pode mencionar ou chamar geolocation');
});

test('meio-dia (12:30): idêntico à P1 aprovada (azimute 51°, elevação 41° e luzes padrão)', () => {
	const st = avaliarHoraDia(HORA_ANCORA_MEIO_DIA);
	assert.equal(st.clima, 'meio-dia');
	assert.ok(Math.abs(st.luz.azimuteGraus - SOL_P1_AZIMUTE_GRAUS) < 1e-9);
	assert.ok(Math.abs(st.luz.elevacaoGraus - SOL_P1_ELEVACAO_GRAUS) < 1e-9);
	assert.ok(Math.abs(st.luz.corSol.r - 1.18) < 1e-9);
	assert.ok(Math.abs(st.luz.corSol.g - 1.07) < 1e-9);
	assert.ok(Math.abs(st.luz.corSol.b - 0.88) < 1e-9);
	assert.ok(Math.abs(st.luz.intensidadeSol - 0.48) < 1e-9);
	assert.ok(Math.abs(st.luz.corCeu.r - 0.81) < 1e-9);
	assert.ok(Math.abs(st.luz.corCeu.g - 0.89) < 1e-9);
	assert.ok(Math.abs(st.luz.corCeu.b - 1.03) < 1e-9);
	assert.ok(Math.abs(st.luz.intensidadeCeu - 0.44) < 1e-9);
	assert.ok(Math.abs(st.luz.corRebatimento.r - 1.1) < 1e-9);
	assert.ok(Math.abs(st.luz.corRebatimento.g - 1.0) < 1e-9);
	assert.ok(Math.abs(st.luz.corRebatimento.b - 0.85) < 1e-9);
	assert.ok(Math.abs(st.luz.intensidadeRebatimento - 0.27) < 1e-9);
	assert.ok(Math.abs(st.luz.corCavidade.r - 0.44) < 1e-9);
	assert.ok(Math.abs(st.luz.corCavidade.g - 0.47) < 1e-9);
	assert.ok(Math.abs(st.luz.corCavidade.b - 0.515) < 1e-9);
	assert.ok(Math.abs(st.luz.tanRaioSolar - TAN_RAIO_SOLAR_P1) < 1e-9);

	assert.ok(Math.abs(st.vitrines.porObra.tracefarm.intensidade - 1.18) < 1e-9);
	assert.ok(Math.abs(st.vitrines.porObra.pde.intensidade - 0.94) < 1e-9);
	assert.ok(Math.abs(st.vitrines.porObra.clipes.intensidade - 0.34) < 1e-9);
	assert.ok(Math.abs(st.vitrines.porObra.setac2.intensidade - 0.0) < 1e-9);
});

test('continuidade passo de 1 minuto (1440 amostras) e periodicidade 23:59 → 00:00', () => {
	const amostras = [];
	for (let min = 0; min < 1440; min++) {
		amostras.push(avaliarHoraDia(min / 60));
	}

	let maxDeltaAz = 0;
	let maxDeltaEl = 0;
	let maxDeltaLumMin = 0;
	let maxDeltaVit = 0;

	for (let min = 0; min < 1440; min++) {
		const a = amostras[min];
		const b = amostras[(min + 1) % 1440];
		const normA = Math.hypot(a.luz.direcaoSol.x, a.luz.direcaoSol.y, a.luz.direcaoSol.z);
		assert.ok(Math.abs(normA - 1) < 1e-9, `Vetor direção não unitário em min=${min}`);
		assert.ok(a.luz.direcaoSol.x > 0.2 && a.luz.direcaoSol.z > 0.2 && a.luz.direcaoSol.y > 0.4, `Arco fora da faixa W/R em min=${min}`);

		maxDeltaAz = Math.max(maxDeltaAz, Math.abs(b.luz.azimuteGraus - a.luz.azimuteGraus));
		maxDeltaEl = Math.max(maxDeltaEl, Math.abs(b.luz.elevacaoGraus - a.luz.elevacaoGraus));
		maxDeltaLumMin = Math.max(maxDeltaLumMin, Math.abs(lumSrgb(estimarParedeSrgb(b.luz)) - lumSrgb(estimarParedeSrgb(a.luz))));
		for (const id of Object.keys(a.vitrines.porObra)) {
			maxDeltaVit = Math.max(
				maxDeltaVit,
				Math.abs(b.vitrines.porObra[id].intensidade - a.vitrines.porObra[id].intensidade),
			);
		}
	}

	assert.ok(maxDeltaAz < 0.25, `Salto de azimute por minuto alto: ${maxDeltaAz}`);
	assert.ok(maxDeltaEl < 0.15, `Salto de elevação por minuto alto: ${maxDeltaEl}`);
	assert.ok(maxDeltaLumMin < 0.6, `Salto de luminância por minuto alto: ${maxDeltaLumMin}`);
	assert.ok(maxDeltaVit < 0.02, `Salto de luz das Vitrines por minuto alto: ${maxDeltaVit}`);

	// Periodicidade exata em 0h vs 24h e 23:55 vs 00:05
	const h0 = avaliarHoraDia(0);
	const h24 = avaliarHoraDia(24);
	assert.deepEqual(h0, h24);
	const h2355 = avaliarHoraDia(23 + 55 / 60);
	const h0005 = avaliarHoraDia(5 / 60);
	const deltaMeiaNoite = Math.abs(lumSrgb(estimarParedeSrgb(h0005.luz)) - lumSrgb(estimarParedeSrgb(h2355.luz)));
	assert.ok(deltaMeiaNoite < 1.0, `Descontinuidade na meia-noite: ${deltaMeiaNoite}`);
});

test('limites do briefing: passo horário <= 18 sRGB, noite branca azulada, sombra lunar e Vitrines acesas', () => {
	// 24 amostras horárias
	let maxDeltaHora = 0;
	for (let h = 0; h < 24; h++) {
		const a = avaliarHoraDia(h);
		const b = avaliarHoraDia((h + 1) % 24);
		const dParede = Math.abs(lumSrgb(estimarParedeSrgb(b.luz)) - lumSrgb(estimarParedeSrgb(a.luz)));
		const dPiso = Math.abs(lumSrgb(estimarPisoSrgb(b.luz, 0)) - lumSrgb(estimarPisoSrgb(a.luz, 0)));
		maxDeltaHora = Math.max(maxDeltaHora, dParede, dPiso);
	}
	assert.ok(maxDeltaHora <= 18, `Passo horário excedeu 18 sRGB: ${maxDeltaHora.toFixed(2)}`);

	// Noite (23:00): paredes 55..195 sRGB, B - R >= 6 sRGB, contraste sombra piso >= 10 sRGB, todas as 4 Vitrines acesas
	const noite = avaliarHoraDia(23);
	const paredeNoite = estimarParedeSrgb(noite.luz);
	const lumNoite = lumSrgb(paredeNoite);
	assert.ok(lumNoite >= 55 && lumNoite <= 195, `Luminância parede noite fora de 55..195: ${lumNoite.toFixed(1)}`);
	assert.ok(paredeNoite[2] - paredeNoite[0] >= 6, `Noite não azulada o bastante: B-R=${(paredeNoite[2] - paredeNoite[0]).toFixed(1)}`);

	const pisoLua = lumSrgb(estimarPisoSrgb(noite.luz, 0));
	const pisoSombra = lumSrgb(estimarPisoSrgb(noite.luz, 1));
	assert.ok(pisoLua - pisoSombra >= 10, `Sombra lunar W/R fraca no piso: ${(pisoLua - pisoSombra).toFixed(1)}`);

	for (const id of ['tracefarm', 'pde', 'clipes', 'setac2']) {
		assert.ok(noite.vitrines.porObra[id].intensidade >= 1.2, `Vitrine ${id} apagada à noite`);
	}
});

test('mistura da chegada (0..1,5 s): t=0 idêntico à splash em qualquer hora e t=1,5 idêntico ao alvo', () => {
	assert.equal(calcularProgressoChegadaLuz(0), 0);
	assert.equal(calcularProgressoChegadaLuz(1.5), 1);

	for (const hora of [0, 8, 12.5, 17.75, 23]) {
		const alvo = avaliarHoraDia(hora);
		const t0 = misturarChegadaHoraDia(alvo, 0);
		assert.ok(Math.abs(t0.luz.direcaoSol.x - SOL_SPLASH_PURO.x) < 1e-12);
		assert.ok(Math.abs(t0.luz.direcaoSol.y - SOL_SPLASH_PURO.y) < 1e-12);
		assert.ok(Math.abs(t0.luz.direcaoSol.z - SOL_SPLASH_PURO.z) < 1e-12);
		assert.ok(Math.abs(t0.luz.corCavidade.r - 0.44) < 1e-12);
		assert.ok(Math.abs(t0.luz.intensidadeSol - 0.48) < 1e-12);

		const tFim = misturarChegadaHoraDia(alvo, 1.5);
		assert.ok(Math.abs(tFim.luz.direcaoSol.x - alvo.luz.direcaoSol.x) < 1e-9);
		assert.ok(Math.abs(tFim.luz.direcaoSol.y - alvo.luz.direcaoSol.y) < 1e-9);
		assert.ok(Math.abs(tFim.luz.direcaoSol.z - alvo.luz.direcaoSol.z) < 1e-9);
		assert.ok(Math.abs(tFim.luz.corCavidade.b - alvo.luz.corCavidade.b) < 1e-9);
		assert.ok(Math.abs(tFim.vitrines.porObra.setac2.intensidade - alvo.vitrines.porObra.setac2.intensidade) < 1e-9);
	}
});

test('parser ?hora=HH:MM, normalização, formatação e adaptadores zero-alocação', () => {
	assert.equal(interpretarParametroHora('08:00'), 8);
	assert.equal(interpretarParametroHora('12:30'), 12.5);
	assert.equal(interpretarParametroHora('17:45'), 17.75);
	assert.equal(interpretarParametroHora('23:00'), 23);
	assert.equal(interpretarParametroHora('24:00'), 0);
	assert.equal(interpretarParametroHora('25:00'), null);
	assert.equal(interpretarParametroHora('12:60'), null);
	assert.equal(interpretarParametroHora('-1:00'), null);
	assert.equal(interpretarParametroHora('abc'), null);
	assert.equal(interpretarParametroHora(''), null);

	assert.equal(lerHoraDaQuery('?quarto=1&hora=17:45'), 17.75);
	assert.equal(lerHoraDaQuery('?quarto=1'), null);

	assert.equal(normalizarHora(-1), 23);
	assert.equal(normalizarHora(24), 0);
	assert.equal(normalizarHora(NaN), HORA_ANCORA_MEIO_DIA);

	assert.equal(formatarHora(0), '00:00');
	assert.equal(formatarHora(12.5), '12:30');
	assert.equal(formatarHora(23.9999), '00:00');
	assert.equal(obterHoraDoRelogio(new Date(2026, 10, 25, 17, 45, 0)), 17.75);

	// Adaptadores in-place (duck-typing Three.js Vector3/Color)
	const mkColor = () => ({
		r: 0,
		g: 0,
		b: 0,
		setRGB(r, g, b) {
			this.r = r;
			this.g = g;
			this.b = b;
			return this;
		},
	});
	const destinoLuz = {
		direcaoSol: {
			x: 0,
			y: 0,
			z: 0,
			set(x, y, z) {
				this.x = x;
				this.y = y;
				this.z = z;
				return this;
			},
			normalize() {
				const l = Math.hypot(this.x, this.y, this.z) || 1;
				this.x /= l;
				this.y /= l;
				this.z /= l;
				return this;
			},
		},
		corSol: mkColor(),
		intensidadeSol: 0,
		corCeu: mkColor(),
		intensidadeCeu: 0,
		corRebatimento: mkColor(),
		intensidadeRebatimento: 0,
		corCavidade: mkColor(),
		tanRaioSolar: 0,
	};
	const destinoVit = {
		ativo: false,
		escalaGlobal: 0,
		porObra: Object.fromEntries(
			['tracefarm', 'pde', 'clipes', 'setac2', 'rastreabilidade', 'sobre', 'contato'].map((id) => [
				id,
				{ cor: mkColor(), intensidade: 0 },
			]),
		),
	};
	const noite = avaliarHoraDia(23);
	aplicarLuzPuraEmEstadoLuz(noite.luz, destinoLuz);
	aplicarVitrinesPurasEmEstado(noite.vitrines, destinoVit);
	assert.ok(Math.abs(destinoLuz.intensidadeSol - noite.luz.intensidadeSol) < 1e-12);
	assert.ok(Math.abs(destinoVit.porObra.setac2.intensidade - noite.vitrines.porObra.setac2.intensidade) < 1e-12);
});
