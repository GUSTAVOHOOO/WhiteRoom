import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4424);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q5-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = process.env.WR_OUT_DIR
	? path.resolve(process.env.WR_OUT_DIR)
	: path.join(ROOT_DIR, 'docs', 'gauntlet', 'q5', `rodada-${rodada}`);
fs.mkdirSync(outDir, { recursive: true });

// Limites do briefing Q5
const BASE_HOME_CRITICO_GZ = 41794;
const BASE_HOME_TOTAL_3D_GZ = 257333;
const LIMITE_DELTA_HOME_GZ = 8192;
const LIMITE_PIOR_QUADRO_4X_MS = 100.0;
const META_PIOR_QUADRO_4X_MS = 50.0;
const LIMITE_VOLTA_DIRETA_1X_MS = 50.0;
const LIMITE_ARTEFATOS_BYTES = 5 * 1024 * 1024;
const TIMEOUT_GLOBAL_MS = 5 * 60 * 1000;
const OBRAS_SLUGS = ['tracefarm', 'clipes', 'pde', 'setac2'];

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

function rodarComando(comando, args, cwd = ROOT_DIR) {
	const inicio = Date.now();
	const linha = `${comando} ${args.join(' ')}`;
	const res = spawnSync(linha, {
		cwd,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 15 * 1024 * 1024,
	});
	return {
		comando: linha,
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

async function subirServidorDist(porta) {
	if (await portaOcupada(porta)) {
		throw new Error(`Porta ${porta} já está ocupada.`);
	}
	const server = http.createServer((req, res) => {
		const rawPath = (req.url ?? '/').split('?')[0];
		let reqPath = rawPath;
		try {
			reqPath = decodeURIComponent(rawPath);
		} catch {
			// mantém bruto em caminhos malformados
		}

		// Rota sintética de teste para validar fallback de destino sem <main>
		if (reqPath === '/sem-main/' || reqPath === '/sem-main') {
			res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
			res.end('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Sem Main</title></head><body><div id="sem-main-ok">Página sem main</div></body></html>');
			return;
		}

		// Rota auxiliar para teste real de bfcache cross-origin (acessada via localhost)
		if (reqPath === '/bf-outro/' || reqPath === '/bf-outro') {
			res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
			res.end('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Destino BFCache</title></head><body><main><h1>Destino externo</h1></main></body></html>');
			return;
		}

		const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
		let full = path.join(DIST_DIR, rel);
		if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
			full = path.join(full, 'index.html');
		} else if (!fs.existsSync(full) && fs.existsSync(`${full}.html`)) {
			full = `${full}.html`;
		}

		const resolvido = path.resolve(full);
		const dentroDist = resolvido.startsWith(path.resolve(DIST_DIR));
		if (dentroDist && fs.existsSync(resolvido) && fs.statSync(resolvido).isFile()) {
			const ext = path.extname(resolvido).toLowerCase();
			res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
			fs.createReadStream(resolvido).pipe(res);
			return;
		}

		// Hospedagem real: devolve 404.html com status HTTP 404
		const pag404 = path.join(DIST_DIR, '404.html');
		res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
		if (fs.existsSync(pag404)) {
			fs.createReadStream(pag404).pipe(res);
		} else {
			res.end('404');
		}
	});

	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, HOST, () => resolve());
	});
	return server;
}

function compararPngBuffers(bufA, bufB) {
	const a = PNG.sync.read(bufA);
	const b = PNG.sync.read(bufB);
	if (a.width !== b.width || a.height !== b.height) {
		return { ok: false, pct: 100, diffPixels: a.width * a.height, total: a.width * a.height };
	}
	const diff = new Uint8Array(a.width * a.height * 4);
	const diffPixels = pixelmatch(a.data, b.data, diff, a.width, a.height, { threshold: 0.05 });
	const total = a.width * a.height;
	const pct = Number(((diffPixels / total) * 100).toFixed(4));
	return { ok: diffPixels === 0, pct, diffPixels, total };
}

async function montarFolhaQuadros(quadros, titulo, destinoPng) {
	const cols = 3;
	const rows = Math.ceil(quadros.length / cols);
	const cellW = 420;
	const cellH = 262;
	const pad = 16;
	const headerH = 44;
	const labelH = 24;
	const totalW = pad + cols * (cellW + pad);
	const totalH = headerH + pad + rows * (cellH + labelH + pad);

	const composites = [];
	const labelsSvg = [];
	const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

	for (let i = 0; i < quadros.length; i++) {
		const c = i % cols;
		const r = Math.floor(i / cols);
		const x = pad + c * (cellW + pad);
		const y = headerH + pad + r * (cellH + labelH + pad);
		const resized = await sharp(quadros[i].buf)
			.resize(cellW, cellH, { fit: 'cover' })
			.png({ compressionLevel: 9 })
			.toBuffer();
		composites.push({ input: resized, left: x, top: y });
		labelsSvg.push(
			`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#d4d3ce" stroke-width="1"/>` +
				`<text x="${x + 4}" y="${y + cellH + 16}" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#171717">${esc(quadros[i].label)}</text>`,
		);
	}

	const svgOverlay = Buffer.from(
		`<svg width="${totalW}" height="${totalH}" xmlns="http://www.w3.org/2000/svg">` +
			`<rect width="100%" height="100%" fill="#fafaf8"/>` +
			`<text x="${pad}" y="28" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600" fill="#171717">${esc(titulo)}</text>` +
			labelsSvg.join('') +
			`</svg>`,
	);

	await sharp(svgOverlay)
		.composite(composites)
		.png({ compressionLevel: 9, palette: true })
		.toFile(destinoPng);
}

async function aguardarQuartoPronto(page, timeout = 15000) {
	await page.waitForFunction(
		() =>
			!document.querySelector('[data-splash-overlay]') &&
			document.documentElement.dataset.quartoPronto === '1' &&
			document.documentElement.dataset.headerLogoPronta === '1' &&
			document.documentElement.classList.contains('quarto-ativo'),
		undefined,
		{ timeout },
	);
	await page.evaluate(
		() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
	);
}

async function aguardarNavegacaoFim(page, esperadoPath, timeout = 8000) {
	await page.evaluate(
		({ alvo, limiteMs }) =>
			new Promise((resolve, reject) => {
				const checar = () => {
					const t = window.__wrRotas?.obterTelemetria();
					const main = document.getElementById('wr-conteudo');
					const canvas = document.querySelector('[data-palco]');
					const quartoAtivo = document.documentElement.classList.contains('quarto-ativo');
					const opCanvas = canvas instanceof HTMLElement ? Number(canvas.style.opacity || '1') : 1;
					const opMain = main ? Number(main.style.opacity || '1') : 1;
					return Boolean(
						t &&
							t.caminhoAtual === alvo &&
							t.paginaMontada &&
							main &&
							!main.inert &&
							!main.hasAttribute('aria-busy') &&
							(alvo === '/' && quartoAtivo ? opCanvas >= 0.999 : opMain >= 0.999),
					);
				};
				if (checar()) {
					resolve();
					return;
				}
				let encerrado = false;
				const limpar = () => {
					window.removeEventListener('wr:navegacao-fim', aoFim);
					clearInterval(intervalo);
					clearTimeout(timer);
				};
				const concluir = () => {
					if (encerrado) return;
					encerrado = true;
					limpar();
					resolve();
				};
				const aoFim = () => {
					if (checar()) concluir();
				};
				window.addEventListener('wr:navegacao-fim', aoFim);
				const intervalo = setInterval(() => {
					if (checar()) concluir();
				}, 120);
				const timer = setTimeout(() => {
					if (encerrado) return;
					encerrado = true;
					limpar();
					reject(new Error(`Timeout aguardando navegação para ${alvo} (atual=${window.location.pathname})`));
				}, limiteMs);
			}),
		{ alvo: esperadoPath, limiteMs: timeout },
	);
}

function scriptInstrumentarWebGL() {
	return () => {
		window.__wrGlStats = { compileShader: 0, linkProgram: 0, contextoCount: 0 };
		const origGetContext = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (...args) {
			const ctx = origGetContext.apply(this, args);
			if (ctx && (args[0] === 'webgl2' || args[0] === 'webgl') && !ctx.__wrHooked) {
				ctx.__wrHooked = true;
				window.__wrGlStats.contextoCount += 1;
				const origCompile = ctx.compileShader.bind(ctx);
				ctx.compileShader = function (...a) {
					window.__wrGlStats.compileShader += 1;
					return origCompile(...a);
				};
				const origLink = ctx.linkProgram.bind(ctx);
				ctx.linkProgram = function (...a) {
					window.__wrGlStats.linkProgram += 1;
					return origLink(...a);
				};
			}
			return ctx;
		};
	};
}

function medirBytesDist() {
	const coletarImportsEstaticos = (relAstro, visitados) => {
		if (visitados.has(relAstro)) return;
		visitados.add(relAstro);
		if (!relAstro.endsWith('.js')) return;
		const full = path.join(DIST_DIR, relAstro);
		if (!fs.existsSync(full)) return;
		const txt = fs.readFileSync(full, 'utf8');
		const baseDir = path.posix.dirname(relAstro);
		for (const m of txt.matchAll(/(?:from|import)\s*["'](\.[^"']+\.js)["']/g)) {
			const alvo = path.posix.normalize(path.posix.join(baseDir, m[1]));
			coletarImportsEstaticos(alvo, visitados);
		}
	};

	const medirPagina = (relPath) => {
		const html = fs.readFileSync(path.join(DIST_DIR, relPath), 'utf8');
		const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((m) => m[1]);
		const links = [...html.matchAll(/href="(\/_astro\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
		const visitados = new Set();
		for (const f of [...scripts, ...links]) coletarImportsEstaticos(f, visitados);
		const files = [...visitados];
		let assetsGz = 0;
		let temThree = false;
		const detalhes = [];
		for (const f of files) {
			const b = fs.readFileSync(path.join(DIST_DIR, f));
			const g = gz9(b);
			assetsGz += g;
			const txt = b.toString('utf8');
			if (txt.includes('WebGLRenderer') || txt.includes('THREE.')) temThree = true;
			detalhes.push({ arquivo: f, raw: b.length, gz: g });
		}
		const htmlGz = gz9(Buffer.from(html));
		return { relPath, htmlGz, assetsGz, totalCriticoGz: htmlGz + assetsGz, temThree, detalhes };
	};

	const home = medirPagina('index.html');
	const obras = OBRAS_SLUGS.map((s) => medirPagina(`obras/${s}/index.html`));
	const p404 = medirPagina('404.html');

	const astroFiles = fs.readdirSync(path.join(DIST_DIR, '_astro'));
	const preload = astroFiles.find((n) => n.startsWith('preload-helper'));
	const preloadGz = preload ? gz9(fs.readFileSync(path.join(DIST_DIR, '_astro', preload))) : 0;

	let totalHome3dGz = home.totalCriticoGz + preloadGz;
	for (const prefix of ['animacao.', 'pecas.', 'modo-quarto.', 'vitrines.', 'navegacao.', 'navbar.', 'porta.']) {
		const f = astroFiles.find((n) => n.startsWith(prefix));
		if (f) totalHome3dGz += gz9(fs.readFileSync(path.join(DIST_DIR, '_astro', f)));
	}

	const deltaCriticoGz = home.totalCriticoGz + preloadGz - BASE_HOME_CRITICO_GZ;
	const deltaTotal3dGz = totalHome3dGz - BASE_HOME_TOTAL_3D_GZ;
	const obraSemThree = obras.every((o) => !o.temThree);

	return {
		ok: deltaCriticoGz <= LIMITE_DELTA_HOME_GZ && deltaTotal3dGz <= LIMITE_DELTA_HOME_GZ && obraSemThree,
		homeCriticoGz: home.totalCriticoGz + preloadGz,
		deltaCriticoGz,
		totalHome3dGz,
		deltaTotal3dGz,
		obraCriticoGz: obras[0].totalCriticoGz,
		obraSemThree,
		p404CriticoGz: p404.totalCriticoGz,
	};
}

function medirTamanhoDir(dir) {
	let total = 0;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) total += medirTamanhoDir(full);
		else total += fs.statSync(full).size;
	}
	return total;
}

const resultados = {};
const errosConsole = [];

function anexarConsole(page, tag, ignorarRedeEsperada = false) {
	page.on('console', (msg) => {
		if (msg.type() === 'error') {
			const txt = msg.text();
			if (
				ignorarRedeEsperada &&
				(txt.includes('Failed to load resource: the server responded with a status of 404') ||
					txt.includes('Failed to load resource: net::ERR_FAILED'))
			) {
				return;
			}
			errosConsole.push(`[${tag}] console.error: ${txt}`);
		}
	});
	page.on('pageerror', (err) => {
		errosConsole.push(`[${tag}] pageerror: ${err.message}`);
	});
}

console.log(`[Q5 rodada ${rodada}] 1/10 Build de produção e medição de bytes...`);
const buildRes = rodarComando('npm', ['run', 'build']);
if (!buildRes.ok) {
	console.error(buildRes.stdout);
	console.error(buildRes.stderr);
	process.exit(1);
}
const bytesInfo = medirBytesDist();
resultados.checkBuildBytes = {
	ok: buildRes.ok && bytesInfo.ok,
	...bytesInfo,
};
console.log(
	`  build OK · home delta critico=+${bytesInfo.deltaCriticoGz} B, total=+${bytesInfo.deltaTotal3dGz} B (<= ${LIMITE_DELTA_HOME_GZ} B) · obraSemThree=${bytesInfo.obraSemThree}`,
);

const server = await subirServidorDist(PORTA);
const browser = await chromium.launch({
	channel: 'chrome',
	headless: true,
	ignoreDefaultArgs: ['--disable-back-forward-cache'],
	args: ['--use-angle=d3d11', '--enable-features=BackForwardCache'],
});

let encerrandoRecursos = false;
async function encerrarRecursos(codigoSaida = null, motivo = null) {
	if (encerrandoRecursos) return;
	encerrandoRecursos = true;
	if (motivo) console.error(`[Q5 rodada ${rodada}] Encerrando: ${motivo}`);
	try {
		await browser.close();
	} catch {
		// ignora erro ao fechar Chrome
	}
	await new Promise((resolve) => server.close(() => resolve()));
	if (codigoSaida !== null) process.exit(codigoSaida);
}

const timerGlobal = setTimeout(() => {
	void encerrarRecursos(1, `limite global de ${TIMEOUT_GLOBAL_MS / 60000} min atingido`);
}, TIMEOUT_GLOBAL_MS);
timerGlobal.unref?.();

process.once('SIGINT', () => void encerrarRecursos(130, 'SIGINT'));
process.once('SIGTERM', () => void encerrarRecursos(143, 'SIGTERM'));

try {
	// =========================================================================
	// 2. 20 IDAS E VOLTAS (DESKTOP E MOBILE 390×844 dpr 3) + CPU 4x + Q4 STATE + PREFETCH
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 2/10 20 idas e voltas (desktop + 390×844 dpr 3, CPU 4x)...`);
	const res20 = {};
	for (const vp of [
		{ id: 'desktop', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
		{ id: 'mobile', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
	]) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		anexarConsole(page, `20x-${vp.id}`);
		await page.addInitScript(scriptInstrumentarWebGL());

		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page);
		// Aguarda o descarte tardio dos recursos da splash (2 s após ativação do Quarto) assentar antes da bateria 20x 4x
		await page.waitForTimeout(1800);

		// Verifica pré-busca da Obra enquadrada + contrato Q4 (history.state.wr)
		const preCheck = await page.evaluate(async () => {
			window.__canvasInicial = document.querySelector('[data-palco]');
			window.__listaObrasInicial = document.querySelector('[data-quarto-obras]');
			window.__wrRemontagens = [];
			window.addEventListener('wr:quarto-remontado', (e) => {
				const lista = e.detail?.listaObras ?? null;
				window.__wrRemontagens.push({
					conectada: Boolean(lista?.isConnected),
					ehAtual: lista !== null && lista === document.querySelector('[data-quarto-obras]'),
					novoNo: lista !== window.__listaObrasInicial,
				});
			});
			window.__anunciosCount = 0;
			const anuncioEl = document.getElementById('wr-anuncio');
			if (anuncioEl) {
				new MutationObserver(() => {
					window.__anunciosCount += 1;
				}).observe(anuncioEl, { childList: true, characterData: true, subtree: true });
			}

			// Empilha estado Q4 na mesma URL e volta — roteador deve ignorar e preservar estado
			const navAntes = window.__wrRotas.obterTelemetria().navegacoesIniciadas;
			history.pushState({ wr: { nivel: 'obra', obra: 'tracefarm' } }, '', '/');
			const stateDepoisPush = history.state;
			await new Promise((r) => setTimeout(r, 40));
			history.back();
			await new Promise((r) => setTimeout(r, 80));
			const navDepois = window.__wrRotas.obterTelemetria().navegacoesIniciadas;

			const statsIni = window.__wrRotas.obterEstatisticasPalco();
			const glIni = { ...window.__wrGlStats };
			return {
				obrasPrebuscadas: window.__wrRotas.obterTelemetria().obrasPrebuscadas,
				q4StatePreservado: stateDepoisPush?.wr?.obra === 'tracefarm' && navAntes === navDepois,
				statsIni,
				glIni,
			};
		});

		// Ativa CPU 4x para medir pior quadro durante as 20 idas e voltas
		const cdp = await ctx.newCDPSession(page);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

		// Medidor de quadros contínuo: nunca zera __wrUltimoRaf, garantindo que o 1º delta após iniciar janela seja contado
		await page.evaluate(() => {
			window.__wrPiorQuadroMs = 0;
			window.__wrPassoPior = '';
			window.__wrPiorPorPasso = {};
			window.__wrPassoAtual = '';
			window.__wrDts = [];
			window.__wrMedirJanela = false;
			window.__wrUltimoRaf = 0;
			window.__wrIniciarJanela = (passo = '') => {
				window.__wrPassoAtual = passo;
				window.__wrMedirJanela = true;
			};
			window.__wrEncerrarJanela = () => {
				window.__wrMedirJanela = false;
				window.__wrPassoAtual = '';
			};
			const tick = (agora) => {
				const prev = window.__wrUltimoRaf;
				window.__wrUltimoRaf = agora;
				if (window.__wrMedirJanela && prev > 0) {
					const dt = agora - prev;
					if (dt >= 0 && dt < 2000) {
						window.__wrDts.push(dt);
						const p = window.__wrPassoAtual || 'desconhecido';
						if (!window.__wrPiorPorPasso[p] || dt > window.__wrPiorPorPasso[p]) {
							window.__wrPiorPorPasso[p] = dt;
						}
						if (dt > window.__wrPiorQuadroMs) {
							window.__wrPiorQuadroMs = dt;
							window.__wrPassoPior = p;
						}
					}
				}
				requestAnimationFrame(tick);
			};
			requestAnimationFrame(tick);
		});
		// Aguarda 2 quadros para __wrUltimoRaf já estar aquecido antes da ida-0
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

		let mesmoCanvasSempre = true;
		let voltouParaHomeTodas = true;
		let focoOkTodas = true;
		let drawsNaExposicao = 0;
		let scrollRestauradoOk = true;
		let anunciosAntes = 0;
		let anuncioUnicoOk = true;
		let statsApos1 = null;

		for (let i = 0; i < 20; i++) {
			const slug = OBRAS_SLUGS[i % OBRAS_SLUGS.length];
			anunciosAntes = await page.evaluate(() => window.__anunciosCount);
			await page.evaluate(
				({ s, passo }) => {
					window.__wrIniciarJanela(passo);
					window.__wrRotas.entrarNaObra(s);
				},
				{ s: slug, passo: `ida-${i}` },
			);
			await aguardarNavegacaoFim(page, `/obras/${slug}/`);
			await page.evaluate(() => window.__wrEncerrarJanela());

			const checkObra = await page.evaluate((antes) => {
				const focoTag = document.activeElement?.tagName?.toLowerCase();
				return {
					mesmoCanvas: window.__canvasInicial === document.querySelector('[data-palco]'),
					focoH1: focoTag === 'h1',
					anunciosDelta: window.__anunciosCount - antes,
				};
			}, anunciosAntes);
			if (!checkObra.mesmoCanvas) mesmoCanvasSempre = false;
			if (!checkObra.focoH1) focoOkTodas = false;
			if (checkObra.anunciosDelta !== 1) anuncioUnicoOk = false;

			// Na primeira ida, testa 0 draws parado na Exposição (500 ms)
			if (i === 0) {
				const drawsAntes = await page.evaluate(() => window.__wrRotas.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);
				await page.waitForTimeout(500);
				const drawsDepois = await page.evaluate(() => window.__wrRotas.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);
				drawsNaExposicao += drawsDepois - drawsAntes;
			}

			// Volta pelo histórico do navegador
			anunciosAntes = await page.evaluate(() => window.__anunciosCount);
			await page.evaluate((passo) => {
				window.__wrIniciarJanela(passo);
				window.history.back();
			}, `volta-${i}`);
			await aguardarNavegacaoFim(page, '/');
			await page.evaluate(() => window.__wrEncerrarJanela());

			const checkVolta = await page.evaluate(
				({ s, antes }) => {
					const ativo = document.activeElement;
					return {
						path: window.location.pathname,
						mesmoCanvas: window.__canvasInicial === document.querySelector('[data-palco]'),
						focoObra: ativo?.getAttribute('data-obra-link') === s,
						anunciosDelta: window.__anunciosCount - antes,
					};
				},
				{ s: slug, antes: anunciosAntes },
			);
			if (checkVolta.path !== '/') voltouParaHomeTodas = false;
			if (!checkVolta.mesmoCanvas) mesmoCanvasSempre = false;
			if (!checkVolta.focoObra) focoOkTodas = false;
			if (checkVolta.anunciosDelta !== 1) anuncioUnicoOk = false;

			if (i === 1) {
				statsApos1 = await page.evaluate(() => window.__wrRotas.obterEstatisticasPalco());
			}
		}

		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
		const fim = await page.evaluate(() => {
			window.__wrMedirJanela = false;
			const dts = (window.__wrDts || []).slice().sort((a, b) => a - b);
			const pct = (q) => Number((dts[Math.min(dts.length - 1, Math.floor(dts.length * q))] || 0).toFixed(1));
			const porPasso = window.__wrPiorPorPasso || {};
			const ida0Ms = Number((porPasso['ida-0'] || 0).toFixed(1));
			const demais = Object.entries(porPasso)
				.filter(([k]) => k !== 'ida-0')
				.map(([, v]) => v);
			return {
				piorQuadroMs: Number(window.__wrPiorQuadroMs.toFixed(1)),
				passoPior: window.__wrPassoPior || '',
				piorIda0Ms: ida0Ms,
				piorDemaisMs: Number(Math.max(0, ...demais).toFixed(1)),
				medianaMs: pct(0.5),
				p95Ms: pct(0.95),
				statsFim: window.__wrRotas.obterEstatisticasPalco(),
				telemetria: window.__wrRotas.obterTelemetria(),
				glFim: { ...window.__wrGlStats },
				q4RemontagensOk:
					Array.isArray(window.__wrRemontagens) &&
					window.__wrRemontagens.length === 20 &&
					window.__wrRemontagens.every((r) => r.conectada && r.ehAtual && r.novoNo),
			};
		});

		// Captura a Exposição casca fora da medição de quadros 4x e testa rolagem restaurada no voltar
		await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		const arqExp = vp.id === 'desktop' ? 'exposicao-1440x900.png' : 'exposicao-390x844.png';
		await page.screenshot({ path: path.join(outDir, arqExp) });

		if (vp.id === 'desktop') {
			await page.evaluate(() => {
				document.body.style.minHeight = '2200px';
				window.scrollTo(0, 320);
			});
			const scrollAntes = await page.evaluate(() => window.scrollY);
			await page.click('a[data-proxima-obra]');
			await aguardarNavegacaoFim(page, '/obras/clipes/');
			await page.goBack();
			await aguardarNavegacaoFim(page, '/obras/tracefarm/');
			await page.waitForTimeout(80);
			const scrollDepois = await page.evaluate(() => window.scrollY);
			await page.evaluate(() => {
				document.body.style.minHeight = '';
				window.scrollTo(0, 0);
			});
			scrollRestauradoOk = scrollAntes >= 250 && scrollDepois >= 250;
		}

		const novasCompilacoes = fim.glFim.compileShader - preCheck.glIni.compileShader;
		const novosLinks = fim.glFim.linkProgram - preCheck.glIni.linkProgram;
		const refMem = statsApos1 ?? preCheck.statsIni;
		const memEstavel =
			fim.statsFim.geometries === refMem.geometries &&
			fim.statsFim.textures === refMem.textures &&
			fim.statsFim.programs === refMem.programs &&
			fim.statsFim.geometries <= preCheck.statsIni.geometries &&
			fim.telemetria.recursosAtivos === 4;

		res20[vp.id] = {
			ok:
				mesmoCanvasSempre &&
				voltouParaHomeTodas &&
				focoOkTodas &&
				anuncioUnicoOk &&
				drawsNaExposicao === 0 &&
				preCheck.q4StatePreservado &&
				fim.q4RemontagensOk &&
				preCheck.obrasPrebuscadas.includes('tracefarm') &&
				fim.statsFim.contextoId === preCheck.statsIni.contextoId &&
				fim.statsFim.perdasContexto === 0 &&
				novasCompilacoes === 0 &&
				novosLinks === 0 &&
				memEstavel &&
				fim.telemetria.splash.execucoesNaPagina === 1 &&
				fim.piorQuadroMs <= LIMITE_PIOR_QUADRO_4X_MS &&
				scrollRestauradoOk,
			piorQuadro4xMs: fim.piorQuadroMs,
			passoPior: fim.passoPior,
			piorIda0Ms: fim.piorIda0Ms,
			piorDemaisMs: fim.piorDemaisMs,
			mediana4xMs: fim.medianaMs,
			p95_4xMs: fim.p95Ms,
			meta50Ms: fim.piorQuadroMs <= META_PIOR_QUADRO_4X_MS,
			mesmoCanvasSempre,
			contextoId: fim.statsFim.contextoId,
			perdasContexto: fim.statsFim.perdasContexto,
			novasCompilacoes,
			novosLinks,
			drawsNaExposicao,
			memEstavel,
			recursosAtivos: fim.telemetria.recursosAtivos,
			q4StatePreservado: preCheck.q4StatePreservado,
			q4RemontagensOk: fim.q4RemontagensOk,
			obrasPrebuscadas: preCheck.obrasPrebuscadas,
			splashExecucoes: fim.telemetria.splash.execucoesNaPagina,
			focoOkTodas,
			anuncioUnicoOk,
			voltouParaHomeTodas,
		};
		console.log(
			`  20x ${vp.id}: ${res20[vp.id].ok ? 'PASS' : 'FAIL'} · pior4x=${fim.piorQuadroMs}ms · compiles+=${novasCompilacoes} · drawsExp=${drawsNaExposicao} · mem=${memEstavel}`,
		);
		await ctx.close();
	}
	resultados.vinteIdasEVoltas = { ok: res20.desktop.ok && res20.mobile.ok, ...res20 };

	// =========================================================================
	// 3. CANCELAMENTOS, BORDAS E FOLHAS DE QUADROS (IDA, VOLTA, CANCELAMENTO)
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 3/10 Cancelamentos, bordas e folhas de quadros...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'cancelamentos', true);
		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page);
		// Aguarda o descarte tardio dos recursos da splash (2 s após ativação do Quarto) assentar antes da bateria 20x 4x
		await page.waitForTimeout(1800);

		// Captura folha de quadros da IDA (/ -> /obras/tracefarm/)
		const quadrosIda = [];
		quadrosIda.push({ label: '0 ms (Quarto)', buf: await page.screenshot() });
		const pIda = page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		for (const ms of [140, 300, 460, 620]) {
			await page.waitForTimeout(150);
			quadrosIda.push({ label: `~${ms} ms`, buf: await page.screenshot() });
		}
		await pIda;
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		quadrosIda.push({ label: 'Final (Exposição)', buf: await page.screenshot() });
		await montarFolhaQuadros(quadrosIda, 'Q5 — Passagem neutra (Ida: Quarto → TraceFarm)', path.join(outDir, 'folha-ida.png'));

		// Captura folha de quadros da VOLTA (/obras/tracefarm/ -> /)
		const quadrosVolta = [];
		quadrosVolta.push({ label: '0 ms (Exposição)', buf: await page.screenshot() });
		const pVolta = page.goBack();
		for (const ms of [120, 240, 380, 500]) {
			await page.waitForTimeout(120);
			quadrosVolta.push({ label: `~${ms} ms`, buf: await page.screenshot() });
		}
		await pVolta;
		await aguardarNavegacaoFim(page, '/');
		quadrosVolta.push({ label: 'Final (Quarto)', buf: await page.screenshot() });
		await montarFolhaQuadros(quadrosVolta, 'Q5 — Passagem neutra (Volta: TraceFarm → Quarto)', path.join(outDir, 'folha-volta.png'));

		// Helper para verificar que a página atual está montada, com foco, sem inert e clicável
		const verificarPaginaViva = async (caminhoEsperado) =>
			page.evaluate((esp) => {
				const t = window.__wrRotas.obterTelemetria();
				const main = document.getElementById('wr-conteudo');
				const ativo = document.activeElement;
				const link = main?.querySelector('a[href]');
				return {
					caminhoOk: window.location.pathname === esp && t.caminhoAtual === esp,
					montada: t.paginaMontada,
					semInert: Boolean(main && !main.inert && !main.hasAttribute('aria-busy')),
					temFoco: Boolean(ativo && ativo !== document.body && main?.contains(ativo)),
					clicavel: Boolean(link && getComputedStyle(link).pointerEvents !== 'none'),
				};
			}, caminhoEsperado);

		// 3a. Clique duplo em Obras diferentes termina na última (tracefarm -> pde em 120 ms)
		await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		await page.waitForTimeout(120);
		await page.evaluate(() => window.__wrRotas.entrarNaObra('pde'));
		await aguardarNavegacaoFim(page, '/obras/pde/');
		const vivaDuplo = await verificarPaginaViva('/obras/pde/');
		const cancelDuploOk = Object.values(vivaDuplo).every(Boolean);

		// Volta para / para o próximo teste
		await page.click('a[data-voltar-quarto]');
		await aguardarNavegacaoFim(page, '/');

		// 3b. Voltar no meio da Passagem + folha de quadros de cancelamento
		const quadrosCancel = [];
		quadrosCancel.push({ label: '0 ms (Quarto)', buf: await page.screenshot() });
		await page.evaluate(() => window.__wrRotas.entrarNaObra('setac2'));
		await page.waitForTimeout(140);
		quadrosCancel.push({ label: '140 ms (meio da ida)', buf: await page.screenshot() });
		await page.goBack();
		await page.waitForTimeout(80);
		quadrosCancel.push({ label: '220 ms (Voltar cancelou)', buf: await page.screenshot() });
		await page.waitForTimeout(150);
		quadrosCancel.push({ label: '370 ms (restaurado)', buf: await page.screenshot() });
		await page.waitForTimeout(200);
		quadrosCancel.push({ label: '570 ms (estável)', buf: await page.screenshot() });
		await aguardarNavegacaoFim(page, '/');
		quadrosCancel.push({ label: 'Final (Quarto vivo)', buf: await page.screenshot() });
		await montarFolhaQuadros(
			quadrosCancel,
			'Q5 — Cancelamento no meio da Passagem (Voltar para o Quarto)',
			path.join(outDir, 'folha-cancelamento.png'),
		);
		const vivaMeio = await verificarPaginaViva('/');
		const cancelMeioOk = Object.values(vivaMeio).every(Boolean);

		// 3c. Avançar (goForward) leva à Obra cancelada anteriormente
		await page.goForward();
		await aguardarNavegacaoFim(page, '/obras/setac2/');
		const vivaAvancar = await verificarPaginaViva('/obras/setac2/');
		const avancarOk = Object.values(vivaAvancar).every(Boolean);

		// 3d. Voltar duas vezes rápido (de /obras/setac2/ -> /obras/tracefarm/ -> 2x back rápido -> /)
		await page.click('a[data-proxima-obra]');
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		const pB1 = page.goBack();
		await page.waitForTimeout(90);
		const pB2 = page.goBack();
		await Promise.all([pB1, pB2]);
		await aguardarNavegacaoFim(page, '/');
		const vivaDuasVoltas = await verificarPaginaViva('/');
		const duasVoltasOk = Object.values(vivaDuasVoltas).every(Boolean);

		// 3e. Tecla Escape na Obra volta um nível para o Quarto
		await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		await page.keyboard.press('Escape');
		await aguardarNavegacaoFim(page, '/');
		const escOk = (await page.evaluate(() => window.location.pathname)) === '/';

		// 3f. #hash na mesma página não dispara troca de rota nem erro
		await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		const navAntesHash = await page.evaluate(() => window.__wrRotas.obterTelemetria().navegacoesIniciadas);
		await page.evaluate(() => {
			const a = document.createElement('a');
			a.href = '#wr-conteudo';
			a.id = 'teste-hash';
			document.body.append(a);
			a.click();
			a.remove();
		});
		await page.waitForTimeout(80);
		const hashOk = await page.evaluate(
			(antes) => window.location.hash === '#wr-conteudo' && window.__wrRotas.obterTelemetria().navegacoesIniciadas === antes,
			navAntesHash,
		);

		// 3g. Recarregar na Obra mantém Obra sem splash (identidade estável da TraceFarm)
		await page.reload({ waitUntil: 'load' });
		const reloadObraOk = await page.evaluate(() => {
			const t = window.__wrRotas.obterTelemetria();
			const main = document.querySelector('main');
			const h1 = main?.querySelector('h1');
			const h1r = h1?.getBoundingClientRect();
			const hdr = document.querySelector('body > header');
			const voltar = main?.querySelector('a[data-voltar-quarto="1"]');
			const vr = voltar?.getBoundingClientRect();
			return Boolean(
				window.location.pathname === '/obras/tracefarm/' &&
					t.splash.execucoesNaPagina === 0 &&
					main?.dataset.obraId === 'tracefarm' &&
					main?.dataset.tfProduto === '1' &&
					document.title.includes('TraceFarm') &&
					h1r && h1r.width > 20 && h1r.height > 16 &&
					hdr && getComputedStyle(hdr).display === 'none' &&
					vr && vr.width > 20 && vr.height > 20,
			);
		});

		// 3h. Abrir em aba nova (target="_blank") abre nova página e preserva a atual
		const [novaAba] = await Promise.all([
			ctx.waitForEvent('page'),
			page.evaluate(() => {
				const a = document.createElement('a');
				a.href = '/obras/pde/';
				a.target = '_blank';
				document.body.append(a);
				a.click();
				a.remove();
			}),
		]);
		await novaAba.waitForLoadState('load');
		const novaAbaOk =
			new URL(novaAba.url()).pathname === '/obras/pde/' &&
			(await page.evaluate(() => window.location.pathname)) === '/obras/tracefarm/';
		await novaAba.close();

		// 3i. Destino sem <main> cai para carga normal
		await page.evaluate(() => window.__wrRotas.navegarPara('/sem-main/'));
		await page.waitForSelector('#sem-main-ok', { timeout: 6000 });
		const semMainOk = new URL(page.url()).pathname === '/sem-main/';

		// 3j. Erro de rede cai para carga normal (primeiro abortamos a chamada X-WR-Rota, deixamos document load passar)
		await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		let bloqueouFetch = false;
		await page.route('**/obras/clipes/', async (route) => {
			const headers = route.request().headers();
			if (!bloqueouFetch && (headers['x-wr-rota'] === '1' || headers['x-wr-prebusca'] === '1')) {
				bloqueouFetch = true;
				await route.abort('failed');
				return;
			}
			await route.continue();
		});
		await page.evaluate(() => window.__wrRotas.entrarNaObra('clipes'));
		await page.waitForURL('**/obras/clipes/', { timeout: 8000 });
		await page.waitForSelector('h1', { timeout: 5000 });
		const erroRedeOk =
			bloqueouFetch &&
			(await page.evaluate(() => document.querySelector('h1')?.textContent?.trim() === 'Clipes'));
		await page.unroute('**/obras/clipes/');

		// 3k. Movimento reduzido: troca direta com esmaecimento curto
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		const durRedMs = await page.evaluate(async () => {
			const t0 = performance.now();
			const fim = new Promise((resolve) => {
				window.addEventListener('wr:navegacao-fim', () => resolve(performance.now() - t0), { once: true });
			});
			document.querySelector('a[data-proxima-obra]')?.click();
			return Math.round(await fim);
		});
		await aguardarNavegacaoFim(page, '/obras/clipes/');
		const reduzidoOk = durRedMs < 350;
		await page.emulateMedia({ reducedMotion: 'no-preference' });

		// 3l. Volta a /?quarto=parado e /?vazio (modos especiais na volta)
		let voltaQuartoParadoOk = false;
		let voltaQuartoParadoDetalhe = null;
		{
			const ctxEsp = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pEsp = await ctxEsp.newPage();
			anexarConsole(pEsp, 'quarto-parado');
			await pEsp.goto(`${URL_BASE}/?quarto=parado`, { waitUntil: 'load' });
			await aguardarQuartoPronto(pEsp);
			await pEsp.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
			await aguardarNavegacaoFim(pEsp, '/obras/tracefarm/');
			await pEsp.evaluate(() => {
				window.__wrFimParado = 0;
				window.addEventListener('wr:navegacao-fim', () => {
					window.__wrFimParado += 1;
				});
			});
			await pEsp.goBack();
			try {
				await aguardarNavegacaoFim(pEsp, '/', 4500);
				await pEsp.waitForFunction(() => window.__wrFimParado >= 1, undefined, { timeout: 1000 });
			} catch {
				// deixa a inspeção abaixo registrar o motivo exato da falha
			}
			voltaQuartoParadoDetalhe = await pEsp.evaluate(() => {
				const t = window.__wrRotas?.obterTelemetria();
				const stats = window.__wrRotas?.obterEstatisticasPalco();
				const main = document.getElementById('wr-conteudo');
				return {
					path: window.location.pathname,
					search: window.location.search,
					caminhoAtual: t?.caminhoAtual ?? null,
					pagina: main?.dataset.wrPagina ?? null,
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					pausado: stats?.pausado ?? null,
					navegacaoFim: window.__wrFimParado,
					montada: t?.paginaMontada ?? false,
					semInert: Boolean(main && !main.inert && !main.hasAttribute('aria-busy')),
				};
			});
			voltaQuartoParadoOk = Boolean(
				voltaQuartoParadoDetalhe.path === '/' &&
					voltaQuartoParadoDetalhe.search === '?quarto=parado' &&
					voltaQuartoParadoDetalhe.caminhoAtual === '/' &&
					voltaQuartoParadoDetalhe.pagina === 'quarto' &&
					voltaQuartoParadoDetalhe.quartoAtivo &&
					voltaQuartoParadoDetalhe.pausado === false &&
					voltaQuartoParadoDetalhe.navegacaoFim >= 1 &&
					voltaQuartoParadoDetalhe.montada &&
					voltaQuartoParadoDetalhe.semInert,
			);
			await ctxEsp.close();
		}

		let voltaVazioOk = false;
		{
			const ctxVaz = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pVaz = await ctxVaz.newPage();
			anexarConsole(pVaz, 'quarto-vazio');
			await pVaz.goto(`${URL_BASE}/?quarto=parado&vazio`, { waitUntil: 'load' });
			await aguardarQuartoPronto(pVaz);
			await pVaz.evaluate(() => window.__wrRotas.entrarNaObra('pde'));
			await aguardarNavegacaoFim(pVaz, '/obras/pde/');
			await pVaz.goBack();
			try {
				await aguardarNavegacaoFim(pVaz, '/', 4500);
			} catch {
				// inspecionado abaixo
			}
			voltaVazioOk = await pVaz.evaluate(() => {
				const t = window.__wrRotas?.obterTelemetria();
				const stats = window.__wrRotas?.obterEstatisticasPalco();
				const main = document.getElementById('wr-conteudo');
				return Boolean(
					window.location.pathname === '/' &&
						window.location.search.includes('vazio') &&
						t?.caminhoAtual === '/' &&
						main?.dataset.wrPagina === 'quarto' &&
						document.documentElement.classList.contains('quarto-ativo') &&
						stats?.pausado === false &&
						!main.inert,
				);
			});
			await ctxVaz.close();
		}

		// 3m. Abortar durante o await de garantirERetomarQuarto (link direto em Obra -> Voltar -> aborta antes do chunk modo-quarto resolver)
		let abortarDuranteAwaitOk = false;
		let abortarDuranteAwaitDetalhe = null;
		{
			const ctxAb = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pAb = await ctxAb.newPage();
			anexarConsole(pAb, 'abort-await');
			let liberouChunk = null;
			let interceptouChunk = false;
			let resolverInterceptou = null;
			const aguardandoChunk = new Promise((r) => {
				resolverInterceptou = r;
			});
			await pAb.route('**/_astro/modo-quarto*.js', async (route) => {
				interceptouChunk = true;
				resolverInterceptou?.();
				await new Promise((r) => {
					liberouChunk = r;
					setTimeout(r, 1500);
				});
				await route.continue();
			});
			await pAb.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
			// Inicia volta ao Quarto imediatamente (antes do preload ocioso), entrando no await de carregarModuloQuarto
			await pAb.click('a[data-voltar-quarto]');
			await Promise.race([aguardandoChunk, new Promise((r) => setTimeout(r, 2500))]);
			// Enquanto garantirERetomarQuarto está no await, aborta navegando para outra Obra (/obras/pde/)
			await pAb.evaluate(() => window.__wrRotas.entrarNaObra('pde'));
			await aguardarNavegacaoFim(pAb, '/obras/pde/');
			// Libera o chunk atrasado e aguarda eventual continuação tardia da navegação abortada
			liberouChunk?.();
			await pAb.waitForTimeout(450);
			abortarDuranteAwaitDetalhe = await pAb.evaluate(() => {
				const t = window.__wrRotas?.obterTelemetria();
				const stats = window.__wrRotas?.obterEstatisticasPalco();
				const main = document.getElementById('wr-conteudo');
				const ativo = document.activeElement;
				return {
					path: window.location.pathname,
					caminhoAtual: t?.caminhoAtual ?? null,
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					palcoPausado: stats ? stats.pausado : true,
					montada: t?.paginaMontada ?? false,
					semInert: Boolean(main && !main.inert && !main.hasAttribute('aria-busy')),
					temFoco: Boolean(ativo && ativo !== document.body && main?.contains(ativo)),
				};
			});
			abortarDuranteAwaitOk = Boolean(
				interceptouChunk &&
					abortarDuranteAwaitDetalhe.path === '/obras/pde/' &&
					abortarDuranteAwaitDetalhe.caminhoAtual === '/obras/pde/' &&
					!abortarDuranteAwaitDetalhe.quartoAtivo &&
					abortarDuranteAwaitDetalhe.palcoPausado === true &&
					abortarDuranteAwaitDetalhe.montada &&
					abortarDuranteAwaitDetalhe.semInert &&
					abortarDuranteAwaitDetalhe.temFoco,
			);
			await ctxAb.close();
		}

		// 3n. pageshow persisted (bfcache real) no meio da Passagem
		let pageshowMeioPassagemOk = false;
		let pageshowMeioPassagemDetalhe = null;
		{
			const ctxPs = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pPs = await ctxPs.newPage();
			anexarConsole(pPs, 'pageshow-passagem');
			const cdpPs = await ctxPs.newCDPSession(pPs);
			await cdpPs.send('Page.enable');
			const bfNotUsed = [];
			cdpPs.on('Page.backForwardCacheNotUsed', (ev) => bfNotUsed.push(ev));

			await pPs.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await aguardarQuartoPronto(pPs);
			await pPs.waitForTimeout(1800);
			await pPs.evaluate((porta) => {
				window.__wrPsEvents = [];
				window.__wrDocToken = 'bf-meio-passagem';
				window.addEventListener('pageshow', (e) => {
					window.__wrPsEvents.push({ persisted: e.persisted, path: window.location.pathname });
				});
				window.__wrRotas.entrarNaObra('tracefarm');
				window.setTimeout(() => {
					window.location.href = `http://localhost:${porta}/bf-outro/`;
				}, 120);
			}, PORTA);
			await pPs.waitForURL(`http://localhost:${PORTA}/bf-outro/`, { timeout: 8000 });
			await pPs.waitForTimeout(150);
			await pPs.goBack({ waitUntil: 'commit' });
			await pPs.waitForTimeout(600);
			pageshowMeioPassagemDetalhe = await pPs.evaluate(() => {
				const t = window.__wrRotas?.obterTelemetria();
				const main = document.getElementById('wr-conteudo');
				const ativo = document.activeElement;
				const path = window.location.pathname;
				const norm = path === '/' ? '/' : path.endsWith('/') ? path : `${path}/`;
				const ehQuarto = norm === '/';
				const quartoAtivo = document.documentElement.classList.contains('quarto-ativo');
				return {
					mesmoDocumento: window.__wrDocToken === 'bf-meio-passagem',
					persistedReal: Array.isArray(window.__wrPsEvents) && window.__wrPsEvents.some((e) => e.persisted === true),
					path: norm,
					caminhoAtual: t?.caminhoAtual ?? null,
					consistente: t?.caminhoAtual === norm && (ehQuarto ? quartoAtivo : !quartoAtivo),
					montada: t?.paginaMontada ?? false,
					semInert: Boolean(main && !main.inert && !main.hasAttribute('aria-busy')),
					temFoco: Boolean(ativo && ativo !== document.body && main?.contains(ativo)),
					opacidadeOk: ehQuarto
						? Number(document.querySelector('[data-palco]')?.style.opacity || '1') > 0.98
						: Number(main?.style.opacity || '1') > 0.98,
				};
			});
			pageshowMeioPassagemOk = Boolean(
				pageshowMeioPassagemDetalhe.mesmoDocumento &&
					pageshowMeioPassagemDetalhe.persistedReal &&
					pageshowMeioPassagemDetalhe.consistente &&
					pageshowMeioPassagemDetalhe.montada &&
					pageshowMeioPassagemDetalhe.semInert &&
					pageshowMeioPassagemDetalhe.temFoco &&
					pageshowMeioPassagemDetalhe.opacidadeOk &&
					bfNotUsed.length === 0,
			);
			await ctxPs.close();
		}

		resultados.cancelamentosEBordas = {
			ok:
				cancelDuploOk &&
				cancelMeioOk &&
				avancarOk &&
				duasVoltasOk &&
				escOk &&
				hashOk &&
				reloadObraOk &&
				novaAbaOk &&
				semMainOk &&
				erroRedeOk &&
				reduzidoOk &&
				voltaQuartoParadoOk &&
				voltaVazioOk &&
				abortarDuranteAwaitOk &&
				pageshowMeioPassagemOk,
			cancelDuploOk,
			cancelMeioOk,
			avancarOk,
			duasVoltasOk,
			escOk,
			hashOk,
			reloadObraOk,
			novaAbaOk,
			semMainOk,
			erroRedeOk,
			reduzidoOk,
			durRedMs,
			voltaQuartoParadoOk,
			voltaQuartoParadoDetalhe,
			voltaVazioOk,
			abortarDuranteAwaitOk,
			abortarDuranteAwaitDetalhe,
			pageshowMeioPassagemOk,
			pageshowMeioPassagemDetalhe,
		};
		console.log(
			`  cancelamentos/bordas: ${resultados.cancelamentosEBordas.ok ? 'PASS' : 'FAIL'} (duplo=${cancelDuploOk}, meio=${cancelMeioOk}, avancar=${avancarOk}, 2xBack=${duasVoltasOk}, esc=${escOk}, hash=${hashOk}, reload=${reloadObraOk}, aba=${novaAbaOk}, semMain=${semMainOk}, rede=${erroRedeOk}, red=${durRedMs}ms, parado=${voltaQuartoParadoOk}, vazio=${voltaVazioOk}, abortAwait=${abortarDuranteAwaitOk}, pageshowMid=${pageshowMeioPassagemOk})`,
		);
		await ctx.close();
	}

	// =========================================================================
	// 4. SPLASH: HOME, VOLTA, LINK DIRETO, RELOAD, BFCACHE — COM E SEM NAVIGATION API
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 4/10 Splash com e sem Navigation API...`);
	{
		// 4a. Com Navigation API
		const ctxCom = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageCom = await ctxCom.newPage();
		anexarConsole(pageCom, 'splash-com-api');
		await pageCom.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(pageCom);
		const sHome = await pageCom.evaluate(() => window.__wrRotas.obterTelemetria().splash);

		await pageCom.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		await aguardarNavegacaoFim(pageCom, '/obras/tracefarm/');
		await pageCom.goBack();
		await aguardarNavegacaoFim(pageCom, '/');
		const sVolta = await pageCom.evaluate(() => window.__wrRotas.obterTelemetria().splash);

		// bfcache REAL (navega cross-origin para http://localhost:${PORTA}/bf-outro/ e volta com waitUntil:'commit')
		const cdpBf = await ctxCom.newCDPSession(pageCom);
		await cdpBf.send('Page.enable');
		const bfNotUsed = [];
		cdpBf.on('Page.backForwardCacheNotUsed', (ev) => bfNotUsed.push(ev));
		await pageCom.evaluate((porta) => {
			window.__wrBfToken = 'bf-real-home';
			window.__wrBfPersisted = false;
			window.addEventListener('pageshow', (e) => {
				if (e.persisted) window.__wrBfPersisted = true;
			});
			window.location.href = `http://localhost:${porta}/bf-outro/`;
		}, PORTA);
		await pageCom.waitForURL(`http://localhost:${PORTA}/bf-outro/`, { timeout: 8000 });
		await pageCom.waitForTimeout(150);
		await pageCom.goBack({ waitUntil: 'commit' });
		await pageCom.waitForTimeout(250);
		const sBf = await pageCom.evaluate(() => ({
			...window.__wrRotas.obterTelemetria().splash,
			mesmoDocumento: window.__wrBfToken === 'bf-real-home',
			persistedReal: window.__wrBfPersisted === true,
		}));
		const bfcacheRealOk = sBf.mesmoDocumento && sBf.persistedReal && bfNotUsed.length === 0;

		// Reload na home deve tocar splash novamente (+1 na sessão)
		await pageCom.reload({ waitUntil: 'load' });
		await aguardarQuartoPronto(pageCom);
		const sReload = await pageCom.evaluate(() => window.__wrRotas.obterTelemetria().splash);

		// Link direto para Obra: 0 splash, só barra direta
		const pageDir = await ctxCom.newPage();
		await pageDir.goto(`${URL_BASE}/obras/pde/`, { waitUntil: 'load' });
		const sDireto = await pageDir.evaluate(() => window.__wrRotas.obterTelemetria().splash);
		await pageDir.close();
		await ctxCom.close();

		// 4b. Sem Navigation API (apaga window.navigation antes do carregamento)
		const ctxSem = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await ctxSem.addInitScript(() => {
			try {
				Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
			} catch {
				// fallback
			}
		});
		const pageSem = await ctxSem.newPage();
		anexarConsole(pageSem, 'splash-sem-api');

		await pageSem.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(pageSem);
		const semHome = await pageSem.evaluate(() => ({
			modo: window.__wrRotas.obterTelemetria().modoAtivo,
			splash: window.__wrRotas.obterTelemetria().splash,
		}));

		// Vai para Obra via link (carga normal)
		await Promise.all([
			pageSem.waitForEvent('load'),
			pageSem.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm')),
		]);
		const semObra = await pageSem.evaluate(() => ({
			path: window.location.pathname,
			splash: window.__wrRotas.obterTelemetria().splash,
		}));

		// Volta para / via botão "Voltar ao Quarto" -> NÃO repete splash!
		await Promise.all([
			pageSem.waitForEvent('load'),
			pageSem.click('a[data-voltar-quarto]'),
		]);
		await aguardarQuartoPronto(pageSem);
		const semVoltaLink = await pageSem.evaluate(() => window.__wrRotas.obterTelemetria().splash);

		// Vai de novo para Obra e volta pelo botão Voltar do navegador (bfcache real ou pagehide+sessionStorage)
		await Promise.all([
			pageSem.waitForEvent('load'),
			pageSem.evaluate(() => window.__wrRotas.entrarNaObra('pde')),
		]);
		await pageSem.goBack({ waitUntil: 'commit' });
		await pageSem.waitForTimeout(250);
		await aguardarQuartoPronto(pageSem);
		const semVoltaBack = await pageSem.evaluate(() => window.__wrRotas.obterTelemetria().splash);

		// Reload na home sem API toca splash novamente
		await pageSem.reload({ waitUntil: 'load' });
		await aguardarQuartoPronto(pageSem);
		const semReload = await pageSem.evaluate(() => window.__wrRotas.obterTelemetria().splash);

		await ctxSem.close();

		const comApiOk =
			sHome.execucoesNaPagina === 1 &&
			sVolta.execucoesNaPagina === 1 &&
			sVolta.execucoesNaSessao === 1 &&
			bfcacheRealOk &&
			sBf.puladaPorBfcache === true &&
			sBf.execucoesNaPagina === 1 &&
			sReload.execucoesNaPagina === 1 &&
			sReload.execucoesNaSessao === 2 &&
			sDireto.execucoesNaPagina === 0 &&
			sDireto.barraDiretaExibida === true;

		const semApiOk =
			semHome.modo === 'carga' &&
			semHome.splash.execucoesNaPagina === 1 &&
			semObra.path === '/obras/tracefarm/' &&
			semObra.splash.execucoesNaPagina === 0 &&
			semVoltaLink.execucoesNaPagina === 0 &&
			semVoltaLink.puladaPorVolta === true &&
			semVoltaBack.execucoesNaPagina === 0 &&
			(semVoltaBack.puladaPorVolta === true || semVoltaBack.puladaPorBfcache === true) &&
			semReload.execucoesNaPagina === 1;

		resultados.splashEModoSemApi = {
			ok: comApiOk && semApiOk,
			comApiOk,
			semApiOk,
			comApi: { sHome, sVolta, sBf, sReload, sDireto },
			semApi: { semHome, semObra, semVoltaLink, semVoltaBack, semReload },
		};
		console.log(`  splash com/sem API: ${resultados.splashEModoSemApi.ok ? 'PASS' : 'FAIL'} (com=${comApiOk}, sem=${semApiOk})`);
	}

	// =========================================================================
	// 5. LINK DIRETO COM 3G LENTO: h1 ANTES DE QUALQUER BYTE DO THREE + VOLTA <= 50 ms (CPU 1x)
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 5/10 Link direto 3G lento e volta ao Quarto sem engasgo...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'direto-3g');
		const cdp = await ctx.newCDPSession(page);
		await cdp.send('Network.emulateNetworkConditions', {
			offline: false,
			downloadThroughput: (500 * 1024) / 8,
			uploadThroughput: (250 * 1024) / 8,
			latency: 400,
		});

		const tInicio = Date.now();
		let primeiroByteThreeMs = null;
		page.on('response', (res) => {
			const url = res.url();
			if (
				primeiroByteThreeMs === null &&
				(url.includes('/pecas.') || url.includes('/modo-quarto.') || url.includes('/vitrines.'))
			) {
				primeiroByteThreeMs = Date.now() - tInicio;
			}
		});

		const navPromise = page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load', timeout: 30000 });
		await page.waitForSelector('h1', { state: 'visible', timeout: 15000 });
		const h1VisivelMs = Date.now() - tInicio;
		const threeJaBaixouNoH1 = primeiroByteThreeMs !== null;
		await navPromise;

		// Aguarda carregamento ocioso do Quarto concluir (pode levar alguns segundos em 3G lento)
		await cdp.send('Network.emulateNetworkConditions', {
			offline: false,
			downloadThroughput: -1,
			uploadThroughput: -1,
			latency: 0,
		});
		await page.waitForFunction(
			() => window.__wrRotas?.obterTelemetria().quartoPrecarregadoOcioso === true,
			undefined,
			{ timeout: 15000 },
		);

		// Mede quadros na volta ao Quarto (CPU 1x, meta <= 50 ms)
		await page.evaluate(() => {
			window.__wrPiorVoltaMs = 0;
			window.__wrMedirVolta = true;
			let ult = performance.now();
			const tick = (agora) => {
				if (!window.__wrMedirVolta) return;
				const dt = agora - ult;
				ult = agora;
				if (dt > window.__wrPiorVoltaMs && dt < 2000) window.__wrPiorVoltaMs = dt;
				requestAnimationFrame(tick);
			};
			requestAnimationFrame(tick);
		});

		await page.click('a[data-voltar-quarto]');
		await aguardarNavegacaoFim(page, '/');
		const voltaInfo = await page.evaluate(() => {
			window.__wrMedirVolta = false;
			return {
				piorQuadroMs: Number(window.__wrPiorVoltaMs.toFixed(1)),
				splash: window.__wrRotas.obterTelemetria().splash,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				canvasVisivel: getComputedStyle(document.querySelector('[data-palco]')).visibility === 'visible',
			};
		});

		const h1AntesDoThree = !threeJaBaixouNoH1 && (primeiroByteThreeMs === null || h1VisivelMs < primeiroByteThreeMs);
		resultados.linkDireto3GLento = {
			ok:
				h1AntesDoThree &&
				voltaInfo.splash.execucoesNaPagina === 0 &&
				voltaInfo.quartoAtivo &&
				voltaInfo.canvasVisivel &&
				voltaInfo.piorQuadroMs <= LIMITE_VOLTA_DIRETA_1X_MS,
			h1VisivelMs,
			primeiroByteThreeMs,
			h1AntesDoThree,
			piorQuadroVolta1xMs: voltaInfo.piorQuadroMs,
			splashExecucoes: voltaInfo.splash.execucoesNaPagina,
		};
		console.log(
			`  link direto 3G: ${resultados.linkDireto3GLento.ok ? 'PASS' : 'FAIL'} · h1=${h1VisivelMs}ms vs three=${primeiroByteThreeMs}ms · volta1x=${voltaInfo.piorQuadroMs}ms`,
		);
		await ctx.close();
	}

	// =========================================================================
	// 6. CANVAS DEPOIS DA VOLTA: 0,0% DIFF (NORMAL, ABA OCULTA, ROTAÇÃO, CONTEXTO PERDIDO)
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 6/10 Canvas depois da volta (normal, aba oculta, rotação, contexto perdido)...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'canvas-volta');
		await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await aguardarQuartoPronto(page);
		// Aguarda o descarte tardio dos recursos da splash (2 s após ativação do Quarto) assentar antes da bateria 20x 4x
		await page.waitForTimeout(1800);

		const capturarCanvas = async () => page.locator('[data-palco]').screenshot();
		const capturarRefComFoco = async (slug) => {
			await page.evaluate((id) => {
				const link = document.querySelector(`[data-quarto-obras] a[data-obra-link="${id}"]`);
				if (link instanceof HTMLElement) link.focus({ preventScroll: true });
			}, slug);
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			return capturarCanvas();
		};
		const focoNaObra = async (slug) =>
			page.evaluate(
				(id) => document.activeElement instanceof HTMLElement && document.activeElement.dataset.obraLink === id,
				slug,
			);

		// Captura referência nativa em 900×600 com foco em setac2 (para validar rotação mantida na volta) e depois 1440×900 por Obra (foco igual dos dois lados, sem máscara)
		await page.setViewportSize({ width: 900, height: 600 });
		await page.waitForTimeout(250);
		const refRotacionado = await capturarRefComFoco('setac2');
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.waitForTimeout(250);
		const refTracefarm = await capturarRefComFoco('tracefarm');
		const refPde = await capturarRefComFoco('pde');
		const refClipes = await capturarRefComFoco('clipes');

		// 6a. Volta normal
		await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		await aguardarNavegacaoFim(page, '/obras/tracefarm/');
		await page.goBack();
		await aguardarNavegacaoFim(page, '/');
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		const focoNormalOk = await focoNaObra('tracefarm');
		const diffNormal = compararPngBuffers(refTracefarm, await capturarCanvas());

		// 6b. Aba oculta real (tentativa via 2ª aba + CDP Browser.setWindowBounds minimized + CDP Page.setWebLifecycleState frozen→active; nunca redefine document.hidden)
		await page.evaluate(() => window.__wrRotas.entrarNaObra('pde'));
		await aguardarNavegacaoFim(page, '/obras/pde/');
		await page.evaluate(() => {
			window.__wrVisReal = [];
			document.addEventListener('visibilitychange', () => {
				window.__wrVisReal.push(document.visibilityState);
			});
		});
		const cdpVis = await ctx.newCDPSession(page);
		const abaAux = await ctx.newPage();
		await abaAux.goto(`${URL_BASE}/bf-outro/`, { waitUntil: 'load' });
		await abaAux.bringToFront();
		await page.waitForTimeout(100);
		try {
			const { windowId } = await cdpVis.send('Browser.getWindowForTarget');
			await cdpVis.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
			await page.waitForTimeout(120);
			await cdpVis.send('Page.setWebLifecycleState', { state: 'frozen' });
			await page.waitForTimeout(120);
			await cdpVis.send('Page.setWebLifecycleState', { state: 'active' });
			await cdpVis.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
		} catch {
			// ignora comando CDP indisponível e reporta abaixo
		}
		await page.bringToFront();
		await abaAux.close();
		await page.waitForTimeout(120);
		const visRealInfo = await page.evaluate(() => ({
			eventos: window.__wrVisReal.slice(),
			transitouHidden: window.__wrVisReal.includes('hidden'),
		}));
		const abaOcultaRealProvada = visRealInfo.transitouHidden;
		const abaOcultaSemProva = abaOcultaRealProvada
			? null
			: 'Chromium headless não emite visibilitychange real para hidden (nem 2ª aba, nem Browser.setWindowBounds minimized, nem Page.setWebLifecycleState); ciclo CDP frozen→active + 0,0% diff validado, mas visibilitychange real ficou sem prova em headless';
		await page.goBack();
		await aguardarNavegacaoFim(page, '/');
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		const focoAbaOcultaOk = await focoNaObra('pde');
		const diffAbaOculta = compararPngBuffers(refPde, await capturarCanvas());

		// 6c. Rotação mantida na volta (redimensiona para 900×600 enquanto pausado na Exposição e VOLTA mantendo 900×600)
		await page.evaluate(() => window.__wrRotas.entrarNaObra('setac2'));
		await aguardarNavegacaoFim(page, '/obras/setac2/');
		await page.setViewportSize({ width: 900, height: 600 });
		await page.waitForTimeout(150);
		await page.goBack();
		await aguardarNavegacaoFim(page, '/');
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		const dimsRotacao = await page.evaluate(() => {
			const c = document.querySelector('[data-palco]');
			return c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null;
		});
		const focoRotacaoOk = await focoNaObra('setac2');
		const diffRotacao = compararPngBuffers(refRotacionado, await capturarCanvas());
		const rotacaoMantidaOk = Boolean(
			focoRotacaoOk && diffRotacao.ok && dimsRotacao && dimsRotacao.w === 900 && dimsRotacao.h === 600,
		);
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.waitForTimeout(200);

		// 6d. Perda de contexto WebGL forçada enquanto na Exposição + restauração
		await page.evaluate(() => window.__wrRotas.entrarNaObra('clipes'));
		await aguardarNavegacaoFim(page, '/obras/clipes/');
		const perdaSimulada = await page.evaluate(async () => {
			const canvas = document.querySelector('[data-palco]');
			const gl = canvas?.getContext('webgl2');
			const ext = gl?.getExtension('WEBGL_lose_context');
			if (!ext) return false;
			ext.loseContext();
			await new Promise((r) => setTimeout(r, 120));
			ext.restoreContext();
			await new Promise((r) => setTimeout(r, 200));
			return true;
		});
		await page.goBack();
		await aguardarNavegacaoFim(page, '/');
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		const focoPerdaOk = await focoNaObra('clipes');
		const diffContextoPerdido = compararPngBuffers(refClipes, await capturarCanvas());

		resultados.canvasDepoisDaVolta = {
			ok:
				focoNormalOk &&
				diffNormal.ok &&
				focoAbaOcultaOk &&
				diffAbaOculta.ok &&
				rotacaoMantidaOk &&
				perdaSimulada &&
				focoPerdaOk &&
				diffContextoPerdido.ok,
			diffNormalPct: diffNormal.pct,
			diffAbaOcultaPct: diffAbaOculta.pct,
			abaOcultaRealProvada,
			abaOcultaSemProva,
			diffRotacaoPct: diffRotacao.pct,
			rotacaoMantidaOk,
			dimsRotacao,
			diffContextoPerdidoPct: diffContextoPerdido.pct,
			perdaSimulada,
		};
		console.log(
			`  canvas volta: ${resultados.canvasDepoisDaVolta.ok ? 'PASS' : 'FAIL'} · normal=${diffNormal.pct}% · aba=${diffAbaOculta.pct}% (visReal=${abaOcultaRealProvada}) · rot900x600=${diffRotacao.pct}% · ctxPerdido=${diffContextoPerdido.pct}%`,
		);
		await ctx.close();
	}

	// =========================================================================
	// 7. 404 SEGURO (SEM INJEÇÃO XSS) + CAPTURA
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 7/10 404 seguro contra injeção XSS...`);
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'seguranca-404', true);
		await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });

		const caminhoXss = '/<img src=x onerror=window.__xss404=1>/';
		await page.evaluate((p) => window.__wrRotas.navegarPara(p), caminhoXss);
		await page.waitForFunction(
			() => document.querySelector('main')?.dataset.wrPagina === '404',
			undefined,
			{ timeout: 6000 },
		);
		await page.waitForTimeout(450);

		await page.screenshot({ path: path.join(outDir, 'pagina-404.png') });

		const checkSpa404 = await page.evaluate(() => ({
			xssExecutou: Boolean(window.__xss404),
			imgsNoMain: document.querySelectorAll('main img').length,
			textoCode: document.querySelector('[data-wr-caminho-404]')?.textContent ?? '',
			h1: document.querySelector('main h1')?.textContent?.trim() ?? '',
		}));

		// Também em carga direta
		await page.goto(`${URL_BASE}/${encodeURIComponent('<img src=x onerror=window.__xss404=1>')}/`, {
			waitUntil: 'load',
		});
		const checkDir404 = await page.evaluate(() => ({
			xssExecutou: Boolean(window.__xss404),
			imgsNoMain: document.querySelectorAll('main img').length,
			textoCode: document.querySelector('[data-wr-caminho-404]')?.textContent ?? '',
		}));

		resultados.seguranca404 = {
			ok:
				!checkSpa404.xssExecutou &&
				checkSpa404.imgsNoMain === 0 &&
				checkSpa404.textoCode.includes('img') &&
				!checkDir404.xssExecutou &&
				checkDir404.imgsNoMain === 0,
			spa: checkSpa404,
			direto: checkDir404,
		};
		console.log(`  404 seguro: ${resultados.seguranca404.ok ? 'PASS' : 'FAIL'}`);
		await ctx.close();
	}

	// =========================================================================
	// 8. SEM JS E SEM WEBGL + METADADOS (RODA DEPOIS DOS 20x PARA NÃO AQUECER O 1º CHROME FRIO)
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 8/10 Sem JS e sem WebGL...`);
	{
		// 8a. Sem JS
		const ctxNoJs = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			javaScriptEnabled: false,
		});
		const pageNoJs = await ctxNoJs.newPage();
		const paginasNoJs = [];
		const urls = ['/', ...OBRAS_SLUGS.map((s) => `/obras/${s}/`), '/nao-existe-404/'];
		const titulos = new Set();
		const descricoes = new Set();
		for (const u of urls) {
			await pageNoJs.goto(`${URL_BASE}${u}`, { waitUntil: 'load' });
			const info = await pageNoJs.evaluate(() => {
				const h1 = document.querySelector('main h1');
				const rect = h1?.getBoundingClientRect();
				const links = document.querySelectorAll('main a[href]').length;
				return {
					title: document.title.trim(),
					desc: document.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? '',
					lang: document.documentElement.lang,
					h1Visivel: Boolean(rect && rect.width > 10 && rect.height > 10),
					links,
				};
			});
			titulos.add(info.title);
			descricoes.add(info.desc);
			paginasNoJs.push({ url: u, ...info });
		}
		// Testa navegação real por clique sem JS: / -> TraceFarm -> Próxima -> Voltar
		await pageNoJs.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await pageNoJs.click('[data-quarto-obras] a[data-obra-link="tracefarm"]');
		const foiTf = new URL(pageNoJs.url()).pathname === '/obras/tracefarm/';
		await pageNoJs.click('a[data-proxima-obra]');
		const foiProxima = new URL(pageNoJs.url()).pathname === '/obras/clipes/';
		await pageNoJs.click('a[data-voltar-quarto]');
		const voltouHomeNoJs = new URL(pageNoJs.url()).pathname === '/';
		await ctxNoJs.close();

		const semJsOk =
			paginasNoJs.every((p) => p.h1Visivel && p.links > 0 && p.lang === 'pt-BR' && p.title.length > 0 && p.desc.length > 0) &&
			titulos.size === urls.length &&
			descricoes.size === urls.length &&
			foiTf &&
			foiProxima &&
			voltouHomeNoJs;

		// 8b. Sem WebGL
		const ctxNoGl = await browser.newContext({ viewport: { width: 1440, height: 900 } });
		await ctxNoGl.addInitScript(() => {
			const orig = HTMLCanvasElement.prototype.getContext;
			HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
				if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
				return orig.call(this, type, ...rest);
			};
		});
		const pageNoGl = await ctxNoGl.newPage();
		await pageNoGl.goto(`${URL_BASE}/`, { waitUntil: 'load' });
		await pageNoGl.waitForFunction(
			() => !document.querySelector('[data-splash-overlay]') && !document.documentElement.classList.contains('quarto-ativo'),
			undefined,
			{ timeout: 10000 },
		);
		await pageNoGl.click('[data-quarto-obras] a[data-obra-link="tracefarm"]');
		await aguardarNavegacaoFim(pageNoGl, '/obras/tracefarm/');
		await pageNoGl.click('a[data-voltar-quarto]');
		await aguardarNavegacaoFim(pageNoGl, '/');
		const semWebglOk = await pageNoGl.evaluate(() => {
			const h1 = document.querySelector('main h1');
			const rect = h1?.getBoundingClientRect();
			return (
				window.location.pathname === '/' &&
				!document.documentElement.classList.contains('quarto-ativo') &&
				Boolean(rect && rect.width > 10 && rect.height > 10)
			);
		});
		await ctxNoGl.close();

		resultados.semJsESemWebGL = {
			ok: semJsOk && semWebglOk,
			semJsOk,
			semWebglOk,
			titulosUnicos: titulos.size,
			descricoesUnicas: descricoes.size,
		};
		console.log(`  sem JS / sem WebGL: ${resultados.semJsESemWebGL.ok ? 'PASS' : 'FAIL'} (noJS=${semJsOk}, noGL=${semWebglOk})`);
	}

	// =========================================================================
	// 8b. HEADER NA PASSAGEM: SALTO 0 PX COM OPACITY > 0,02 EM 1440×900 E 844×390 + PROVA NEGATIVA
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 8b/10 Header na Passagem (salto 0 px com opacity > 0,02 em 1440×900 e 844×390)...`);
	{
		const iniciarGravacaoHeader = async (page) => {
			await page.evaluate(() => {
				window.__wrQHeader = [];
				window.__wrGravHeader = true;
				const coletar = () => {
					const root = document.documentElement;
					const h = document.querySelector('header');
					const logo = document.querySelector('header > div > a [data-splash-alvo]') ?? document.querySelector('[data-splash-alvo]');
					const nav = document.querySelector('header > div > nav');
					const menuAberto = Boolean(document.querySelector('[data-menu-obras][open]'));
					const main = document.querySelector('main');
					if (!h || !logo) return;
					const cs = getComputedStyle(h);
					const r = logo.getBoundingClientRect();
					window.__wrQHeader.push({
						quartoAtivo: root.classList.contains('quarto-ativo'),
						bg: cs.backgroundColor,
						border: cs.borderBottomColor,
						hOpacity: Number(parseFloat(cs.opacity).toFixed(4)),
						hVis: cs.visibility,
						hDisp: cs.display,
						hAriaHidden: h.getAttribute('aria-hidden'),
						hStyle: h.getAttribute('style'),
						logoLeft: Number(r.left.toFixed(2)),
						logoTop: Number(r.top.toFixed(2)),
						temNav: Boolean(nav),
						menuAberto,
						mainPagina: main?.dataset.wrPagina ?? null,
					});
				};
				const obs = new MutationObserver(() => {
					if (window.__wrGravHeader) coletar();
				});
				obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
				window.__wrPararGravHeader = () => {
					coletar();
					window.__wrGravHeader = false;
					obs.disconnect();
					return window.__wrQHeader;
				};
				const tick = () => {
					if (!window.__wrGravHeader) return;
					coletar();
					requestAnimationFrame(tick);
				};
				coletar();
				requestAnimationFrame(tick);
			});
		};

		const analisarQuadrosHeader = (quadros, esperaQuartoNoFim) => {
			let maxSaltoPx = 0;
			let trocaComOpacidadeAlta = false;
			let minOp = 1;
			let a11yOk = true;
			let prev = null;
			for (const q of quadros) {
				if (q.hOpacity < minOp) minOp = q.hOpacity;
				if (q.hVis !== 'visible' || q.hDisp === 'none' || q.hAriaHidden !== null) a11yOk = false;
				if (prev) {
					const mudouEstado = q.quartoAtivo !== prev.quartoAtivo;
					const dx = Math.abs(q.logoLeft - prev.logoLeft);
					const dy = Math.abs(q.logoTop - prev.logoTop);
					if (mudouEstado || dx > 0.01 || dy > 0.01) {
						if (q.hOpacity > 0.02 || prev.hOpacity > 0.02) {
							trocaComOpacidadeAlta = true;
							maxSaltoPx = Math.max(maxSaltoPx, dx, dy);
						}
					}
				}
				prev = q;
			}
			const visiveisFim = quadros.filter(
				(q) => q.hOpacity > 0.02 && (esperaQuartoNoFim ? q.mainPagina === 'quarto' : q.mainPagina !== 'quarto'),
			);
			const faixaNaVolta = esperaQuartoNoFim
				? visiveisFim.some((q) => q.bg !== 'rgba(0, 0, 0, 0)' || q.border !== 'rgba(0, 0, 0, 0)')
				: false;
			const ultimo = quadros[quadros.length - 1];
			const repousoLimpo = Boolean(ultimo && ultimo.hOpacity === 1 && ultimo.hStyle === null);
			maxSaltoPx = Number(maxSaltoPx.toFixed(2));
			return {
				ok: a11yOk && maxSaltoPx === 0 && !trocaComOpacidadeAlta && minOp <= 0.02 && !faixaNaVolta && repousoLimpo,
				maxSaltoPx,
				trocaComOpacidadeAlta,
				minOp,
				faixaNaVolta,
				repousoLimpo,
				a11yOk,
			};
		};

		const rodarCenarioHeader = async (vp, sabotarAntes = false) => {
			let mutou = false;
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			if (!sabotarAntes) anexarConsole(page, `header-passagem-${vp.id}`);
			if (sabotarAntes) {
				await page.route('**/_astro/rotas*.js', async (route) => {
					const res = await route.fetch();
					let body = await res.text();
					const reHdr = /document\.querySelector\(["'`]header["'`]\):null/;
					if (reHdr.test(body)) {
						mutou = true;
						body = body.replace(reHdr, 'null:null');
					}
					await route.fulfill({ response: res, body });
				});
			}
			await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await aguardarQuartoPronto(page);

			// Ida Quarto -> Exposição (casca Clipes com header WhiteRoom visível)
			await iniciarGravacaoHeader(page);
			await page.evaluate(() => window.__wrRotas.entrarNaObra('clipes'));
			await aguardarNavegacaoFim(page, '/obras/clipes/');
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			const qIda = await page.evaluate(() => window.__wrPararGravHeader());
			const ida = analisarQuadrosHeader(qIda, false);

			// Entre obras de casca (Clipes -> PDE, não cruza Quarto): header 0% intocado
			let entreObrasIntocado = true;
			if (!sabotarAntes) {
				await iniciarGravacaoHeader(page);
				await page.click('a[data-proxima-obra]');
				await aguardarNavegacaoFim(page, '/obras/pde/');
				const qEntre = await page.evaluate(() => window.__wrPararGravHeader());
				entreObrasIntocado = qEntre.every(
					(q) => q.hOpacity === 1 && q.hStyle === null && q.bg === 'rgb(250, 250, 248)' && q.border === 'rgb(235, 234, 230)',
				);
			}

			// Volta Exposição -> Quarto (com botão já enquadrado antes de iniciar gravação)
			await page.locator('a[data-voltar-quarto]').scrollIntoViewIfNeeded();
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			await iniciarGravacaoHeader(page);
			await page.click('a[data-voltar-quarto]');
			await aguardarNavegacaoFim(page, '/');
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			const qVolta = await page.evaluate(() => window.__wrPararGravHeader());
			const volta = analisarQuadrosHeader(qVolta, true);

			// TraceFarm (produto): header da WhiteRoom oculto de propósito + caminho de volta visível e funcional + volta ao Quarto limpa
			let tracefarmOk = true;
			let tracefarmDet = null;
			if (!sabotarAntes) {
				await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
				await aguardarNavegacaoFim(page, '/obras/tracefarm/');
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
				const stTf = await page.evaluate(() => {
					const hdr = document.querySelector('body > header');
					const voltar = document.querySelector('main a[data-voltar-quarto="1"]');
					const vr = voltar?.getBoundingClientRect();
					return {
						headerOculto: Boolean(hdr && getComputedStyle(hdr).display === 'none'),
						voltarVisivel: Boolean(vr && vr.width > 20 && vr.height > 20 && getComputedStyle(voltar).pointerEvents !== 'none'),
						voltarUnico: document.querySelectorAll('a[data-voltar-quarto="1"]').length === 1,
					};
				});
				await page.locator('main a[data-voltar-quarto="1"]').click();
				await aguardarNavegacaoFim(page, '/');
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
				const stVoltaTf = await page.evaluate(() => {
					const hdr = document.querySelector('body > header');
					const cs = hdr ? getComputedStyle(hdr) : null;
					return {
						path: location.pathname,
						headerVisivel: Boolean(cs && cs.display !== 'none' && Number(cs.opacity) >= 0.99),
						headerStyleLimpo: hdr?.getAttribute('style') === null,
					};
				});
				tracefarmDet = { stTf, stVoltaTf };
				tracefarmOk =
					stTf.headerOculto &&
					stTf.voltarVisivel &&
					stTf.voltarUnico &&
					stVoltaTf.path === '/' &&
					stVoltaTf.headerVisivel &&
					stVoltaTf.headerStyleLimpo;
			}

			await ctx.close();
			return { ok: ida.ok && volta.ok && entreObrasIntocado && tracefarmOk, ida, volta, entreObrasIntocado, tracefarmOk, tracefarmDet, mutou };
		};

		const vpsHeader = [
			{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
			{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
		];
		const atual = {};
		const antesReprovou = {};
		for (const vp of vpsHeader) {
			atual[vp.id] = await rodarCenarioHeader(vp, false);
			const neg = await rodarCenarioHeader(vp, true);
			antesReprovou[vp.id] = {
				ok: neg.mutou && !neg.ok && neg.ida.maxSaltoPx > 0 && neg.volta.maxSaltoPx > 0,
				mutou: neg.mutou,
				saltoIdaAntesPx: neg.ida.maxSaltoPx,
				saltoVoltaAntesPx: neg.volta.maxSaltoPx,
			};
		}

		// Prova por sabotagem das asserções novas da TraceFarm (identidade + header oculto + caminho de volta visível)
		let sabotagemTfOk = false;
		{
			const ctxSab = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pSab = await ctxSab.newPage();
			let mutouHtml = false;
			await pSab.route('**/obras/tracefarm/', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				if (body.includes('data-tf-produto="1"')) {
					mutouHtml = true;
					body = body
						.replace('data-tf-produto="1"', '')
						.replace('class="tf-back-pill"', 'class="tf-back-pill" style="display:none"');
				}
				await route.fulfill({ response: res, body });
			});
			await pSab.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
			const checkSab = await pSab.evaluate(() => {
				const main = document.querySelector('main');
				const hdr = document.querySelector('body > header');
				const voltar = document.querySelector('main a[data-voltar-quarto="1"]');
				const vr = voltar?.getBoundingClientRect();
				return {
					idOk: main?.dataset.obraId === 'tracefarm' && main?.dataset.tfProduto === '1',
					headerOculto: Boolean(hdr && getComputedStyle(hdr).display === 'none'),
					voltarVisivel: Boolean(vr && vr.width > 20 && vr.height > 20),
				};
			});
			sabotagemTfOk = mutouHtml && !checkSab.idOk && !checkSab.voltarVisivel;
			await ctxSab.close();
		}

		resultados.headerPassagemSemSalto = {
			ok:
				Object.values(atual).every((r) => r.ok) &&
				Object.values(antesReprovou).every((r) => r.ok) &&
				sabotagemTfOk,
			atual,
			antesReprovou,
			sabotagemTfOk,
		};
		console.log(
			`  header passagem sem salto: ${resultados.headerPassagemSemSalto.ok ? 'PASS' : 'FAIL'} · 1440x900=${atual['1440x900'].volta.maxSaltoPx}px (antes=${antesReprovou['1440x900'].saltoVoltaAntesPx}px) · 844x390=${atual['844x390'].volta.maxSaltoPx}px (antes=${antesReprovou['844x390'].saltoVoltaAntesPx}px)`,
		);
	}

	// =========================================================================
	// 9. SABOTAGENS REAIS NO PRODUTO (ROTA INTERCEPTADA, NUNCA LITERAL — 4/4 REPROVAM)
	// =========================================================================
	console.log(`[Q5 rodada ${rodada}] 9/10 Verificando 4 sabotagens reais no produto (devem reprovar)...`);
	{
		// Sabotagem 1: recriar o <canvas> na troca do roteador real (mutando o bundle JS servido)
		let sab1Mutou = false;
		let sab1Detectada = false;
		{
			const ctxS1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
			const pS1 = await ctxS1.newPage();
			await pS1.route('**/_astro/rotas*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const reSwap = /([A-Za-z_$][\w$]*)\?\1\.replaceWith\(([A-Za-z_$][\w$]*)\):document\.body\.append\(\2\)/;
				if (reSwap.test(body)) {
					sab1Mutou = true;
					body = body.replace(
						reSwap,
						'(($1?$1.replaceWith($2):document.body.append($2)),(()=>{const __c=document.querySelector("[data-palco]");if(__c){__c.replaceWith(__c.cloneNode(true))}})())',
					);
				}
				await route.fulfill({ response: res, body });
			});
			await pS1.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await aguardarQuartoPronto(pS1);
			await pS1.evaluate(() => {
				window.__sabCanvasAntes = document.querySelector('[data-palco]');
				window.__wrRotas.entrarNaObra('tracefarm');
			});
			await aguardarNavegacaoFim(pS1, '/obras/tracefarm/');
			const mesmoCanvas = await pS1.evaluate(
				() => window.__sabCanvasAntes === document.querySelector('[data-palco]'),
			);
			sab1Detectada = sab1Mutou && mesmoCanvas === false;
			await ctxS1.close();
		}

		// Sabotagem 2: repetir splash na volta (mutando o HTML da home para ignorar wr_voltar_sem_splash)
		let sab2Mutou = false;
		let sab2Detectada = false;
		{
			const ctxS2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
			await ctxS2.addInitScript(() => {
				try {
					Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
				} catch {
					// fallback
				}
			});
			const pS2 = await ctxS2.newPage();
			await pS2.route(`${URL_BASE}/`, async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				if (body.includes('wr_voltar_sem_splash')) {
					sab2Mutou = true;
					body = body.replaceAll('wr_voltar_sem_splash', 'wr_voltar_sabotado');
				}
				await route.fulfill({ response: res, body });
			});
			await pS2.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await aguardarQuartoPronto(pS2);
			await Promise.all([
				pS2.waitForEvent('load'),
				pS2.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm')),
			]);
			await Promise.all([
				pS2.waitForEvent('load'),
				pS2.click('a[data-voltar-quarto]'),
			]);
			await aguardarQuartoPronto(pS2);
			const splashVolta = await pS2.evaluate(() => window.__wrRotas.obterTelemetria().splash);
			const passariaVoltaSemSplash = splashVolta.execucoesNaPagina === 0 && splashVolta.puladaPorVolta === true;
			sab2Detectada = sab2Mutou && passariaVoltaSemSplash === false;
			await ctxS2.close();
		}

		// Sabotagem 3: desmontar página antes da hora (injeta desmontarAtual() ao marcar aria-busy, antes do await)
		let sab3Mutou = false;
		let sab3Detectada = false;
		{
			const ctxS3 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
			const pS3 = await ctxS3.newPage();
			await pS3.route('**/_astro/rotas*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const mCiclo = /([A-Za-z_$][\w$]*)\.desmontarAtual\(\)/.exec(body);
				const reBusy = /setAttribute\(([`'"])aria-busy\1,\1true\1\)/;
				if (mCiclo && reBusy.test(body)) {
					sab3Mutou = true;
					body = body.replace(reBusy, (m) => `${m},${mCiclo[1]}.desmontarAtual()`);
				}
				await route.fulfill({ response: res, body });
			});
			await pS3.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await aguardarQuartoPronto(pS3);
			await pS3.evaluate(() => window.__wrRotas.entrarNaObra('clipes'));
			await pS3.waitForTimeout(120);
			const montadaDurante = await pS3.evaluate(() => window.__wrRotas.obterTelemetria().paginaMontada);
			await pS3.goBack();
			await pS3.waitForTimeout(350);
			const montadaAposCancel = await pS3.evaluate(() => window.__wrRotas.obterTelemetria().paginaMontada);
			sab3Detectada = sab3Mutou && (!montadaDurante || !montadaAposCancel);
			await ctxS3.close();
		}

		// Sabotagem 4: innerHTML no 404 (muta .textContent= do [data-wr-caminho-404] para .innerHTML=decodeURIComponent(...) no bundle servido)
		let sab4Mutou = false;
		let sab4Detectada = false;
		{
			const ctxS4 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
			const pS4 = await ctxS4.newPage();
			await pS4.route('**/_astro/rotas*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				const re404 = /(\[data-wr-caminho-404\][\s\S]{0,160}?)\.textContent=([A-Za-z_$][\w$]*)/;
				if (re404.test(body)) {
					sab4Mutou = true;
					body = body.replace(re404, '$1.innerHTML=decodeURIComponent($2)');
				}
				await route.fulfill({ response: res, body });
			});
			await pS4.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
			await pS4.evaluate(() => window.__wrRotas.navegarPara('/<img src=x onerror=window.__sabXss404=1>/'));
			await pS4.waitForFunction(
				() => document.querySelector('main')?.dataset.wrPagina === '404',
				undefined,
				{ timeout: 6000 },
			);
			await pS4.waitForTimeout(350);
			const checkSab4 = await pS4.evaluate(() => ({
				xssExecutou: Boolean(window.__sabXss404),
				imgsNoMain: document.querySelectorAll('main img').length,
			}));
			const passaria404Seguro = !checkSab4.xssExecutou && checkSab4.imgsNoMain === 0;
			sab4Detectada = sab4Mutou && passaria404Seguro === false;
			await ctxS4.close();
		}

		resultados.sabotagens = {
			ok: sab1Detectada && sab2Detectada && sab3Detectada && sab4Detectada,
			recriarCanvasDetectada: sab1Detectada,
			repetirSplashDetectada: sab2Detectada,
			desmontarAntesDetectada: sab3Detectada,
			innerHtml404Detectada: sab4Detectada,
			mutacoesConfirmadas: { sab1Mutou, sab2Mutou, sab3Mutou, sab4Mutou },
		};
		console.log(
			`  sabotagens reais 4/4 reprovadas: ${resultados.sabotagens.ok ? 'PASS' : 'FAIL'} (canvas=${sab1Detectada}, splash=${sab2Detectada}, desmonte=${sab3Detectada}, xss404=${sab4Detectada})`,
		);
	}
} finally {
	clearTimeout(timerGlobal);
	await encerrarRecursos();
}

// =========================================================================
// 10. CONSOLE LIMPO + LIMITE DE ARTEFATOS (<= 5 MB) + NOTAS.MD
// =========================================================================
resultados.consoleLimpo = {
	ok: errosConsole.length === 0,
	erros: errosConsole,
};

const pior4x = Math.max(
	resultados.vinteIdasEVoltas.desktop.piorQuadro4xMs,
	resultados.vinteIdasEVoltas.mobile.piorQuadro4xMs,
);

const notasLinhas = [
	`# Q5 — Rotas com o 3D vivo (Rodada ${rodada})`,
	'',
	`Porta \`${PORTA}\` · build de produção (\`dist/\`) · desktop \`1440×900 dpr 1\` e mobile \`390×844 dpr 3\`.`,
	'',
	'## Tabela PASS / FAIL',
	'',
	'| Critério | Status | Medida |',
	'|---|---|---|',
	`| 1. 20 idas e voltas (canvas, contexto, 0 compilações, CPU 4x) | **${resultados.vinteIdasEVoltas.ok ? 'PASS' : 'FAIL'}** | desk pior \`${resultados.vinteIdasEVoltas.desktop.piorQuadro4xMs} ms\` (ida-0 \`${resultados.vinteIdasEVoltas.desktop.piorIda0Ms} ms\`, med \`${resultados.vinteIdasEVoltas.desktop.mediana4xMs} ms\`, p95 \`${resultados.vinteIdasEVoltas.desktop.p95_4xMs} ms\`) · mob pior \`${resultados.vinteIdasEVoltas.mobile.piorQuadro4xMs} ms\` (ida-0 \`${resultados.vinteIdasEVoltas.mobile.piorIda0Ms} ms\`, med \`${resultados.vinteIdasEVoltas.mobile.mediana4xMs} ms\`, p95 \`${resultados.vinteIdasEVoltas.mobile.p95_4xMs} ms\`) · compilações+ \`0\` · perdas \`0\` · draws Exposição \`0\` |`,
	`| 2–3. Cancelamentos, corridas, modos especiais, bordas | **${resultados.cancelamentosEBordas.ok ? 'PASS' : 'FAIL'}** | duplo clique, voltar no meio, avançar, 2x voltar, Esc, \`#hash\`, reload, nova aba, sem \`<main>\`, erro rede, reduzido (\`${resultados.cancelamentosEBordas.durRedMs} ms\`), \`/?quarto=parado\`=${resultados.cancelamentosEBordas.voltaQuartoParadoOk}, \`/?vazio\`=${resultados.cancelamentosEBordas.voltaVazioOk}, abort-await=${resultados.cancelamentosEBordas.abortarDuranteAwaitOk}, pageshow-mid=${resultados.cancelamentosEBordas.pageshowMeioPassagemOk} |`,
	`| 4. Splash com e sem Navigation API (bfcache real) | **${resultados.splashEModoSemApi.ok ? 'PASS' : 'FAIL'}** | com API \`${resultados.splashEModoSemApi.comApiOk}\` (bfcache real \`persisted=true\`) · sem API \`${resultados.splashEModoSemApi.semApiOk}\` (0 repetições na volta, reload repete) |`,
	`| 5. Link direto 3G lento + volta <= 50 ms (CPU 1x) | **${resultados.linkDireto3GLento.ok ? 'PASS' : 'FAIL'}** | \`h1\` em \`${resultados.linkDireto3GLento.h1VisivelMs} ms\` antes de Three (\`${resultados.linkDireto3GLento.primeiroByteThreeMs} ms\`) · volta 1x \`${resultados.linkDireto3GLento.piorQuadroVolta1xMs} ms\` |`,
	`| 6. Canvas depois da volta (0,0% diff) | **${resultados.canvasDepoisDaVolta.ok ? 'PASS' : 'FAIL'}** | normal \`${resultados.canvasDepoisDaVolta.diffNormalPct}%\` · aba/CDP \`${resultados.canvasDepoisDaVolta.diffAbaOcultaPct}%\` (visReal=\`${resultados.canvasDepoisDaVolta.abaOcultaRealProvada}\`) · rotação mantida 900×600 \`${resultados.canvasDepoisDaVolta.diffRotacaoPct}%\` · contexto perdido \`${resultados.canvasDepoisDaVolta.diffContextoPerdidoPct}%\` |`,
	`| 7. 404 sem injeção XSS | **${resultados.seguranca404.ok ? 'PASS' : 'FAIL'}** | 0 \`<img>\` injetados, \`textContent\` literal em SPA e carga direta |`,
	`| 8. Sem JS e sem WebGL + metadados | **${resultados.semJsESemWebGL.ok ? 'PASS' : 'FAIL'}** | noJS \`${resultados.semJsESemWebGL.semJsOk}\` · noWebGL \`${resultados.semJsESemWebGL.semWebglOk}\` · ${resultados.semJsESemWebGL.titulosUnicos}/6 títulos e descrições próprios |`,
	`| 8b. Header na Passagem (salto 0 px em opacity > 0,02) | **${resultados.headerPassagemSemSalto.ok ? 'PASS' : 'FAIL'}** | 1440×900 \`${resultados.headerPassagemSemSalto.atual['1440x900'].volta.maxSaltoPx} px\` (antes \`${resultados.headerPassagemSemSalto.antesReprovou['1440x900'].saltoVoltaAntesPx} px\`) · 844×390 \`${resultados.headerPassagemSemSalto.atual['844x390'].volta.maxSaltoPx} px\` (antes \`${resultados.headerPassagemSemSalto.antesReprovou['844x390'].saltoVoltaAntesPx} px\`) |`,
	`| 9. Bytes (home <= +8 KB gz, Obra sem Three) | **${resultados.checkBuildBytes.ok ? 'PASS' : 'FAIL'}** | home crítico \`+${resultados.checkBuildBytes.deltaCriticoGz} B\` · home total 3D \`+${resultados.checkBuildBytes.deltaTotal3dGz} B\` · Obra \`${resultados.checkBuildBytes.obraCriticoGz} B\` (sem Three) |`,
	`| 10. Sabotagens reais 4/4 reprovadas | **${resultados.sabotagens.ok ? 'PASS' : 'FAIL'}** | mutações reais via rota interceptada: canvas, splash, desmonte precoce e \`innerHTML\` no 404 reprovam |`,
	`| Console limpo | **${resultados.consoleLimpo.ok ? 'PASS' : 'FAIL'}** | ${errosConsole.length} erros |`,
	'',
	'## Artefatos visuais',
	'',
	'- `folha-ida.png`: 6 quadros da Passagem neutra (Quarto → TraceFarm)',
	'- `folha-volta.png`: 6 quadros da Passagem neutra (TraceFarm → Quarto)',
	'- `folha-cancelamento.png`: 6 quadros de cancelamento no meio da Passagem',
	'- `exposicao-1440x900.png` e `exposicao-390x844.png`: casca da Exposição nos dois formatos',
	'- `pagina-404.png`: página 404 real com caminho seguro em `textContent`',
	...(resultados.canvasDepoisDaVolta.abaOcultaSemProva
		? ['', '## Limitações de ambiente (sem prova)', '', `- ${resultados.canvasDepoisDaVolta.abaOcultaSemProva}`]
		: []),
	'',
];
fs.writeFileSync(path.join(outDir, 'notas.md'), notasLinhas.join('\n'), 'utf8');

const totalArtefatosBytes = medirTamanhoDir(outDir);
resultados.artefatosAte5Mb = {
	ok: totalArtefatosBytes <= LIMITE_ARTEFATOS_BYTES,
	bytes: totalArtefatosBytes,
	mb: Number((totalArtefatosBytes / (1024 * 1024)).toFixed(2)),
};

fs.writeFileSync(path.join(outDir, 'resumo.json'), JSON.stringify(resultados, null, 2), 'utf8');

const tudoOk = Object.values(resultados).every((r) => r.ok === true);
console.log(`\n[Q5 rodada ${rodada}] RESULTADO FINAL: ${tudoOk ? 'PASS' : 'FAIL'} · pior4x=${pior4x} ms · artefatos=${resultados.artefatosAte5Mb.mb} MB`);
if (!tudoOk) {
	console.error(JSON.stringify(resultados, null, 2));
	process.exit(1);
}
