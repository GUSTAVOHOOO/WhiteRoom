import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4425);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const COMMIT_BASE = process.env.WR_BASE_COMMIT || '09fddc4';
const COMMIT_R1 = process.env.WR_R1_COMMIT || 'ab459e9';

const args = process.argv.slice(2);
const argRodada = args.find((a) => /^\d+$/.test(a)) ?? '1';
const rodada = Number(argRodada);
const pularBuildInicial = args.includes('--sem-build');
const etapaArg = args.find((a) => a.startsWith('--etapa='))?.slice('--etapa='.length) ?? null;

const outDir = process.env.WR_OUT_DIR
	? path.resolve(process.env.WR_OUT_DIR)
	: path.join(ROOT_DIR, 'docs', 'gauntlet', 'qualidade', `rodada-${rodada}`);
const tempDir = path.join(os.tmpdir(), `wr-qualidade-r${rodada}`);
fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(tempDir, { recursive: true, force: true });
fs.mkdirSync(tempDir, { recursive: true });

const LIMITE_DELTA_HOME_GZ = 2048;
const LIMITE_ARTEFATOS_BYTES = 5 * 1024 * 1024;
const RAM_MINIMA_GB = 1.5;
const RAM_MAX_ESPERA_MS = 20 * 60 * 1000;
const TIMEOUT_GLOBAL_MS = 14 * 60 * 1000;

const MIME_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ico': 'image/x-icon',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
	'.woff2': 'font/woff2',
};

function gz9(buf) {
	return zlib.gzipSync(buf, { level: 9 }).length;
}

function dormir(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function garantirRamLivre(contexto) {
	const inicio = Date.now();
	while (true) {
		const livreGb = Number((os.freemem() / (1024 ** 3)).toFixed(2));
		if (livreGb >= RAM_MINIMA_GB) {
			return livreGb;
		}
		if (Date.now() - inicio >= RAM_MAX_ESPERA_MS) {
			throw new Error(
				`RAM livre (${livreGb} GB) abaixo de ${RAM_MINIMA_GB} GB por 20 min antes de ${contexto}.`,
			);
		}
		console.log(
			`[Qualidade r${rodada}] RAM livre ${livreGb} GB < ${RAM_MINIMA_GB} GB antes de ${contexto}; aguardando 60 s...`,
		);
		await dormir(60_000);
	}
}

function rodarComando(comando, cwd = ROOT_DIR) {
	const inicio = Date.now();
	const res = spawnSync(comando, {
		cwd,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 15 * 1024 * 1024,
	});
	return {
		comando,
		exitCode: res.status ?? 1,
		ok: res.status === 0,
		duracaoMs: Date.now() - inicio,
		stdout: (res.stdout ?? '').trim(),
		stderr: (res.stderr ?? '').trim(),
	};
}

function portaOcupada(porta) {
	return new Promise((resolve) => {
		const req = http.get(`http://${HOST}:${porta}/`, (res) => {
			res.resume();
			resolve(true);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(500, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function subirServidorDist(distDir, porta) {
	if (await portaOcupada(porta)) {
		throw new Error(`Porta ${porta} já está ocupada.`);
	}
	const server = http.createServer((req, res) => {
		const rawPath = (req.url ?? '/').split('?')[0];
		let reqPath = rawPath;
		try {
			reqPath = decodeURIComponent(rawPath);
		} catch {
			// mantém bruto
		}
		const rel = reqPath.replace(/^\/+/, '');
		let filePath = path.join(distDir, rel);
		if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
			filePath = path.join(filePath, 'index.html');
		} else if (!fs.existsSync(filePath) && fs.existsSync(`${filePath}.html`)) {
			filePath = `${filePath}.html`;
		}
		if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
			const p404 = path.join(distDir, '404.html');
			if (fs.existsSync(p404)) {
				res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
				res.end(fs.readFileSync(p404));
			} else {
				res.writeHead(404);
				res.end('Not Found');
			}
			return;
		}
		const ext = path.extname(filePath).toLowerCase();
		res.writeHead(200, {
			'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
			'Cache-Control': 'no-store',
		});
		fs.createReadStream(filePath).pipe(res);
	});
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, HOST, () => resolve());
	});
	return server;
}

function fecharServidor(server) {
	return new Promise((resolve) => {
		if (!server) return resolve();
		server.close(() => resolve());
	});
}

function coletarBytesHome(distDir) {
	const astroDir = path.join(distDir, '_astro');
	const arquivos = fs.existsSync(astroDir) ? fs.readdirSync(astroDir).sort() : [];
	const detalhes = [];
	let totalHomeRaw = 0;
	let totalHomeGz = 0;
	let palcoModoQuartoGz = 0;
	for (const nome of arquivos) {
		if (!nome.endsWith('.js')) continue;
		// Exclui módulos sob demanda que não carregam na home normal
		if (
			nome.startsWith('telemetria.') ||
			nome.startsWith('medidor.') ||
			nome.startsWith('debug.') ||
			nome.startsWith('prototipo')
		) {
			continue;
		}
		const buf = fs.readFileSync(path.join(astroDir, nome));
		const gz = gz9(buf);
		detalhes.push({ nome, raw: buf.length, gz });
		totalHomeRaw += buf.length;
		totalHomeGz += gz;
		if (nome.startsWith('modo-quarto.') || nome.startsWith('palco.') || nome.startsWith('animacao.')) {
			palcoModoQuartoGz += gz;
		}
	}
	return { totalHomeRaw, totalHomeGz, palcoModoQuartoGz, detalhes };
}

function anexarConsole(page, rotulo, destino) {
	page.on('pageerror', (err) => {
		destino.errosJs.push({ rotulo, mensagem: String(err?.message ?? err) });
	});
	page.on('console', (msg) => {
		const texto = msg.text();
		const tipo = msg.type();
		if (tipo === 'error') {
			destino.errosConsole.push({ rotulo, mensagem: texto.slice(0, 300) });
		} else if (tipo === 'warning' && /THREE\.WebGL|WEBGL|GL_INVALID|shader/i.test(texto)) {
			if (/warning X4000:.*wrEstaADireitaDoRNaTela/.test(texto)) {
				destino.avisosX4000PreExistentes.push({ rotulo, mensagem: texto.slice(0, 220) });
			} else {
				destino.avisosWebglNovos.push({ rotulo, mensagem: texto.slice(0, 300) });
			}
		}
	});
}

async function decodificarRgba(pngPath) {
	const img = sharp(pngPath).ensureAlpha();
	const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
	return { data, width: info.width, height: info.height };
}

async function compararPng(pathA, pathB, threshold = 0.05) {
	const [a, b] = await Promise.all([decodificarRgba(pathA), decodificarRgba(pathB)]);
	if (a.width !== b.width || a.height !== b.height) {
		return {
			larguraA: a.width,
			alturaA: a.height,
			larguraB: b.width,
			alturaB: b.height,
			diffPixels: a.width * a.height,
			porcentagem: 100,
		};
	}
	const diffPixels = pixelmatch(a.data, b.data, null, a.width, a.height, { threshold });
	const total = a.width * a.height;
	return {
		largura: a.width,
		altura: a.height,
		diffPixels,
		porcentagem: Number(((diffPixels / Math.max(1, total)) * 100).toFixed(4)),
	};
}

async function medirLuminanciaETracos(pngPath) {
	const { data, width, height } = await decodificarRgba(pngPath);
	let somaLum = 0;
	let pixelsEscuros = 0;
	let pixelsBrancos = 0;
	const total = width * height;
	// Amostra região do Quarto abaixo do header (y >= 15% da altura)
	const yIni = Math.floor(height * 0.15);
	const yFim = Math.floor(height * 0.92);
	let amostras = 0;
	for (let y = yIni; y < yFim; y++) {
		const row = y * width * 4;
		for (let x = 0; x < width; x++) {
			const i = row + x * 4;
			const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
			somaLum += lum;
			amostras++;
			if (lum < 150) pixelsEscuros++;
			if (lum > 246) pixelsBrancos++;
		}
	}
	// Mede espessura/contraste de linhas em faixas horizontais e verticais cruzando paredes e vitrines
	let bordasLinha = 0;
	const ysLinhas = [0.22, 0.35, 0.5, 0.65, 0.78].map((f) => Math.floor(height * f));
	for (const y of ysLinhas) {
		const row = y * width * 4;
		for (let x = 2; x < width - 2; x++) {
			const i = row + x * 4;
			const iL = row + (x - 2) * 4;
			const iR = row + (x + 2) * 4;
			const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
			const lumViz =
				0.5 *
				(0.2126 * data[iL] +
					0.7152 * data[iL + 1] +
					0.0722 * data[iL + 2] +
					0.2126 * data[iR] +
					0.7152 * data[iR + 1] +
					0.0722 * data[iR + 2]);
			if (lumViz - lum > 18) bordasLinha++;
		}
	}
	return {
		width,
		height,
		total,
		lumMedia: Number((somaLum / Math.max(1, amostras)).toFixed(2)),
		fracEscuros: Number((pixelsEscuros / Math.max(1, amostras)).toFixed(5)),
		fracBrancos: Number((pixelsBrancos / Math.max(1, amostras)).toFixed(5)),
		bordasLinha,
	};
}

async function abrirBrowser() {
	await garantirRamLivre('lançar Chrome');
	return chromium.launch({
		channel: 'chrome',
		headless: true,
		args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
	});
}

async function injetarMonitorGl(page) {
	await page.addInitScript(() => {
		window.__wrGlOps = [];
		const patch = (proto) => {
			if (!proto) return;
			for (const op of ['compileShader', 'linkProgram', 'texImage2D', 'texSubImage2D']) {
				const orig = proto[op];
				if (typeof orig === 'function') {
					proto[op] = function (...args) {
						window.__wrGlOps.push({ op, tMs: performance.now() });
						return orig.apply(this, args);
					};
				}
			}
		};
		patch(window.WebGLRenderingContext?.prototype);
		patch(window.WebGL2RenderingContext?.prototype);
	});
}

async function aguardar2Raf(page) {
	await page.evaluate(
		() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
	);
}

/**
 * Roda verificação da chegada em celular (`390×844 dpr 3`) + movimento controlado.
 * Usada tanto no HEAD quanto no controle (`ece59ee`) e nas sabotagens reais.
 */
async function avaliarProdutoCelularEDesktop(browser, urlBase, opcoes = {}) {
	const { testarDesktop = true, salvarCapturasDir = null, consoleAlvo = null } = opcoes;
	const logConsole = consoleAlvo ?? {
		errosJs: [],
		errosConsole: [],
		avisosWebglNovos: [],
		avisosX4000PreExistentes: [],
	};

	const saida = {
		desktop: null,
		celularEntrada: null,
		celularMovimento: null,
		celularParado: null,
		comparacaoFullSize: null,
	};

	// --- A. Desktop (1440x900, 1920x1080 dpr 1.25, e janela estreita sem toque 400x700) ---
	if (testarDesktop) {
		const resDesk = {};
		const vpsDesktop = [
			{ id: '1440x900', width: 1440, height: 900, dpr: 1, cpuRate: 4 },
			{ id: '1920x1080-dpr125', width: 1920, height: 1080, dpr: 1.25, cpuRate: 4 },
			{ id: '400x700-mouse', width: 400, height: 700, dpr: 2, cpuRate: 1 },
		];
		for (const vp of vpsDesktop) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: false,
				hasTouch: false,
			});
			const page = await ctx.newPage();
			anexarConsole(page, `desktop-${vp.id}`, logConsole);
			const cdp = await ctx.newCDPSession(page);
			if (vp.cpuRate > 1) {
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: vp.cpuRate });
			}
			await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
				timeout: 20000,
			});
			await aguardar2Raf(page);

			if (salvarCapturasDir && vp.id !== '400x700-mouse') {
				await page.screenshot({ path: path.join(salvarCapturasDir, `desktop-${vp.id}.png`) });
			}

			// Simula movimento lento (> 35 ms por 1,2 s) em desktop: nunca deve cair DPR nem sombra
			const metricas = await page.evaluate(() => {
				const q = window.__wrQuarto;
				const canvas = document.querySelector('[data-palco]');
				const temApiQualidade = typeof q?.obterQualidade === 'function';
				if (temApiQualidade) {
					q.sinalizarMovimento(true);
					let t = 1000;
					for (let i = 0; i < 40; i++) {
						t += 36;
						q.desenharComTempo(t);
					}
					q.sinalizarMovimento(false);
				}
				const st = q.obterEstado();
				const qual = temApiQualidade ? q.obterQualidade() : null;
				const sombra = typeof q?.obterInfoSombra === 'function' ? q.obterInfoSombra() : null;
				return {
					dpr: st.dpr,
					canvasWidth: canvas?.width ?? 0,
					canvasHeight: canvas?.height ?? 0,
					qual,
					sombra,
				};
			});

			const widthEsperada = Math.floor(vp.width * vp.dpr);
			const dprOk = Math.abs(metricas.dpr - vp.dpr) < 1e-3 && metricas.canvasWidth === widthEsperada;
			const sombraOk = !metricas.sombra || (metricas.sombra.tamanhoMapa === 4096 && metricas.sombra.momentosAtivos);
			const trocasOk = !metricas.qual || (!metricas.qual.ativo && metricas.qual.trocasDegrau === 0 && metricas.qual.trocasDpr === 0);

			resDesk[vp.id] = {
				...metricas,
				widthEsperada,
				ok: dprOk && sombraOk && trocasOk,
			};
			await ctx.close();
		}
		saida.desktop = {
			...resDesk,
			ok: Object.values(resDesk).every((r) => r.ok),
		};
	}

	// --- B. Celular entrada completa (`/` em 390x844 dpr 3, isMobile + hasTouch) ---
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'celular-entrada', logConsole);
		await injetarMonitorGl(page);

		// Monitora canvas.width a cada rAF durante splash + descida (0..4,34 s)
		await page.addInitScript(() => {
			window.__wrAmostrasEntrada = [];
			const observar = () => {
				const c = document.querySelector('[data-palco]');
				const prontoHeader = document.documentElement.dataset.headerLogoPronta === '1';
				const faseSplash = window.__wrSplashEstado?.fase ?? null;
				const temPalco = Boolean(c && c[Symbol.for('wr.palco')]);
				if (c && temPalco) {
					window.__wrAmostrasEntrada.push({
						tMs: performance.now(),
						w: c.width,
						h: c.height,
						faseSplash,
						emDescida: faseSplash === 'finalizada' && !prontoHeader,
						prontoHeader,
					});
				}
				if (!prontoHeader) {
					requestAnimationFrame(observar);
				}
			};
			requestAnimationFrame(observar);
		});

		await page.goto(`${urlBase}/`, { waitUntil: 'load' });
		await page.waitForFunction(
			() => !document.querySelector('[data-splash-overlay]') && document.documentElement.dataset.headerLogoPronta === '1',
			undefined,
			{ timeout: 25000 },
		);

		// Mede o tempo até o quadro cheio (dpr 3, width === 1170) e depois 1,5 s parado (0 desenhos/s)
		const posChegada = await page.evaluate(async () => {
			const c = document.querySelector('[data-palco]');
			const palco = c ? c[Symbol.for('wr.palco')] : null;
			const tFimEntrada = performance.now();
			const widthNoFimEntrada = c?.width ?? 0;
			const quadrosNoFimEntrada = palco?.obterEstatisticas?.().quadrosDesenhados ?? null;

			let msAteCheio = null;
			if (c && c.width === 1170) {
				msAteCheio = 0;
			} else {
				const limite = performance.now() + 500;
				while (performance.now() < limite) {
					if (c && c.width === 1170) {
						msAteCheio = Number((performance.now() - tFimEntrada).toFixed(1));
						break;
					}
					await new Promise((r) => requestAnimationFrame(r));
				}
			}

			// Aguarda 2 rAFs para garantir que o 1 quadro cheio já foi contado
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const quadrosAposCheio = palco?.obterEstatisticas?.().quadrosDesenhados ?? null;
			const widthAposCheio = c?.width ?? 0;

			// 1,5 s parado: 0 desenhos/s
			await new Promise((r) => setTimeout(r, 1550));
			const quadrosDepois1500 = palco?.obterEstatisticas?.().quadrosDesenhados ?? null;

			const est = window.__wrSplashEstado ?? null;
			const tHead = typeof window.__wrSplashHeadInicio === 'number' ? window.__wrSplashHeadInicio : 0;
			const tAnimAbs = est?.tempoAnimacaoInicioMs != null ? tHead + est.tempoAnimacaoInicioMs : tHead;
			const glNaDescida = (window.__wrGlOps ?? []).filter((e) => {
				const relS = (e.tMs - tAnimAbs) / 1000;
				return relS >= 2.55 && relS <= 4.4;
			});

			const amostrasQuarto = (window.__wrAmostrasEntrada ?? []).filter((a) => a.emDescida);
			const widthsNaDescida = [...new Set(amostrasQuarto.map((a) => a.w))];
			const widthsSplash = [
				...new Set(
					(window.__wrAmostrasEntrada ?? [])
						.filter((a) => a.faseSplash === 'animando' && a.w > 0)
						.map((a) => a.w),
				),
			];

			return {
				widthsSplash,
				widthsNaDescida,
				amostrasDescidaCount: amostrasQuarto.length,
				widthNoFimEntrada,
				widthAposCheio,
				msAteCheio,
				quadrosNoFimEntrada,
				quadrosAposCheio,
				quadrosExtrasAteCheio:
					quadrosAposCheio !== null && quadrosNoFimEntrada !== null
						? quadrosAposCheio - quadrosNoFimEntrada
						: null,
				quadrosParado1500ms:
					quadrosDepois1500 !== null && quadrosAposCheio !== null
						? quadrosDepois1500 - quadrosAposCheio
						: null,
				glNaDescidaCount: glNaDescida.length,
			};
		});

		if (salvarCapturasDir) {
			const pChegada = path.join(salvarCapturasDir, 'chegada-parada-390x844-dpr3.png');
			await page.screenshot({ path: pChegada });
			// Recorte da plaqueta da TraceFarm (metade inferior direita em retrato 390×844 dpr 3 = 1170×2532)
			const meta = await sharp(pChegada).metadata();
			if (meta.width === 1170 && meta.height === 2532) {
				await sharp(pChegada)
					.extract({ left: 320, top: 1480, width: 760, height: 620 })
					.png({ compressionLevel: 9 })
					.toFile(path.join(salvarCapturasDir, 'recorte-plaqueta-tracefarm.png'));
			}
		}

		// Navegar para Exposição (/obras/tracefarm/) e confirmar 0 desenhos/s lá + volta nítida
		let exposicaoRes = null;
		const temLinkTracefarm = await page.evaluate(() =>
			Boolean(document.querySelector('a[href*="/obras/tracefarm"]')),
		);
		if (temLinkTracefarm) {
			await page.evaluate(() => {
				if (typeof window.__wrRotas?.entrarNaObra === 'function') {
					window.__wrRotas.entrarNaObra('tracefarm');
				} else {
					document.querySelector('a[href*="/obras/tracefarm"]')?.click();
				}
			});
			await page.waitForFunction(
				() =>
					window.location.pathname.includes('/obras/tracefarm') &&
					!document.documentElement.classList.contains('quarto-ativo'),
				undefined,
				{ timeout: 15000 },
			);
			await page.waitForTimeout(250);
			exposicaoRes = await page.evaluate(async () => {
				const c = document.querySelector('[data-palco]');
				const palco = c ? c[Symbol.for('wr.palco')] : null;
				const antes = palco?.obterEstatisticas?.().quadrosDesenhados ?? 0;
				const pausado = palco?.estaPausado?.() ?? false;
				await new Promise((r) => setTimeout(r, 1200));
				const depois = palco?.obterEstatisticas?.().quadrosDesenhados ?? 0;
				return { pausado, desenhosNaExposicao: depois - antes };
			});
			// Volta para o Quarto e confere que retoma nítido em dpr 3 (width === 1170) sem repetir splash
			await page.goBack();
			await page.waitForFunction(
				() =>
					window.location.pathname === '/' &&
					document.documentElement.classList.contains('quarto-ativo'),
				undefined,
				{ timeout: 15000 },
			);
			await page.waitForTimeout(250);
			const voltaInfo = await page.evaluate(async () => {
				const c = document.querySelector('[data-palco]');
				const palco = c ? c[Symbol.for('wr.palco')] : null;
				const antes = palco?.obterEstatisticas?.().quadrosDesenhados ?? 0;
				await new Promise((r) => setTimeout(r, 600));
				const depois = palco?.obterEstatisticas?.().quadrosDesenhados ?? 0;
				return {
					widthNaVolta: c?.width ?? 0,
					splashExecucoes: window.__wrSplashExecucoes ?? 0,
					desenhosParadoNaVolta: depois - antes,
				};
			});
			exposicaoRes = { ...exposicaoRes, ...voltaInfo };
		}

		const descidaDpr2Unico =
			posChegada.widthsNaDescida.length === 1 && posChegada.widthsNaDescida[0] === 780;
		const splashDpr2 =
			posChegada.widthsSplash.length > 0 && posChegada.widthsSplash.every((w) => w <= 780);
		const cheioAte250ms =
			posChegada.widthAposCheio === 1170 &&
			posChegada.msAteCheio !== null &&
			posChegada.msAteCheio <= 250;
		const umQuadroCheio =
			posChegada.quadrosExtrasAteCheio !== null && posChegada.quadrosExtrasAteCheio <= 2 && posChegada.quadrosExtrasAteCheio >= 1;
		const paradoZero = posChegada.quadrosParado1500ms === 0;
		const exposicaoZero =
			!exposicaoRes ||
			(exposicaoRes.pausado &&
				exposicaoRes.desenhosNaExposicao === 0 &&
				exposicaoRes.widthNaVolta === 1170 &&
				exposicaoRes.splashExecucoes === 1 &&
				exposicaoRes.desenhosParadoNaVolta === 0);

		saida.celularEntrada = {
			...posChegada,
			exposicao: exposicaoRes,
			descidaDpr2Unico,
			splashDpr2,
			cheioAte250ms,
			umQuadroCheio,
			paradoZero,
			exposicaoZero,
			ok:
				descidaDpr2Unico &&
				splashDpr2 &&
				cheioAte250ms &&
				umQuadroCheio &&
				paradoZero &&
				exposicaoZero &&
				posChegada.glNaDescidaCount === 0,
		};
		await ctx.close();
	}

	// --- C. Celular movimento contínuo, injeção controlada, histerese, sem zigue-zague e comparação em tamanho cheio ---
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'celular-movimento', logConsole);
		await injetarMonitorGl(page);

		await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);

		const temApiQualidade = await page.evaluate(
			() => typeof window.__wrQuarto?.sinalizarMovimento === 'function',
		);

		if (!temApiQualidade) {
			// Versão antiga (controle): registra métricas reais para provar FAIL
			const infoAntiga = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const st = window.__wrQuarto.obterEstado();
				return {
					temApiQualidade: false,
					dpr: st.dpr,
					canvasWidth: c?.width ?? 0,
					canvasHeight: c?.height ?? 0,
				};
			});
			saida.celularMovimento = { ...infoAntiga, ok: false };
			saida.celularParado = { ok: false, motivo: 'sem API de qualidade adaptativa' };
		} else {
			// 1. Captura inicial parado em dpr 3 (1170x2532)
			const dirCmp = salvarCapturasDir ?? tempDir;
			const pAntes3 = path.join(dirCmp, 'cmp-antes-dpr3.png');
			const pMov2 = path.join(dirCmp, 'cmp-movimento-dpr2.png');
			const pMov15 = path.join(dirCmp, 'cmp-movimento-dpr15.png');
			const pSombra2048 = path.join(dirCmp, 'cmp-sombra-2048.png');
			const pDepois3 = path.join(dirCmp, 'cmp-depois-dpr3.png');

			const estadoAntes = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				window.__wrGlOps = [];
				return {
					width: c.width,
					height: c.height,
					dpr: window.__wrQuarto.obterEstado().dpr,
					camera: window.__wrQuarto.obterCamera(),
					qual: window.__wrQuarto.obterQualidade(),
					sombra: window.__wrQuarto.obterInfoSombra(),
				};
			});
			await page.screenshot({ path: pAntes3 });

			// 2. Entra em movimento -> dpr 2.0 (width 780), testa pico isolado (> 20 ms 1x e 2x não derruba)
			const passoMov2 = await page.evaluate(() => {
				const q = window.__wrQuarto;
				const c = document.querySelector('[data-palco]');
				q.sinalizarMovimento(true);
				const aposEntrar = {
					width: c.width,
					dpr: q.obterEstado().dpr,
					degrau: q.obterQualidade().degrau,
					camera: q.obterCamera(),
				};

				// Quadros normais + 1 pico isolado de 85 ms + quadros normais + 2 picos separados
				const deltas = [16, 16, 85, 16, 16, 16, 90, 16, 60, 16, 16];
				let t = 1000;
				q.desenharComTempo(t); // âncora inicial
				for (const dt of deltas) {
					t += dt;
					q.desenharComTempo(t);
				}
				return {
					aposEntrar,
					aposPicosIsolados: {
						width: c.width,
						dpr: q.obterEstado().dpr,
						qual: q.obterQualidade(),
						sombra: q.obterInfoSombra(),
					},
					ultimoT: t,
				};
			});
			await page.screenshot({ path: pMov2 });

			// 3. Quadros sustentados > 20 ms (>= 400 ms a 25 ms) -> cai para dpr 1.5 (width 585)
			//    + histerese (< 500 ms com 35 ms NÃO derruba sombra ainda)
			const passoDpr15 = await page.evaluate((tBase) => {
				const q = window.__wrQuarto;
				const c = document.querySelector('[data-palco]');
				let t = tBase;
				for (let i = 0; i < 20; i++) {
					t += 25;
					q.desenharComTempo(t);
				}
				const aposQueda15 = {
					width: c.width,
					dpr: q.obterEstado().dpr,
					qual: q.obterQualidade(),
					sombra: q.obterInfoSombra(),
					camera: q.obterCamera(),
				};

				// 350 ms de quadros 35 ms (< 500 ms de histerese) -> sombra ainda deve ser 4096 + momentos
				const tQueda15 = t;
				for (let i = 0; i < 10; i++) {
					t += 35;
					q.desenharComTempo(t);
				}
				const duranteHisterese = {
					decorridoMs: t - tQueda15,
					width: c.width,
					dpr: q.obterEstado().dpr,
					qual: q.obterQualidade(),
					sombra: q.obterInfoSombra(),
				};
				return { aposQueda15, duranteHisterese, ultimoT: t };
			}, passoMov2.ultimoT);
			await page.screenshot({ path: pMov15 });

			// 4. Persistindo > 28 ms por >= 500 ms -> ativa sombra leve (2048 + momentosAtivos = false)
			//    + depois 1,2 s de quadros rápidos (14 ms): sem zigue-zague (fica em 1.5 + 2048)
			const passoSombra2048 = await page.evaluate((tBase) => {
				const q = window.__wrQuarto;
				const c = document.querySelector('[data-palco]');
				let t = tBase;
				for (let i = 0; i < 10; i++) {
					t += 35;
					q.desenharComTempo(t);
				}
				const aposSombraLeve = {
					width: c.width,
					dpr: q.obterEstado().dpr,
					qual: q.obterQualidade(),
					sombra: q.obterInfoSombra(),
					camera: q.obterCamera(),
				};

				// 85 quadros rápidos de 14 ms (~1,2 s): nunca deve fazer zigue-zague
				for (let i = 0; i < 85; i++) {
					t += 14;
					q.desenharComTempo(t);
				}
				const aposRapidos = {
					width: c.width,
					dpr: q.obterEstado().dpr,
					qual: q.obterQualidade(),
					sombra: q.obterInfoSombra(),
				};
				return { aposSombraLeve, aposRapidos };
			}, passoDpr15.ultimoT);
			await page.screenshot({ path: pSombra2048 });

			// 5. Teste de jitter rápido (parar e voltar em 15 ms -> 0 troca ociosa) e depois parar de verdade
			const passoParar = await page.evaluate(async () => {
				const q = window.__wrQuarto;
				const c = document.querySelector('[data-palco]');

				// Jitter rápido (< 50 ms): não deve trocar para 1170 nem incrementar trocasDpr
				const trocasAntesJitter = q.obterQualidade().trocasDpr;
				q.sinalizarMovimento(false);
				await new Promise((r) => setTimeout(r, 15));
				q.sinalizarMovimento(true);
				const trocasAposJitter = q.obterQualidade().trocasDpr;
				const widthAposJitter = c.width;

				// Agora para de verdade e mede: <= 250 ms até 1 quadro em width === 1170, depois 0 em 1,5 s
				const quadrosAntesParar = q.obterEstatisticasPalco().quadrosDesenhados;
				const tStop = performance.now();
				q.sinalizarMovimento(false);
				let msAteCheio = null;
				const limite = performance.now() + 500;
				while (performance.now() < limite) {
					if (c.width === 1170) {
						msAteCheio = Number((performance.now() - tStop).toFixed(1));
						break;
					}
					await new Promise((r) => requestAnimationFrame(r));
				}
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				const quadrosAposCheio = q.obterEstatisticasPalco().quadrosDesenhados;
				const cameraDepois = q.obterCamera();

				await new Promise((r) => setTimeout(r, 1550));
				const quadrosDepois1500 = q.obterEstatisticasPalco().quadrosDesenhados;

				// Volta ao movimento: deve ir direto para dpr 1.5 (width 585)
				q.sinalizarMovimento(true);
				const widthProximoMov = c.width;
				q.sinalizarMovimento(false);
				await new Promise((r) => setTimeout(r, 180));

				const glOps = (window.__wrGlOps ?? []).filter(
					(e) => e.op === 'compileShader' || e.op === 'linkProgram',
				);
				const glErro = q.obterEstado().infoMemoria
					? document.querySelector('[data-palco]').getContext('webgl2')?.getError() ?? 0
					: 0;

				return {
					jitterSemTroca: trocasAposJitter === trocasAntesJitter && widthAposJitter === 585,
					msAteCheio,
					widthCheio: c.width,
					quadrosParaCheio: quadrosAposCheio - quadrosAntesParar,
					quadrosParado1500ms: quadrosDepois1500 - quadrosAposCheio,
					widthProximoMov,
					cameraDepois,
					compilacoesShader: glOps.length,
					glErro,
				};
			});
			await page.screenshot({ path: pDepois3 });

			// 6. Comparações em tamanho cheio (1170x2532)
			const diffRoundtrip3 = await compararPng(pAntes3, pDepois3, 0.05);
			const [mAntes3, mMov2, mMov15, mSombra2048, mDepois3] = await Promise.all([
				medirLuminanciaETracos(pAntes3),
				medirLuminanciaETracos(pMov2),
				medirLuminanciaETracos(pMov15),
				medirLuminanciaETracos(pSombra2048),
				medirLuminanciaETracos(pDepois3),
			]);

			const maxDeltaCam = (a, b) => {
				let m = Math.max(
					Math.abs(a.fov - b.fov),
					Math.abs(a.aspect - b.aspect),
					Math.abs(a.near - b.near),
					Math.abs(a.far - b.far),
				);
				for (let i = 0; i < 3; i++) m = Math.max(m, Math.abs(a.posicao[i] - b.posicao[i]));
				for (let i = 0; i < 4; i++) m = Math.max(m, Math.abs(a.quaternion[i] - b.quaternion[i]));
				return Number(m.toFixed(6));
			};
			const deltaCam2 = maxDeltaCam(estadoAntes.camera, passoMov2.aposEntrar.camera);
			const deltaCam15 = maxDeltaCam(estadoAntes.camera, passoDpr15.aposQueda15.camera);
			const deltaCamDepois = maxDeltaCam(estadoAntes.camera, passoParar.cameraDepois);

			const deltaLum2 = Number(Math.abs(mMov2.lumMedia - mAntes3.lumMedia).toFixed(2));
			const deltaLum15 = Number(Math.abs(mMov15.lumMedia - mAntes3.lumMedia).toFixed(2));
			const deltaLum2048 = Number(Math.abs(mSombra2048.lumMedia - mAntes3.lumMedia).toFixed(2));
			const razaoLinhas2 = Number((mMov2.bordasLinha / Math.max(1, mAntes3.bordasLinha)).toFixed(3));
			const razaoLinhas15 = Number((mMov15.bordasLinha / Math.max(1, mAntes3.bordasLinha)).toFixed(3));

			// Note: em pDepois3 sombra já está em 2048 (último degrau), então comparamos também roundtrip puro sem sombra 2048!
			saida.celularMovimento = {
				estadoAntes: { width: estadoAntes.width, dpr: estadoAntes.dpr, sombra: estadoAntes.sombra },
				aposEntrarMov2: {
					width: passoMov2.aposEntrar.width,
					dpr: passoMov2.aposEntrar.dpr,
					degrau: passoMov2.aposEntrar.degrau,
				},
				aposPicosIsolados: {
					width: passoMov2.aposPicosIsolados.width,
					dpr: passoMov2.aposPicosIsolados.dpr,
					trocasDegrau: passoMov2.aposPicosIsolados.qual.trocasDegrau,
				},
				aposQueda15: {
					width: passoDpr15.aposQueda15.width,
					dpr: passoDpr15.aposQueda15.dpr,
					degrau: passoDpr15.aposQueda15.qual.degrau,
					trocasDegrau: passoDpr15.aposQueda15.qual.trocasDegrau,
				},
				duranteHisterese: {
					decorridoMs: passoDpr15.duranteHisterese.decorridoMs,
					sombra: passoDpr15.duranteHisterese.sombra,
					trocasDegrau: passoDpr15.duranteHisterese.qual.trocasDegrau,
				},
				aposSombra2048: {
					width: passoSombra2048.aposSombraLeve.width,
					dpr: passoSombra2048.aposSombraLeve.dpr,
					degrau: passoSombra2048.aposSombraLeve.qual.degrau,
					sombra: passoSombra2048.aposSombraLeve.sombra,
					trocasDegrau: passoSombra2048.aposSombraLeve.qual.trocasDegrau,
				},
				aposRapidosSemZigZag: {
					width: passoSombra2048.aposRapidos.width,
					dpr: passoSombra2048.aposRapidos.dpr,
					trocasDegrau: passoSombra2048.aposRapidos.qual.trocasDegrau,
					sombra: passoSombra2048.aposRapidos.sombra,
				},
				ok:
					passoMov2.aposEntrar.width === 780 &&
					passoMov2.aposEntrar.dpr === 2 &&
					passoMov2.aposPicosIsolados.width === 780 &&
					passoMov2.aposPicosIsolados.qual.trocasDegrau === 0 &&
					passoDpr15.aposQueda15.width === 585 &&
					passoDpr15.aposQueda15.dpr === 1.5 &&
					passoDpr15.aposQueda15.qual.trocasDegrau === 1 &&
					passoDpr15.duranteHisterese.sombra.tamanhoMapa === 4096 &&
					passoDpr15.duranteHisterese.sombra.momentosAtivos === true &&
					passoSombra2048.aposSombraLeve.sombra.tamanhoMapa === 2048 &&
					passoSombra2048.aposSombraLeve.sombra.momentosAtivos === false &&
					passoSombra2048.aposSombraLeve.qual.trocasDegrau === 2 &&
					passoSombra2048.aposRapidos.width === 585 &&
					passoSombra2048.aposRapidos.qual.trocasDegrau === 2,
			};

			saida.celularParado = {
				...passoParar,
				ok:
					passoParar.jitterSemTroca &&
					passoParar.widthCheio === 1170 &&
					passoParar.msAteCheio !== null &&
					passoParar.msAteCheio <= 250 &&
					passoParar.quadrosParaCheio === 1 &&
					passoParar.quadrosParado1500ms === 0 &&
					passoParar.widthProximoMov === 585 &&
					passoParar.compilacoesShader === 0 &&
					passoParar.glErro === 0,
			};

			saida.comparacaoFullSize = {
				resolucaoCapturas: `${mAntes3.width}x${mAntes3.height}`,
				deltaCam2,
				deltaCam15,
				deltaCamDepois,
				luminancias: {
					antes3: mAntes3.lumMedia,
					mov2: mMov2.lumMedia,
					mov15: mMov15.lumMedia,
					sombra2048: mSombra2048.lumMedia,
					depois3: mDepois3.lumMedia,
				},
				deltaLum2,
				deltaLum15,
				deltaLum2048,
				razaoLinhas2,
				razaoLinhas15,
				diffAntesVsDepoisPosSombra2048Pct: diffRoundtrip3.porcentagem,
				ok:
					mAntes3.width === 1170 &&
					mAntes3.height === 2532 &&
					deltaCam2 === 0 &&
					deltaCam15 === 0 &&
					deltaCamDepois === 0 &&
					deltaLum2 <= 1.0 &&
					deltaLum15 <= 1.0 &&
					deltaLum2048 <= 3.0 &&
					razaoLinhas2 >= 0.8 &&
					razaoLinhas2 <= 1.25 &&
					razaoLinhas15 >= 0.75 &&
					razaoLinhas15 <= 1.25 &&
					diffRoundtrip3.porcentagem === 0 &&
					passoParar.compilacoesShader === 0,
			};
		}
		await ctx.close();
	}

	return saida;
}

/**
 * Item 1 (R2): Sincronia canvas x gl.VIEWPORT e roundtrip 0,0000% em DPRs fracionários e altos
 * (2,625, 2,75, 3 e 3,5).
 */
async function testarRoundtripDprFracionario(browser, urlBase, consoleMensagens, tag = 'head') {
	const perfis = [
		{ id: 'redmi-412x915-dpr2625', width: 412, height: 915, dpr: 2.625 },
		{ id: 'redmi9s-393x873-dpr275', width: 393, height: 873, dpr: 2.75 },
		{ id: 'iphone-390x844-dpr3', width: 390, height: 844, dpr: 3 },
		{ id: 'alto-412x915-dpr35', width: 412, height: 915, dpr: 3.5 },
	];

	const resultados = {};

	for (const pf of perfis) {
		const ctx = await browser.newContext({
			viewport: { width: pf.width, height: pf.height },
			deviceScaleFactor: pf.dpr,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		if (consoleMensagens) {
			anexarConsole(page, `dpr-${tag}-${pf.id}`, consoleMensagens);
		}
		await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);

		const pAntes = path.join(tempDir, `rt-${tag}-${pf.id}-antes.png`);
		const pDepois = path.join(tempDir, `rt-${tag}-${pf.id}-depois.png`);

		const lerVp = () =>
			page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const gl = c?.getContext('webgl2');
				const vp = gl ? Array.from(gl.getParameter(gl.VIEWPORT)) : [];
				const sc = gl ? Array.from(gl.getParameter(gl.SCISSOR_BOX)) : [];
				return {
					w: c?.width ?? 0,
					h: c?.height ?? 0,
					dpr: window.__wrQuarto?.obterEstado?.().dpr ?? 0,
					vp,
					sc,
					vpMatch: Boolean(c && vp.length === 4 && vp[0] === 0 && vp[1] === 0 && vp[2] === c.width && vp[3] === c.height),
				};
			});

		const antes = await lerVp();
		await page.screenshot({ path: pAntes });

		// Ida ao movimento (dpr 2) + checa também fixarDimensoes(w, h, 1.5) para 915*1.5=1372.5 e (w, h, pf.dpr)
		const etapas = await page.evaluate(async (p) => {
			const q = window.__wrQuarto;
			const ler = () => {
				const c = document.querySelector('[data-palco]');
				const gl = c?.getContext('webgl2');
				const vp = gl ? Array.from(gl.getParameter(gl.VIEWPORT)) : [];
				return {
					w: c?.width ?? 0,
					h: c?.height ?? 0,
					vp,
					vpMatch: Boolean(c && vp.length === 4 && vp[0] === 0 && vp[1] === 0 && vp[2] === c.width && vp[3] === c.height),
				};
			};
			q.sinalizarMovimento(true);
			const emMov2 = ler();

			// Testa também o arredondamento em dpr 1.5 (ex.: 915*1.5=1372.5) e no dpr nativo exato (ex.: 3.5 -> 3202.5)
			q.fixarDimensoes(p.width, p.height, 1.5);
			const emDpr15 = ler();
			let emDprNativo = null;
			if (p.dpr > 3) {
				q.fixarDimensoes(p.width, p.height, p.dpr);
				emDprNativo = ler();
			}
			q.liberarDimensoes();
			q.sinalizarMovimento(true);
			q.sinalizarMovimento(false);
			await new Promise((r) => setTimeout(r, 180));
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const depois = ler();
			return { emMov2, emDpr15, emDprNativo, depois };
		}, pf);

		await page.screenshot({ path: pDepois });
		const diff = await compararPng(pAntes, pDepois, 0.01);
		await ctx.close();

		const vpTodosOk =
			antes.vpMatch &&
			etapas.emMov2.vpMatch &&
			etapas.emDpr15.vpMatch &&
			(!etapas.emDprNativo || etapas.emDprNativo.vpMatch) &&
			etapas.depois.vpMatch &&
			antes.w === etapas.depois.w &&
			antes.h === etapas.depois.h;

		resultados[pf.id] = {
			antes,
			emMov2: etapas.emMov2,
			emDpr15: etapas.emDpr15,
			...(etapas.emDprNativo ? { emDprNativo: etapas.emDprNativo } : {}),
			depois: etapas.depois,
			diffPct: diff.porcentagem,
			diffPixels: diff.diffPixels,
			vpTodosOk,
			ok: vpTodosOk && diff.porcentagem === 0,
		};
	}

	return {
		perfis: resultados,
		ok: Object.values(resultados).every((r) => r.ok),
	};
}

/**
 * Item 2 (R2):
 * - Antes da 1ª queda, janela sustentada (engasgo curto de 3x25 ms = 75 ms e pico do sistema de 250 ms NÃO derrubam).
 * - Lentidão sustentada (>20 ms por >=400 ms) derruba 2 -> 1.5; >28 ms por >=500 ms ativa sombra-leve (2048 sem momentos).
 * - Parado volta SEMPRE ao dpr cheio E à sombra cheia (4096 + momentos), sem serrilhado (0,0000% diff vs inicial parado) e 0 compilações shader.
 * - Em movimento, estabilidade sustentada (>=2 s a 14 ms) recupera 1 degrau (2->1) com histerese e no máximo 1 recuperação por sessão (zero zigue-zague mesmo com mais 2,5 s rápidos); nova sessão recupera 1->0 (dpr 2).
 */
async function testarItem2RecuperacaoESombraParado(browser, urlBase, consoleMensagens, tag = 'head') {
	const ctx = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
	});
	const page = await ctx.newPage();
	if (consoleMensagens) {
		anexarConsole(page, `item2-${tag}`, consoleMensagens);
	}
	await injetarMonitorGl(page);
	await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
	await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
		timeout: 20000,
	});
	await aguardar2Raf(page);

	const pParadoInicial = path.join(tempDir, `item2-${tag}-parado-inicial.png`);
	const pParadoDepoisSombra = path.join(tempDir, `item2-${tag}-parado-pos-sombra.png`);
	await page.screenshot({ path: pParadoInicial });

	const metricas = await page.evaluate(async () => {
		const q = window.__wrQuarto;
		const c = document.querySelector('[data-palco]');
		window.__wrGlOps = [];

		q.sinalizarMovimento(true);
		let t = 1000;
		q.desenharComTempo(t);

		// 1. Engasgo curto (3 quadros de 25 ms = 75 ms) e pico do sistema (250 ms) NÃO derrubam movimento-2
		for (const dt of [16, 16, 25, 25, 25, 16, 16, 16, 250, 16, 16, 16]) {
			t += dt;
			q.desenharComTempo(t);
		}
		const aposEngasgoCurto = {
			width: c.width,
			dpr: q.obterEstado().dpr,
			degrau: q.obterQualidade().degrau,
			trocasDegrau: q.obterQualidade().trocasDegrau,
		};

		// 2. Janela sustentada > 20 ms (~480 ms a 24 ms) -> cai para movimento-1.5 (width 585)
		for (let i = 0; i < 20; i++) {
			t += 24;
			q.desenharComTempo(t);
		}
		const aposQuedaSustentada15 = {
			width: c.width,
			dpr: q.obterEstado().dpr,
			degrau: q.obterQualidade().degrau,
			trocasDegrau: q.obterQualidade().trocasDegrau,
		};

		// 3. Persistindo > 28 ms por >= 500 ms -> ativa sombra-leve (2048, momentos=false)
		for (let i = 0; i < 20; i++) {
			t += 35;
			q.desenharComTempo(t);
		}
		const aposSombraLeve = {
			width: c.width,
			dpr: q.obterEstado().dpr,
			degrau: q.obterQualidade().degrau,
			sombra: q.obterInfoSombra(),
		};

		// 4. Parar: DEVE voltar ao dpr cheio (1170) E sombra cheia (4096 + momentosAtivos=true) em 1 quadro
		const quadrosAntesParar = q.obterEstatisticasPalco().quadrosDesenhados;
		q.sinalizarMovimento(false);
		await new Promise((r) => setTimeout(r, 180));
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		const quadrosAposParar = q.obterEstatisticasPalco().quadrosDesenhados;
		const paradoAposSombraLeve = {
			width: c.width,
			dpr: q.obterEstado().dpr,
			degrau: q.obterQualidade().degrau,
			sombraLeveFlag: q.obterQualidade().sombraLeve,
			sombra: q.obterInfoSombra(),
			quadrosParaCheio: quadrosAposParar - quadrosAntesParar,
		};

		return {
			aposEngasgoCurto,
			aposQuedaSustentada15,
			aposSombraLeve,
			paradoAposSombraLeve,
			ultimoT: t,
		};
	});

	// Captura parado depois de ter passado por sombra-leve: deve ser 0,0000% igual à captura parado inicial!
	await page.screenshot({ path: pParadoDepoisSombra });
	const diffParadoSombraCheia = await compararPng(pParadoInicial, pParadoDepoisSombra, 0.05);

	// 5. Recuperação em movimento com histerese e no máximo 1 recuperação por sessão de movimento
	const rec = await page.evaluate(async (tBase) => {
		const q = window.__wrQuarto;
		const c = document.querySelector('[data-palco]');

		// Sessão 1 de movimento (começa em nível 2: sombra-leve 2048 + dpr 1.5)
		q.sinalizarMovimento(true);
		const inicioSessao1 = {
			width: c.width,
			degrau: q.obterQualidade().degrau,
			sombra: q.obterInfoSombra(),
		};

		let t = tBase + 1000;
		q.desenharComTempo(t);
		// 1,0 s a 14 ms (< 2 s): ainda não recupera (respeita janela sustentada)
		for (let i = 0; i < 72; i++) {
			t += 14;
			q.desenharComTempo(t);
		}
		const antesJanelaRec = {
			width: c.width,
			degrau: q.obterQualidade().degrau,
			sombra: q.obterInfoSombra(),
		};

		// Mais 1,3 s a 14 ms (total >= 2,3 s): recupera 1 degrau (2 -> 1: restaura sombra 4096 + momentos, mantém dpr 1.5)
		for (let i = 0; i < 95; i++) {
			t += 14;
			q.desenharComTempo(t);
		}
		const aposRecSessao1 = {
			width: c.width,
			dpr: q.obterEstado().dpr,
			degrau: q.obterQualidade().degrau,
			sombra: q.obterInfoSombra(),
		};

		// Mais 2,8 s a 14 ms na MESMA sessão: NÃO pode fazer 2ª recuperação (no máx. 1 por sessão -> zero zigue-zague)
		for (let i = 0; i < 200; i++) {
			t += 14;
			q.desenharComTempo(t);
		}
		const limiteUmaPorSessao = {
			width: c.width,
			dpr: q.obterEstado().dpr,
			degrau: q.obterQualidade().degrau,
			sombra: q.obterInfoSombra(),
		};

		// Encerra sessão 1 e inicia sessão 2 de movimento (começa em nível 1: dpr 1.5 + sombra 4096)
		q.sinalizarMovimento(false);
		await new Promise((r) => setTimeout(r, 150));
		q.sinalizarMovimento(true);
		const inicioSessao2 = {
			width: c.width,
			degrau: q.obterQualidade().degrau,
			sombra: q.obterInfoSombra(),
		};

		t += 1000;
		q.desenharComTempo(t);
		// 2,3 s a 14 ms na sessão 2: recupera 1 -> 0 (volta a movimento-2, width 780)
		for (let i = 0; i < 165; i++) {
			t += 14;
			q.desenharComTempo(t);
		}
		const aposRecSessao2 = {
			width: c.width,
			dpr: q.obterEstado().dpr,
			degrau: q.obterQualidade().degrau,
			sombra: q.obterInfoSombra(),
		};

		q.sinalizarMovimento(false);
		await new Promise((r) => setTimeout(r, 150));

		const compilacoesShader = (window.__wrGlOps ?? []).filter(
			(e) => e.op === 'compileShader' || e.op === 'linkProgram',
		).length;
		const glErro = c.getContext('webgl2')?.getError() ?? 0;

		return {
			inicioSessao1,
			antesJanelaRec,
			aposRecSessao1,
			limiteUmaPorSessao,
			inicioSessao2,
			aposRecSessao2,
			compilacoesShader,
			glErro,
		};
	}, metricas.ultimoT);

	await ctx.close();

	const engasgoIgnoradoOk =
		metricas.aposEngasgoCurto.width === 780 &&
		metricas.aposEngasgoCurto.degrau === 'movimento-2' &&
		metricas.aposEngasgoCurto.trocasDegrau === 0;
	const quedasOk =
		metricas.aposQuedaSustentada15.width === 585 &&
		metricas.aposQuedaSustentada15.degrau === 'movimento-1.5' &&
		metricas.aposSombraLeve.sombra.tamanhoMapa === 2048 &&
		metricas.aposSombraLeve.sombra.momentosAtivos === false;
	const paradoSombraCheiaOk =
		metricas.paradoAposSombraLeve.width === 1170 &&
		metricas.paradoAposSombraLeve.sombra.tamanhoMapa === 4096 &&
		metricas.paradoAposSombraLeve.sombra.momentosAtivos === true &&
		metricas.paradoAposSombraLeve.sombraLeveFlag === false &&
		metricas.paradoAposSombraLeve.quadrosParaCheio === 1 &&
		diffParadoSombraCheia.porcentagem === 0;
	const recuperacaoOk =
		rec.inicioSessao1.sombra.tamanhoMapa === 2048 &&
		rec.antesJanelaRec.degrau === 'sombra-leve' &&
		rec.aposRecSessao1.degrau === 'movimento-1.5' &&
		rec.aposRecSessao1.width === 585 &&
		rec.aposRecSessao1.sombra.tamanhoMapa === 4096 &&
		rec.aposRecSessao1.sombra.momentosAtivos === true &&
		rec.limiteUmaPorSessao.degrau === 'movimento-1.5' &&
		rec.limiteUmaPorSessao.width === 585 &&
		rec.inicioSessao2.degrau === 'movimento-1.5' &&
		rec.aposRecSessao2.degrau === 'movimento-2' &&
		rec.aposRecSessao2.width === 780 &&
		rec.compilacoesShader === 0 &&
		rec.glErro === 0;

	return {
		...metricas,
		diffParadoSombraCheiaPct: diffParadoSombraCheia.porcentagem,
		recuperacao: rec,
		engasgoIgnoradoOk,
		quedasOk,
		paradoSombraCheiaOk,
		recuperacaoOk,
		ok: engasgoIgnoradoOk && quedasOk && paradoSombraCheiaOk && recuperacaoOk,
	};
}

/**
 * Item 3 (R2):
 * - contextrestored durante o assentamento (50 ms) não fica preso em dpr 1.5
 * - pausar() limpa emMovimento e retomar() volta em dpr cheio + sombra cheia
 * - notebook touch com janela estreita (400x700, hasTouch=true, isMobile=false) NÃO entra no modo celular
 * - celular deitado (844x390 dpr 3, isMobile=true, hasTouch=true) ENTRA no modo celular
 * - rotação no meio de um degrau (390x844 -> 844x390 em mov-1.5) mantém degrau e sobe limpo ao parar
 * - lacunas de 20 a 500 ms (25 ms, 60 ms, 150 ms, 350 ms, 480 ms) do sinal de movimento não causam queda falsa
 */
async function testarItem3CorridasELacunas(browser, urlBase, consoleMensagens, tag = 'head') {
	// 1. contextrestored + pausar() + rotação no meio de um degrau + lacunas de 20 a 500 ms (390x844 dpr 3)
	let ctxRestoredRes = null;
	let pausarRes = null;
	let rotacaoRes = null;
	let lacunasRes = null;
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		if (consoleMensagens) {
			anexarConsole(page, `item3-corridas-${tag}`, consoleMensagens);
		}
		await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);

		// A. Lacunas reais de 20 a 500 ms no sinal de movimento com GPU livre (antes de qualquer queda)
		lacunasRes = await page.evaluate(async () => {
			const q = window.__wrQuarto;
			const c = document.querySelector('[data-palco]');
			const palco = c[Symbol.for('wr.palco')];
			q.sinalizarMovimento(true);
			const wInicial = c.width;
			const pausasMs = [
				25, 25, 25, 25, 25, 25, 25, 25, 25, 25,
				25, 25, 25, 25, 25, 25, 25, 25, 25, 25,
				60, 120, 250, 380, 480,
			];
			palco.desenharAgora();
			for (const ms of pausasMs) {
				await new Promise((r) => setTimeout(r, ms));
				palco.desenharAgora();
			}
			const qualDepois = q.obterQualidade();
			const sombraDepois = q.obterInfoSombra();
			const wDepois = c.width;
			q.sinalizarMovimento(false);
			await new Promise((r) => setTimeout(r, 150));
			return {
				wInicial,
				wDepois,
				degrauDepois: qualDepois.degrau,
				trocasDegrau: qualDepois.trocasDegrau,
				sombraDepois,
				ok:
					wInicial === 780 &&
					wDepois === 780 &&
					qualDepois.degrau === 'movimento-2' &&
					qualDepois.trocasDegrau === 0 &&
					sombraDepois.tamanhoMapa === 4096 &&
					sombraDepois.momentosAtivos === true,
			};
		});

		// B. Leva a movimento-1.5 + sombra-leve e testa contextrestored durante os 50 ms de assentamento
		ctxRestoredRes = await page.evaluate(async () => {
			const q = window.__wrQuarto;
			const c = document.querySelector('[data-palco]');
			q.sinalizarMovimento(true);
			let t = 5000;
			q.desenharComTempo(t);
			for (let i = 0; i < 20; i++) {
				t += 25;
				q.desenharComTempo(t);
			}
			for (let i = 0; i < 20; i++) {
				t += 35;
				q.desenharComTempo(t);
			}
			const wEmMov15 = c.width;
			// Para o movimento (arma timerAssentarParado de 50 ms) e perde o contexto dentro da janela de 50 ms
			q.sinalizarMovimento(false);
			await new Promise((r) => setTimeout(r, 10));
			const restaurou = await q.forcarPerdaContexto();
			await new Promise((r) => setTimeout(r, 150));
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const qual = q.obterQualidade();
			const sombra = q.obterInfoSombra();
			return {
				wEmMov15,
				restaurou,
				wDepois: c.width,
				dprDepois: q.obterEstado().dpr,
				degrau: qual.degrau,
				sombra,
				ok:
					wEmMov15 === 585 &&
					restaurou &&
					c.width === 1170 &&
					Math.abs(q.obterEstado().dpr - 3) < 1e-3 &&
					qual.degrau === 'cheio' &&
					sombra.tamanhoMapa === 4096 &&
					sombra.momentosAtivos === true,
			};
		});

		// C. pausar() no meio de movimento ativo deve limpar emMovimento; retomar() volta em dpr cheio + sombra cheia
		pausarRes = await page.evaluate(async () => {
			const q = window.__wrQuarto;
			const c = document.querySelector('[data-palco]');
			const palco = c[Symbol.for('wr.palco')];
			q.sinalizarMovimento(true);
			const wEmMov = c.width;
			palco.pausar();
			const qualPausado = q.obterQualidade();
			palco.retomar();
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const qualRetomado = q.obterQualidade();
			const sombraRetomado = q.obterInfoSombra();
			return {
				wEmMov,
				emMovPausado: qualPausado.emMovimento,
				emMovRetomado: qualRetomado.emMovimento,
				wRetomado: c.width,
				dprRetomado: q.obterEstado().dpr,
				sombraRetomado,
				ok:
					wEmMov === 585 &&
					qualPausado.emMovimento === false &&
					qualRetomado.emMovimento === false &&
					c.width === 1170 &&
					Math.abs(q.obterEstado().dpr - 3) < 1e-3 &&
					sombraRetomado.tamanhoMapa === 4096 &&
					sombraRetomado.momentosAtivos === true,
			};
		});

		// D. Rotação no meio de um degrau (390x844 em mov-1.5 -> 844x390 -> parar)
		await page.evaluate(() => {
			window.__wrQuarto.sinalizarMovimento(true);
		});
		const wAntesRot = await page.evaluate(() => document.querySelector('[data-palco]').width);
		await page.setViewportSize({ width: 844, height: 390 });
		await page.waitForTimeout(120);
		await aguardar2Raf(page);
		const aposRotEmMov = await page.evaluate(() => {
			const c = document.querySelector('[data-palco]');
			const gl = c.getContext('webgl2');
			const vp = Array.from(gl.getParameter(gl.VIEWPORT));
			return {
				w: c.width,
				h: c.height,
				vp,
				vpMatch: vp[2] === c.width && vp[3] === c.height,
				qual: window.__wrQuarto.obterQualidade(),
			};
		});
		await page.evaluate(async () => {
			window.__wrQuarto.sinalizarMovimento(false);
			await new Promise((r) => setTimeout(r, 180));
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		});
		const aposRotParado = await page.evaluate(() => {
			const c = document.querySelector('[data-palco]');
			const gl = c.getContext('webgl2');
			const vp = Array.from(gl.getParameter(gl.VIEWPORT));
			return {
				w: c.width,
				h: c.height,
				vp,
				vpMatch: vp[2] === c.width && vp[3] === c.height,
				qual: window.__wrQuarto.obterQualidade(),
				sombra: window.__wrQuarto.obterInfoSombra(),
			};
		});
		rotacaoRes = {
			wAntesRot,
			aposRotEmMov,
			aposRotParado,
			ok:
				wAntesRot === 585 &&
				aposRotEmMov.w === 1266 &&
				aposRotEmMov.h === 585 &&
				aposRotEmMov.vpMatch &&
				aposRotEmMov.qual.emMovimento === true &&
				aposRotParado.w === 2532 &&
				aposRotParado.h === 1170 &&
				aposRotParado.vpMatch &&
				aposRotParado.qual.degrau === 'cheio' &&
				aposRotParado.sombra.tamanhoMapa === 4096 &&
				aposRotParado.sombra.momentosAtivos === true,
		};

		await ctx.close();
	}

	// 2. Notebook com tela de toque e janela estreita (400x700): ponteiro primário fino + hover (mouse/trackpad) com maxTouchPoints > 0 -> NÃO entra no modo celular
	let notebookTouchRes = null;
	{
		const ctx = await browser.newContext({
			viewport: { width: 400, height: 700 },
			deviceScaleFactor: 2,
			isMobile: false,
			hasTouch: false,
		});
		const page = await ctx.newPage();
		await page.addInitScript(() => {
			Object.defineProperty(navigator, 'maxTouchPoints', {
				configurable: true,
				get: () => 10,
			});
		});
		if (consoleMensagens) {
			anexarConsole(page, `item3-notebook-touch-${tag}`, consoleMensagens);
		}
		await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);

		notebookTouchRes = await page.evaluate(() => {
			const q = window.__wrQuarto;
			const c = document.querySelector('[data-palco]');
			q.sinalizarMovimento(true);
			let t = 1000;
			q.desenharComTempo(t);
			for (let i = 0; i < 30; i++) {
				t += 35;
				q.desenharComTempo(t);
			}
			const qual = q.obterQualidade();
			const wMov = c.width;
			const dprMov = q.obterEstado().dpr;
			q.sinalizarMovimento(false);
			return {
				maxTouchPoints: navigator.maxTouchPoints,
				pointerCoarse: window.matchMedia('(pointer: coarse)').matches,
				hoverNone: window.matchMedia('(hover: none)').matches,
				ativo: qual.ativo,
				trocasDegrau: qual.trocasDegrau,
				trocasDpr: qual.trocasDpr,
				wMov,
				dprMov,
				ok:
					navigator.maxTouchPoints > 0 &&
					qual.ativo === false &&
					qual.trocasDegrau === 0 &&
					qual.trocasDpr === 0 &&
					wMov === 800 &&
					Math.abs(dprMov - 2) < 1e-3,
			};
		});
		await ctx.close();
	}

	// 3. Celular deitado (844x390 dpr 3, isMobile=true, hasTouch=true): ENTRA no modo celular
	let celularDeitadoRes = null;
	{
		const ctx = await browser.newContext({
			viewport: { width: 844, height: 390 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		if (consoleMensagens) {
			anexarConsole(page, `item3-deitado-${tag}`, consoleMensagens);
		}
		await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);

		celularDeitadoRes = await page.evaluate(async () => {
			const q = window.__wrQuarto;
			const c = document.querySelector('[data-palco]');
			const wCheio = c.width;
			q.sinalizarMovimento(true);
			const wMov2 = c.width;
			let t = 1000;
			q.desenharComTempo(t);
			for (let i = 0; i < 20; i++) {
				t += 25;
				q.desenharComTempo(t);
			}
			const wMov15 = c.width;
			const qualMov = q.obterQualidade();
			q.sinalizarMovimento(false);
			await new Promise((r) => setTimeout(r, 180));
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const wVolta = c.width;
			return {
				pointerCoarse: window.matchMedia('(pointer: coarse)').matches,
				hoverNone: window.matchMedia('(hover: none)').matches,
				ativo: qualMov.ativo,
				wCheio,
				wMov2,
				wMov15,
				wVolta,
				ok:
					qualMov.ativo === true &&
					wCheio === 2532 &&
					wMov2 === 1688 &&
					wMov15 === 1266 &&
					wVolta === 2532,
			};
		});
		await ctx.close();
	}

	return {
		lacunasRes,
		ctxRestoredRes,
		pausarRes,
		rotacaoRes,
		notebookTouchRes,
		celularDeitadoRes,
		ok:
			lacunasRes.ok &&
			ctxRestoredRes.ok &&
			pausarRes.ok &&
			rotacaoRes.ok &&
			notebookTouchRes.ok &&
			celularDeitadoRes.ok,
	};
}

/**
 * Item 4 (R2): Medição em recorte 4× da plaqueta "TraceFarm" no salto dpr 2 -> 3 (e passo hipotético 2 -> 2.5 -> 3).
 */
async function medirSaltoPlaqueta4x(browser, urlBase, salvarDir, consoleMensagens) {
	const ctx = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
	});
	const page = await ctx.newPage();
	if (consoleMensagens) {
		anexarConsole(page, 'item4-plaqueta-4x', consoleMensagens);
	}
	await injetarMonitorGl(page);
	await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
	await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
		timeout: 20000,
	});
	await aguardar2Raf(page);

	const capturar = async (dpr) => {
		const info = await page.evaluate((d) => {
			window.__wrGlOps = [];
			const q = window.__wrQuarto;
			q.fixarDimensoes(390, 844, d);
			q.renderizarQuadroParado();
			q.finalizarGpu();
			const c = document.querySelector('[data-palco]');
			return {
				w: c.width,
				h: c.height,
				compiles: (window.__wrGlOps ?? []).filter(
					(e) => e.op === 'compileShader' || e.op === 'linkProgram',
				).length,
			};
		}, dpr);
		return { info, buf: await page.screenshot() };
	};

	const [cap2, cap25, cap3] = [await capturar(2), await capturar(2.5), await capturar(3)];
	await ctx.close();

	const rect = { left: 690, top: 1645, width: 220, height: 90 };
	const dec = async (b) => {
		const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		return { data, width: info.width, height: info.height };
	};
	const cmp = (a, b) => {
		const diff = Buffer.alloc(a.width * a.height * 4);
		const diffPixels = pixelmatch(a.data, b.data, diff, a.width, a.height, { threshold: 0.05 });
		let maxLumDiff = 0;
		let soma = 0;
		let pxGt25 = 0;
		const total = a.width * a.height;
		for (let i = 0; i < total; i++) {
			const k = i * 4;
			const la = 0.2126 * a.data[k] + 0.7152 * a.data[k + 1] + 0.0722 * a.data[k + 2];
			const lb = 0.2126 * b.data[k] + 0.7152 * b.data[k + 1] + 0.0722 * b.data[k + 2];
			const d = Math.abs(la - lb);
			soma += d;
			if (d > maxLumDiff) maxLumDiff = d;
			if (d > 25) pxGt25++;
		}
		return {
			diffPixels,
			diffPct: Number(((diffPixels / total) * 100).toFixed(4)),
			maxLumDiff: Number(maxLumDiff.toFixed(2)),
			maeLum: Number((soma / total).toFixed(3)),
			pxLumGt25: pxGt25,
			diff,
		};
	};

	const [c2, c25, c3] = await Promise.all([
		sharp(cap2.buf).extract(rect).png().toBuffer(),
		sharp(cap25.buf).extract(rect).png().toBuffer(),
		sharp(cap3.buf).extract(rect).png().toBuffer(),
	]);
	const [r2, r25, r3] = await Promise.all([dec(c2), dec(c25), dec(c3)]);
	const d23 = cmp(r2, r3);
	const d225 = cmp(r2, r25);
	const d253 = cmp(r25, r3);

	if (salvarDir) {
		const w4 = rect.width * 4;
		const h4 = rect.height * 4;
		const gap = 8;
		const [z2, z25, z3, zDiff] = await Promise.all([
			sharp(c2).resize(w4, h4, { kernel: 'nearest' }).png().toBuffer(),
			sharp(c25).resize(w4, h4, { kernel: 'nearest' }).png().toBuffer(),
			sharp(c3).resize(w4, h4, { kernel: 'nearest' }).png().toBuffer(),
			sharp(d23.diff, { raw: { width: rect.width, height: rect.height, channels: 4 } })
				.resize(w4, h4, { kernel: 'nearest' })
				.png()
				.toBuffer(),
		]);
		await sharp({
			create: {
				width: w4 * 2 + gap,
				height: h4 * 2 + gap,
				channels: 4,
				background: { r: 30, g: 30, b: 30, alpha: 1 },
			},
		})
			.composite([
				{ input: z2, left: 0, top: 0 },
				{ input: z25, left: w4 + gap, top: 0 },
				{ input: z3, left: 0, top: h4 + gap },
				{ input: zDiff, left: w4 + gap, top: h4 + gap },
			])
			.png({ compressionLevel: 9, adaptiveFiltering: true })
			.toFile(path.join(salvarDir, 'recorte-4x-plaqueta-2-25-3.png'));
	}

	const semDiff = (o) => ({
		diffPixels: o.diffPixels,
		diffPct: o.diffPct,
		maxLumDiff: o.maxLumDiff,
		maeLum: o.maeLum,
		pxLumGt25: o.pxLumGt25,
	});
	return {
		rect,
		capturas: { dpr2: cap2.info, dpr25: cap25.info, dpr3: cap3.info },
		saltoDireto_2_para_3: semDiff(d23),
		passo1_2_para_25: semDiff(d225),
		passo2_25_para_3: semDiff(d253),
		decisao: 'manter-1-quadro-direto',
		ok: cap2.info.compiles === 0 && cap25.info.compiles === 0 && cap3.info.compiles === 0,
	};
}

/**
 * Testa invariantes extras no HEAD:
 * - Roundtrip puro dpr 3 -> 2 -> 3 (0,0000% diff em 1170x2532)
 * - 20 ciclos movimento <-> parado sem vazamento de memória WebGL nem perda de contexto
 * - fixarDimensoes com prioridade absoluta
 * - ?medir e ?medir&sombra=leve
 * - t=0 idêntico (com vs &vazio) em 390x844 dpr 3
 */
async function testarEstabilidadeEInvariantes(browser, urlBase, consoleMensagens) {
	// 1. Roundtrip 3 -> 2 -> 3 (0,0000%) + 20 ciclos + fixarDimensoes
	const ctx = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
	});
	const page = await ctx.newPage();
	anexarConsole(page, 'estabilidade-20x', consoleMensagens);
	await injetarMonitorGl(page);

	await page.goto(`${urlBase}/?quarto`, { waitUntil: 'load' });
	await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
		timeout: 20000,
	});
	await aguardar2Raf(page);

	const pRtAntes = path.join(tempDir, 'rt-puro-antes.png');
	const pRtDepois = path.join(tempDir, 'rt-puro-depois.png');
	await page.screenshot({ path: pRtAntes });

	const estabilidade = await page.evaluate(async () => {
		const q = window.__wrQuarto;
		const c = document.querySelector('[data-palco]');
		window.__wrGlOps = [];

		// Roundtrip puro 3 -> 2 -> 3
		q.sinalizarMovimento(true);
		const wMov = c.width;
		q.sinalizarMovimento(false);
		await new Promise((r) => setTimeout(r, 150));
		const wVolta = c.width;

		// 20 ciclos movimento <-> parado
		const memAntes = q.obterEstado().infoMemoria;
		const amostrasCiclos = [];
		for (let i = 1; i <= 20; i++) {
			q.sinalizarMovimento(true);
			q.desenharComTempo(1000 + i * 200);
			q.sinalizarMovimento(false);
			await new Promise((r) => setTimeout(r, 90));
			if (i === 1 || i === 10 || i === 20) {
				amostrasCiclos.push({ ciclo: i, width: c.width, ...q.obterEstado().infoMemoria });
			}
		}
		await new Promise((r) => setTimeout(r, 120));
		const memDepois = q.obterEstado().infoMemoria;
		const perdas = q.obterEstatisticasPalco().perdasContexto;
		const compilacoes = (window.__wrGlOps ?? []).filter(
			(e) => e.op === 'compileShader' || e.op === 'linkProgram',
		).length;

		// fixarDimensoes mantém prioridade absoluta
		q.fixarDimensoes(390, 844, 2.5);
		const wFixoInicial = c.width;
		q.sinalizarMovimento(true);
		for (let i = 0; i < 6; i++) q.desenharComTempo(9000 + i * 30);
		const wFixoEmMov = c.width;
		q.sinalizarMovimento(false);
		await new Promise((r) => setTimeout(r, 140));
		const wFixoParado = c.width;
		q.liberarDimensoes();

		return {
			wMov,
			wVolta,
			memAntes,
			memDepois,
			amostrasCiclos,
			perdas,
			compilacoes,
			fixarDimensoesOk:
				wFixoInicial === 975 && wFixoEmMov === 975 && wFixoParado === 975,
		};
	});

	// Volta ao dpr 3 normal após liberarDimensoes para capturar pRtDepois
	await page.evaluate(async () => {
		window.__wrQuarto.sinalizarMovimento(true);
		window.__wrQuarto.sinalizarMovimento(false);
		await new Promise((r) => setTimeout(r, 160));
	});
	await page.screenshot({ path: pRtDepois });
	const diffRoundtripPuro = await compararPng(pRtAntes, pRtDepois, 0.05);
	await ctx.close();

	// 2. ?medir e ?medir&sombra=leve em 390x844 dpr 3
	const testarMedir = async (query, rotulo) => {
		const c2 = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const p2 = await c2.newPage();
		anexarConsole(p2, rotulo, consoleMensagens);
		await p2.goto(`${urlBase}/${query}`, { waitUntil: 'load' });
		await p2.waitForFunction(() => Boolean(window.__wrMedidor), undefined, { timeout: 25000 });
		const res = await p2.evaluate(() => ({
			dados: window.__wrMedidor,
			textoDegrau: document.querySelector('[data-medidor-degrau]')?.textContent?.trim() ?? null,
			textoDpr: document.querySelector('[data-medidor-dpr]')?.textContent?.trim() ?? null,
		}));
		await c2.close();
		return res;
	};

	const medirPadrao = await testarMedir('?medir', 'medir-padrao');
	const medirSombraLeve = await testarMedir('?medir&sombra=leve', 'medir-sombra-leve');

	// 3. t=0 idêntico (0,0000%) em 390x844 dpr 3
	const pT0Vazio = path.join(tempDir, 't0-390-vazio.png');
	const pT0Com = path.join(tempDir, 't0-390-com.png');
	{
		const c3 = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const p3 = await c3.newPage();
		anexarConsole(p3, 't0-390', consoleMensagens);
		await p3.goto(`${urlBase}/?quarto=entrada&t=0&vazio`, { waitUntil: 'load' });
		await p3.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(p3);
		await p3.screenshot({ path: pT0Vazio });

		await p3.goto(`${urlBase}/?quarto=entrada&t=0`, { waitUntil: 'load' });
		await p3.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(p3);
		await p3.screenshot({ path: pT0Com });
		await c3.close();
	}
	const diffT0 = await compararPng(pT0Vazio, pT0Com, 0.05);

	const memoriaEstavel =
		estabilidade.memDepois.geometries <= estabilidade.memAntes.geometries &&
		estabilidade.memDepois.textures <= estabilidade.memAntes.textures &&
		estabilidade.memDepois.programs <= estabilidade.memAntes.programs;

	const medirPadraoOk =
		medirPadrao.dados.dprWebgl === 3 &&
		medirPadrao.dados.dprMovimento === 2 &&
		Boolean(medirPadrao.dados.degrauQualidade) &&
		Boolean(medirPadrao.textoDegrau) &&
		medirPadrao.dados.tamanhoMapaSombra === 4096 &&
		medirPadrao.dados.momentosAtivos === true &&
		medirPadrao.dados.perdasContexto === 0 &&
		medirPadrao.dados.errosShader === 0;

	const medirLeveOk =
		medirSombraLeve.dados.modoSombra === 'leve' &&
		medirSombraLeve.dados.tamanhoMapaSombra === 2048 &&
		medirSombraLeve.dados.momentosAtivos === false &&
		medirSombraLeve.dados.perdasContexto === 0 &&
		medirSombraLeve.dados.errosShader === 0;

	return {
		roundtripPuroPct: diffRoundtripPuro.porcentagem,
		estabilidade20x: { ...estabilidade, memoriaEstavel },
		medirPadrao,
		medirSombraLeve,
		diffT0Pct: diffT0.porcentagem,
		ok:
			diffRoundtripPuro.porcentagem === 0 &&
			memoriaEstavel &&
			estabilidade.perdas === 0 &&
			estabilidade.compilacoes === 0 &&
			estabilidade.fixarDimensoesOk &&
			medirPadraoOk &&
			medirLeveOk &&
			diffT0.porcentagem === 0,
	};
}

function linkarNodeModules(worktreeDir) {
	const destino = path.join(worktreeDir, 'node_modules');
	if (!fs.existsSync(destino)) {
		fs.symlinkSync(path.join(ROOT_DIR, 'node_modules'), destino, 'junction');
	}
}

async function rodarControleESabotagens(browser, capturasHeadDir) {
	const wtControle = path.join(tempDir, 'wt-controle');
	const wtR1 = path.join(tempDir, 'wt-r1');
	const wtSabotagem = path.join(tempDir, 'wt-sabotagem');
	const limparWorktrees = () => {
		for (const wt of [wtControle, wtR1, wtSabotagem]) {
			if (fs.existsSync(wt)) {
				const nm = path.join(wt, 'node_modules');
				try {
					if (fs.existsSync(nm)) fs.unlinkSync(nm);
				} catch {
					// ignora
				}
				rodarComando(`git worktree remove --force "${wt}"`);
				fs.rmSync(wt, { recursive: true, force: true });
			}
		}
	};

	limparWorktrees();

	let controle = null;
	let controleR1 = null;
	let diffDesktopVsBase = null;
	let bytesBase = null;
	const sabotagens = [];

	try {
		// 1. Controle base: build do commit base (09fddc4, sem qualidade adaptativa)
		console.log(`[Qualidade r${rodada}] Controle base: montando worktree em ${COMMIT_BASE}...`);
		const addCtrl = rodarComando(`git worktree add --detach "${wtControle}" ${COMMIT_BASE}`);
		if (!addCtrl.ok) {
			throw new Error(`Falha ao criar worktree de controle: ${addCtrl.stderr}`);
		}
		linkarNodeModules(wtControle);
		await garantirRamLivre('build do controle base');
		const buildCtrl = rodarComando('npx astro build', wtControle);
		if (!buildCtrl.ok) {
			throw new Error(`Falha ao buildar controle ${COMMIT_BASE}: ${buildCtrl.stderr}`);
		}
		const distCtrl = path.join(wtControle, 'dist');
		bytesBase = coletarBytesHome(distCtrl);

		const srvCtrl = await subirServidorDist(distCtrl, PORTA);
		try {
			const dirCtrlCap = path.join(tempDir, 'ctrl-capturas');
			fs.mkdirSync(dirCtrlCap, { recursive: true });
			const resCtrl = await avaliarProdutoCelularEDesktop(browser, URL_BASE, {
				testarDesktop: true,
				salvarCapturasDir: dirCtrlCap,
			});

			// Compara desktop HEAD vs base (deve ser 0,0000%!)
			const diff1440 = await compararPng(
				path.join(capturasHeadDir, 'desktop-1440x900.png'),
				path.join(dirCtrlCap, 'desktop-1440x900.png'),
				0.01,
			);
			const diff1920 = await compararPng(
				path.join(capturasHeadDir, 'desktop-1920x1080-dpr125.png'),
				path.join(dirCtrlCap, 'desktop-1920x1080-dpr125.png'),
				0.01,
			);
			diffDesktopVsBase = {
				'1440x900': diff1440.porcentagem,
				'1920x1080-dpr125': diff1920.porcentagem,
				ok: diff1440.porcentagem === 0 && diff1920.porcentagem === 0,
			};

			const reprovouComoEsperado =
				!resCtrl.celularEntrada.ok &&
				!resCtrl.celularMovimento.ok &&
				resCtrl.celularEntrada.widthsNaDescida.includes(1170);

			controle = {
				commitBase: COMMIT_BASE,
				widthsNaDescidaBase: resCtrl.celularEntrada.widthsNaDescida,
				widthMovimentoBase: resCtrl.celularMovimento.canvasWidth,
				celularEntradaOkNaBase: resCtrl.celularEntrada.ok,
				celularMovimentoOkNaBase: resCtrl.celularMovimento.ok,
				reprovouComoEsperado,
				ok: reprovouComoEsperado,
			};
		} finally {
			await fecharServidor(srvCtrl);
		}

		// 1b. Controle R1 (ab459e9): prova que a ponta da Rodada 1 reprova nos 3 casos novos (Itens 1, 2 e 3)
		console.log(`[Qualidade r${rodada}] Controle R1 (${COMMIT_R1}): validando reprovação nos casos novos...`);
		const addR1 = rodarComando(`git worktree add --detach "${wtR1}" ${COMMIT_R1}`);
		if (!addR1.ok) {
			throw new Error(`Falha ao criar worktree R1: ${addR1.stderr}`);
		}
		linkarNodeModules(wtR1);
		await garantirRamLivre('build do controle R1');
		const buildR1 = rodarComando('npx astro build', wtR1);
		if (!buildR1.ok) {
			throw new Error(`Falha ao buildar controle R1 ${COMMIT_R1}: ${buildR1.stderr}`);
		}
		const srvR1 = await subirServidorDist(path.join(wtR1, 'dist'), PORTA);
		try {
			const r1Item1 = await testarRoundtripDprFracionario(browser, URL_BASE, null, 'ctrl-r1');
			const r1Item2 = await testarItem2RecuperacaoESombraParado(browser, URL_BASE, null, 'ctrl-r1');
			const r1Item3 = await testarItem3CorridasELacunas(browser, URL_BASE, null, 'ctrl-r1');
			const r1ReprovouTodos = !r1Item1.ok && !r1Item2.ok && !r1Item3.ok;
			controleR1 = {
				commitR1: COMMIT_R1,
				item1OkNaR1: r1Item1.ok,
				item1RedmiDiffPct: r1Item1.perfis['redmi-412x915-dpr2625']?.diffPct ?? null,
				item2OkNaR1: r1Item2.ok,
				item2EngasgoOkNaR1: r1Item2.engasgoIgnoradoOk,
				item2ParadoSombraCheiaOkNaR1: r1Item2.paradoSombraCheiaOk,
				item2RecuperacaoOkNaR1: r1Item2.recuperacaoOk,
				item3OkNaR1: r1Item3.ok,
				item3LacunasOkNaR1: r1Item3.lacunasRes.ok,
				item3CtxRestoredOkNaR1: r1Item3.ctxRestoredRes.ok,
				item3PausarOkNaR1: r1Item3.pausarRes.ok,
				item3NotebookTouchOkNaR1: r1Item3.notebookTouchRes.ok,
				reprovouTodosCasosNovos: r1ReprovouTodos,
				ok: r1ReprovouTodos,
			};
		} finally {
			await fecharServidor(srvR1);
		}

		// 2. Sabotagens reais (alteram o produto em worktree temporária a partir do estado atual)
		console.log(`[Qualidade r${rodada}] Sabotagens reais (4 mutações no produto)...`);
		const addSab = rodarComando(`git worktree add --detach "${wtSabotagem}" HEAD`);
		if (!addSab.ok) {
			throw new Error(`Falha ao criar worktree de sabotagem: ${addSab.stderr}`);
		}
		// Copia os arquivos alterados da worktree atual para wtSabotagem
		const arquivosProduto = [
			'src/scripts/palco/qualidade.ts',
			'src/scripts/palco/palco.ts',
			'src/scripts/palco/tipos.ts',
			'src/scripts/palco/index.ts',
			'src/scripts/quarto/luz.ts',
			'src/scripts/quarto/quarto.ts',
			'src/scripts/quarto/modo-quarto.ts',
			'src/scripts/quarto/medidor.ts',
			'src/scripts/quarto/telemetria.ts',
		];
		for (const rel of arquivosProduto) {
			fs.copyFileSync(path.join(ROOT_DIR, rel), path.join(wtSabotagem, rel));
		}
		linkarNodeModules(wtSabotagem);

		const arqQualidade = path.join(wtSabotagem, 'src/scripts/palco/qualidade.ts');
		const originalQualidade = fs.readFileSync(arqQualidade, 'utf8');

		const casosSabotagem = [
			{
				id: 'sem-teto-dpr2',
				descricao: 'Remove teto dpr 2 em movimento (DPR_MOVIMENTO_INICIAL = 3)',
				mutar: (src) => src.replace('const DPR_MOVIMENTO_INICIAL = 2;', 'const DPR_MOVIMENTO_INICIAL = 3;'),
				verificarFalha: (r) => !r.celularEntrada.ok && !r.celularMovimento.ok,
				testarDesktop: false,
			},
			{
				id: 'vaza-para-desktop',
				descricao: 'Ativa qualidade adaptativa em desktop (ehDispositivoCelular sempre true)',
				mutar: (src) =>
					src.replace(
						'if (Math.min(largura, altura) > LARGURA_MAX_CELULAR) return false;',
						'return true;',
					),
				verificarFalha: (r) => !r.desktop.ok,
				testarDesktop: true,
			},
			{
				id: 'queda-por-pico-isolado',
				descricao: 'Derruba degrau com 1 único quadro lento (QUADROS_SEGUIDOS_QUEDA = 1, DURACAO_LENTO_DPR_MS = 0)',
				mutar: (src) =>
					src
						.replace('const QUADROS_SEGUIDOS_QUEDA = 3;', 'const QUADROS_SEGUIDOS_QUEDA = 1;')
						.replace('const DURACAO_LENTO_DPR_MS = 400;', 'const DURACAO_LENTO_DPR_MS = 0;'),
				verificarFalha: (r) => !r.celularMovimento.ok,
				testarDesktop: false,
			},
			{
				id: 'sem-quadro-cheio-parado',
				descricao: 'Mantém dpr reduzido ao parar (nunca sobe para dpr 3)',
				mutar: (src) =>
					src.replace(
						/if \(!ehDispositivoCelular\(largura, altura\) \|\| !emMovimento\)/,
						'if (!ehDispositivoCelular(largura, altura))',
					),
				verificarFalha: (r) => !r.celularParado.ok,
				testarDesktop: false,
			},
		];

		for (const caso of casosSabotagem) {
			const mutado = caso.mutar(originalQualidade);
			if (mutado === originalQualidade) {
				throw new Error(`Sabotagem ${caso.id} não alterou o arquivo alvo.`);
			}
			fs.writeFileSync(arqQualidade, mutado, 'utf8');
			await garantirRamLivre(`build sabotagem ${caso.id}`);
			const b = rodarComando('npx astro build', wtSabotagem);
			if (!b.ok) {
				throw new Error(`Build falhou na sabotagem ${caso.id}: ${b.stderr}`);
			}
			const srvSab = await subirServidorDist(path.join(wtSabotagem, 'dist'), PORTA);
			try {
				const r = await avaliarProdutoCelularEDesktop(browser, URL_BASE, {
					testarDesktop: caso.testarDesktop,
				});
				const falhouComoEsperado = caso.verificarFalha(r);
				sabotagens.push({
					id: caso.id,
					descricao: caso.descricao,
					falhouComoEsperado,
					ok: falhouComoEsperado,
					resumo: {
						desktopOk: r.desktop?.ok ?? null,
						entradaOk: r.celularEntrada?.ok ?? null,
						movimentoOk: r.celularMovimento?.ok ?? null,
						paradoOk: r.celularParado?.ok ?? null,
					},
				});
			} finally {
				await fecharServidor(srvSab);
				fs.writeFileSync(arqQualidade, originalQualidade, 'utf8');
			}
		}
	} finally {
		limparWorktrees();
	}

	return {
		controle,
		controleR1,
		diffDesktopVsBase,
		bytesBase,
		sabotagens,
		ok:
			Boolean(controle?.ok) &&
			Boolean(controleR1?.ok) &&
			Boolean(diffDesktopVsBase?.ok) &&
			sabotagens.length === 4 &&
			sabotagens.every((s) => s.ok),
	};
}

function somarTamanhoPasta(dir) {
	let total = 0;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, entry.name);
		if (entry.isDirectory()) total += somarTamanhoPasta(p);
		else total += fs.statSync(p).size;
	}
	return total;
}

async function rodarEtapaIsolada(etapa) {
	const timerEtapa = setTimeout(() => {
		console.error(`[Qualidade etapa=${etapa}] TIMEOUT (300 s) atingido.`);
		process.exit(124);
	}, 5 * 60 * 1000);
	timerEtapa.unref();
	const wtR1 = path.join(tempDir, 'wt-r1');
	let browser = null;
	let server = null;
	const limparWt = () => {
		if (fs.existsSync(wtR1)) {
			const nm = path.join(wtR1, 'node_modules');
			try {
				if (fs.existsSync(nm)) fs.unlinkSync(nm);
			} catch {
				// ignora
			}
			rodarComando(`git worktree remove --force "${wtR1}"`);
			fs.rmSync(wtR1, { recursive: true, force: true });
		}
	};
	limparWt();
	try {
		if (!pularBuildInicial) {
			await garantirRamLivre(`build HEAD (${etapa})`);
			const chk = rodarComando('npm run check');
			if (!chk.ok) throw new Error(`npm run check falhou:\n${chk.stdout}\n${chk.stderr}`);
			const bld = rodarComando('npm run build');
			if (!bld.ok) throw new Error(`npm run build falhou:\n${bld.stdout}\n${bld.stderr}`);
		}

		// Build do controle R1 (ab459e9)
		console.log(`[Qualidade etapa=${etapa}] Montando controle R1 (${COMMIT_R1})...`);
		const addR1 = rodarComando(`git worktree add --detach "${wtR1}" ${COMMIT_R1}`);
		if (!addR1.ok) throw new Error(`Falha worktree R1: ${addR1.stderr}`);
		linkarNodeModules(wtR1);
		await garantirRamLivre(`build controle R1 (${etapa})`);
		const bldR1 = rodarComando('npx astro build', wtR1);
		if (!bldR1.ok) throw new Error(`Falha build R1: ${bldR1.stderr}`);

		browser = await abrirBrowser();

		const rodarContra = async (distPath, tag) => {
			server = await subirServidorDist(distPath, PORTA);
			try {
				if (etapa === 'item1') {
					return await testarRoundtripDprFracionario(browser, URL_BASE, null, tag);
				}
				if (etapa === 'item2') {
					return await testarItem2RecuperacaoESombraParado(browser, URL_BASE, null, tag);
				}
				if (etapa === 'item3') {
					return await testarItem3CorridasELacunas(browser, URL_BASE, null, tag);
				}
				throw new Error(`Etapa desconhecida: ${etapa}`);
			} finally {
				await fecharServidor(server);
				server = null;
			}
		};

		const resR1 = await rodarContra(path.join(wtR1, 'dist'), 'r1');
		const resHead = await rodarContra(DIST_DIR, 'head');

		console.log(`\n=== Etapa ${etapa} ===`);
		console.log(`  Controle R1 (${COMMIT_R1}): ${resR1.ok ? 'PASS (INESPERADO!)' : 'FAIL (ESPERADO)'}`);
		console.log(`  HEAD:                      ${resHead.ok ? 'PASS' : 'FAIL'}`);
		console.log(JSON.stringify({ etapa, controleR1: resR1, head: resHead }, null, 2));
		process.exitCode = !resR1.ok && resHead.ok ? 0 : 1;
	} finally {
		clearTimeout(timerEtapa);
		await browser?.close().catch(() => {});
		await fecharServidor(server).catch(() => {});
		limparWt();
		fs.rmSync(tempDir, { recursive: true, force: true });
	}
}

async function main() {
	if (etapaArg) {
		await rodarEtapaIsolada(etapaArg);
		return;
	}
	const inicioGlobal = Date.now();
	const timerGlobal = setTimeout(() => {
		console.error(`[Qualidade r${rodada}] TIMEOUT global (${TIMEOUT_GLOBAL_MS / 1000}s) atingido.`);
		process.exit(124);
	}, TIMEOUT_GLOBAL_MS);
	timerGlobal.unref();

	let browser = null;
	let server = null;

	const consoleMensagens = {
		errosJs: [],
		errosConsole: [],
		avisosWebglNovos: [],
		avisosX4000PreExistentes: [],
	};

	const relatorio = {
		rodada,
		porta: PORTA,
		timestamp: new Date().toISOString(),
		commitHead: rodarComando('git rev-parse --short HEAD').stdout,
		commitBase: COMMIT_BASE,
		gates: {},
		console: consoleMensagens,
		resumoGeral: { ok: false },
	};

	try {
		// 1. Check & Build
		console.log(`[Qualidade r${rodada}] 1/6 Check e build...`);
		let checkRes = { ok: true, duracaoMs: 0, pulado: true };
		let buildRes = { ok: true, duracaoMs: 0, pulado: true };
		if (!pularBuildInicial) {
			await garantirRamLivre('npm run check && build');
			checkRes = rodarComando('npm run check');
			buildRes = checkRes.ok ? rodarComando('npm run build') : { ok: false, duracaoMs: 0 };
		}
		const bytesHead = coletarBytesHome(DIST_DIR);

		// 2. Sobe servidor dist HEAD e abre 1 Chrome
		server = await subirServidorDist(DIST_DIR, PORTA);
		browser = await abrirBrowser();

		console.log(`[Qualidade r${rodada}] 2/6 Desktop + Celular (entrada, movimento controlado, parado, full-size)...`);
		const dirHeadCap = path.join(tempDir, 'head-capturas');
		fs.mkdirSync(dirHeadCap, { recursive: true });
		const avaliacaoHead = await avaliarProdutoCelularEDesktop(browser, URL_BASE, {
			testarDesktop: true,
			salvarCapturasDir: dirHeadCap,
			consoleAlvo: consoleMensagens,
		});

		// Copia capturas finais relevantes para outDir (compactadas, mantendo pasta < 5 MB)
		for (const nome of [
			'chegada-parada-390x844-dpr3.png',
			'recorte-plaqueta-tracefarm.png',
			'cmp-antes-dpr3.png',
			'cmp-movimento-dpr2.png',
			'cmp-movimento-dpr15.png',
			'cmp-sombra-2048.png',
		]) {
			const src = path.join(dirHeadCap, nome);
			if (fs.existsSync(src)) {
				await sharp(src)
					.png({ compressionLevel: 9, adaptiveFiltering: true })
					.toFile(path.join(outDir, nome));
			}
		}

		console.log(`[Qualidade r${rodada}] 3/7 Estabilidade (20 ciclos), fixarDimensoes, ?medir e t=0...`);
		const estabilidadeHead = await testarEstabilidadeEInvariantes(
			browser,
			URL_BASE,
			consoleMensagens,
		);

		console.log(`[Qualidade r${rodada}] 4/7 Casos R2 (DPR fracionário, recuperação/sombra, corridas/lacunas e recorte 4×)...`);
		const dprFracionarioHead = await testarRoundtripDprFracionario(
			browser,
			URL_BASE,
			consoleMensagens,
			'head',
		);
		const recuperacaoSombraHead = await testarItem2RecuperacaoESombraParado(
			browser,
			URL_BASE,
			consoleMensagens,
			'head',
		);
		const corridasLacunasHead = await testarItem3CorridasELacunas(
			browser,
			URL_BASE,
			consoleMensagens,
			'head',
		);
		const recorte4xPlaquetaHead = await medirSaltoPlaqueta4x(
			browser,
			URL_BASE,
			outDir,
			consoleMensagens,
		);

		// Fecha servidor HEAD antes de subir servidor do controle na mesma porta 4425
		await fecharServidor(server);
		server = null;

		console.log(`[Qualidade r${rodada}] 5/7 Controles (${COMMIT_BASE} e ${COMMIT_R1}) + diff desktop + 4 sabotagens reais...`);
		const ctrlESab = await rodarControleESabotagens(browser, dirHeadCap);

		const deltaHomeGz = bytesHead.totalHomeGz - ctrlESab.bytesBase.totalHomeGz;
		const deltaHomeRaw = bytesHead.totalHomeRaw - ctrlESab.bytesBase.totalHomeRaw;
		const bytesOk = deltaHomeGz <= LIMITE_DELTA_HOME_GZ;

		const checkBuildConsoleOk =
			checkRes.ok &&
			buildRes.ok &&
			consoleMensagens.errosJs.length === 0 &&
			consoleMensagens.errosConsole.length === 0 &&
			consoleMensagens.avisosWebglNovos.length === 0;

		relatorio.gates = {
			checkBuildConsole: {
				ok: checkBuildConsoleOk,
				checkOk: checkRes.ok,
				buildOk: buildRes.ok,
				errosJs: consoleMensagens.errosJs.length,
				errosConsole: consoleMensagens.errosConsole.length,
				avisosWebglNovos: consoleMensagens.avisosWebglNovos.length,
				avisosX4000PreExistentes: consoleMensagens.avisosX4000PreExistentes.length,
			},
			desktopIntacto: {
				ok: avaliacaoHead.desktop.ok && ctrlESab.diffDesktopVsBase.ok,
				viewports: avaliacaoHead.desktop,
				diffVsBasePct: ctrlESab.diffDesktopVsBase,
			},
			celularEntradaEParado: avaliacaoHead.celularEntrada,
			celularMovimentoEDegraus: avaliacaoHead.celularMovimento,
			celularParadoPosMovimento: avaliacaoHead.celularParado,
			comparacaoFullSize390: avaliacaoHead.comparacaoFullSize,
			estabilidade20xEInvariantes: estabilidadeHead,
			dprFracionarioERoundtrip: dprFracionarioHead,
			recuperacaoESombraParado: recuperacaoSombraHead,
			corridasELacunas: corridasLacunasHead,
			recorte4xPlaqueta: recorte4xPlaquetaHead,
			bytesHome: {
				ok: bytesOk,
				baseHomeGz: ctrlESab.bytesBase.totalHomeGz,
				headHomeGz: bytesHead.totalHomeGz,
				deltaHomeGz,
				deltaHomeRaw,
				limiteDeltaGz: LIMITE_DELTA_HOME_GZ,
			},
			controleBaseReprova: ctrlESab.controle,
			controleR1Reprova: ctrlESab.controleR1,
			sabotagensReais: {
				ok: ctrlESab.sabotagens.every((s) => s.ok),
				total: ctrlESab.sabotagens.length,
				reprovadas: ctrlESab.sabotagens.filter((s) => s.ok).length,
				casos: ctrlESab.sabotagens,
			},
		};

		const tamanhoArtefatos = somarTamanhoPasta(outDir);
		relatorio.gates.artefatosNoLimite = {
			ok: tamanhoArtefatos <= LIMITE_ARTEFATOS_BYTES,
			bytes: tamanhoArtefatos,
			mb: Number((tamanhoArtefatos / (1024 * 1024)).toFixed(2)),
			limiteMb: LIMITE_ARTEFATOS_BYTES / (1024 * 1024),
		};

		const todosOk = Object.values(relatorio.gates).every((g) => g.ok);
		relatorio.resumoGeral = {
			ok: todosOk,
			passados: Object.values(relatorio.gates).filter((g) => g.ok).length,
			total: Object.keys(relatorio.gates).length,
			duracaoTotalS: Number(((Date.now() - inicioGlobal) / 1000).toFixed(1)),
		};

		const pJson = path.join(outDir, 'relatorio.json');
		fs.writeFileSync(pJson, JSON.stringify(relatorio, null, 2), 'utf8');

		console.log(`\n=== Qualidade automática — Rodada ${rodada} ===`);
		for (const [nome, g] of Object.entries(relatorio.gates)) {
			console.log(`  [${g.ok ? 'PASS' : 'FAIL'}] ${nome}`);
		}
		console.log(
			`  Delta home gzip: ${deltaHomeGz >= 0 ? '+' : ''}${deltaHomeGz} B (limite <= ${LIMITE_DELTA_HOME_GZ} B)`,
		);
		console.log(
			`  Total: ${relatorio.resumoGeral.passados}/${relatorio.resumoGeral.total} PASS em ${relatorio.resumoGeral.duracaoTotalS} s`,
		);
		console.log(`  Relatório: ${pJson}`);

		process.exitCode = todosOk ? 0 : 1;
	} finally {
		clearTimeout(timerGlobal);
		await browser?.close().catch(() => {});
		await fecharServidor(server).catch(() => {});
		fs.rmSync(tempDir, { recursive: true, force: true });
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
