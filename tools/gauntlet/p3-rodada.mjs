import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const OUT_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'p3', 'rodada-1');

const HOST = '127.0.0.1';
const PORTA = 4410;
const BASE_URL = `http://${HOST}:${PORTA}`;

const MIME_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.ico': 'image/x-icon',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
	'.woff2': 'font/woff2',
};

function rodarNpmRaiz(args) {
	const inicio = Date.now();
	const res = spawnSync(`npm ${args.join(' ')}`, {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 10 * 1024 * 1024,
	});
	return {
		comando: `npm ${args.join(' ')}`,
		ok: res.status === 0,
		exitCode: res.status ?? 1,
		duracaoMs: Date.now() - inicio,
		stdout: (res.stdout ?? '').trim(),
		stderr: (res.stderr ?? '').trim(),
	};
}

function criarServidorEstatico() {
	return new Promise((resolve, reject) => {
		const server = http.createServer((req, res) => {
			try {
				const url = new URL(req.url || '/', BASE_URL);
				let relPath = decodeURIComponent(url.pathname);
				if (relPath.endsWith('/')) {
					relPath += 'index.html';
				}
				let filePath = path.join(DIST_DIR, relPath);
				if (!filePath.startsWith(DIST_DIR)) {
					res.writeHead(403);
					res.end('Proibido');
					return;
				}
				if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
					filePath = path.join(filePath, 'index.html');
				}
				if (!fs.existsSync(filePath)) {
					res.writeHead(404, {
						'Content-Type': 'text/plain; charset=utf-8',
						'Cache-Control': 'public, max-age=0',
					});
					res.end('404 Not Found');
					return;
				}
				const ext = path.extname(filePath).toLowerCase();
				const mime = MIME_TYPES[ext] || 'application/octet-stream';
				const dados = fs.readFileSync(filePath);
				res.writeHead(200, {
					'Content-Type': mime,
					'Cache-Control': 'public, max-age=0',
				});
				res.end(dados);
			} catch (err) {
				res.writeHead(500);
				res.end(String(err));
			}
		});
		server.on('error', reject);
		server.listen(PORTA, HOST, () => resolve(server));
	});
}

function encontrarBinarioLocal(nome, browserType) {
	// Para Chromium, preferir o binário completo (chrome.exe) instalado no cache do Playwright
	// para suportar bfcache real e WebGL com GPU local sem baixar nada.
	const cachePw = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
	if (nome === 'chromium' && fs.existsSync(cachePw)) {
		const dirs = fs
			.readdirSync(cachePw)
			.filter((d) => /^chromium-\d+$/.test(d))
			.sort()
			.reverse();
		for (const d of dirs) {
			const candidato = path.join(cachePw, d, 'chrome-win64', 'chrome.exe');
			if (fs.existsSync(candidato)) {
				return { encontrado: true, executablePath: candidato, origem: `ms-playwright/${d}` };
			}
		}
	}

	try {
		const exe = browserType.executablePath();
		if (exe && fs.existsSync(exe)) {
			return { encontrado: true, executablePath: exe, origem: 'playwright-padrao' };
		}
	} catch {
		// Continua
	}

	if (nome === 'firefox' && fs.existsSync(cachePw)) {
		const dirs = fs.readdirSync(cachePw).filter((d) => /^firefox-\d+$/.test(d)).sort().reverse();
		for (const d of dirs) {
			const candidato = path.join(cachePw, d, 'firefox', 'firefox.exe');
			if (fs.existsSync(candidato)) {
				return { encontrado: true, executablePath: candidato, origem: `ms-playwright/${d}` };
			}
		}
	}

	if (nome === 'webkit' && fs.existsSync(cachePw)) {
		const dirs = fs.readdirSync(cachePw).filter((d) => /^webkit-\d+$/.test(d)).sort().reverse();
		for (const d of dirs) {
			const candidato = path.join(cachePw, d, 'Playwright.exe');
			if (fs.existsSync(candidato)) {
				return { encontrado: true, executablePath: candidato, origem: `ms-playwright/${d}` };
			}
		}
	}

	return { encontrado: false, executablePath: null, origem: null };
}

async function abrirMotor(nome, browserType, infoBin) {
	if (nome === 'chromium') {
		const baseOpts = {
			headless: true,
			executablePath: infoBin?.executablePath || undefined,
			ignoreDefaultArgs: ['--disable-back-forward-cache'],
		};
		const argsGpu = ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=d3d11'];
		const argsSw = [
			'--enable-webgl',
			'--ignore-gpu-blocklist',
			'--use-gl=angle',
			'--use-angle=swiftshader-webgl',
			'--enable-unsafe-swiftshader',
		];
		try {
			return await browserType.launch({ ...baseOpts, args: argsGpu });
		} catch {
			return await browserType.launch({ ...baseOpts, args: argsSw });
		}
	}
	return await browserType.launch({
		headless: true,
		executablePath: infoBin?.executablePath || undefined,
	});
}

async function esperarP3Pronto(page) {
	await page.waitForFunction(() => Boolean(window.__p3), null, { timeout: 15000 });
}

async function esperarSplashTerminar(page) {
	await page.waitForFunction(() => window.__p3 && !window.__p3.splash.obterEstado().visivelAgora, null, {
		timeout: 5000,
	});
}

async function esperarNavegacaoFim(page, destinoEsperado, acao) {
	const espera = page.evaluate((esperado) => {
		return new Promise((resolve) => {
			let done = false;
			const finish = (detalhe) => {
				if (done) return;
				done = true;
				window.removeEventListener('p3:navegacao-fim', handler);
				resolve(detalhe);
			};
			const handler = (ev) => {
				const detail = ev.detail || {};
				const norm = (p) => (p.endsWith('/') ? p : `${p}/`);
				if (!esperado || norm(detail.destino || window.location.pathname) === norm(esperado)) {
					finish(detail);
				}
			};
			window.addEventListener('p3:navegacao-fim', handler);
			setTimeout(() => finish({ timeout: true, destino: window.location.pathname }), 5000);
		});
	}, destinoEsperado);

	await acao();
	const detalhe = await espera;
	await page.waitForTimeout(60);
	return detalhe;
}

// Funções puras de invariante usadas tanto no caminho normal quanto na sabotagem
function verificarIntegridadeCanvas({ mesmoNoDom, mesmoContextoId, perdasContexto, canvasConectado }) {
	const ok = Boolean(mesmoNoDom && mesmoContextoId && perdasContexto === 0 && canvasConectado);
	return {
		ok,
		detalhe: ok
			? 'mesmo <canvas> e mesmo contextoId sem perdas'
			: `FALHA canvas (mesmoNoDom=${mesmoNoDom}, mesmoContextoId=${mesmoContextoId}, perdas=${perdasContexto}, conectado=${canvasConectado})`,
	};
}

function verificarSemRepetirSplash({ execucoesAntes, execucoesDepois }) {
	const ok = execucoesDepois <= execucoesAntes;
	return {
		ok,
		detalhe: ok
			? `splash não repetiu (${execucoesDepois})`
			: `FALHA splash repetiu (${execucoesAntes} -> ${execucoesDepois})`,
	};
}

async function rodarSuiteNoMotor(nomeMotor, browserType) {
	const infoBin = encontrarBinarioLocal(nomeMotor, browserType);
	if (!infoBin.encontrado) {
		return {
			motor: nomeMotor,
			instalado: false,
			motivo: 'Binário do Playwright não instalado neste ambiente (não baixado conforme regra).',
			testes: {},
		};
	}

	const browser = await abrirMotor(nomeMotor, browserType, infoBin);
	const testes = {};
	const metricasExtras = {};

	try {
		// 1. 20 idas e voltas + Voltar nunca sai do site + limpeza de página
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();
			const errosConsole = [];
			page.on('pageerror', (e) => errosConsole.push(e.message));

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			const inicio = await page.evaluate(() => {
				window.__p3CanvasRef = document.getElementById('p3-canvas');
				window.scrollTo(0, 340);
				return window.__p3.estadoCompleto();
			});
			await page.waitForTimeout(80);

			const obras = [
				'/prototipo-p3/obras/tracefarm/',
				'/prototipo-p3/obras/pde/',
				'/prototipo-p3/obras/setac2/',
				'/prototipo-p3/obras/clipes/',
			];

			let saiuDoSite = false;
			let erroRota = null;

			for (let i = 0; i < 20; i += 1) {
				const destino = obras[i % obras.length];
				await esperarNavegacaoFim(page, destino, async () => {
					await page.locator(`#p3-header a[href="${destino}"]`).click();
				});
				const pathIda = new URL(page.url()).pathname;
				if (pathIda !== destino) {
					erroRota = `Ciclo ${i + 1} ida: esperado ${destino}, obtido ${pathIda}`;
					break;
				}

				await esperarNavegacaoFim(page, '/prototipo-p3/', async () => {
					await page.evaluate(() => window.history.back());
				});
				const urlVolta = new URL(page.url());
				if (urlVolta.origin !== BASE_URL || urlVolta.pathname !== '/prototipo-p3/') {
					saiuDoSite = true;
					erroRota = `Ciclo ${i + 1} volta: saiu ou errou URL (${page.url()})`;
					break;
				}
			}

			const fim = await page.evaluate(() => ({
				mesmoNoDom: window.__p3CanvasRef === document.getElementById('p3-canvas'),
				scrollFinal: Math.round(window.scrollY),
				estado: window.__p3.estadoCompleto(),
			}));

			const checagemCanvas = verificarIntegridadeCanvas({
				mesmoNoDom: fim.mesmoNoDom,
				mesmoContextoId: inicio.palco.contextoId === fim.estado.palco.contextoId,
				perdasContexto: fim.estado.palco.perdasContexto,
				canvasConectado: fim.estado.palco.canvasConectado,
			});
			const checagemSplash = verificarSemRepetirSplash({
				execucoesAntes: inicio.splash.execucoesNaSessao,
				execucoesDepois: fim.estado.splash.execucoesNaSessao,
			});
			const limpezaOk =
				fim.estado.exposicao.limpezas >= 40 && fim.estado.exposicao.scrollTriggersAtivos === 0;
			const semErros = errosConsole.length === 0;

			testes['20_idas_e_voltas'] = {
				status: checagemCanvas.ok && checagemSplash.ok && !erroRota && limpezaOk && semErros ? 'PASS' : 'FAIL',
				detalhe: `modo=${fim.estado.roteador.modoAtivo}; ${checagemCanvas.detalhe}; ${checagemSplash.detalhe}; limpezas=${fim.estado.exposicao.limpezas}; scrollTriggersAtivos=${fim.estado.exposicao.scrollTriggersAtivos}; scrollVolta=${fim.scrollFinal}px; piorQuadro=${fim.estado.palco.piorQuadroNavegacaoMs}ms; erros=${errosConsole.length}${erroRota ? `; ${erroRota}` : ''}`,
			};
			testes['voltar_nunca_sai_do_site'] = {
				status: !saiuDoSite && !erroRota ? 'PASS' : 'FAIL',
				detalhe: saiuDoSite ? erroRota : '20/20 retornos ficaram em /prototipo-p3/ na mesma origem',
			};

			await context.close();
		}

		// 2. Nenhum quadro acima de 100 ms em CPU 4x (CDP no Chromium)
		if (nomeMotor === 'chromium') {
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();
			const cdp = await context.newCDPSession(page);

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			// Ativa CPU 4x e mede 6 trocas reais
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
			await page.evaluate(() => window.__p3.palco.zerarMetricasQuadros());

			const alvos = [
				'/prototipo-p3/obras/tracefarm/',
				'/prototipo-p3/obras/pde/',
				'/prototipo-p3/obras/setac2/',
			];
			for (const alvo of alvos) {
				await esperarNavegacaoFim(page, alvo, async () => {
					await page.locator(`#p3-header a[href="${alvo}"]`).click();
				});
				await esperarNavegacaoFim(page, '/prototipo-p3/', async () => {
					await page.evaluate(() => window.history.back());
				});
			}

			const tel = await page.evaluate(() => {
				const gl = document.getElementById('p3-canvas')?.getContext('webgl2') || document.getElementById('p3-canvas')?.getContext('webgl');
				const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
				const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'desconhecida';
				const hist = window.__p3.palco.obterHistoricoQuadros();
				const top3 = hist
					.filter((q) => q.emNavegacao)
					.sort((a, b) => b.deltaMs - a.deltaMs)
					.slice(0, 3)
					.map((q) => q.deltaMs);
				return { ...window.__p3.palco.obterTelemetria(), gpu, top3 };
			});
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
			const ok = tel.quadrosNavegacaoAcima100ms === 0 && tel.piorQuadroNavegacaoMs <= 100;
			testes['cpu_4x_sem_quadro_100ms'] = {
				status: ok ? 'PASS' : 'FAIL',
				detalhe: `piorQuadroNavegacao=${tel.piorQuadroNavegacaoMs}ms; top3=[${tel.top3.join(',')}]; quadros>100ms=${tel.quadrosNavegacaoAcima100ms}; gpu="${tel.gpu}"`,
			};
			metricasExtras.cpu4xNavApiPiorMs = tel.piorQuadroNavegacaoMs;
			await context.close();
		} else {
			testes['cpu_4x_sem_quadro_100ms'] = {
				status: 'SKIP',
				detalhe: 'Throttling CDP de CPU 4x disponível apenas no Chromium.',
			};
		}

		// 3. bfcache (Chromium com ignoreDefaultArgs: ['--disable-back-forward-cache'], waitUntil: 'commit')
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);
			const antes = await page.evaluate(() => window.__p3.estadoCompleto());

			// Sai por carga completa para /prototipo-p3/sem-main/ e volta com waitUntil: 'commit'
			await page.goto(`${BASE_URL}/prototipo-p3/sem-main/`, { waitUntil: 'load' });
			await page.goBack({ waitUntil: 'commit' });
			await page.waitForTimeout(350);

			const depois = await page.evaluate(() => window.__p3?.estadoCompleto() ?? null);
			const persisted = Boolean(depois?.palco?.ultimoPageshowPersisted);
			const mesmoId = depois?.palco?.contextoId === antes.palco.contextoId;
			const splashOk = (depois?.splash?.execucoesNaPagina ?? 99) <= antes.splash.execucoesNaPagina;
			const ok = Boolean(depois && persisted && mesmoId && splashOk);

			testes['bfcache_pageshow'] = {
				status: ok ? 'PASS' : 'FAIL',
				detalhe: `persisted=${persisted}; mesmoContextoId=${mesmoId}; pagehide=${depois?.palco?.eventosPagehide}; pageshow=${depois?.palco?.eventosPageshow}; splashPagina=${depois?.splash?.execucoesNaPagina}`,
			};
			await context.close();
		}

		// 4. Clique duplo em Obras diferentes termina na última + Voltar no meio da Passagem
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);
			const idInicial = await page.evaluate(() => window.__p3.palco.contextoId);

			// Clique rápido em PDE seguido de SETAC² após 140 ms (no meio da Passagem de 1,8 s)
			await page.locator('#p3-header a[href="/prototipo-p3/obras/pde/"]').click();
			await page.waitForTimeout(140);
			await esperarNavegacaoFim(page, '/prototipo-p3/obras/setac2/', async () => {
				await page.locator('#p3-header a[href="/prototipo-p3/obras/setac2/"]').click();
			});

			const posDuplo = await page.evaluate(() => ({
				url: window.location.pathname,
				h1: document.querySelector('main h1')?.textContent?.trim(),
				estado: window.__p3.estadoCompleto(),
			}));

			const duploOk =
				posDuplo.url === '/prototipo-p3/obras/setac2/' &&
				posDuplo.h1?.includes('SETAC') &&
				posDuplo.estado.palco.contextoId === idInicial &&
				posDuplo.estado.roteador.navegacoesCanceladas >= 1;

			testes['clique_duplo_termina_na_ultima'] = {
				status: duploOk ? 'PASS' : 'FAIL',
				detalhe: `url=${posDuplo.url}; h1="${posDuplo.h1}"; canceladas=${posDuplo.estado.roteador.navegacoesCanceladas}; mesmoId=${posDuplo.estado.palco.contextoId === idInicial}`,
			};

			// Voltar no meio da Passagem: vai para Clipes e volta em 220 ms
			await page.locator('#p3-header a[href="/prototipo-p3/obras/clipes/"]').click();
			await page.waitForTimeout(220);
			await esperarNavegacaoFim(page, '/prototipo-p3/obras/setac2/', async () => {
				await page.evaluate(() => window.history.back());
			});

			const posVoltarMeio = await page.evaluate(() => ({
				url: window.location.pathname,
				inert: document.getElementById('p3-conteudo')?.inert ?? true,
				contextoId: window.__p3.palco.contextoId,
			}));
			testes['voltar_no_meio_da_passagem'] = {
				status:
					posVoltarMeio.url === '/prototipo-p3/obras/setac2/' &&
					!posVoltarMeio.inert &&
					posVoltarMeio.contextoId === idInicial
						? 'PASS'
						: 'FAIL',
				detalhe: `url=${posVoltarMeio.url}; mainInert=${posVoltarMeio.inert}; mesmoId=${posVoltarMeio.contextoId === idInicial}`,
			};

			await context.close();
		}

		// 5. Link direto para Obra (sem splash, só barra de carregamento)
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/obras/tracefarm/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await page.waitForTimeout(150);

			const direto = await page.evaluate(() => ({
				url: window.location.pathname,
				h1: document.querySelector('main h1')?.textContent?.trim(),
				estado: window.__p3.estadoCompleto(),
			}));
			const ok =
				direto.url === '/prototipo-p3/obras/tracefarm/' &&
				direto.h1 === 'TraceFarm' &&
				direto.estado.splash.execucoesNaPagina === 0 &&
				direto.estado.splash.ultimoMotivo === 'barra-link-direto' &&
				direto.estado.palco.obraAtual === 'tracefarm';

			testes['link_direto_obra'] = {
				status: ok ? 'PASS' : 'FAIL',
				detalhe: `url=${direto.url}; splashExecucoes=${direto.estado.splash.execucoesNaPagina}; motivoSplash=${direto.estado.splash.ultimoMotivo}; obraCena=${direto.estado.palco.obraAtual}`,
			};
			await context.close();
		}

		// 6. Movimento reduzido
		{
			const context = await browser.newContext({
				viewport: { width: 1280, height: 800 },
				reducedMotion: 'reduce',
			});
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			const t0 = Date.now();
			await esperarNavegacaoFim(page, '/prototipo-p3/obras/pde/', async () => {
				await page.locator('#p3-header a[href="/prototipo-p3/obras/pde/"]').click();
			});
			const duracaoMs = Date.now() - t0;
			const tel = await page.evaluate(() => window.__p3.estadoCompleto());

			const ok =
				tel.palco.movimentoReduzido === true &&
				tel.palco.obraAtual === 'pde' &&
				duracaoMs < 1200;
			testes['movimento_reduzido'] = {
				status: ok ? 'PASS' : 'FAIL',
				detalhe: `movimentoReduzido=${tel.palco.movimentoReduzido}; obra=${tel.palco.obraAtual}; duracaoTroca=${duracaoMs}ms`,
			};
			await context.close();
		}

		// 7. Perda de contexto WebGL forçada volta sozinha
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			const disparou = await page.evaluate(() => window.__p3.palco.forcarPerdaContexto(180));
			let recuperou = false;
			if (disparou) {
				try {
					await page.waitForFunction(
						() => window.__p3.palco.obterTelemetria().restauracoesContexto >= 1,
						null,
						{ timeout: 2500 }
					);
					const qAntes = await page.evaluate(() => window.__p3.palco.obterTelemetria().quadrosRenderizados);
					await page.waitForTimeout(220);
					const qDepois = await page.evaluate(() => window.__p3.palco.obterTelemetria().quadrosRenderizados);
					recuperou = qDepois > qAntes;
				} catch {
					recuperou = false;
				}
			}
			const tel = await page.evaluate(() => window.__p3.palco.obterTelemetria());
			testes['perda_contexto_forcada'] = {
				status: disparou && recuperou ? 'PASS' : 'FAIL',
				detalhe: `disparou=${disparou}; perdas=${tel.perdasContexto}; restauracoes=${tel.restauracoesContexto}; tempoMs=${tel.ultimoTempoRestauracaoMs}; voltouADesenhar=${recuperou}`,
			};
			await context.close();
		}

		// 8. Leitura com teclado + aria-live + 404 + hash + destino sem <main> + erro de rede + rotação
		{
			const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);
			const idInicial = await page.evaluate(() => window.__p3.palco.contextoId);

			// Teclado: foca link da Obra TraceFarm e pressiona Enter
			const linkTrace = page.locator('main a[data-p3-obra="tracefarm"]').first();
			await linkTrace.focus();
			await esperarNavegacaoFim(page, '/prototipo-p3/obras/tracefarm/', async () => {
				await page.keyboard.press('Enter');
			});

			const posEnter = await page.evaluate(() => ({
				focoTag: document.activeElement?.tagName.toLowerCase(),
				focoTexto: document.activeElement?.textContent?.trim(),
				anuncio: document.getElementById('p3-anuncio')?.textContent?.trim(),
			}));

			// Tecla Escape volta ao Quarto
			await esperarNavegacaoFim(page, '/prototipo-p3/', async () => {
				await page.keyboard.press('Escape');
			});
			const voltouEsc = new URL(page.url()).pathname === '/prototipo-p3/';

			// Hash na mesma página não dispara troca de rota
			const navAntesHash = await page.evaluate(() => window.__p3.roteador.obterTelemetria().navegacoesIniciadas);
			await page.locator('a[href="#sobre-o-quarto"]').click();
			await page.waitForTimeout(150);
			const posHash = await page.evaluate(() => ({
				hash: window.location.hash,
				navDepois: window.__p3.roteador.obterTelemetria().navegacoesIniciadas,
			}));

			// 404 mantendo canvas vivo
			await esperarNavegacaoFim(page, '/prototipo-p3/inexistente/', async () => {
				await page.locator('a[href="/prototipo-p3/inexistente/"]').click();
			});
			const pos404 = await page.evaluate(() => ({
				url: window.location.pathname,
				h1: document.querySelector('main h1')?.textContent?.trim(),
				respostas404: window.__p3.roteador.obterTelemetria().respostas404,
				contextoId: window.__p3.palco.contextoId,
			}));

			// Rotação de tela 390x844 -> 844x390 -> 390x844
			await page.setViewportSize({ width: 844, height: 390 });
			await page.waitForTimeout(120);
			await page.setViewportSize({ width: 390, height: 844 });
			await page.waitForTimeout(120);
			const posRotacao = await page.evaluate(() => window.__p3.palco.obterTelemetria());

			// Erro de rede no fetch X-P3-Rota cai para carga normal
			let abortouUmaVez = false;
			await page.route('**/prototipo-p3/obras/clipes/', (route) => {
				if (!abortouUmaVez && route.request().headers()['x-p3-rota'] === '1') {
					abortouUmaVez = true;
					route.abort('failed');
					return;
				}
				route.continue();
			});
			await page.locator('#p3-header a[href="/prototipo-p3/obras/clipes/"]').click();
			await page.waitForURL('**/prototipo-p3/obras/clipes/', { timeout: 6000 });
			await esperarP3Pronto(page);
			const redeOk = abortouUmaVez && new URL(page.url()).pathname === '/prototipo-p3/obras/clipes/';
			await page.unroute('**/prototipo-p3/obras/clipes/');

			// Destino sem <main> cai para carga normal
			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);
			await page.locator('a[href="/prototipo-p3/sem-main/"]').click();
			await page.waitForSelector('#p3-sem-main-confirmado', { timeout: 6000 });
			const semMainOk = new URL(page.url()).pathname === '/prototipo-p3/sem-main/';

			const tecladoOk =
				posEnter.focoTag === 'h1' &&
				posEnter.focoTexto === 'TraceFarm' &&
				Boolean(posEnter.anuncio) &&
				voltouEsc;
			const bordasOk =
				posHash.hash === '#sobre-o-quarto' &&
				posHash.navDepois === navAntesHash &&
				pos404.url === '/prototipo-p3/inexistente/' &&
				pos404.respostas404 >= 1 &&
				pos404.contextoId === idInicial &&
				posRotacao.eventosRotacao >= 2 &&
				posRotacao.perdasContexto === 0 &&
				redeOk &&
				semMainOk;

			testes['leitura_com_teclado'] = {
				status: tecladoOk ? 'PASS' : 'FAIL',
				detalhe: `foco=${posEnter.focoTag}("${posEnter.focoTexto}"); ariaLive="${posEnter.anuncio}"; escVoltou=${voltouEsc}`,
			};
			testes['casos_de_borda_1_3'] = {
				status: bordasOk ? 'PASS' : 'FAIL',
				detalhe: `hashOk=${posHash.hash === '#sobre-o-quarto' && posHash.navDepois === navAntesHash}; 404Ok=${pos404.respostas404 >= 1 && pos404.contextoId === idInicial}; rotacao=${posRotacao.eventosRotacao}; redeFallback=${redeOk}; semMainFallback=${semMainOk}`,
			};
			await context.close();
		}

		// 9A. Alternativa sem Navigation API: ?rota=carga
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			await context.addInitScript(() => {
				try {
					delete window.navigation;
				} catch {
					// Ignora
				}
				try {
					Object.defineProperty(window, 'navigation', {
						value: undefined,
						configurable: true,
						writable: true,
					});
				} catch {
					// Ignora
				}
			});
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/?rota=carga`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);
			const inicio = await page.evaluate(() => window.__p3.estadoCompleto());

			// Vai para TraceFarm (carga completa real)
			await Promise.all([
				page.waitForNavigation({ waitUntil: 'load' }),
				page.locator('#p3-header a[href="/prototipo-p3/obras/tracefarm/"]').click(),
			]);
			await esperarP3Pronto(page);
			const naObra = await page.evaluate(() => window.__p3.estadoCompleto());

			// Volta para o Quarto pelo link (carga completa, mas sem repetir a splash!)
			await Promise.all([
				page.waitForNavigation({ waitUntil: 'load' }),
				page.locator('a[data-p3-voltar-quarto]').click(),
			]);
			await esperarP3Pronto(page);
			await page.waitForTimeout(150);
			const naVolta = await page.evaluate(() => window.__p3.estadoCompleto());

			const ok =
				!inicio.roteador.navigationApiDisponivel &&
				inicio.roteador.modoAtivo === 'carga' &&
				naObra.roteador.modoAtivo === 'carga' &&
				naVolta.splash.execucoesNaPagina === 0 &&
				(naVolta.splash.puladaPorVolta || naVolta.splash.puladaPorBfcache);

			testes['sem_api_alternativa_carga'] = {
				status: ok ? 'PASS' : 'FAIL',
				detalhe: `navApi=${inicio.roteador.navigationApiDisponivel}; modo=${naVolta.roteador.modoAtivo}; contextoMudou=${inicio.palco.contextoId !== naVolta.palco.contextoId}; splashNaVolta=${naVolta.splash.execucoesNaPagina}; puladaPorVolta=${naVolta.splash.puladaPorVolta}`,
			};
			await context.close();
		}

		// 9B. Alternativa sem Navigation API: ?rota=push
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			await context.addInitScript(() => {
				try {
					delete window.navigation;
				} catch {
					// Ignora
				}
				try {
					Object.defineProperty(window, 'navigation', {
						value: undefined,
						configurable: true,
						writable: true,
					});
				} catch {
					// Ignora
				}
			});
			const page = await context.newPage();
			const cdp = nomeMotor === 'chromium' ? await context.newCDPSession(page) : null;

			await page.goto(`${BASE_URL}/prototipo-p3/?rota=push`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			const inicio = await page.evaluate(() => {
				window.__p3CanvasRef = document.getElementById('p3-canvas');
				window.scrollTo(0, 320);
				return window.__p3.estadoCompleto();
			});
			await page.waitForTimeout(80);

			if (cdp) {
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
				await page.evaluate(() => window.__p3.palco.zerarMetricasQuadros());
			}

			const obrasPush = [
				'/prototipo-p3/obras/tracefarm/',
				'/prototipo-p3/obras/pde/',
				'/prototipo-p3/obras/setac2/',
			];
			let saiu = false;
			for (const obraUrl of obrasPush) {
				await esperarNavegacaoFim(page, obraUrl, async () => {
					await page.locator(`#p3-header a[href="${obraUrl}"]`).click();
				});
				await esperarNavegacaoFim(page, '/prototipo-p3/', async () => {
					await page.evaluate(() => window.history.back());
				});
				if (new URL(page.url()).pathname !== '/prototipo-p3/') {
					saiu = true;
					break;
				}
			}

			if (cdp) {
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
			}

			const fim = await page.evaluate(() => ({
				mesmoNoDom: window.__p3CanvasRef === document.getElementById('p3-canvas'),
				scrollVolta: Math.round(window.scrollY),
				estado: window.__p3.estadoCompleto(),
			}));

			const ok =
				!inicio.roteador.navigationApiDisponivel &&
				fim.estado.roteador.modoAtivo === 'push' &&
				!saiu &&
				fim.mesmoNoDom &&
				fim.estado.palco.contextoId === inicio.palco.contextoId &&
				fim.estado.palco.perdasContexto === 0 &&
				fim.estado.splash.execucoesNaSessao === inicio.splash.execucoesNaSessao &&
				Math.abs(fim.scrollVolta - 320) <= 60;

			metricasExtras.cpu4xPushPiorMs = fim.estado.palco.piorQuadroNavegacaoMs;
			testes['sem_api_alternativa_push'] = {
				status: ok ? 'PASS' : 'FAIL',
				detalhe: `navApi=${inicio.roteador.navigationApiDisponivel}; modo=${fim.estado.roteador.modoAtivo}; mesmoContexto=${fim.estado.palco.contextoId === inicio.palco.contextoId}; scrollVolta=${fim.scrollVolta}px; piorQuadro4x=${fim.estado.palco.piorQuadroNavegacaoMs}ms; splashSessao=${fim.estado.splash.execucoesNaSessao}`,
			};
			await context.close();
		}

		// 10A. Sabotagem 1: recriar o canvas na troca (DEVE gerar FAIL na checagem do gate!)
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			await page.evaluate(() => {
				window.__p3CanvasRef = document.getElementById('p3-canvas');
				window.__p3IdAntes = window.__p3.palco.contextoId;
				window.addEventListener(
					'p3:navegacao-inicio',
					() => {
						const antigo = document.getElementById('p3-canvas');
						if (!antigo) return;
						const novo = document.createElement('canvas');
						novo.id = 'p3-canvas';
						novo.className = antigo.className;
						novo.dataset.p3ContextoId = 'ctx-sabotado-recriado';
						antigo.replaceWith(novo);
					},
					{ once: true }
				);
			});

			await esperarNavegacaoFim(page, '/prototipo-p3/obras/tracefarm/', async () => {
				await page.locator('#p3-header a[href="/prototipo-p3/obras/tracefarm/"]').click();
			});

			const resultadoSabotado = await page.evaluate(() => {
				const canvasAtual = document.getElementById('p3-canvas');
				return {
					mesmoNoDom: window.__p3CanvasRef === canvasAtual,
					mesmoContextoId: window.__p3IdAntes === canvasAtual?.dataset?.p3ContextoId,
					perdasContexto: window.__p3.palco.obterTelemetria().perdasContexto,
					canvasConectado: window.__p3.palco.canvas.isConnected,
				};
			});

			const checagem = verificarIntegridadeCanvas(resultadoSabotado);
			testes['sabotagem_recriar_canvas'] = {
				status: checagem.ok ? 'PASS (ERRO: sabotagem não foi pega!)' : 'FAIL (sabotagem detectada)',
				sabotagemDetectada: !checagem.ok,
				detalhe: checagem.detalhe,
			};
			await context.close();
		}

		// 10B. Sabotagem 2: repetir a splash na volta (DEVE gerar FAIL na checagem do gate!)
		{
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const page = await context.newPage();

			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			const splashAntes = await page.evaluate(() => window.__p3.splash.obterEstado().execucoesNaSessao);

			await esperarNavegacaoFim(page, '/prototipo-p3/obras/tracefarm/', async () => {
				await page.locator('#p3-header a[href="/prototipo-p3/obras/tracefarm/"]').click();
			});

			await page.evaluate(() => {
				window.addEventListener(
					'p3:navegacao-fim',
					() => {
						window.__p3.splash.executarSplash('sabotagem-volta');
					},
					{ once: true }
				);
			});

			await esperarNavegacaoFim(page, '/prototipo-p3/', async () => {
				await page.evaluate(() => window.history.back());
			});

			const splashDepois = await page.evaluate(() => window.__p3.splash.obterEstado().execucoesNaSessao);
			const checagem = verificarSemRepetirSplash({
				execucoesAntes: splashAntes,
				execucoesDepois: splashDepois,
			});
			testes['sabotagem_repetir_splash'] = {
				status: checagem.ok ? 'PASS (ERRO: sabotagem não foi pega!)' : 'FAIL (sabotagem detectada)',
				sabotagemDetectada: !checagem.ok,
				detalhe: checagem.detalhe,
			};
			await context.close();
		}
	} finally {
		await browser.close();
	}

	return {
		motor: nomeMotor,
		instalado: true,
		metricasExtras,
		testes,
	};
}

async function gerarEvidenciasVisuais() {
	fs.mkdirSync(OUT_DIR, { recursive: true });
	const infoBin = encontrarBinarioLocal('chromium', chromium);
	const browser = await abrirMotor('chromium', chromium, infoBin);

	try {
		// A. Folha de contato da Passagem (6 quadros t = 0.0, 0.2, 0.4, 0.6, 0.8, 1.0)
		{
			const context = await browser.newContext({ viewport: { width: 640, height: 420 } });
			const page = await context.newPage();
			await page.goto(`${BASE_URL}/prototipo-p3/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await esperarSplashTerminar(page);

			// Esconde header, texto e barra de rolagem para mostrar a Passagem 3D limpa na folha de contato
			await page.evaluate(() => {
				document.documentElement.style.scrollbarGutter = 'auto';
				document.documentElement.style.overflow = 'hidden';
				const h = document.getElementById('p3-header');
				const m = document.getElementById('p3-conteudo');
				if (h) h.style.display = 'none';
				if (m) m.style.display = 'none';
			});

			const instantes = [0.0, 0.2, 0.4, 0.6, 0.8, 1.0];
			const paineis = [];
			const w = 420;
			const h = 276;

			for (const t of instantes) {
				await page.evaluate((val) => {
					window.__p3.palco.posicionarPassagemDeterministica('tracefarm', val);
				}, t);
				await page.waitForTimeout(40);
				const buf = await page.screenshot({ type: 'png' });
				const rotulo = Buffer.from(
					`<svg width="${w}" height="32" xmlns="http://www.w3.org/2000/svg">
						<rect width="${w}" height="32" fill="rgba(23,23,23,0.82)" />
						<text x="12" y="21" font-family="sans-serif" font-size="14" font-weight="700" fill="#fafaf8">Passagem TraceFarm · t = ${t.toFixed(1)}</text>
					</svg>`
				);
				const resized = await sharp(buf)
					.resize(w, h)
					.composite([{ input: rotulo, top: 0, left: 0 }])
					.png()
					.toBuffer();
				paineis.push(resized);
			}

			const gap = 12;
			const cols = 3;
			const rows = 2;
			const larguraTotal = cols * w + (cols + 1) * gap;
			const alturaTotal = rows * h + (rows + 1) * gap;

			const composites = paineis.map((input, idx) => ({
				input,
				left: gap + (idx % cols) * (w + gap),
				top: gap + Math.floor(idx / cols) * (h + gap),
			}));

			await sharp({
				create: {
					width: larguraTotal,
					height: alturaTotal,
					channels: 4,
					background: { r: 23, g: 23, b: 23, alpha: 1 },
				},
			})
				.composite(composites)
				.png({ compressionLevel: 9 })
				.toFile(path.join(OUT_DIR, 'folha-contato-passagem.png'));

			await context.close();
		}

		// B. Prints do roteiro em 390x844
		{
			const context = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 2,
			});
			const page = await context.newPage();

			// Print 1: Tela inicial do roteiro em /prototipo-p3/teste/
			await page.goto(`${BASE_URL}/prototipo-p3/teste/`, { waitUntil: 'load' });
			await esperarP3Pronto(page);
			await page.waitForTimeout(180);
			await page.screenshot({ path: path.join(OUT_DIR, 'roteiro-01-inicio-390x844.png') });

			// Inicia roteiro guiado e vai ao Quarto (Passo 1 -> Passo 2)
			await page.locator('[data-p3-iniciar-guiado]').click();
			await page.waitForTimeout(120);
			await esperarNavegacaoFim(page, '/prototipo-p3/', async () => {
				await page.locator('#p3-guia-overlay a[href="/prototipo-p3/"]').click();
			});
			await page.evaluate(() => window.scrollTo(0, 140));
			await page.waitForTimeout(160);
			await page.screenshot({ path: path.join(OUT_DIR, 'roteiro-02-passo-quarto-390x844.png') });

			// Entra na TraceFarm (Passo 2 -> Passo 3: instrução de deslizar da borda esquerda)
			await esperarNavegacaoFim(page, '/prototipo-p3/obras/tracefarm/', async () => {
				await page.locator('#p3-guia-overlay a[href="/prototipo-p3/obras/tracefarm/"]').click();
			});
			await page.waitForTimeout(180);
			await page.screenshot({ path: path.join(OUT_DIR, 'roteiro-03-passo-voltar-390x844.png') });

			// Conclui os passos restantes para capturar a tela final verde/vermelho
			await esperarNavegacaoFim(page, '/prototipo-p3/', async () => {
				await page.evaluate(() => window.history.back());
			});
			await page.locator('#p3-guia-overlay a[href="/prototipo-p3/obras/pde/"]').click();
			await page.waitForTimeout(120);
			await esperarNavegacaoFim(page, '/prototipo-p3/obras/setac2/', async () => {
				await page.locator('#p3-guia-overlay a[href="/prototipo-p3/obras/setac2/"]').click();
			});
			// Pula passo de bloqueio de tela (desktop) e simula rotação de tela no passo 6
			await page.locator('#p3-guia-overlay [data-p3-acao="pular"]').click();
			await page.waitForTimeout(100);
			await esperarNavegacaoFim(page, '/prototipo-p3/teste/', async () => {
				await page.setViewportSize({ width: 844, height: 390 });
			});
			await page.setViewportSize({ width: 390, height: 844 });
			await page.waitForTimeout(260);
			await page.locator('[data-p3-resultado-box]').scrollIntoViewIfNeeded();
			await page.waitForTimeout(120);
			await page.screenshot({ path: path.join(OUT_DIR, 'roteiro-04-resultado-390x844.png') });

			await context.close();
		}
	} finally {
		await browser.close();
	}
}

function calcularTamanhoDiretorio(dir) {
	if (!fs.existsSync(dir)) return 0;
	let total = 0;
	for (const item of fs.readdirSync(dir)) {
		const p = path.join(dir, item);
		const st = fs.statSync(p);
		if (st.isFile()) total += st.size;
	}
	return total;
}

async function main() {
	console.log('=== Gate P3 (porta 4410, build de produção) ===');
	const checkRes = rodarNpmRaiz(['run', 'check']);
	console.log(`npm run check: ${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs} ms)`);
	if (!checkRes.ok) {
		console.error(checkRes.stdout, checkRes.stderr);
		process.exit(1);
	}

	const buildRes = rodarNpmRaiz(['run', 'build']);
	console.log(`npm run build: ${buildRes.ok ? 'PASS' : 'FAIL'} (${buildRes.duracaoMs} ms)`);
	if (!buildRes.ok) {
		console.error(buildRes.stdout, buildRes.stderr);
		process.exit(1);
	}

	const server = await criarServidorEstatico();
	const resultadosMotores = [];

	try {
		const motores = [
			['chromium', chromium],
			['firefox', firefox],
			['webkit', webkit],
		];

		for (const [nome, tipo] of motores) {
			console.log(`\n--- Rodando motor: ${nome} ---`);
			const res = await rodarSuiteNoMotor(nome, tipo);
			resultadosMotores.push(res);
			if (!res.instalado) {
				console.log(`  [${nome}] NÃO INSTALADO: ${res.motivo}`);
			} else {
				for (const [testeNome, dado] of Object.entries(res.testes)) {
					console.log(`  [${nome}] ${testeNome}: ${dado.status} — ${dado.detalhe}`);
				}
			}
		}

		console.log('\n--- Gerando folha de contato e prints 390x844 ---');
		await gerarEvidenciasVisuais();
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}

	const bytesRodada = calcularTamanhoDiretorio(OUT_DIR);
	const relatorio = {
		geradoEm: new Date().toISOString(),
		porta: PORTA,
		checkOk: checkRes.ok,
		buildOk: buildRes.ok,
		bytesEvidencias: bytesRodada,
		motores: resultadosMotores,
	};
	fs.writeFileSync(path.join(OUT_DIR, 'relatorio.json'), JSON.stringify(relatorio, null, 2), 'utf8');

	const bytesFinal = calcularTamanhoDiretorio(OUT_DIR);
	console.log(`\nEvidências salvas em docs/gauntlet/p3/rodada-1/ (${(bytesFinal / 1024).toFixed(1)} KB)`);

	// Valida que todos os testes do Chromium passaram e ambas as sabotagens foram detectadas
	const chrom = resultadosMotores.find((m) => m.motor === 'chromium');
	let falhasReais = 0;
	for (const [nome, dado] of Object.entries(chrom?.testes || {})) {
		if (nome.startsWith('sabotagem_')) {
			if (!dado.sabotagemDetectada) falhasReais += 1;
		} else if (dado.status !== 'PASS') {
			falhasReais += 1;
		}
	}

	if (bytesFinal > 4 * 1024 * 1024) {
		console.error(`ERRO: pasta rodada-1 passou de 4 MB (${bytesFinal} bytes)`);
		falhasReais += 1;
	}

	if (falhasReais > 0) {
		console.error(`\nGate P3 terminou com ${falhasReais} falha(s).`);
		process.exit(1);
	}
	console.log('\nGate P3: TODOS OS CRITÉRIOS PASSARAM (e as 2 sabotagens deram FAIL esperado).');
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
