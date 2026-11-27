import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = process.env.WR_DIST_DIR ? path.resolve(process.env.WR_DIST_DIR) : path.join(ROOT_DIR, 'dist');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4431);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const URL_ALT = `http://localhost:${PORTA}`;
const CAPTURAS_DIR = process.env.WR_CAPTURAS_DIR
	? path.resolve(process.env.WR_CAPTURAS_DIR)
	: path.resolve('C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p4');
const OUT_JSON = process.env.WR_OUT_JSON
	? path.resolve(process.env.WR_OUT_JSON)
	: path.join(ROOT_DIR, 'docs', 'gauntlet', 'integra', 'parte-4-resumo.json');

const PULAR_BUILD = process.argv.includes('--sem-build');
const SALVAR_CAPTURAS = !process.argv.includes('--sem-capturas');
const FILTRO = process.argv.find((a) => a.startsWith('--filtro='))?.slice('--filtro='.length) ?? '';

const MIN_RAM_LIVRE_BYTES = 1.5 * 1024 * 1024 * 1024;
const MAX_ESPERA_RAM_MS = 20 * 60 * 1000;
const TIMEOUT_GLOBAL_MS = 15 * 60 * 1000;
const OBRAS = ['tracefarm', 'clipes', 'pde', 'setac2'];

const MIME_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ico': 'image/x-icon',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
	'.woff2': 'font/woff2',
};

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function aguardarRamLivre(rotulo) {
	const inicio = Date.now();
	while (true) {
		const livre = os.freemem();
		const gb = (livre / (1024 ** 3)).toFixed(2);
		if (livre >= MIN_RAM_LIVRE_BYTES) {
			console.log(`[ram] ${rotulo}: ${gb} GB livre (ok >= 1.50 GB)`);
			return livre;
		}
		const decorrido = Date.now() - inicio;
		if (decorrido >= MAX_ESPERA_RAM_MS) {
			throw new Error(`RAM livre permaneceu abaixo de 1,5 GB por 20 min (${gb} GB) antes de ${rotulo}`);
		}
		console.log(`[ram] ${rotulo}: ${gb} GB livre (< 1.50 GB) — aguardando 60 s...`);
		await dormir(60000);
	}
}

function rodarBuild() {
	const res = spawnSync('npm run build', {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 15 * 1024 * 1024,
	});
	if (res.status !== 0) {
		throw new Error(`npm run build falhou:\n${res.stdout}\n${res.stderr}`);
	}
}

function subirServidorDist(porta) {
	const server = http.createServer((req, res) => {
		const rawPath = (req.url ?? '/').split('?')[0];
		let reqPath = rawPath;
		try {
			reqPath = decodeURIComponent(rawPath);
		} catch {
			// mantém bruto
		}

		if (reqPath === '/bf-outro/' || reqPath === '/bf-outro') {
			res.writeHead(200, {
				'Content-Type': 'text/html; charset=utf-8',
				'Cache-Control': 'public, max-age=60',
			});
			res.end(
				'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Fora do site</title></head><body><main><h1>Fora do site</h1><a id="entrar-home" href="/">Ir para home</a></main></body></html>',
			);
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

		const pag404 = path.join(DIST_DIR, '404.html');
		res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
		if (fs.existsSync(pag404)) fs.createReadStream(pag404).pipe(res);
		else res.end('404');
	});

	return new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, '0.0.0.0', () => resolve(server));
	});
}

async function abrirChrome() {
	return chromium.launch({
		channel: 'chrome',
		headless: true,
		ignoreDefaultArgs: ['--disable-back-forward-cache'],
		args: [
			'--enable-webgl',
			'--ignore-gpu-blocklist',
			'--use-angle=d3d11',
			'--enable-features=BackForwardCache',
		],
	});
}

function anexarConsole(page, nome, bucket, ignorar404 = false) {
	page.on('console', (msg) => {
		const t = msg.type();
		const txt = msg.text();
		if (t === 'error') {
			if (ignorar404 && txt.includes('status of 404')) return;
			bucket.erros.push({ nome, txt });
		}
	});
	page.on('pageerror', (err) => {
		bucket.pageErrors.push({ nome, txt: err.message });
	});
}

async function raf2(page) {
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function aguardarQuartoENavProntos(page, timeout = 20000) {
	await page.waitForFunction(
		() =>
			!document.querySelector('[data-splash-overlay]') &&
			document.documentElement.dataset.quartoPronto === '1' &&
			document.documentElement.classList.contains('quarto-ativo') &&
			document.documentElement.dataset.navEstado === 'pronta' &&
			document.querySelector('[data-quarto-nav]')?.dataset.navAtiva === '1',
		undefined,
		{ timeout },
	);
	await raf2(page);
}

async function aguardarAssentarNav(page, nivelEsperado = null, obraEsperada = null, timeout = 6000) {
	await page.waitForFunction(
		({ niv, ob }) => {
			const navEl = document.querySelector('[data-quarto-nav]');
			if (!navEl || navEl.dataset.navAtiva !== '1') return false;
			if (niv && navEl.dataset.navNivel !== niv) return false;
			if (window.__wrNavegacao) {
				const st = window.__wrNavegacao.obterEstado();
				if (!st || !st.ativa || st.emViagem || st.emMovimento) return false;
				if (niv && st.nivel !== niv) return false;
				if (ob !== null && st.obraAtual !== ob) return false;
				return true;
			}
			const stHist = window.history.state?.wr;
			if (niv === 'obra' && ob && stHist?.obra !== ob) return false;
			return true;
		},
		{ niv: nivelEsperado, ob: obraEsperada },
		{ timeout },
	);
	// Quando sem telemetria (?gate), dá folga de 1300 ms para viagem de ~1s assentar se estava viajando
	const temTel = await page.evaluate(() => Boolean(window.__wrNavegacao));
	if (!temTel) await dormir(1250);
	await raf2(page);
}

async function aguardarRotaPronta(page, caminhoEsperado, timeout = 8000) {
	await page.waitForFunction(
		(alvo) => {
			const t = window.__wrRotas?.obterTelemetria();
			const main = document.getElementById('wr-conteudo');
			const canvas = document.querySelector('[data-palco]');
			const header = document.querySelector('header');
			const quartoAtivo = document.documentElement.classList.contains('quarto-ativo');
			const opCanvas = canvas instanceof HTMLElement ? Number(canvas.style.opacity || '1') : 1;
			const opMain = main ? Number(main.style.opacity || '1') : 1;
			const headerLimpo = !header || !header.style.opacity;
			const passagemFim = document.documentElement.dataset.wrPassagem !== '1';
			return Boolean(
				t &&
					t.caminhoAtual === alvo &&
					t.paginaMontada &&
					passagemFim &&
					main &&
					!main.inert &&
					!main.hasAttribute('aria-busy') &&
					headerLimpo &&
					(alvo === '/' && quartoAtivo ? opCanvas >= 0.999 : opMain >= 0.999),
			);
		},
		caminhoEsperado,
		{ timeout },
	);
	await raf2(page);
}

async function aproximarViaLista(page, slug) {
	await page.evaluate((id) => {
		const link = document.querySelector(`[data-quarto-obras] a[data-obra-link="${id}"]`);
		if (!link) throw new Error(`Link ${id} ausente em [data-quarto-obras]`);
		link.focus();
		link.click();
	}, slug);
	await aguardarAssentarNav(page, 'obra', slug);
}

async function entrarViaLista(page, slug) {
	await page.evaluate((id) => {
		const link = document.querySelector(`[data-quarto-obras] a[data-obra-link="${id}"]`);
		if (!link) throw new Error(`Link ${id} ausente em [data-quarto-obras]`);
		link.focus();
		link.click();
	}, slug);
	await aguardarRotaPronta(page, `/obras/${slug}/`);
}

function areaIntersecao(a, b) {
	if (!a || !b) return 0;
	const x0 = Math.max(a.left, b.left);
	const x1 = Math.min(a.right, b.right);
	const y0 = Math.max(a.top, b.top);
	const y1 = Math.min(a.bottom, b.bottom);
	return Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
}

async function contarOuvintesCdp(cdp, expr) {
	const evalRes = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: false });
	if (!evalRes.result?.objectId) return -1;
	try {
		const res = await cdp.send('DOMDebugger.getEventListeners', {
			objectId: evalRes.result.objectId,
			depth: 1,
		});
		return res.listeners.length;
	} finally {
		await cdp.send('Runtime.releaseObject', { objectId: evalRes.result.objectId }).catch(() => {});
	}
}

// =========================================================================
// ITEM A: aproximar -> entrar -> voltar (mesma Obra aproximada) -> voltar
//         (Quarto livre) -> voltar (sai do site) nos 3 tamanhos
// =========================================================================
async function testarItemA(browser, bucket) {
	const viewports = [
		{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false, usarSplash: true },
		{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, usarSplash: false },
		{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true, usarSplash: false },
	];
	const detalhes = {};

	for (const vp of viewports) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		anexarConsole(page, `a-${vp.id}`, bucket);
		try {
			// Entrada anterior simulando página fora do site
			await page.goto(`${URL_BASE}/bf-outro/`, { waitUntil: 'load' });
			const homeUrl = vp.usarSplash ? `${URL_BASE}/?gate` : `${URL_BASE}/?quarto=parado&gate`;
			await page.evaluate((u) => window.location.assign(u), homeUrl);
			await page.waitForLoadState('load');
			await aguardarQuartoENavProntos(page);

			const splashAntes = await page.evaluate(() => window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0);

			// 1. Aproximar TraceFarm (folha de galeria no retrato; lista acessível na paisagem/desktop)
			if (vp.isMobile && vp.height > vp.width) {
				await page.click('[data-menu-obras-gatilho]');
				await raf2(page);
				await page.click('[data-menu-obra="tracefarm"]');
				await aguardarAssentarNav(page, 'obra', 'tracefarm');
			} else {
				await aproximarViaLista(page, 'tracefarm');
			}
			const poseAntes = await page.evaluate(() => ({
				nivel: document.querySelector('[data-quarto-nav]')?.dataset.navNivel ?? null,
				hist: window.history.state?.wr ?? null,
				voltarVis: document.querySelector('[data-nav-voltar]')?.dataset.visivel ?? null,
				prebuscadas: window.__wrRotas?.obterTelemetria()?.obrasPrebuscadas ?? [],
				pose: window.__wrNavegacao?.obterPoseAtual()?.posicao ?? null,
			}));

			if (SALVAR_CAPTURAS && (vp.id === '1440x900' || vp.id === '390x844')) {
				fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
				await page.screenshot({
					path: path.join(CAPTURAS_DIR, vp.id === '1440x900' ? '01-quarto-aproximado-1440x900.png' : '02-quarto-aproximado-390x844.png'),
				});
			}

			// 2. Entrar na Obra (regra nova: só a Vitrine abre a página da Obra)
			await entrarViaLista(page, 'tracefarm');
			const naExposicao = await page.evaluate(() => {
				const main = document.querySelector('main');
				const h1 = main?.querySelector('h1');
				const h1r = h1?.getBoundingClientRect();
				const hdr = document.querySelector('body > header');
				const voltar = main?.querySelector('a[data-voltar-quarto="1"]');
				const vr = voltar?.getBoundingClientRect();
				return {
					path: location.pathname,
					titulo: document.title,
					obraId: main?.dataset.obraId ?? null,
					tfProduto: main?.dataset.tfProduto ?? null,
					h1: h1?.textContent?.trim() ?? '',
					h1Visivel: Boolean(h1r && h1r.width > 20 && h1r.height > 16),
					headerWrOculto: Boolean(hdr && getComputedStyle(hdr).display === 'none'),
					voltarVisivel: Boolean(vr && vr.width > 20 && vr.height > 20 && getComputedStyle(voltar).pointerEvents !== 'none'),
					ctxId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? null,
					navHidden: document.querySelector('[data-quarto-nav]')?.hidden ?? null,
				};
			});

			// 3. Voltar 1x: deve reaparecer no Quarto com a MESMA Obra aproximada
			await page.goBack();
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'obra', 'tracefarm');
			const aposVolta1 = await page.evaluate(() => ({
				path: location.pathname,
				nivel: document.querySelector('[data-quarto-nav]')?.dataset.navNivel ?? null,
				hist: window.history.state?.wr ?? null,
				voltarVis: document.querySelector('[data-nav-voltar]')?.dataset.visivel ?? null,
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
				ctxId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? null,
				pose: window.__wrNavegacao?.obterPoseAtual()?.posicao ?? null,
				foco: document.activeElement?.getAttribute('data-obra-link') ?? document.activeElement?.tagName ?? null,
			}));

			const temPoseAntes =
				Array.isArray(poseAntes.pose) && poseAntes.pose.length === 3 && poseAntes.pose.every(Number.isFinite);
			const temPoseDepois =
				Array.isArray(aposVolta1.pose) && aposVolta1.pose.length === 3 && aposVolta1.pose.every(Number.isFinite);
			const distPose =
				temPoseAntes && temPoseDepois
					? Math.hypot(
							poseAntes.pose[0] - aposVolta1.pose[0],
							poseAntes.pose[1] - aposVolta1.pose[1],
							poseAntes.pose[2] - aposVolta1.pose[2],
						)
					: null;

			// 4. Voltar 2x: deve voltar ao Quarto livre
			await page.goBack();
			await aguardarAssentarNav(page, 'quarto', null);
			const aposVolta2 = await page.evaluate(() => ({
				path: location.pathname,
				nivel: document.querySelector('[data-quarto-nav]')?.dataset.navNivel ?? null,
				hist: window.history.state?.wr ?? null,
				voltarVis: document.querySelector('[data-nav-voltar]')?.dataset.visivel ?? null,
			}));

			// 5. Voltar 3x: deve sair do site (/bf-outro/)
			await Promise.all([
				page.waitForURL((u) => u.pathname.includes('/bf-outro'), { timeout: 6000, waitUntil: 'commit' }),
				page.goBack({ waitUntil: 'commit' }),
			]);
			const saiuDoSite = new URL(page.url()).pathname.includes('/bf-outro');

			const ok =
				(!vp.usarSplash || splashAntes === 1) &&
				temPoseAntes &&
				temPoseDepois &&
				poseAntes.nivel === 'obra' &&
				poseAntes.hist?.obra === 'tracefarm' &&
				poseAntes.prebuscadas.includes('tracefarm') &&
				naExposicao.path === '/obras/tracefarm/' &&
				naExposicao.obraId === 'tracefarm' &&
				naExposicao.tfProduto === '1' &&
				naExposicao.titulo.includes('TraceFarm') &&
				naExposicao.h1Visivel &&
				naExposicao.headerWrOculto &&
				naExposicao.voltarVisivel &&
				naExposicao.navHidden === true &&
				naExposicao.ctxId === 1 &&
				aposVolta1.path === '/' &&
				aposVolta1.nivel === 'obra' &&
				aposVolta1.hist?.nivel === 'obra' &&
				aposVolta1.hist?.obra === 'tracefarm' &&
				aposVolta1.voltarVis === '1' &&
				aposVolta1.splashExec === splashAntes &&
				aposVolta1.ctxId === 1 &&
				distPose !== null &&
				distPose < 1e-3 &&
				aposVolta2.path === '/' &&
				aposVolta2.nivel === 'quarto' &&
				aposVolta2.voltarVis === '0' &&
				saiuDoSite;

			detalhes[vp.id] = {
				ok,
				splashAntes,
				temPoseAntes,
				temPoseDepois,
				poseAntes,
				naExposicao,
				aposVolta1,
				distPose: distPose !== null ? Number(distPose.toFixed(5)) : null,
				aposVolta2,
				saiuDoSite,
			};
		} finally {
			await ctx.close();
		}
	}

	return { ok: Object.values(detalhes).every((d) => d.ok), detalhes };
}

// =========================================================================
// ITEM B: 20 idas e voltas com navegação viva
// =========================================================================
async function testarItemB(browser, bucket) {
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();
	anexarConsole(page, 'item-b', bucket);
	const cdp = await ctx.newCDPSession(page);

	try {
		await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
		await aguardarQuartoENavProntos(page);

		const medirSnapshot = async () => {
			const [wL, dL, sL, lL, metrics] = await Promise.all([
				contarOuvintesCdp(cdp, 'window'),
				contarOuvintesCdp(cdp, 'document'),
				contarOuvintesCdp(cdp, 'document.querySelector("[data-nav-superficie]")'),
				contarOuvintesCdp(cdp, 'document.querySelector("main [data-quarto-obras]")'),
				cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] })),
			]);
			const heap = metrics.metrics?.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
			const stats = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco());
			return { wL, dL, sL, lL, heapMb: Number((heap / (1024 * 1024)).toFixed(2)), stats };
		};

		await cdp.send('Performance.enable');
		// 1 ciclo de aquecimento por Obra antes da linha de base (descarta uploads únicos de geometria no 1º enquadramento)
		for (const slugAq of OBRAS) {
			await aproximarViaLista(page, slugAq);
		}
		await entrarViaLista(page, OBRAS[OBRAS.length - 1]);
		await page.goBack();
		await aguardarRotaPronta(page, '/');
		await aguardarAssentarNav(page, 'obra', OBRAS[OBRAS.length - 1]);
		await page.keyboard.press('Escape');
		await aguardarAssentarNav(page, 'quarto', null);
		await cdp.send('HeapProfiler.collectGarbage').catch(() => {});

		const base = await medirSnapshot();
		let falhasVolta = 0;
		const amostraFalhas = [];

		for (let i = 0; i < 20; i++) {
			const slug = OBRAS[i % OBRAS.length];
			// Aproximar via lista
			await aproximarViaLista(page, slug);
			// Entrar na Obra (usando Enter no item focado)
			await page.keyboard.press('Enter');
			await aguardarRotaPronta(page, `/obras/${slug}/`);

			// Voltar 1 nível -> Quarto com mesma Obra aproximada
			await page.goBack();
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'obra', slug);

			const checkVolta = await page.evaluate((esperado) => {
				const st = window.__wrNavegacao?.obterEstado();
				const ativo = document.activeElement;
				const focoSlug = ativo?.getAttribute?.('data-obra-link') ?? null;
				return {
					ativa: st?.ativa ?? false,
					nivel: st?.nivel ?? null,
					obra: st?.obraAtual ?? null,
					focoOk: focoSlug === esperado,
					focoSlug,
				};
			}, slug);

			// Teclado: Esc volta ao Quarto livre mantendo foco no item
			await page.keyboard.press('Escape');
			await aguardarAssentarNav(page, 'quarto', null);

			const checkEsc = await page.evaluate((esperado) => {
				const st = window.__wrNavegacao?.obterEstado();
				const focoSlug = document.activeElement?.getAttribute?.('data-obra-link') ?? null;
				return { nivel: st?.nivel ?? null, focoOk: focoSlug === esperado, focoSlug };
			}, slug);

			// Verificar que lista e setas continuam vivas (só a cada 5 ciclos para manter ritmo rápido)
			let setaOk = true;
			if (i % 5 === 4) {
				await page.keyboard.press('ArrowRight');
				await aguardarAssentarNav(page, 'obra', null);
				setaOk = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.nivel === 'obra');
				await page.keyboard.press('Escape');
				await aguardarAssentarNav(page, 'quarto', null);
			}

			if (!checkVolta.ativa || checkVolta.nivel !== 'obra' || checkVolta.obra !== slug || !checkVolta.focoOk || checkEsc.nivel !== 'quarto' || !checkEsc.focoOk || !setaOk) {
				falhasVolta++;
				if (amostraFalhas.length < 5) amostraFalhas.push({ i, slug, checkVolta, checkEsc, setaOk });
			}
		}

		await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
		const fim = await medirSnapshot();
		const heapDeltaMb = Number((fim.heapMb - base.heapMb).toFixed(2));
		const ouvintesEstaveis =
			fim.wL === base.wL && fim.dL === base.dL && fim.sL === base.sL && fim.lL === base.lL;
		const glEstavel =
			fim.stats?.contextoId === 1 &&
			fim.stats?.perdasContexto === 0 &&
			fim.stats?.geometries === base.stats?.geometries &&
			fim.stats?.textures === base.stats?.textures &&
			fim.stats?.programs === base.stats?.programs;

		const ok = falhasVolta === 0 && ouvintesEstaveis && glEstavel && heapDeltaMb <= 15;
		return { ok, base, fim, heapDeltaMb, ouvintesEstaveis, glEstavel, falhasVolta, amostraFalhas };
	} finally {
		await ctx.close();
	}
}

// =========================================================================
// ITEM C: link direto -> Quarto, recarregar aproximado, avançar, clique duplo,
//         Esc em cada nível, cancelar no meio, bfcache, aba oculta, rotação
// =========================================================================
async function testarItemC(browser, bucket) {
	const sub = {};

	const rodarSub = async (chave, fn) => {
		try {
			sub[chave] = await fn();
		} catch (err) {
			sub[chave] = { ok: false, erro: err?.message ?? String(err) };
		}
	};

	// c1: Link direto para Obra, depois Quarto: navegação viva sem splash
	await rodarSub('linkDireto', async () => {
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'c1-link-direto', bucket);
		try {
			await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
			// Espera preload ocioso do Quarto (ou até 6s)
			await page.waitForFunction(() => window.__wrRotas?.obterTelemetria()?.quartoPrecarregadoOcioso === true, undefined, { timeout: 6000 }).catch(() => {});
			await page.locator('a[data-voltar-quarto="1"]').click();
			await aguardarRotaPronta(page, '/');
			await dormir(400);

			const aposVolta = await page.evaluate(() => ({
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				temNavDom: Boolean(document.querySelector('[data-quarto-nav]')),
				navEstado: document.documentElement.dataset.navEstado ?? null,
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva ?? null,
				ctxId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? null,
			}));

			// Tentar aproximar e entrar via navegação viva!
			let aproximou = false;
			let entrou = false;
			if (aposVolta.temNavDom && aposVolta.navAtiva === '1') {
				try {
					await aproximarViaLista(page, 'pde');
					aproximou = await page.evaluate(
						() => document.querySelector('[data-quarto-nav]')?.dataset.navNivel === 'obra' && window.history.state?.wr?.obra === 'pde',
					);
					if (aproximou) {
						await entrarViaLista(page, 'pde');
						entrou = await page.evaluate(() => location.pathname === '/obras/pde/');
					}
				} catch {
					// falha capturada
				}
			}
			const ok =
				aposVolta.splashExec === 0 &&
				aposVolta.quartoAtivo &&
				aposVolta.temNavDom &&
				aposVolta.navEstado === 'pronta' &&
				aposVolta.navAtiva === '1' &&
				aproximou &&
				entrou;
			return { ok, aposVolta, aproximou, entrou };
		} finally {
			await ctx.close();
		}
	});

	// c2 + c3 + c4 + c5 + c6: recarregar aproximado, avançar, clique duplo, Esc em cada nível, cancelar no meio
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'c23456', bucket);
		try {
			await page.goto(`${URL_BASE}/bf-outro/`, { waitUntil: 'load' });
			await page.evaluate((u) => window.location.assign(u), `${URL_BASE}/?quarto=parado&gate`);
			await page.waitForLoadState('load');
			await aguardarQuartoENavProntos(page);

			await rodarSub('recarregarAproximado', async () => {
				await aproximarViaLista(page, 'pde');
				await page.reload({ waitUntil: 'load' });
				await aguardarQuartoENavProntos(page);
				const aposReload = await page.evaluate(() => ({
					nivel: window.__wrNavegacao?.obterEstado()?.nivel ?? null,
					ativa: window.__wrNavegacao?.obterEstado()?.ativa ?? false,
					hist: window.history.state?.wr ?? null,
				}));
				return {
					ok: aposReload.ativa && aposReload.nivel === 'quarto' && aposReload.hist?.nivel !== 'obra',
					aposReload,
				};
			});

			await rodarSub('avancar', async () => {
				let etapa = 'aproximar';
				try {
					await aproximarViaLista(page, 'setac2');
					etapa = 'entrar';
					await entrarViaLista(page, 'setac2');
					etapa = 'back1';
					await page.goBack();
					await aguardarRotaPronta(page, '/');
					await aguardarAssentarNav(page, 'obra', 'setac2');
					etapa = 'fwd1';
					await page.goForward();
					await aguardarRotaPronta(page, '/obras/setac2/');
					const fwd1 = await page.evaluate(() => ({ path: location.pathname, h1: document.querySelector('main h1')?.textContent?.trim() }));
					etapa = 'back2';
					await page.goBack();
					await aguardarRotaPronta(page, '/');
					await aguardarAssentarNav(page, 'obra', 'setac2');
					etapa = 'back3';
					await page.goBack();
					await aguardarAssentarNav(page, 'quarto', null);
					etapa = 'fwd2';
					await page.goForward();
					await aguardarAssentarNav(page, 'obra', 'setac2');
					const fwd2 = await page.evaluate(() => ({
						path: location.pathname,
						nivel: window.__wrNavegacao?.obterEstado()?.nivel,
						obra: window.__wrNavegacao?.obterEstado()?.obraAtual,
					}));
					etapa = 'fwd3';
					await page.goForward();
					await aguardarRotaPronta(page, '/obras/setac2/');
					const fwd3 = await page.evaluate(() => ({ path: location.pathname }));
					return {
						ok: fwd1.path === '/obras/setac2/' && fwd2.nivel === 'obra' && fwd2.obra === 'setac2' && fwd3.path === '/obras/setac2/',
						fwd1,
						fwd2,
						fwd3,
					};
				} catch (err) {
					const diag = await page.evaluate(() => ({
						href: location.href,
						hist: window.history.state,
						nav: window.__wrNavegacao?.obterEstado(),
						rotas: window.__wrRotas?.obterTelemetria(),
					})).catch(() => null);
					return { ok: false, etapa, erro: err?.message ?? String(err), diag };
				}
			});

			await rodarSub('escCadaNivel', async () => {
				if (new URL(page.url()).pathname !== '/obras/setac2/') {
					await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
					await aguardarQuartoENavProntos(page);
					await aproximarViaLista(page, 'setac2');
					await entrarViaLista(page, 'setac2');
				}
				await page.keyboard.press('Escape');
				await aguardarRotaPronta(page, '/');
				await aguardarAssentarNav(page, 'obra', 'setac2');
				const esc1 = await page.evaluate(() => ({
					path: location.pathname,
					nivel: window.__wrNavegacao?.obterEstado()?.nivel,
					obra: window.__wrNavegacao?.obterEstado()?.obraAtual,
				}));
				await page.keyboard.press('Escape');
				await aguardarAssentarNav(page, 'quarto', null);
				const esc2 = await page.evaluate(() => ({
					path: location.pathname,
					nivel: window.__wrNavegacao?.obterEstado()?.nivel,
					foco: document.activeElement?.getAttribute('data-obra-link'),
				}));
				await page.keyboard.press('Escape');
				await dormir(250);
				const esc3 = await page.evaluate(() => ({
					path: location.pathname,
					nivel: window.__wrNavegacao?.obterEstado()?.nivel,
				}));
				return {
					ok:
						esc1.path === '/' &&
						esc1.nivel === 'obra' &&
						esc1.obra === 'setac2' &&
						esc2.path === '/' &&
						esc2.nivel === 'quarto' &&
						esc2.foco === 'setac2' &&
						esc3.path === '/' &&
						esc3.nivel === 'quarto',
					esc1,
					esc2,
					esc3,
				};
			});

			await rodarSub('cliqueDuplo', async () => {
				await page.evaluate(() => {
					document.querySelector('[data-quarto-obras] a[data-obra-link="tracefarm"]')?.click();
				});
				await dormir(150);
				await page.evaluate(() => {
					document.querySelector('[data-quarto-obras] a[data-obra-link="clipes"]')?.click();
				});
				await aguardarAssentarNav(page, 'obra', 'clipes');
				const duploQuarto = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.obraAtual);

				await page.evaluate(() => {
					window.__wrRotas?.entrarNaObra('clipes');
				});
				await dormir(80);
				await page.evaluate(() => {
					window.__wrRotas?.entrarNaObra('pde');
				});
				await aguardarRotaPronta(page, '/obras/pde/');
				const duploRota = await page.evaluate(() => ({
					path: location.pathname,
					h1: document.querySelector('main h1')?.textContent?.trim(),
					inert: document.getElementById('wr-conteudo')?.inert ?? true,
				}));
				return {
					ok: duploQuarto === 'clipes' && duploRota.path === '/obras/pde/' && duploRota.h1 === 'PDE Solver Studio' && !duploRota.inert,
					duploQuarto,
					duploRota,
				};
			});

			await rodarSub('cancelarNoMeio', async () => {
				let etapa = 'setup';
				try {
					// c4 empurrou /obras/clipes/ e /obras/pde/; voltamos ao Quarto aproximado em clipes
					await page.goBack();
					await aguardarRotaPronta(page, '/obras/clipes/');
					await page.goBack();
					await aguardarRotaPronta(page, '/');
					await aguardarAssentarNav(page, 'obra', 'clipes');

					etapa = 'cancelIda';
					await page.evaluate(() => window.__wrRotas?.entrarNaObra('clipes'));
					await dormir(140);
					await page.goBack();
					await dormir(450);
					await aguardarRotaPronta(page, '/');
					const cancelIda = await page.evaluate(() => {
						const st = window.__wrNavegacao?.obterEstado();
						const h = document.querySelector('header');
						const btn = document.querySelector('[data-nav-voltar]');
						const canvas = document.querySelector('[data-palco]');
						return {
							path: location.pathname,
							ativa: st?.ativa ?? false,
							nivel: st?.nivel ?? null,
							obra: st?.obraAtual ?? null,
							mainInert: document.getElementById('wr-conteudo')?.inert ?? true,
							canvasOp: canvas ? Number(getComputedStyle(canvas).opacity) : 0,
							headerOp: h ? Number(getComputedStyle(h).opacity) : 0,
							voltarOp: btn ? Number(getComputedStyle(btn).opacity) : 0,
						};
					});

					etapa = 'cancelVolta:entrar';
					await entrarViaLista(page, 'clipes');
					etapa = 'cancelVolta:back-fwd';
					await page.evaluate(() => window.history.back());
					await dormir(100);
					await page.evaluate(() => window.history.forward());
					await dormir(450);
					etapa = 'cancelVolta:aguardar';
					await aguardarRotaPronta(page, '/obras/clipes/');
					const cancelVolta = await page.evaluate(() => {
						const t = window.__wrRotas?.obterTelemetria();
						const s = window.__wrRotas?.obterEstatisticasPalco();
						return {
							path: location.pathname,
							montada: t?.paginaMontada ?? false,
							mainInert: document.getElementById('wr-conteudo')?.inert ?? true,
							pausado: s?.pausado ?? false,
							navAtiva: window.__wrNavegacao?.obterEstado()?.ativa ?? false,
						};
					});
					return {
						ok:
							cancelIda.path === '/' &&
							cancelIda.ativa &&
							cancelIda.nivel === 'obra' &&
							cancelIda.obra === 'clipes' &&
							!cancelIda.mainInert &&
							cancelIda.canvasOp >= 0.99 &&
							cancelIda.headerOp >= 0.99 &&
							cancelIda.voltarOp >= 0.99 &&
							cancelVolta.path === '/obras/clipes/' &&
							cancelVolta.montada &&
							!cancelVolta.mainInert &&
							cancelVolta.pausado &&
							!cancelVolta.navAtiva,
						cancelIda,
						cancelVolta,
					};
				} catch (err) {
					const diag = await page.evaluate(() => ({
						href: location.href,
						hist: window.history.state,
						nav: window.__wrNavegacao?.obterEstado(),
						rotas: window.__wrRotas?.obterTelemetria(),
						hdrStyle: document.querySelector('header')?.getAttribute('style') ?? null,
						canvasOp: document.querySelector('[data-palco]')?.style.opacity ?? null,
						mainInert: document.getElementById('wr-conteudo')?.inert ?? null,
					})).catch(() => null);
					return { ok: false, etapa, erro: err?.message ?? String(err), diag };
				}
			});
		} finally {
			await ctx.close();
		}
	}

	// c7: bfcache
	await rodarSub('bfcache', async () => {
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'c7-bfcache', bucket);
		try {
			await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await page.evaluate(() => {
				window.__wrBfPersisted = 0;
				window.addEventListener('pageshow', (e) => {
					if (e.persisted) window.__wrBfPersisted++;
				});
			});
			const splash1 = await page.evaluate(() => window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0);
			await aproximarViaLista(page, 'tracefarm');
			await page.goto(`${URL_ALT}/bf-outro/`, { waitUntil: 'load' });
			await page.goBack({ waitUntil: 'commit' });
			await dormir(500);
			const aposBf = await page.evaluate(() => ({
				path: location.pathname,
				persisted: window.__wrBfPersisted ?? 0,
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva ?? null,
				navNivel: document.querySelector('[data-quarto-nav]')?.dataset.navNivel ?? null,
			}));
			await page.keyboard.press('Escape');
			await aguardarAssentarNav(page, 'quarto', null);
			const escPosBf = await page.evaluate(() => document.querySelector('[data-quarto-nav]')?.dataset.navNivel ?? null);
			return {
				ok:
					aposBf.path === '/' &&
					aposBf.persisted >= 1 &&
					aposBf.splashExec === splash1 &&
					aposBf.quartoAtivo &&
					aposBf.navAtiva === '1' &&
					escPosBf === 'quarto',
				aposBf,
				escPosBf,
			};
		} finally {
			await ctx.close();
		}
	});

	// c8: Aba oculta com Quarto vivo (em viagem) e com Exposição
	await rodarSub('abaOculta', async () => {
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		const cdp = await ctx.newCDPSession(page);
		anexarConsole(page, 'c8-aba-oculta', bucket);
		const ocultarAba = async () => {
			await cdp.send('Page.setWebLifecycleState', { state: 'hidden' }).catch(() => {});
			return page.evaluate(() => {
				Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
				Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
				document.dispatchEvent(new Event('visibilitychange'));
				return window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? -1;
			});
		};
		const mostrarAba = async () => {
			await page.evaluate(() => {
				delete document.hidden;
				delete document.visibilityState;
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await cdp.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
		};
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);

			// 1. Quarto vivo: inicia viagem para pde, confirma desenhos ativos, oculta aba -> 0 desenhos -> retoma e assenta
			const qQuartoIni = await page.evaluate(() => {
				const q0 = window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? -1;
				void window.__wrNavegacao?.aproximarObra('pde', false);
				return q0;
			});
			await dormir(160);
			const qQuartoAtivo = await ocultarAba();
			await dormir(350);
			const qQuartoOculto = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? -1);
			await mostrarAba();
			await aguardarAssentarNav(page, 'obra', 'pde');
			const qQuartoRetomado = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? -1);

			// 2. Exposição: entra em /obras/pde/, oculta aba -> 0 desenhos -> volta ao Quarto intacto
			await entrarViaLista(page, 'pde');
			const qExpAntes = await ocultarAba();
			await dormir(350);
			const qExpOculta = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? -1);
			await mostrarAba();
			await page.goBack();
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'obra', 'pde');
			const aposVolta = await page.evaluate(() => ({
				ativa: window.__wrNavegacao?.obterEstado()?.ativa ?? false,
				nivel: window.__wrNavegacao?.obterEstado()?.nivel ?? null,
				obra: window.__wrNavegacao?.obterEstado()?.obraAtual ?? null,
			}));
			return {
				ok:
					qQuartoAtivo > qQuartoIni &&
					qQuartoOculto === qQuartoAtivo &&
					qQuartoRetomado > qQuartoOculto &&
					qExpOculta === qExpAntes &&
					aposVolta.ativa &&
					aposVolta.nivel === 'obra' &&
					aposVolta.obra === 'pde',
				quartoVivo: { qQuartoIni, qQuartoAtivo, qQuartoOculto, qQuartoRetomado },
				exposicao: { qExpAntes, qExpOculta },
				aposVolta,
			};
		} finally {
			await ctx.close();
		}
	});

	// c10: navegacao.js falha na descida e retenta no mesmo clique que pula a chegada
	await rodarSub('retryNavNaDescida', async () => {
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		const localBucket = { erros: [], pageErrors: [] };
		anexarConsole(page, 'c10-retry-nav', localBucket);
		let tentativasNav = 0;
		await page.route('**/_astro/navegacao*.js*', async (route) => {
			tentativasNav += 1;
			if (tentativasNav === 1) {
				await route.abort('failed');
				return;
			}
			await route.continue();
		});
		try {
			await page.goto(`${URL_BASE}/?gate`, { waitUntil: 'load' });
			// Aguarda a descida iniciar e o 1º import de navegacao.js falhar
			await page.waitForFunction(
				() => document.documentElement.dataset.navEstado === 'indisponivel',
				undefined,
				{ timeout: 15000 },
			);
			const estadoAntesPulo = await page.evaluate(() => ({
				headerLogoPronta: document.documentElement.dataset.headerLogoPronta ?? null,
				navEstado: document.documentElement.dataset.navEstado ?? null,
			}));
			// 1 único clique para pular a chegada deve disparar o retry no mesmo clique
			await page.mouse.click(720, 450);
			let prontaNoMesmoClique = false;
			try {
				await page.waitForFunction(
					() =>
						document.documentElement.dataset.headerLogoPronta === '1' &&
						document.documentElement.dataset.navEstado === 'pronta' &&
						document.querySelector('[data-quarto-nav]')?.dataset.navAtiva === '1',
					undefined,
					{ timeout: 4500 },
				);
				prontaNoMesmoClique = true;
			} catch {
				prontaNoMesmoClique = false;
			}
			let interagiuOk = false;
			if (prontaNoMesmoClique) {
				await aproximarViaLista(page, 'tracefarm');
				interagiuOk = await page.evaluate(
					() => window.__wrNavegacao?.obterEstado()?.nivel === 'obra' && window.__wrNavegacao?.obterEstado()?.obraAtual === 'tracefarm',
				);
			}
			const navEstadoFinal = await page.evaluate(() => document.documentElement.dataset.navEstado ?? null);
			return {
				ok:
					localBucket.pageErrors.length === 0 &&
					estadoAntesPulo.headerLogoPronta !== '1' &&
					tentativasNav >= 2 &&
					prontaNoMesmoClique &&
					interagiuOk,
				tentativasNav,
				estadoAntesPulo,
				prontaNoMesmoClique,
				navEstadoFinal,
				interagiuOk,
				pageErrors: localBucket.pageErrors,
			};
		} finally {
			await ctx.close();
		}
	});

	// c9: Rotação na Exposição
	await rodarSub('rotacaoNaExposicao', async () => {
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'c9-rotacao', bucket);
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await page.click('[data-menu-obras-gatilho]');
			await raf2(page);
			await page.click('[data-menu-obra="tracefarm"]');
			await aguardarAssentarNav(page, 'obra', 'tracefarm');
			await entrarViaLista(page, 'tracefarm');

			await page.setViewportSize({ width: 844, height: 390 });
			await dormir(250);
			await page.goBack();
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'obra', 'tracefarm');

			if (SALVAR_CAPTURAS) {
				fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
				await page.screenshot({ path: path.join(CAPTURAS_DIR, '03-quarto-aproximado-844x390.png') });
			}

			const aposRot = await page.evaluate(() => {
				const canvas = document.querySelector('[data-palco]');
				const btn = document.querySelector('[data-nav-voltar]');
				const obrasBtn = document.querySelector('[data-menu-obras-gatilho]');
				const contatoBtn = document.querySelector('[data-navbar-contato]');
				const headerDiv = document.querySelector('header > div');
				const st = window.__wrNavegacao?.obterEstado();
				const rBtn = btn?.getBoundingClientRect();
				const rObras = obrasBtn?.getBoundingClientRect();
				const rContato = contatoBtn && getComputedStyle(contatoBtn).display !== 'none' ? contatoBtn.getBoundingClientRect() : null;
				return {
					w: canvas?.clientWidth ?? 0,
					h: canvas?.clientHeight ?? 0,
					nivel: st?.nivel ?? null,
					obra: st?.obraAtual ?? null,
					voltarX: rBtn ? Math.round(rBtn.left) : -1,
					headerPadLeft: headerDiv ? getComputedStyle(headerDiv).paddingLeft : '',
					rBtn: rBtn ? { left: rBtn.left, right: rBtn.right, top: rBtn.top, bottom: rBtn.bottom } : null,
					rObras: rObras ? { left: rObras.left, right: rObras.right, top: rObras.top, bottom: rObras.bottom } : null,
					rContato: rContato ? { left: rContato.left, right: rContato.right, top: rContato.top, bottom: rContato.bottom } : null,
				};
			});
			const overlapObras = areaIntersecao(aposRot.rBtn, aposRot.rObras);
			const overlapContato = areaIntersecao(aposRot.rBtn, aposRot.rContato);
			const overlap = overlapObras + overlapContato;
			return {
				ok:
					aposRot.w === 844 &&
					aposRot.h === 390 &&
					aposRot.nivel === 'obra' &&
					aposRot.obra === 'tracefarm' &&
					aposRot.rBtn !== null &&
					aposRot.rBtn.left >= 0 &&
					aposRot.rBtn.right <= 844 &&
					aposRot.rObras !== null &&
					aposRot.rBtn.right < aposRot.rObras.left &&
					(!aposRot.rContato || aposRot.rBtn.right < aposRot.rContato.left) &&
					overlap === 0,
				aposRot,
				overlap,
			};
		} finally {
			await ctx.close();
		}
	});

	return { ok: Object.values(sub).every((s) => s.ok), sub };
}

// =========================================================================
// ITEM D: Gestos durante a Passagem e com a Exposição aberta não fazem nada;
//         0 desenhos por segundo
// =========================================================================
async function testarItemD(browser, bucket) {
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();
	anexarConsole(page, 'item-d', bucket);
	try {
		await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
		await aguardarQuartoENavProntos(page);
		await aproximarViaLista(page, 'tracefarm');

		// 1. Disparar entrada em /obras/tracefarm/ e injetar gestos DURANTE a Passagem (saindo)
		const quadrosAntesIda = await page.evaluate(() => {
			const q0 = window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0;
			window.__wrRotas?.entrarNaObra('tracefarm');
			return q0;
		});
		await dormir(80);
		// Gestos no meio da Passagem de ida: wheel, pointer drag, ArrowRight, Escape, clique em Voltar
		await page.mouse.move(720, 450);
		await page.mouse.down();
		await page.mouse.move(580, 420, { steps: 3 });
		await page.mouse.up();
		await page.mouse.wheel(0, 180);
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('Escape');
		const duranteIda = await page.evaluate(() => ({
			navAtiva: window.__wrNavegacao?.obterEstado()?.ativa ?? false,
			navEmViagem: window.__wrNavegacao?.obterEstado()?.emViagem ?? false,
			obraAtual: window.__wrNavegacao?.obterEstado()?.obraAtual ?? null,
			quadros: window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0,
		}));

		await aguardarRotaPronta(page, '/obras/tracefarm/');
		const quadrosFimIda = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);

		if (SALVAR_CAPTURAS) {
			fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
			await page.screenshot({ path: path.join(CAPTURAS_DIR, '04-exposicao-tracefarm-1440x900.png') });
		}

		// 2. Com Exposição aberta: gestos + espera de 600 ms -> 0 desenhos/s
		const quadrosExp0 = quadrosFimIda;
		await page.mouse.move(720, 450);
		await page.mouse.down();
		await page.mouse.move(500, 350, { steps: 3 });
		await page.mouse.up();
		await page.mouse.wheel(0, 180);
		await page.keyboard.press('ArrowRight');
		await dormir(600);
		const aposExp = await page.evaluate(() => ({
			path: location.pathname,
			quadros: window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0,
			pausado: window.__wrRotas?.obterEstatisticasPalco()?.pausado ?? false,
			navAtiva: window.__wrNavegacao?.obterEstado()?.ativa ?? false,
		}));

		// 3. Durante a Passagem de VOLTA: injetar gestos no meio do fade-in (~320 ms)
		await page.goBack();
		await dormir(320);
		await page.mouse.wheel(0, 180);
		await page.keyboard.press('ArrowRight');
		await page.mouse.move(720, 450);
		await page.mouse.down();
		await page.mouse.move(540, 420, { steps: 3 });
		await page.mouse.up();
		const duranteVolta = await page.evaluate(() => ({
			navAtiva: window.__wrNavegacao?.obterEstado()?.ativa ?? false,
			navEmViagem: window.__wrNavegacao?.obterEstado()?.emViagem ?? false,
			obraAtual: window.__wrNavegacao?.obterEstado()?.obraAtual ?? null,
		}));

		await aguardarRotaPronta(page, '/');
		await aguardarAssentarNav(page, 'obra', 'tracefarm');
		const aposVolta = await page.evaluate(() => ({
			path: location.pathname,
			ativa: window.__wrNavegacao?.obterEstado()?.ativa ?? false,
			nivel: window.__wrNavegacao?.obterEstado()?.nivel ?? null,
			obraAtual: window.__wrNavegacao?.obterEstado()?.obraAtual ?? null,
		}));

		// Parado no Quarto após assentar: 0 desenhos/s
		const qParado0 = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);
		await dormir(600);
		const qParado1 = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0);

		const deltaIda = quadrosFimIda - quadrosAntesIda;
		const deltaExp = aposExp.quadros - quadrosExp0;
		const deltaParado = qParado1 - qParado0;

		const ok =
			!duranteIda.navAtiva &&
			!duranteIda.navEmViagem &&
			deltaIda === 0 &&
			aposExp.path === '/obras/tracefarm/' &&
			aposExp.pausado &&
			!aposExp.navAtiva &&
			deltaExp === 0 &&
			!duranteVolta.navAtiva &&
			!duranteVolta.navEmViagem &&
			aposVolta.path === '/' &&
			aposVolta.ativa &&
			aposVolta.nivel === 'obra' &&
			aposVolta.obraAtual === 'tracefarm' &&
			deltaParado === 0;

		return {
			ok,
			duranteIda,
			deltaIda,
			aposExp,
			deltaExp,
			duranteVolta,
			aposVolta,
			deltaParado,
		};
	} finally {
		await ctx.close();
	}
}

// =========================================================================
// ITEM E: Botão Voltar da Q4 com header transparente nos 3 tamanhos + esmaecimento na troca
// =========================================================================
async function testarItemE(browser, bucket) {
	const viewports = [
		{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
		{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
	];
	const detalhes = {};

	for (const vp of viewports) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		anexarConsole(page, `e-${vp.id}`, bucket);
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await aproximarViaLista(page, 'tracefarm');

			const geometria = await page.evaluate(() => {
				const header = document.querySelector('header');
				const link = header?.querySelector('a');
				const logo = header?.querySelector('[data-splash-alvo]');
				const nome = link?.querySelector('span:last-child');
				const voltar = document.querySelector('[data-nav-voltar]');
				const barra = document.querySelector('[data-nav-barra-movel]');
				const rect = (el) => {
					if (!el) return null;
					const r = el.getBoundingClientRect();
					return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
				};
				const csH = header ? getComputedStyle(header) : null;
				const csV = voltar ? getComputedStyle(voltar) : null;
				const csB = barra ? getComputedStyle(barra) : null;
				return {
					headerBg: csH?.backgroundColor ?? '',
					headerBorder: csH?.borderBottomColor ?? '',
					voltarVis: voltar?.dataset.visivel ?? null,
					voltarOp: csV ? Number(csV.opacity) : 0,
					barraHidden: barra?.hidden ?? true,
					barraOp: csB ? Number(csB.opacity) : 0,
					rLink: rect(link),
					rLogo: rect(logo),
					rNome: rect(nome),
					rVoltar: rect(voltar),
					rBarra: barra && !barra.hidden ? rect(barra) : null,
				};
			});

			const ovLink = areaIntersecao(geometria.rVoltar, geometria.rLink);
			const ovLogo = areaIntersecao(geometria.rVoltar, geometria.rLogo);
			const ovNome = areaIntersecao(geometria.rVoltar, geometria.rNome);
			const ovBarraVoltar = vp.isMobile ? areaIntersecao(geometria.rBarra, geometria.rVoltar) : 0;
			const ovBarraLink = vp.isMobile ? areaIntersecao(geometria.rBarra, geometria.rLink) : 0;

			// Amostrar opacidade quadro a quadro durante Passagem de IDA e VOLTA (inclui barra móvel)
			const iniciarAmostragem = () =>
				page.evaluate(() => {
					window.__wrAmostrasE = [];
					window.__wrAmostrarEAtivo = true;
					const coletar = () => {
						if (!window.__wrAmostrarEAtivo) return;
						const btn = document.querySelector('[data-nav-voltar]');
						const barra = document.querySelector('[data-nav-barra-movel]');
						const nav = document.querySelector('[data-quarto-nav]');
						const hdr = document.querySelector('header');
						const canvas = document.querySelector('[data-palco]');
						const hdrOp = hdr ? Number(getComputedStyle(hdr).opacity) : 0;
						const btnOwn = btn ? Number(getComputedStyle(btn).opacity) : 0;
						const barraOwn = barra ? Number(getComputedStyle(barra).opacity) : 0;
						window.__wrAmostrasE.push({
							t: Math.round(performance.now()),
							navHidden: nav?.hidden ?? true,
							btnVis: btn?.dataset.visivel ?? '0',
							btnOp: Number((btnOwn * hdrOp).toFixed(4)),
							barraHidden: barra?.hidden ?? true,
							barraOp: Number((barraOwn * hdrOp).toFixed(4)),
							hdrOp,
							canvasOp: canvas ? Number(getComputedStyle(canvas).opacity) : 0,
						});
						requestAnimationFrame(coletar);
					};
					requestAnimationFrame(coletar);
				});

			const pararAmostragem = () =>
				page.evaluate(() => {
					window.__wrAmostrarEAtivo = false;
					return window.__wrAmostrasE ?? [];
				});

			await iniciarAmostragem();
			await page.evaluate(() => window.__wrRotas?.entrarNaObra('tracefarm'));
			await aguardarRotaPronta(page, '/obras/tracefarm/');
			const amostrasIda = await pararAmostragem();

			// Na ida, enquanto header/canvas caem de 1 para 0, o botão Voltar e a barra móvel devem esmaecer junto
			const interIda = amostrasIda.filter((a) => !a.navHidden && a.btnOp > 0.05 && a.btnOp < 0.95);
			const travadoIda = amostrasIda.some((a) => !a.navHidden && a.hdrOp < 0.5 && a.btnOp > 0.8);
			const interIdaBarra = amostrasIda.filter((a) => !a.navHidden && !a.barraHidden && a.barraOp > 0.05 && a.barraOp < 0.95);
			const travadoIdaBarra = amostrasIda.some((a) => !a.navHidden && !a.barraHidden && a.hdrOp < 0.5 && a.barraOp > 0.8);

			await iniciarAmostragem();
			await page.goBack();
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'obra', 'tracefarm');
			const amostrasVolta = await pararAmostragem();

			const interVolta = amostrasVolta.filter((a) => !a.navHidden && a.btnOp > 0.05 && a.btnOp < 0.95);
			const saltoVolta = amostrasVolta.some((a) => !a.navHidden && a.hdrOp < 0.5 && a.btnOp > 0.8);
			const interVoltaBarra = amostrasVolta.filter((a) => !a.navHidden && !a.barraHidden && a.barraOp > 0.05 && a.barraOp < 0.95);
			const saltoVoltaBarra = amostrasVolta.some((a) => !a.navHidden && !a.barraHidden && a.hdrOp < 0.5 && a.barraOp > 0.8);
			const repousoFinal = await page.evaluate(() => {
				const btn = document.querySelector('[data-nav-voltar]');
				const barra = document.querySelector('[data-nav-barra-movel]');
				const hdr = document.querySelector('header');
				return {
					btnOp: btn ? Number(getComputedStyle(btn).opacity) : 0,
					btnInlineOp: btn?.style.opacity ?? '',
					barraHidden: barra?.hidden ?? true,
					barraOp: barra ? Number(getComputedStyle(barra).opacity) : 0,
					barraInlineOp: barra?.style.opacity ?? '',
					hdrStyle: hdr?.getAttribute('style') ?? null,
				};
			});

			// Com Obra aproximada, a régua deslizante móvel recolhe e dá lugar ao Voltar (sem sobreposição)
			const barraOk = geometria.barraHidden && repousoFinal.barraHidden;

			const ok =
				geometria.headerBg === 'rgba(0, 0, 0, 0)' &&
				geometria.voltarVis === '1' &&
				geometria.voltarOp >= 0.99 &&
				ovLink === 0 &&
				ovLogo === 0 &&
				ovNome === 0 &&
				interIda.length >= 2 &&
				!travadoIda &&
				interVolta.length >= 2 &&
				!saltoVolta &&
				repousoFinal.btnOp >= 0.99 &&
				repousoFinal.btnInlineOp === '' &&
				repousoFinal.hdrStyle === null &&
				barraOk;

			detalhes[vp.id] = {
				ok,
				barraOk,
				geometria: {
					headerBg: geometria.headerBg,
					voltarVis: geometria.voltarVis,
					barraHidden: geometria.barraHidden,
					ovLink,
					ovLogo,
					ovNome,
					ovBarraVoltar,
					ovBarraLink,
					rLink: geometria.rLink,
					rVoltar: geometria.rVoltar,
					rBarra: geometria.rBarra,
				},
				esmaecimento: {
					totalIda: amostrasIda.length,
					interIda: interIda.length,
					travadoIda,
					interIdaBarra: interIdaBarra.length,
					travadoIdaBarra,
					totalVolta: amostrasVolta.length,
					interVolta: interVolta.length,
					saltoVolta,
					interVoltaBarra: interVoltaBarra.length,
					saltoVoltaBarra,
					repousoFinal,
				},
			};
		} finally {
			await ctx.close();
		}
	}

	return { ok: Object.values(detalhes).every((d) => d.ok), detalhes };
}

// =========================================================================
// ITEM F: Sem Navigation API e sem JS
// =========================================================================
async function testarItemF(browser, bucket) {
	// f1: Sem Navigation API
	let semApi;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await ctx.addInitScript(() => {
			try {
				Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
			} catch {
				// @ts-ignore
				delete window.navigation;
			}
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'f1-sem-nav-api', bucket);
		try {
			await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const home1 = await page.evaluate(() => ({
				modo: window.__wrRotas?.obterTelemetria()?.modoAtivo ?? null,
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
			}));
			await aproximarViaLista(page, 'tracefarm');
			await Promise.all([
				page.waitForURL((u) => u.pathname === '/obras/tracefarm/', { timeout: 10000 }),
				page.evaluate(() => {
					const a = document.querySelector('[data-quarto-obras] a[data-obra-link="tracefarm"]');
					a?.click();
				}),
			]);
			await page.waitForLoadState('load');
			const obra = await page.evaluate(() => {
				const main = document.querySelector('main');
				const h1 = main?.querySelector('h1');
				const h1r = h1?.getBoundingClientRect();
				const hdr = document.querySelector('body > header');
				const voltar = main?.querySelector('a[data-voltar-quarto="1"]');
				const vr = voltar?.getBoundingClientRect();
				return {
					path: location.pathname,
					modo: window.__wrRotas?.obterTelemetria()?.modoAtivo ?? null,
					titulo: document.title,
					obraId: main?.dataset.obraId ?? null,
					tfProduto: main?.dataset.tfProduto ?? null,
					h1: h1?.textContent?.trim() ?? '',
					h1Visivel: Boolean(h1r && h1r.width > 20 && h1r.height > 16),
					headerWrOculto: Boolean(hdr && getComputedStyle(hdr).display === 'none'),
					voltarVisivel: Boolean(vr && vr.width > 20 && vr.height > 20),
				};
			});
			await Promise.all([
				page.waitForURL((u) => u.pathname === '/', { timeout: 10000 }),
				page.locator('a[data-voltar-quarto="1"]').click(),
			]);
			await page.waitForLoadState('load');
			await aguardarQuartoENavProntos(page);
			const volta = await page.evaluate(() => ({
				path: location.pathname,
				puladaPorVolta: window.__wrSplashPuladaPorVolta === true,
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva ?? null,
			}));
			semApi = {
				ok:
					home1.modo === 'carga' &&
					home1.splashExec === 1 &&
					obra.path === '/obras/tracefarm/' &&
					obra.modo === 'carga' &&
					obra.obraId === 'tracefarm' &&
					obra.tfProduto === '1' &&
					obra.titulo.includes('TraceFarm') &&
					obra.h1Visivel &&
					obra.headerWrOculto &&
					obra.voltarVisivel &&
					volta.path === '/' &&
					volta.puladaPorVolta &&
					volta.splashExec === 0 &&
					volta.navAtiva === '1',
				home1,
				obra,
				volta,
			};
		} finally {
			await ctx.close();
		}
	}

	// f2: Sem JS
	let semJs;
	{
		const ctx = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			javaScriptEnabled: false,
		});
		const page = await ctx.newPage();
		try {
			await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			const home = await page.evaluate(() => ({
				h1: document.querySelector('main h1')?.textContent?.trim(),
				links: document.querySelectorAll('[data-quarto-obras] a[href^="/obras/"]').length,
				navDisplay: getComputedStyle(document.querySelector('[data-quarto-nav]')).display,
			}));
			await Promise.all([
				page.waitForURL((u) => u.pathname === '/obras/tracefarm/'),
				page.locator('[data-quarto-obras] a[href="/obras/tracefarm/"]').click(),
			]);
			const obra = await page.evaluate(() => {
				const main = document.querySelector('main');
				const h1 = main?.querySelector('h1');
				const h1r = h1?.getBoundingClientRect();
				const hdr = document.querySelector('body > header');
				const voltar = main?.querySelector('a[data-voltar-quarto="1"]');
				const vr = voltar?.getBoundingClientRect();
				return {
					path: location.pathname,
					titulo: document.title,
					obraId: main?.dataset.obraId ?? null,
					tfProduto: main?.dataset.tfProduto ?? null,
					h1: h1?.textContent?.trim() ?? '',
					h1Visivel: Boolean(h1r && h1r.width > 20 && h1r.height > 16),
					headerWrOculto: Boolean(hdr && getComputedStyle(hdr).display === 'none'),
					voltarVisivel: Boolean(vr && vr.width > 20 && vr.height > 20),
				};
			});
			await Promise.all([
				page.waitForURL((u) => u.pathname === '/'),
				page.locator('a[data-voltar-quarto="1"]').click(),
			]);
			const voltou = new URL(page.url()).pathname === '/';
			semJs = {
				ok:
					home.h1 === 'WhiteRoom' &&
					home.links === 4 &&
					home.navDisplay === 'none' &&
					obra.obraId === 'tracefarm' &&
					obra.tfProduto === '1' &&
					obra.titulo.includes('TraceFarm') &&
					obra.h1Visivel &&
					obra.headerWrOculto &&
					obra.voltarVisivel &&
					voltou,
				home,
				obra,
				voltou,
			};
		} finally {
			await ctx.close();
		}
	}

	return { ok: semApi.ok && semJs.ok, semApi, semJs };
}

// =========================================================================
// ITEM G (Item 1): Esc e Voltar durante Passagem (0, 40, 120, 240, 400 ms;
//                  2x e 3x; ida e volta; 3 tamanhos; 4 Obras; próximo Esc desce 1)
// =========================================================================
async function testarItemG(browser, bucket) {
	const viewports = [
		{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
		{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
	];
	const atrasos = [0, 40, 120, 240, 400];

	// Matriz completa: em 1440x900 cobre TODOS os 5 tempos x {Esc,Voltar} x {2,3} x {volta,ida} (ciclando 4 Obras);
	// em 390x844 e 844x390 cobre todas as 4 Obras, todos os 5 tempos, Esc e Voltar, 2x e 3x, ida e volta.
	const cenariosPorVp = (vpId) => {
		if (vpId === '1440x900') {
			const lista = [];
			let oi = 0;
			for (const dir of ['volta', 'ida']) {
				for (const gatilho of ['esc', 'voltar']) {
					for (const dt of atrasos) {
						const vezes = (oi % 2 === 0) ? 2 : 3;
						const obra = OBRAS[oi % OBRAS.length];
						lista.push({ dir, gatilho, dt, vezes, obra });
						oi++;
					}
				}
			}
			// Garante explicitamente 3x nos tempos críticos em volta (0, 40, 120, 240, 400) com Esc e Voltar
			lista.push({ dir: 'volta', gatilho: 'esc', dt: 40, vezes: 3, obra: 'clipes' });
			lista.push({ dir: 'volta', gatilho: 'voltar', dt: 120, vezes: 3, obra: 'pde' });
			lista.push({ dir: 'ida', gatilho: 'voltar', dt: 40, vezes: 3, obra: 'setac2' });
			return lista;
		}
		// Mobile (retrato e paisagem): 4 Obras, 5 tempos, ida e volta, Esc e Voltar, 2x e 3x
		return [
			{ dir: 'volta', gatilho: 'esc', dt: 0, vezes: 2, obra: 'tracefarm' },
			{ dir: 'volta', gatilho: 'voltar', dt: 40, vezes: 3, obra: 'clipes' },
			{ dir: 'volta', gatilho: 'esc', dt: 120, vezes: 3, obra: 'pde' },
			{ dir: 'volta', gatilho: 'voltar', dt: 240, vezes: 2, obra: 'setac2' },
			{ dir: 'volta', gatilho: 'esc', dt: 400, vezes: 2, obra: 'tracefarm' },
			{ dir: 'ida', gatilho: 'esc', dt: 120, vezes: 3, obra: 'clipes' },
			{ dir: 'ida', gatilho: 'voltar', dt: 40, vezes: 2, obra: 'pde' },
			{ dir: 'ida', gatilho: 'voltar', dt: 240, vezes: 3, obra: 'setac2' },
		];
	};

	const disparar = async (page, gatilho) => {
		if (gatilho === 'esc') {
			await page.keyboard.press('Escape');
		} else {
			await page.evaluate(() => window.history.back());
		}
	};

	const detalhes = {};
	let totalCasos = 0;
	let totalFalhas = 0;

	for (const vp of viewports) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		anexarConsole(page, `g-${vp.id}`, bucket);
		const falhasVp = [];
		const cenarios = cenariosPorVp(vp.id);

		try {
			for (const c of cenarios) {
				totalCasos++;
				// Começa com pilha limpa: /bf-outro/ -> /?quarto=parado&gate (quarto) -> obra aproximada
				await page.goto(`${URL_BASE}/bf-outro/`, { waitUntil: 'load' });
				await page.evaluate((u) => window.location.assign(u), `${URL_BASE}/?quarto=parado&gate`);
				await page.waitForLoadState('load');
				await aguardarQuartoENavProntos(page);
				await page.evaluate((id) => window.__wrNavegacao?.aproximarObra(id, true), c.obra);
				await aguardarAssentarNav(page, 'obra', c.obra);

				try {
					if (c.dir === 'volta') {
						// Entra na Exposição primeiro e assenta
						await page.evaluate((id) => window.__wrRotas?.entrarNaObra(id), c.obra);
						await aguardarRotaPronta(page, `/obras/${c.obra}/`);

						// 1º pedido inicia a Passagem de volta
						await disparar(page, c.gatilho);
						if (c.dt > 0) await dormir(c.dt);
						// Pedidos extras (2x ou 3x total) durante a Passagem de volta
						for (let k = 1; k < c.vezes; k++) {
							await disparar(page, c.gatilho);
							if (k + 1 < c.vezes) await dormir(25);
						}

						await aguardarRotaPronta(page, '/');
						await aguardarAssentarNav(page, 'obra', c.obra);
						const aposPassagem = await page.evaluate(() => ({
							path: location.pathname,
							hist: window.history.state?.wr ?? null,
							nav: window.__wrNavegacao?.obterEstado() ?? null,
						}));

						// Próximo Esc com Passagem acabada deve descer exatamente 1 nível (obra -> quarto)
						await page.keyboard.press('Escape');
						await aguardarAssentarNav(page, 'quarto', null);
						const aposProximoEsc = await page.evaluate(() => ({
							path: location.pathname,
							hist: window.history.state?.wr ?? null,
							nivel: window.__wrNavegacao?.obterEstado()?.nivel ?? null,
						}));

						const casoOk =
							aposPassagem.path === '/' &&
							aposPassagem.hist?.nivel === 'obra' &&
							aposPassagem.hist?.obra === c.obra &&
							aposPassagem.nav?.nivel === 'obra' &&
							aposPassagem.nav?.obraAtual === c.obra &&
							aposProximoEsc.path === '/' &&
							aposProximoEsc.nivel === 'quarto' &&
							aposProximoEsc.hist?.nivel === 'quarto';

						if (!casoOk) {
							totalFalhas++;
							falhasVp.push({ ...c, aposPassagem, aposProximoEsc });
						}
					} else {
						// Direção IDA: dispara entrada na Obra
						await page.evaluate((id) => window.__wrRotas?.entrarNaObra(id), c.obra);
						if (c.dt > 0) await dormir(c.dt);
						for (let k = 0; k < c.vezes; k++) {
							await disparar(page, c.gatilho);
							if (k + 1 < c.vezes) await dormir(25);
						}

						if (c.gatilho === 'esc') {
							// Esc durante Passagem de ida é ignorado -> conclui em /obras/<obra>/; próximo Esc desce 1 nível (para / com obra aproximada)
							await aguardarRotaPronta(page, `/obras/${c.obra}/`);
							const aposPassagem = await page.evaluate(() => ({
								path: location.pathname,
								h1: document.querySelector('main h1')?.textContent?.trim() ?? '',
							}));
							await page.keyboard.press('Escape');
							await aguardarRotaPronta(page, '/');
							await aguardarAssentarNav(page, 'obra', c.obra);
							const aposProximoEsc = await page.evaluate(() => ({
								path: location.pathname,
								hist: window.history.state?.wr ?? null,
								nivel: window.__wrNavegacao?.obterEstado()?.nivel ?? null,
								obra: window.__wrNavegacao?.obterEstado()?.obraAtual ?? null,
							}));
							const casoOk =
								aposPassagem.path === `/obras/${c.obra}/` &&
								aposProximoEsc.path === '/' &&
								aposProximoEsc.nivel === 'obra' &&
								aposProximoEsc.obra === c.obra &&
								aposProximoEsc.hist?.nivel === 'obra' &&
								aposProximoEsc.hist?.obra === c.obra;
							if (!casoOk) {
								totalFalhas++;
								falhasVp.push({ ...c, aposPassagem, aposProximoEsc });
							}
						} else {
							// Voltar (history.back) 2x/3x durante Passagem de ida: 1º cancela ida para / (obra aproximada), extras NÃO descem para quarto nem saem do site
							await aguardarRotaPronta(page, '/');
							await aguardarAssentarNav(page, 'obra', c.obra);
							const aposPassagem = await page.evaluate(() => ({
								path: location.pathname,
								hist: window.history.state?.wr ?? null,
								nav: window.__wrNavegacao?.obterEstado() ?? null,
							}));
							await page.keyboard.press('Escape');
							await aguardarAssentarNav(page, 'quarto', null);
							const aposProximoEsc = await page.evaluate(() => ({
								path: location.pathname,
								hist: window.history.state?.wr ?? null,
								nivel: window.__wrNavegacao?.obterEstado()?.nivel ?? null,
							}));
							const casoOk =
								aposPassagem.path === '/' &&
								aposPassagem.hist?.nivel === 'obra' &&
								aposPassagem.hist?.obra === c.obra &&
								aposPassagem.nav?.nivel === 'obra' &&
								aposPassagem.nav?.obraAtual === c.obra &&
								aposProximoEsc.path === '/' &&
								aposProximoEsc.nivel === 'quarto' &&
								aposProximoEsc.hist?.nivel === 'quarto';
							if (!casoOk) {
								totalFalhas++;
								falhasVp.push({ ...c, aposPassagem, aposProximoEsc });
							}
						}
					}
				} catch (err) {
					totalFalhas++;
					const diag = await page
						.evaluate(() => ({
							href: location.href,
							hist: window.history.state,
							nav: window.__wrNavegacao?.obterEstado(),
							rotas: window.__wrRotas?.obterTelemetria(),
							wrPassagem: document.documentElement.dataset.wrPassagem ?? null,
						}))
						.catch(() => null);
					falhasVp.push({ ...c, erro: err?.message ?? String(err), diag });
				}
			}
			detalhes[vp.id] = { ok: falhasVp.length === 0, casos: cenarios.length, falhas: falhasVp.length, amostraFalhas: falhasVp.slice(0, 6) };
		} finally {
			await ctx.close();
		}
	}

	return { ok: totalFalhas === 0, totalCasos, totalFalhas, detalhes };
}

// =========================================================================
// ITEM H (Item 4): Ordem única Tab (OBRAS_LANCAMENTO) === Setas (COMPOSICAO_C)
//                  + lista sem JS + foco de volta da Obra
// =========================================================================
async function testarItemH(browser, bucket) {
	const esperado = ['tracefarm', 'clipes', 'pde', 'setac2'];
	// 1. Com JS: Tab vs Setas + foco na volta da Exposição
	let comJs;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'h-ordem-unica', bucket);
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);

			const ordemDom = await page.evaluate(() =>
				Array.from(document.querySelectorAll('[data-quarto-obras] a[data-obra-link]')).map((a) => a.getAttribute('data-obra-link')),
			);
			const ordemMenu = await page.evaluate(() =>
				Array.from(document.querySelectorAll('[data-menu-obras-lista] a[data-menu-obra]')).map((a) => a.getAttribute('data-menu-obra')),
			);

			const ordemTab = [];
			for (let i = 0; i < 12 && ordemTab.length < 4; i++) {
				await page.keyboard.press('Tab');
				const id = await page.evaluate(() => document.activeElement?.getAttribute?.('data-obra-link') ?? null);
				if (id) ordemTab.push(id);
			}

			// Setas a partir do Quarto livre: 4 ArrowRight percorrem as 4 Obras na ordem visual
			await page.evaluate(() => (document.activeElement)?.blur?.());
			const ordemSetas = [];
			for (let i = 0; i < 4; i++) {
				await page.keyboard.press('ArrowRight');
				await aguardarAssentarNav(page, 'obra', null);
				const id = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.obraAtual ?? null);
				if (id) ordemSetas.push(id);
			}

			// Entra em clipes e volta: foco deve retornar em a[data-obra-link="clipes"]
			await page.keyboard.press('Escape');
			await aguardarAssentarNav(page, 'quarto', null);
			await aproximarViaLista(page, 'clipes');
			await entrarViaLista(page, 'clipes');
			await page.goBack();
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'obra', 'clipes');
			const focoVolta = await page.evaluate(() => document.activeElement?.getAttribute?.('data-obra-link') ?? null);

			comJs = {
				ok:
					ordemDom.join(',') === esperado.join(',') &&
					ordemMenu.join(',') === esperado.join(',') &&
					ordemTab.join(',') === esperado.join(',') &&
					ordemSetas.join(',') === esperado.join(',') &&
					ordemTab.join(',') === ordemSetas.join(',') &&
					focoVolta === 'clipes',
				ordemDom,
				ordemMenu,
				ordemTab,
				ordemSetas,
				focoVolta,
			};
		} finally {
			await ctx.close();
		}
	}

	// 2. Sem JS: lista HTML e Menu de Obras preservam exatamente a mesma ordem visual
	let semJs;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
		const page = await ctx.newPage();
		try {
			await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			const ordemSemJs = await page.evaluate(() =>
				Array.from(document.querySelectorAll('[data-quarto-obras] a[data-obra-link]')).map((a) => a.getAttribute('data-obra-link')),
			);
			const ordemMenuSemJs = await page.evaluate(() =>
				Array.from(document.querySelectorAll('[data-menu-obras-lista] a[data-menu-obra]')).map((a) => a.getAttribute('data-menu-obra')),
			);
			semJs = {
				ok: ordemSemJs.join(',') === esperado.join(',') && ordemMenuSemJs.join(',') === esperado.join(','),
				ordemSemJs,
				ordemMenuSemJs,
			};
		} finally {
			await ctx.close();
		}
	}

	// 3. Item 2d: IDS_OBRAS_LANCAMENTO (medidas.ts) e OBRAS_LANCAMENTO (q3-rodada.mjs) derivam da ordem única
	const medidasTxt = fs.readFileSync(path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'vitrines', 'medidas.ts'), 'utf8');
	const q3Txt = fs.readFileSync(path.join(ROOT_DIR, 'tools', 'gauntlet', 'q3-rodada.mjs'), 'utf8');
	const medidasHardcodedAntiga = /IDS_OBRAS_LANCAMENTO[^=\n]*=\s*\[\s*'tracefarm'\s*,\s*'pde'/.test(medidasTxt);
	const medidasDeriva = /IDS_OBRAS_LANCAMENTO[^=\n]*=\s*ESPECIFICACOES_OBRAS\.filter/.test(medidasTxt);
	const ordemEspecificacoes = [...medidasTxt.matchAll(/id:\s*'([a-z0-9]+)'[\s\S]{0,160}?tipo:\s*'obra'[\s\S]{0,80}?futura:\s*false/g)].map(
		(m) => m[1],
	);
	const q3HardcodedAntiga = /const\s+OBRAS_LANCAMENTO\s*=\s*\[\s*'tracefarm'\s*,\s*'pde'/.test(q3Txt);
	const q3Deriva = !q3HardcodedAntiga && /composicao\.ts/.test(q3Txt);
	const fontesUnicas = {
		ok:
			!medidasHardcodedAntiga &&
			medidasDeriva &&
			ordemEspecificacoes.join(',') === esperado.join(',') &&
			!q3HardcodedAntiga &&
			q3Deriva,
		medidasHardcodedAntiga,
		medidasDeriva,
		ordemEspecificacoes,
		q3HardcodedAntiga,
		q3Deriva,
	};

	return { ok: comJs.ok && semJs.ok && fontesUnicas.ok, esperado, comJs, semJs, fontesUnicas };
}

// =========================================================================
// ITEM I (Parte 3): Resíduos 2a/2b + Roteiro misto Q6+Q4+Q5 (menu, porta,
//                   Voltar, Esc, frase e Passagem, 20 voltas, link direto
//                   /contato/, 404 e volta, 4 viewports + 4 capturas)
// =========================================================================
async function testarItemI(browser, bucket) {
	// i1 (2a): 3G antes de navbar.*.js carregar no Quarto com Obra aproximada ->
	// 1º Esc fecha só o menu e NÃO vaza para teclado.ts; 2º Esc sai da Obra.
	let escPreNavbarQuarto;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'i1-esc-pre-navbar', bucket);
		let liberar = null;
		const prom = new Promise((r) => {
			liberar = r;
		});
		let interceptou = false;
		await page.route('**/_astro/navbar*.js', async (route) => {
			interceptou = true;
			await prom;
			await route.continue().catch(() => {});
		});
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await aproximarViaLista(page, 'tracefarm');
			await page.click('[data-menu-obras-gatilho]');
			await raf2(page);
			await page.keyboard.press('Escape');
			await page.waitForTimeout(260);
			const apos1 = await page.evaluate(() => {
				const st = window.__wrNavegacao?.obterEstado();
				return {
					menuFechado: !document.querySelector('[data-menu-obras]')?.hasAttribute('open'),
					nivel: st?.nivel ?? null,
					obra: st?.obraAtual ?? null,
					emMovimento: Boolean(st?.emMovimento),
					focoNoGatilho: Boolean(document.activeElement?.hasAttribute('data-menu-obras-gatilho')),
				};
			});
			await page.keyboard.press('Escape');
			await aguardarAssentarNav(page, 'quarto', null).catch(() => {});
			const apos2 = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.nivel ?? null);
			escPreNavbarQuarto = {
				ok:
					interceptou &&
					apos1.menuFechado &&
					apos1.nivel === 'obra' &&
					apos1.obra === 'tracefarm' &&
					!apos1.emMovimento &&
					apos1.focoNoGatilho &&
					apos2 === 'quarto',
				interceptou,
				apos1,
				apos2,
			};
		} finally {
			liberar?.();
			await ctx.close();
		}
	}

	// i2 (2b): Botão Fechar do menu em 390x844 sem JS (funciona nativamente ou não aparece) e com JS (funciona)
	let fecharSemJs;
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
			javaScriptEnabled: false,
		});
		const page = await ctx.newPage();
		try {
			await page.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await page.click('[data-menu-obras-gatilho]');
			await page.click('[data-menu-obras-gatilho]');
			const fechouNativo = await page.evaluate(() => !document.querySelector('[data-menu-obras]')?.hasAttribute('open'));
			fecharSemJs = { ok: fechouNativo, fechouNativo };
		} finally {
			await ctx.close();
		}
	}

	// i3: Roteiro misto (chegada sem frase + menu + porta + Voltar + Esc + Passagem) — 20 voltas com ouvintes, memória e foco estáveis
	let roteiroMisto20;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'i3-misto-20', bucket);
		const cdp = await ctx.newCDPSession(page);
		try {
			await cdp.send('Performance.enable');
			await page.goto(`${URL_BASE}/?gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await raf2(page);

			const semFraseNaChegada = await page.evaluate(() => !document.querySelector('[data-frase-inicial]'));

			if (SALVAR_CAPTURAS) {
				fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
				await page.screenshot({ path: path.join(CAPTURAS_DIR, '01-chegada-desktop-1440x900.png') });
			}

			const medirSnapshot = async () => {
				const [wL, dL, sL, lL, metrics] = await Promise.all([
					contarOuvintesCdp(cdp, 'window'),
					contarOuvintesCdp(cdp, 'document'),
					contarOuvintesCdp(cdp, 'document.querySelector("[data-nav-superficie]")'),
					contarOuvintesCdp(cdp, 'document.querySelector("main [data-quarto-obras]")'),
					cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] })),
				]);
				const heap = metrics.metrics?.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
				const stats = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco());
				return { wL, dL, sL, lL, heapMb: Number((heap / (1024 * 1024)).toFixed(2)), stats };
			};

			// Aquecimento único (obras + contato) para estabilizar uploads de geometria/textura
			for (const sAq of OBRAS) await aproximarViaLista(page, sAq);
			await page.keyboard.press('Escape');
			await aguardarAssentarNav(page, 'quarto', null);
			await page.click('[data-navbar-contato]');
			await aguardarAssentarNav(page, 'obra', null);
			await page.evaluate(() => document.querySelector('main [data-porta-contato-link]')?.click());
			await aguardarRotaPronta(page, '/contato/');
			await page.click('main a[data-voltar-quarto]');
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'quarto', null);
			await cdp.send('HeapProfiler.collectGarbage').catch(() => {});

			const base = await medirSnapshot();
			let falhas = 0;
			const amostraFalhas = [];

			for (let i = 0; i < 20; i++) {
				const slug = OBRAS[i % OBRAS.length];
				const modo = i % 4;
				let passoOk = false;
				let detalhe = {};

				if (modo === 0) {
					// Menu -> Esc (fecha menu sem sair) -> Menu -> Obra (para na Vitrine) -> Vitrine entra -> aria-current -> Voltar ao Quarto
					await page.click('[data-menu-obras-gatilho]');
					await raf2(page);
					await page.keyboard.press('Escape');
					await raf2(page);
					const escMenuOk = await page.evaluate(
						() =>
							!document.querySelector('[data-menu-obras]')?.hasAttribute('open') &&
							Boolean(document.activeElement?.hasAttribute('data-menu-obras-gatilho')),
					);
					await page.click('[data-menu-obras-gatilho]');
					await raf2(page);
					await page.click(`[data-menu-obra="${slug}"]`);
					await aguardarAssentarNav(page, 'obra', slug);
					await entrarViaLista(page, slug);
					const marcadorOk = await page.evaluate((s) => {
						const a = document.querySelector(`[data-menu-obra="${s}"]`);
						return a?.getAttribute('aria-current') === 'page';
					}, slug);
					await page.click('a[data-voltar-quarto]');
					await aguardarRotaPronta(page, '/');
					await aguardarAssentarNav(page, 'quarto', null);
					const focoOk = await page.evaluate((s) => document.activeElement?.getAttribute?.('data-obra-link') === s, slug);
					passoOk = escMenuOk && marcadorOk && focoOk;
					detalhe = { modo, slug, escMenuOk, marcadorOk, focoOk };
				} else if (modo === 1) {
					// Porta "Contato" (link acessível da porta -> /contato/) -> Esc volta ao Quarto
					await page.evaluate(() => {
						const lp = document.querySelector('main [data-porta-contato-link]');
						if (lp instanceof HTMLElement) lp.focus();
					});
					await raf2(page);
					await page.keyboard.press('Enter');
					await aguardarRotaPronta(page, '/contato/');
					const contatoOk = await page.evaluate(
						() =>
							document.querySelector('[data-navbar-contato]')?.getAttribute('aria-current') === 'page' &&
							document.querySelector('main h1')?.textContent?.trim() === 'Contato',
					);
					await page.keyboard.press('Escape');
					await aguardarRotaPronta(page, '/');
					await aguardarAssentarNav(page, 'quarto', null);
					const focoQuartoOk = await page.evaluate(() => Boolean(document.activeElement && document.activeElement !== document.body));
					passoOk = contatoOk && focoQuartoOk;
					detalhe = { modo, contatoOk, focoQuartoOk };
				} else if (modo === 2) {
					// Aproximar Obra -> abrir Menu -> Esc fecha só menu (Obra segue aproximada) -> Enter entra -> Back -> Voltar botão
					await aproximarViaLista(page, slug);
					await page.click('[data-menu-obras-gatilho]');
					await raf2(page);
					await page.keyboard.press('Escape');
					await raf2(page);
					const ficouObra = await page.evaluate((s) => {
						const st = window.__wrNavegacao?.obterEstado();
						return !document.querySelector('[data-menu-obras]')?.hasAttribute('open') && st?.nivel === 'obra' && st?.obraAtual === s;
					}, slug);
					await entrarViaLista(page, slug);
					await page.goBack();
					await aguardarRotaPronta(page, '/');
					await aguardarAssentarNav(page, 'obra', slug);
					await page.evaluate(() => {
						const btn = document.querySelector('[data-nav-voltar]');
						if (btn instanceof HTMLElement) btn.focus();
					});
					await page.keyboard.press('Enter');
					await aguardarAssentarNav(page, 'quarto', null);
					const voltouBtnOk = await page.evaluate((s) => {
						const st = window.__wrNavegacao?.obterEstado();
						return st?.nivel === 'quarto' && document.activeElement?.getAttribute?.('data-obra-link') === s;
					}, slug);
					passoOk = ficouObra && voltouBtnOk;
					detalhe = { modo, slug, ficouObra, voltouBtnOk };
				} else {
					// Menu -> Obra (Vitrine) -> Vitrine entra -> Próxima Obra -> Esc volta ao Quarto
					const prox = OBRAS[(OBRAS.indexOf(slug) + 1) % OBRAS.length];
					await page.click('[data-menu-obras-gatilho]');
					await raf2(page);
					await page.click(`[data-menu-obra="${slug}"]`);
					await aguardarAssentarNav(page, 'obra', slug);
					await entrarViaLista(page, slug);
					await page.click('a[data-proxima-obra]');
					await aguardarRotaPronta(page, `/obras/${prox}/`);
					const proxMarcOk = await page.evaluate((p) => {
						const a = document.querySelector(`[data-menu-obra="${p}"]`);
						return a?.getAttribute('aria-current') === 'page';
					}, prox);
					await page.keyboard.press('Escape');
					await aguardarRotaPronta(page, '/');
					await aguardarAssentarNav(page, 'quarto', null);
					const focoProxOk = await page.evaluate((p) => document.activeElement?.getAttribute?.('data-obra-link') === p, prox);
					passoOk = proxMarcOk && focoProxOk;
					detalhe = { modo, slug, prox, proxMarcOk, focoProxOk };
				}

				if (!passoOk) {
					falhas++;
					if (amostraFalhas.length < 5) amostraFalhas.push({ i, ...detalhe });
				}
			}

			await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
			const fim = await medirSnapshot();
			const heapDeltaMb = Number((fim.heapMb - base.heapMb).toFixed(2));
			const ouvintesEstaveis =
				fim.wL === base.wL && fim.dL === base.dL && fim.sL === base.sL && fim.lL === base.lL;
			const glEstavel =
				fim.stats?.contextoId === 1 &&
				fim.stats?.perdasContexto === 0 &&
				fim.stats?.geometries === base.stats?.geometries &&
				fim.stats?.textures === base.stats?.textures &&
				fim.stats?.programs === base.stats?.programs;

			roteiroMisto20 = {
				ok:
					semFraseNaChegada &&
					falhas === 0 &&
					ouvintesEstaveis &&
					glEstavel &&
					heapDeltaMb <= 15,
				semFraseNaChegada,
				falhas,
				amostraFalhas,
				heapDeltaMb,
				ouvintesEstaveis,
				glEstavel,
				base,
				fim,
			};
		} finally {
			await ctx.close();
		}
	}

	// i4: Link direto para /contato/ e volta + 404 e volta
	let diretoContatoE404;
	{
		// /contato/ direto -> Voltar ao Quarto
		const ctxC = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pC = await ctxC.newPage();
		anexarConsole(pC, 'i4-direto-contato', bucket);
		let resContato;
		try {
			await pC.goto(`${URL_BASE}/contato/`, { waitUntil: 'load' });
			await pC.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
			const antes = await pC.evaluate(() => ({
				h1: document.querySelector('main h1')?.textContent?.trim() ?? '',
				ariaContato: document.querySelector('[data-navbar-contato]')?.getAttribute('aria-current'),
			}));
			await pC.click('main a[data-voltar-quarto]');
			await aguardarRotaPronta(pC, '/');
			await aguardarQuartoENavProntos(pC);
			const depois = await pC.evaluate(() => ({
				path: location.pathname,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
				semFrase: !document.querySelector('[data-frase-inicial]'),
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva ?? null,
			}));
			resContato = {
				ok:
					antes.h1 === 'Contato' &&
					antes.ariaContato === 'page' &&
					depois.path === '/' &&
					depois.quartoAtivo &&
					depois.splashExec === 0 &&
					depois.semFrase &&
					depois.navAtiva === '1',
				antes,
				depois,
			};
		} finally {
			await ctxC.close();
		}

		// 404 direto -> Voltar ao Quarto
		const ctx404 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const p404 = await ctx404.newPage();
		anexarConsole(p404, 'i4-404', bucket, true);
		let res404;
		try {
			const resp = await p404.goto(`${URL_BASE}/rota-inexistente-p3/`, { waitUntil: 'load' });
			await p404.waitForFunction(() => Boolean(window.__wrRotas), undefined, { timeout: 10000 });
			const pag404 = await p404.evaluate(() => ({
				wrPagina: document.querySelector('main')?.dataset.wrPagina ?? '',
				temVoltar: Boolean(document.querySelector('main a[data-voltar-quarto], main a[href="/"]')),
			}));
			await p404.click('main a[data-voltar-quarto], main a[href="/"]');
			await aguardarRotaPronta(p404, '/');
			await aguardarQuartoENavProntos(p404);
			const volta404 = await p404.evaluate(() => ({
				path: location.pathname,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				splashExec: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? -1,
				semFrase: !document.querySelector('[data-frase-inicial]'),
				navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva ?? null,
			}));
			res404 = {
				ok:
					resp?.status() === 404 &&
					pag404.wrPagina === '404' &&
					pag404.temVoltar &&
					volta404.path === '/' &&
					volta404.quartoAtivo &&
					volta404.splashExec === 0 &&
					volta404.semFrase &&
					volta404.navAtiva === '1',
				status: resp?.status() ?? 0,
				pag404,
				volta404,
			};
		} finally {
			await ctx404.close();
		}

		diretoContatoE404 = { ok: resContato.ok && res404.ok, resContato, res404 };
	}

	// i5: Cobertura nos 4 viewports (1440x900, 390x844 dpr 3, 844x390 dpr 3, 320x568 dpr 2) + 3 capturas extras
	const vps4 = [
		{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
		{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '320x568', width: 320, height: 568, dpr: 2, isMobile: true, hasTouch: true },
	];
	const detalhesVps = {};
	for (const vp of vps4) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		anexarConsole(page, `i5-${vp.id}`, bucket);
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);

			// Abre menu -> confere 4 obras + Contato acessível (header ou dentro do menu em 320px)
			await page.click('[data-menu-obras-gatilho]');
			await raf2(page);
			if (SALVAR_CAPTURAS && vp.id === '390x844') {
				fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
				await page.screenshot({ path: path.join(CAPTURAS_DIR, '02-menu-aberto-celular-390x844.png') });
			}
			const menuInfo = await page.evaluate(() => {
				const obras = document.querySelectorAll('[data-menu-obras-lista] a[data-menu-obra]').length;
				const navContato = document.querySelector('[data-navbar-contato]');
				const menuContato = document.querySelector('[data-menu-contato]');
				const folhaContato = document.querySelector('[data-folha-contato]');
				const vis = (el) => {
					if (!el) return false;
					const cs = getComputedStyle(el);
					const r = el.getBoundingClientRect();
					return cs.display !== 'none' && r.width > 0 && r.height > 0;
				};
				const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
				return { obras, contatoAcessivel: vis(navContato) || vis(menuContato) || vis(folhaContato), overflowX };
			});
			await page.keyboard.press('Escape');
			await raf2(page);

			// Aproxima TraceFarm -> confere frase oculta e Voltar visível -> captura em 844x390 e 320x568
			await aproximarViaLista(page, 'tracefarm');
			await raf2(page);
			if (SALVAR_CAPTURAS && vp.id === '844x390') {
				fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
				await page.screenshot({ path: path.join(CAPTURAS_DIR, '03-obra-aproximada-paisagem-844x390.png') });
			}
			if (SALVAR_CAPTURAS && vp.id === '320x568') {
				fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
				await page.screenshot({ path: path.join(CAPTURAS_DIR, '04-obra-aproximada-320x568.png') });
			}
			const aproxInfo = await page.evaluate(() => {
				const st = window.__wrNavegacao?.obterEstado();
				const frase = document.querySelector('[data-frase-inicial]');
				const csF = frase ? getComputedStyle(frase) : null;
				const fraseOculta = !frase || csF?.visibility === 'hidden' || parseFloat(csF?.opacity || '0') < 0.05;
				const voltar = document.querySelector('[data-nav-voltar]');
				const voltarVis = voltar?.getAttribute('data-visivel') === '1';
				return { nivel: st?.nivel ?? null, obra: st?.obraAtual ?? null, fraseOculta, voltarVis };
			});

			// Entra em /contato/ (celular < 600 px dentro da obra: CONTATO fica na folha; paisagem 844x390 / desktop: header) e volta ao Quarto
			if (vp.width < 600) {
				await page.click('[data-menu-obras-gatilho]');
				await raf2(page);
				await page.click('[data-folha-contato]');
			} else {
				await page.click('[data-navbar-contato]');
			}
			if (!vp.isMobile) {
				await aguardarAssentarNav(page, 'obra', null);
				await page.evaluate(() => document.querySelector('main [data-porta-contato-link]')?.click());
			}
			await aguardarRotaPronta(page, '/contato/');
			await page.click('main a[data-voltar-quarto]');
			await aguardarRotaPronta(page, '/');
			await aguardarAssentarNav(page, 'quarto', null);
			const fimQuarto = await page.evaluate(() => ({
				path: location.pathname,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
			}));

			detalhesVps[vp.id] = {
				ok:
					menuInfo.obras === 4 &&
					menuInfo.contatoAcessivel &&
					!menuInfo.overflowX &&
					aproxInfo.nivel === 'obra' &&
					aproxInfo.obra === 'tracefarm' &&
					aproxInfo.fraseOculta &&
					aproxInfo.voltarVis &&
					fimQuarto.path === '/' &&
					fimQuarto.quartoAtivo &&
					!fimQuarto.overflowX,
				menuInfo,
				aproxInfo,
				fimQuarto,
			};
		} finally {
			await ctx.close();
		}
	}
	const quatroViewports = { ok: Object.values(detalhesVps).every((v) => v.ok), detalhesVps };

	return {
		ok: escPreNavbarQuarto.ok && fecharSemJs.ok && roteiroMisto20.ok && diretoContatoE404.ok && quatroViewports.ok,
		escPreNavbarQuarto,
		fecharSemJs,
		roteiroMisto20,
		diretoContatoE404,
		quatroViewports,
	};
}

// =============================================================================
// ITEM J (Parte 4): Roteiro misto qualidade caindo/subindo + menu + porta +
//                   Voltar + Esc + Passagem + aba oculta + contexto perdido (20 voltas)
// =============================================================================
async function testarItemJ(browser, bucket) {
	// j1: Desktop 1440x900 -> qualidade inativa (0 trocas de degrau/dpr mesmo com porta e voos)
	let desktopZeroTrocas;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		anexarConsole(page, 'j1-desktop', bucket);
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const temApi = await page.evaluate(() => typeof window.__wrQuarto?.obterQualidade === 'function');
			if (!temApi) {
				desktopZeroTrocas = { ok: false, motivo: 'ausencia-api-qualidade' };
			} else {
				await aproximarViaLista(page, 'tracefarm');
				await page.keyboard.press('Escape');
				await aguardarAssentarNav(page, 'quarto', null);
				await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.focus());
				await page.waitForTimeout(260);
				await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.blur());
				await page.waitForTimeout(260);
				const q = await page.evaluate(() => ({
					qual: window.__wrQuarto?.obterQualidade(),
					sombra: window.__wrQuarto?.obterInfoSombra(),
				}));
				desktopZeroTrocas = {
					ok:
						q.qual?.ativo === false &&
						q.qual?.trocasDegrau === 0 &&
						q.qual?.trocasDpr === 0 &&
						q.sombra?.tamanhoMapa === 4096 &&
						q.sombra?.momentosAtivos === true,
					...q,
				};
			}
		} finally {
			await ctx.close();
		}
	}

	// j2: Mobile 390x844 dpr 3 -> qualidade caindo/subindo + porta + menu + Voltar + Esc + Passagem + aba oculta + contexto perdido (20 voltas)
	let mobileMisto20;
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'j2-mobile-misto-20', bucket);
		const cdp = await ctx.newCDPSession(page);
		try {
			await cdp.send('Performance.enable');
			await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await page.waitForFunction(() => Boolean(window.__wrPorta), undefined, { timeout: 10000 }).catch(() => {});
			await raf2(page);

			const temApi = await page.evaluate(() => typeof window.__wrQuarto?.obterQualidade === 'function');
			if (!temApi) {
				mobileMisto20 = { ok: false, motivo: 'ausencia-api-qualidade' };
			} else {
				const lerEstadoQual = () =>
					page.evaluate(() => {
						const c = document.querySelector('canvas[data-palco]');
						return {
							w: c?.width ?? 0,
							h: c?.height ?? 0,
							qual: window.__wrQuarto?.obterQualidade() ?? null,
							sombra: window.__wrQuarto?.obterInfoSombra() ?? null,
							porta: window.__wrPorta?.obterEstado() ?? null,
						};
					});

				// 1. Porta parada não dispara movimento nem borra dpr 3
				await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.focus());
				await page.waitForTimeout(350);
				const portaParada = await lerEstadoQual();
				await page.evaluate(() => document.querySelector('[data-porta-contato-link]')?.blur());
				await page.waitForTimeout(350);
				const portaParadaOk =
					portaParada.qual?.ativo === true &&
					portaParada.qual?.emMovimento === false &&
					portaParada.w === 1170 &&
					(portaParada.porta?.progresso ?? 0) > 0.7;

				// 2. Queda em movimento: mov-2 -> mov-1.5 -> sombra-leve, depois parado sempre nítido (1170, 4096 + momentos)
				const quedaRes = await page.evaluate(() => {
					const q = window.__wrQuarto;
					const c = document.querySelector('canvas[data-palco]');
					let t = performance.now() + 1000;
					q.sinalizarMovimento(true, { semDesenhoInicial: true });
					const degraus = [q.obterQualidade().degrau];
					for (let k = 0; k < 40; k++) {
						t += 55;
						q.desenharComTempo(t);
						const d = q.obterQualidade().degrau;
						if (degraus[degraus.length - 1] !== d) degraus.push(d);
					}
					const emQueda = {
						degrau: q.obterQualidade().degrau,
						w: c?.width ?? 0,
						sombra: q.obterInfoSombra(),
					};
					q.sinalizarMovimento(false, { imediato: true });
					return { degraus, emQueda };
				});
				await page.waitForTimeout(80);
				await raf2(page);
				const posQuedaParado = await lerEstadoQual();
				const quedaOk =
					quedaRes.emQueda.degrau === 'sombra-leve' &&
					quedaRes.emQueda.w === 585 &&
					quedaRes.emQueda.sombra.tamanhoMapa === 2048 &&
					quedaRes.emQueda.sombra.momentosAtivos === false &&
					posQuedaParado.w === 1170 &&
					posQuedaParado.qual?.emMovimento === false &&
					posQuedaParado.sombra?.tamanhoMapa === 4096 &&
					posQuedaParado.sombra?.momentosAtivos === true;

				// 3. Recuperação: só entre movimentos após 3 movimentos bons, sobe 1 degrau uma única vez por visita
				const subidaRes = await page.evaluate(async () => {
					const q = window.__wrQuarto;
					let t = performance.now() + 10000;
					const historico = [];
					for (let m = 0; m < 7; m++) {
						q.sinalizarMovimento(true, { semDesenhoInicial: true });
						const dIni = q.obterQualidade().degrau;
						let subiuDentro = false;
						for (let f = 0; f < 8; f++) {
							t += 16.5;
							q.desenharComTempo(t);
							if (q.obterQualidade().degrau !== dIni) subiuDentro = true;
						}
						historico.push({ m, dIni, dFim: q.obterQualidade().degrau, subiuDentro });
						q.sinalizarMovimento(false, { imediato: true });
						await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
						t += 200;
					}
					return historico;
				});
				await page.waitForTimeout(80);
				await raf2(page);
				const posSubidaParado = await lerEstadoQual();
				const subidaOk =
					subidaRes.every((h) => !h.subiuDentro) &&
					subidaRes[0].dIni === 'sombra-leve' &&
					subidaRes[2].dIni === 'sombra-leve' &&
					subidaRes[3].dIni === 'movimento-1.5' &&
					subidaRes[6].dIni === 'movimento-1.5' &&
					posSubidaParado.w === 1170 &&
					posSubidaParado.sombra?.tamanhoMapa === 4096 &&
					posSubidaParado.sombra?.momentosAtivos === true;

				const medirSnapshot = async () => {
					const [wL, dL, sL, lL, metrics] = await Promise.all([
						contarOuvintesCdp(cdp, 'window'),
						contarOuvintesCdp(cdp, 'document'),
						contarOuvintesCdp(cdp, 'document.querySelector("[data-nav-superficie]")'),
						contarOuvintesCdp(cdp, 'document.querySelector("main [data-quarto-obras]")'),
						cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] })),
					]);
					const heap = metrics.metrics?.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
					const stats = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco());
					return { wL, dL, sL, lL, heapMb: Number((heap / (1024 * 1024)).toFixed(2)), stats };
				};

				// Aquecimento (todas as obras + contato) + GC antes das 20 voltas
				for (const sAq of OBRAS) await aproximarViaLista(page, sAq);
				await page.keyboard.press('Escape');
				await aguardarAssentarNav(page, 'quarto', null);
				await page.click('[data-navbar-contato]');
				await aguardarRotaPronta(page, '/contato/');
				await page.click('main a[data-voltar-quarto]');
				await aguardarRotaPronta(page, '/');
				await aguardarAssentarNav(page, 'quarto', null);
				await cdp.send('HeapProfiler.collectGarbage').catch(() => {});

				const base = await medirSnapshot();
				let falhas = 0;
				const amostraFalhas = [];
				let abaOcultaTestes = 0;
				let contextoPerdidoTestes = 0;

				for (let i = 0; i < 20; i++) {
					const slug = OBRAS[i % OBRAS.length];
					const modo = i % 4;
					let passoOk = false;
					let detalhe = {};

					if (modo === 0) {
						// Menu -> Esc -> Menu -> Obra (Vitrine) -> Vitrine entra (Passagem) -> Voltar ao Quarto
						await page.click('[data-menu-obras-gatilho]');
						await raf2(page);
						await page.keyboard.press('Escape');
						await raf2(page);
						const escMenuOk = await page.evaluate(
							() =>
								!document.querySelector('[data-menu-obras]')?.hasAttribute('open') &&
								Boolean(document.activeElement?.hasAttribute('data-menu-obras-gatilho')),
						);
						await page.click('[data-menu-obras-gatilho]');
						await raf2(page);
						await page.click(`[data-menu-obra="${slug}"]`);
						await aguardarAssentarNav(page, 'obra', slug);
						await entrarViaLista(page, slug);
						await page.click('a[data-voltar-quarto]');
						await aguardarRotaPronta(page, '/');
						await aguardarAssentarNav(page, 'quarto', null);
						const focoOk = await page.evaluate((s) => document.activeElement?.getAttribute?.('data-obra-link') === s, slug);
						passoOk = escMenuOk && focoOk;
						detalhe = { modo, slug, escMenuOk, focoOk };
					} else if (modo === 1) {
						// Porta (foco -> luz com dpr cheio -> Enter -> /contato/ -> Esc volta ao Quarto)
						await page.evaluate(() => document.querySelector('main [data-porta-contato-link]')?.focus());
						await raf2(page);
						await page.keyboard.press('Enter');
						await aguardarRotaPronta(page, '/contato/');
						await page.keyboard.press('Escape');
						await aguardarRotaPronta(page, '/');
						await aguardarAssentarNav(page, 'quarto', null);
						const focoOk = await page.evaluate(() => Boolean(document.activeElement && document.activeElement !== document.body));
						passoOk = focoOk;
						detalhe = { modo, focoOk };
					} else if (modo === 2) {
						// Voo real na barra móvel -> Menu -> Esc (mantém Obra) -> Enter entra -> Back -> Voltar botão
						await aproximarViaLista(page, slug);
						await page.click('[data-menu-obras-gatilho]');
						await raf2(page);
						await page.keyboard.press('Escape');
						await raf2(page);
						const ficouObra = await page.evaluate((s) => {
							const st = window.__wrNavegacao?.obterEstado();
							return !document.querySelector('[data-menu-obras]')?.hasAttribute('open') && st?.nivel === 'obra' && st?.obraAtual === s;
						}, slug);
						await entrarViaLista(page, slug);
						await page.goBack();
						await aguardarRotaPronta(page, '/');
						await aguardarAssentarNav(page, 'obra', slug);
						await page.tap('[data-nav-voltar]');
						await aguardarAssentarNav(page, 'quarto', null);
						passoOk = ficouObra;
						detalhe = { modo, slug, ficouObra };
					} else {
						// Voo + aba oculta (i=3,11) ou perda/restauração WebGL (i=7,15) + Esc volta
						await aproximarViaLista(page, slug);
						let extraOk = true;
						if (i === 3 || i === 11) {
							const aba2 = await ctx.newPage();
							await aba2.goto('about:blank');
							await aba2.bringToFront();
							await page.waitForTimeout(160);
							await page.bringToFront();
							await aba2.close();
							await raf2(page);
							abaOcultaTestes++;
						} else if (i === 7 || i === 15) {
							const restaurou = await page.evaluate(() => window.__wrQuarto?.forcarPerdaContexto() ?? false);
							await raf2(page);
							extraOk = Boolean(restaurou);
							contextoPerdidoTestes++;
						}
						await page.keyboard.press('Escape');
						await aguardarAssentarNav(page, 'quarto', null);
						passoOk = extraOk;
						detalhe = { modo, slug, extraOk };
					}

					await raf2(page);
					const nitido = await lerEstadoQual();
					const paradoOk =
						nitido.w === 1170 &&
						nitido.qual?.emMovimento === false &&
						nitido.sombra?.tamanhoMapa === 4096 &&
						nitido.sombra?.momentosAtivos === true;
					if (!passoOk || !paradoOk) {
						falhas++;
						if (amostraFalhas.length < 5) amostraFalhas.push({ i, ...detalhe, paradoOk, w: nitido.w, emMov: nitido.qual?.emMovimento, sombra: nitido.sombra });
					}
				}

				await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
				const fim = await medirSnapshot();
				const heapDeltaMb = Number((fim.heapMb - base.heapMb).toFixed(2));
				const ouvintesEstaveis =
					fim.wL === base.wL && fim.dL === base.dL && fim.sL === base.sL && fim.lL === base.lL;
				const glEstavel =
					fim.stats?.contextoId === 1 &&
					fim.stats?.perdasContexto === contextoPerdidoTestes &&
					fim.stats?.restauracoesContexto === contextoPerdidoTestes &&
					fim.stats?.geometries > 0 &&
					fim.stats?.geometries <= base.stats?.geometries &&
					fim.stats?.textures > 0 &&
					fim.stats?.textures <= base.stats?.textures &&
					fim.stats?.programs > 0 &&
					fim.stats?.programs <= base.stats?.programs;

				mobileMisto20 = {
					ok:
						portaParadaOk &&
						quedaOk &&
						subidaOk &&
						falhas === 0 &&
						abaOcultaTestes === 2 &&
						contextoPerdidoTestes === 2 &&
						ouvintesEstaveis &&
						glEstavel &&
						heapDeltaMb <= 15,
					portaParadaOk,
					quedaOk,
					quedaDegraus: quedaRes.degraus,
					subidaOk,
					subidaDegraus: subidaRes.map((h) => h.dIni),
					falhas,
					amostraFalhas,
					abaOcultaTestes,
					contextoPerdidoTestes,
					heapDeltaMb,
					ouvintesEstaveis,
					glEstavel,
					base,
					fim,
				};
			}
		} finally {
			await ctx.close();
		}
	}

	return {
		ok: desktopZeroTrocas.ok && mobileMisto20.ok,
		desktopZeroTrocas,
		mobileMisto20,
	};
}

async function main() {
	const timerGlobal = setTimeout(() => {
		console.error(`TIMEOUT GLOBAL (${TIMEOUT_GLOBAL_MS / 1000}s)`);
		process.exit(2);
	}, TIMEOUT_GLOBAL_MS);
	timerGlobal.unref();

	if (!PULAR_BUILD) {
		await aguardarRamLivre('build');
		console.log('[integra] rodando npm run build...');
		rodarBuild();
	}

	await aguardarRamLivre('chrome');
	const server = await subirServidorDist(PORTA);
	let browser = null;
	const bucket = { erros: [], pageErrors: [] };
	const resultados = {};

	const rodar = async (chave, fn) => {
		if (FILTRO && !FILTRO.split(',').includes(chave)) return;
		console.log(`[integra] executando item ${chave}...`);
		const t0 = Date.now();
		try {
			const res = await fn();
			resultados[chave] = { ...res, duracaoMs: Date.now() - t0 };
			console.log(`[integra] item ${chave}: ${res.ok ? 'PASS' : 'FAIL'} (${Date.now() - t0} ms)`);
		} catch (err) {
			resultados[chave] = { ok: false, erro: err?.message ?? String(err), duracaoMs: Date.now() - t0 };
			console.log(`[integra] item ${chave}: FAIL (${err?.message ?? err})`);
		}
	};

	try {
		browser = await abrirChrome();
		await rodar('a', () => testarItemA(browser, bucket));
		await rodar('b', () => testarItemB(browser, bucket));
		await rodar('c', () => testarItemC(browser, bucket));
		await rodar('d', () => testarItemD(browser, bucket));
		await rodar('e', () => testarItemE(browser, bucket));
		await rodar('f', () => testarItemF(browser, bucket));
		await rodar('g', () => testarItemG(browser, bucket));
		await rodar('h', () => testarItemH(browser, bucket));
		await rodar('i', () => testarItemI(browser, bucket));
		await rodar('j', () => testarItemJ(browser, bucket));
	} finally {
		if (browser) await browser.close().catch(() => {});
		await new Promise((r) => server.close(r));
	}

	const consoleLimpo = bucket.erros.length === 0 && bucket.pageErrors.length === 0;
	const todosOk = Object.values(resultados).every((r) => r.ok) && consoleLimpo;

	const relatorio = {
		ok: todosOk,
		consoleLimpo,
		console: bucket,
		resultados,
	};

	fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
	fs.writeFileSync(OUT_JSON, JSON.stringify(relatorio, null, 2));
	console.log(JSON.stringify(relatorio, null, 2));
	process.exit(todosOk ? 0 : 1);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
