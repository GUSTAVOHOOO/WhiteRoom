import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4532);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const MODO = process.argv.find((a) => a.startsWith('--modo='))?.slice('--modo='.length) ?? 'controle';
const PULAR_BUILD = process.argv.includes('--sem-build');
const OUT_JSON = process.argv.find((a) => a.startsWith('--out='))?.slice('--out='.length)
	?? path.join(ROOT_DIR, 'docs', 'gauntlet', 'produto', 'rodada-3', `resultado-${MODO}.json`);
const CAPTURAS_DIR = path.resolve('C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/r3-capturas');
const FOLHA_DEST = path.join(ROOT_DIR, 'docs', 'gauntlet', 'produto', 'capturas', 'folha-20-momentos.png');

const MIN_RAM_LIVRE_BYTES = 1.5 * 1024 * 1024 * 1024;
const MAX_ESPERA_RAM_MS = 20 * 60 * 1000;
const TIMEOUT_GLOBAL_MS = 15 * 60 * 1000;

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
			console.log(`[ram] ${rotulo}: ${gb} GB livre (>= 1.50 GB)`);
			return livre;
		}
		if (Date.now() - inicio >= MAX_ESPERA_RAM_MS) {
			throw new Error(`RAM abaixo de 1,5 GB por 20 min (${gb} GB) antes de ${rotulo}`);
		}
		console.log(`[ram] ${rotulo}: ${gb} GB livre (< 1.50 GB) — aguardando 60 s...`);
		await dormir(60000);
	}
}

function rodarBuild() {
	const res = spawnSync('npm run build', { cwd: ROOT_DIR, encoding: 'utf8', shell: true, maxBuffer: 15 * 1024 * 1024 });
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
		} catch {}
		const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
		let full = path.join(DIST_DIR, rel);
		if (fs.existsSync(full) && fs.statSync(full).isDirectory()) full = path.join(full, 'index.html');
		else if (!fs.existsSync(full) && fs.existsSync(`${full}.html`)) full = `${full}.html`;
		const resolvido = path.resolve(full);
		if (resolvido.startsWith(path.resolve(DIST_DIR)) && fs.existsSync(resolvido) && fs.statSync(resolvido).isFile()) {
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
		server.listen(porta, HOST, () => resolve(server));
	});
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
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function aguardarRotaPronta(page, caminhoEsperado, timeout = 9000) {
	await page.waitForFunction(
		(alvo) => {
			const t = window.__wrRotas?.obterTelemetria();
			const main = document.getElementById('wr-conteudo');
			const passagemFim = document.documentElement.dataset.wrPassagem !== '1';
			return Boolean(
				t &&
					t.caminhoAtual === alvo &&
					t.paginaMontada &&
					passagemFim &&
					main &&
					!main.inert &&
					!main.hasAttribute('aria-busy'),
			);
		},
		caminhoEsperado,
		{ timeout },
	);
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function encontrarPontoVitrineTraceFarm(page, vp) {
	// Projeta o centro real da Vitrine TraceFarm usando a câmera do Quarto ou varre hover
	const viaCam = await page.evaluate(() => {
		const cam = window.__wrQuarto?.obterCamera?.();
		if (!cam || !cam.matrixWorld || !cam.projectionMatrix) return null;
		// Centro aproximado da vitrine tracefarm no Quarto (em torno de x=-0.16, y=-0.38, z=0.02 — mas melhor varrer!)
		return null;
	});
	if (viaCam) return viaCam;

	// Em desktop, acha pelo hover real da vitrine TraceFarm; em mobile, usa coordenadas validadas + fallback
	if (!vp.isMobile) {
		for (let fy = 0.42; fy <= 0.66; fy += 0.04) {
			for (let fx = 0.48; fx <= 0.68; fx += 0.03) {
				const x = Math.round(vp.width * fx);
				const y = Math.round(vp.height * fy);
				await page.mouse.move(x, y);
				await dormir(25);
				const hov = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.obraHover ?? null);
				if (hov === 'tracefarm') return { x, y };
			}
		}
		return { x: Math.round(vp.width * 0.57), y: Math.round(vp.height * 0.54) };
	}

	// Em mobile, envia pointermove sintético de mouse só para achar o ponto exato via raycast real!
	const achado = await page.evaluate(() => {
		const sup = document.querySelector('[data-nav-superficie]');
		if (!sup) return null;
		const w = window.innerWidth;
		const h = window.innerHeight;
		for (let fy = 0.36; fy <= 0.68; fy += 0.04) {
			for (let fx = 0.42; fx <= 0.82; fx += 0.04) {
				const x = Math.round(w * fx);
				const y = Math.round(h * fy);
				sup.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true }));
				if (window.__wrNavegacao?.obterEstado()?.obraHover === 'tracefarm') {
					sup.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
					return { x, y };
				}
			}
		}
		return null;
	});
	if (achado) return achado;
	return vp.width < vp.height ? { x: 268, y: 450 } : { x: 486, y: 214 };
}

function inspecionarUiQuartoScript() {
	const vis = (el) => {
		if (!el) return { existe: false, hidden: true, visivel: false, rect: null };
		const cs = getComputedStyle(el);
		const r = el.getBoundingClientRect();
		const visivel =
			!el.hidden &&
			cs.display !== 'none' &&
			cs.visibility !== 'hidden' &&
			Number(cs.opacity) > 0.02 &&
			r.width > 1 &&
			r.height > 1;
		return {
			existe: true,
			hidden: Boolean(el.hidden),
			display: cs.display,
			opacity: Number(cs.opacity),
			visivel,
			rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
		};
	};
	const raiz = document.querySelector('[data-quarto-nav]');
	const etq = document.querySelector('[data-nav-etiqueta]');
	const barra = document.querySelector('[data-nav-barra-movel]');
	const voltar = document.querySelector('[data-nav-voltar]');
	const canvas = document.querySelector('[data-palco]');
	return {
		path: location.pathname,
		wrPassagem: document.documentElement.dataset.wrPassagem ?? null,
		quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
		tfAtiva: document.documentElement.classList.contains('tf-exposicao-ativa'),
		raizHidden: raiz ? raiz.hidden : null,
		raizAtiva: raiz?.dataset.navAtiva ?? null,
		etiqueta: vis(etq),
		barraMovel: vis(barra),
		btnVoltar: vis(voltar),
		canvasOp: canvas ? Number(getComputedStyle(canvas).opacity) : null,
		canvasStyleOp: canvas ? canvas.style.opacity : null,
		leakedOverlays: document.querySelectorAll('[data-tf-morph-overlay]').length,
		voltarLinksCount: document.querySelectorAll('a[data-voltar-quarto="1"]').length,
	};
}

// =========================================================================
// ITEM 1: Etiqueta [TraceFarm] e barra móvel NÃO ficam presas sobre o site
// =========================================================================
async function testarItem1(browser, erros) {
	const vps = [
		{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
		{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
	];
	const detalhes = {};

	for (const vp of vps) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		page.on('console', (m) => { if (m.type() === 'error') erros.push(`[i1-${vp.id}] ${m.text()}`); });
		page.on('pageerror', (e) => erros.push(`[i1-${vp.id}] pageerror: ${e.message}`));
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);

			const pt = await encontrarPontoVitrineTraceFarm(page, vp);
			if (!vp.isMobile) {
				await page.mouse.move(pt.x, pt.y);
				await dormir(80);
			}
			const antesClique = await page.evaluate(inspecionarUiQuartoScript);

			if (vp.isMobile) {
				await page.touchscreen.tap(pt.x, pt.y);
			} else {
				await page.mouse.click(pt.x, pt.y);
			}

			let entrouOk = true;
			try {
				await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			} catch {
				entrouOk = false;
			}
			await dormir(200);

			const noSiteTopo = await page.evaluate(inspecionarUiQuartoScript);
			await page.evaluate(() => window.scrollTo(0, Math.round(document.documentElement.scrollHeight * 0.4)));
			await dormir(150);
			const noSiteMeio = await page.evaluate(inspecionarUiQuartoScript);
			await page.evaluate(() => window.scrollTo(0, 0));
			await dormir(100);

			// Volta pelo link do cabeçalho da TraceFarm
			let voltouOk = true;
			try {
				await page.locator('.tf-back-pill').first().click();
				await aguardarRotaPronta(page, '/', 9000);
				await dormir(250);
			} catch {
				voltouOk = false;
			}

			if (!vp.isMobile) {
				await page.mouse.move(pt.x, pt.y);
				await dormir(80);
			}
			const aposVolta = await page.evaluate(inspecionarUiQuartoScript);

			const limpoTopo =
				noSiteTopo.raizHidden === true &&
				!noSiteTopo.etiqueta.visivel &&
				!noSiteTopo.barraMovel.visivel &&
				!noSiteTopo.btnVoltar.visivel;
			const limpoMeio =
				noSiteMeio.raizHidden === true &&
				!noSiteMeio.etiqueta.visivel &&
				!noSiteMeio.barraMovel.visivel &&
				!noSiteMeio.btnVoltar.visivel;
			const voltaRestaurada =
				aposVolta.path === '/' &&
				aposVolta.quartoAtivo &&
				aposVolta.raizHidden === false &&
				aposVolta.raizAtiva === '1' &&
				(aposVolta.canvasOp ?? 0) >= 0.99 &&
				(vp.isMobile ? aposVolta.barraMovel.visivel : aposVolta.etiqueta.visivel);

			detalhes[vp.id] = {
				ok: entrouOk && limpoTopo && limpoMeio && voltouOk && voltaRestaurada,
				pt,
				entrouOk,
				limpoTopo,
				limpoMeio,
				voltouOk,
				voltaRestaurada,
				antesClique,
				noSiteTopo,
				aposVolta,
			};
		} finally {
			await ctx.close();
		}
	}
	return { ok: Object.values(detalhes).every((d) => d.ok), detalhes };
}

// =========================================================================
// ITEM 2: Esc/Voltar em 10 instantes da ida e 10 da volta + /?quarto=parado
// =========================================================================
async function testarItem2(browser, erros) {
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();
	page.on('console', (m) => { if (m.type() === 'error') erros.push(`[i2] ${m.text()}`); });
	page.on('pageerror', (e) => erros.push(`[i2] pageerror: ${e.message}`));

	const res = {
		quartoParadoBack: null,
		backIda10: [],
		escIda10: [],
		volta10: [],
	};

	try {
		// 2a. /?quarto=parado -> entrar TraceFarm -> history.back()
		await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
		await aguardarQuartoENavProntos(page);
		await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
		await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
		await page.evaluate(() => window.history.back());
		let paradoVoltou = true;
		try {
			await aguardarRotaPronta(page, '/', 9000);
		} catch {
			paradoVoltou = false;
		}
		await dormir(200);
		const stParado = await page.evaluate(() => {
			const c = document.querySelector('[data-palco]');
			const st = window.__wrRotas?.obterEstatisticasPalco();
			return {
				path: location.pathname,
				search: location.search,
				quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
				canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
				canvasStyleOp: c?.style.opacity ?? null,
				pausado: st?.pausado ?? null,
				leakedOverlays: document.querySelectorAll('[data-tf-morph-overlay]').length,
				wrPassagem: document.documentElement.dataset.wrPassagem ?? null,
			};
		});
		res.quartoParadoBack = {
			ok:
				paradoVoltou &&
				stParado.path === '/' &&
				stParado.quartoAtivo &&
				stParado.canvasOp >= 0.99 &&
				stParado.pausado === false &&
				stParado.leakedOverlays === 0 &&
				stParado.wrPassagem !== '1',
			...stParado,
		};

		// 2b. history.back() em 10 instantes da IDA
		const temposIda = [30, 80, 150, 260, 420, 600, 850, 1150, 1500, 1900];
		for (const dt of temposIda) {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
			await dormir(dt);
			await page.evaluate(() => window.history.back());
			let okRota = true;
			try {
				await aguardarRotaPronta(page, '/', 9000);
			} catch {
				okRota = false;
			}
			await dormir(150);
			const st = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const p = window.__wrRotas?.obterEstatisticasPalco();
				return {
					path: location.pathname,
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					tfPass: document.documentElement.classList.contains('tf-em-passagem'),
					tfAtiva: document.documentElement.classList.contains('tf-exposicao-ativa'),
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					pausado: p?.pausado ?? null,
					leakedOverlays: document.querySelectorAll('[data-tf-morph-overlay]').length,
					navAtiva: document.querySelector('[data-quarto-nav]')?.dataset.navAtiva ?? null,
				};
			});
			res.backIda10.push({
				dt,
				ok:
					okRota &&
					st.path === '/' &&
					st.quartoAtivo &&
					!st.tfPass &&
					!st.tfAtiva &&
					st.canvasOp >= 0.99 &&
					st.pausado === false &&
					st.leakedOverlays === 0 &&
					st.navAtiva === '1',
				...st,
			});
		}

		// 2c. Escape em 10 instantes da IDA (contrato roteador: Esc ignorado na ida -> conclui em TraceFarm -> próximo Esc volta limpo)
		const temposEsc = [40, 120, 240, 400, 600, 850, 1100, 1400, 1750, 2050];
		for (const dt of temposEsc) {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
			await dormir(dt);
			await page.keyboard.press('Escape');
			let chegouTrace = true;
			try {
				await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			} catch {
				chegouTrace = false;
			}
			// Próximo Esc volta ao Quarto limpo
			let voltouQuarto = true;
			if (chegouTrace) {
				await page.keyboard.press('Escape');
				try {
					await aguardarRotaPronta(page, '/', 9000);
				} catch {
					voltouQuarto = false;
				}
			} else {
				voltouQuarto = false;
			}
			await dormir(150);
			const st = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const p = window.__wrRotas?.obterEstatisticasPalco();
				return {
					path: location.pathname,
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					pausado: p?.pausado ?? null,
					leakedOverlays: document.querySelectorAll('[data-tf-morph-overlay]').length,
				};
			});
			res.escIda10.push({
				dt,
				ok:
					chegouTrace &&
					voltouQuarto &&
					st.path === '/' &&
					st.quartoAtivo &&
					st.canvasOp >= 0.99 &&
					st.pausado === false &&
					st.leakedOverlays === 0,
				chegouTrace,
				voltouQuarto,
				...st,
			});
		}

		// 2d. 10 instantes da VOLTA (5x history.forward() cancelando volta + 5x Esc durante volta)
		const casosVolta = [
			{ dt: 30, acao: 'fwd' },
			{ dt: 120, acao: 'esc' },
			{ dt: 220, acao: 'fwd' },
			{ dt: 350, acao: 'esc' },
			{ dt: 480, acao: 'fwd' },
			{ dt: 620, acao: 'esc' },
			{ dt: 780, acao: 'fwd' },
			{ dt: 950, acao: 'esc' },
			{ dt: 1120, acao: 'fwd' },
			{ dt: 1300, acao: 'esc' },
		];
		for (const cv of casosVolta) {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			await page.evaluate(() => window.history.back());
			await dormir(cv.dt);
			if (cv.acao === 'fwd') {
				await page.evaluate(() => window.history.forward());
			} else {
				await page.keyboard.press('Escape');
			}
			const alvoEsp = cv.acao === 'fwd' ? '/obras/tracefarm/' : '/';
			let okRota = true;
			try {
				await aguardarRotaPronta(page, alvoEsp, 9000);
			} catch {
				okRota = false;
			}
			await dormir(150);
			const st = await page.evaluate((esp) => {
				const c = document.querySelector('[data-palco]');
				const p = window.__wrRotas?.obterEstatisticasPalco();
				return {
					path: location.pathname,
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					pausado: p?.pausado ?? null,
					leakedOverlays: document.querySelectorAll('[data-tf-morph-overlay]').length,
					tfPass: document.documentElement.classList.contains('tf-em-passagem'),
					esperado: esp,
				};
			}, alvoEsp);
			const ok =
				okRota &&
				st.path === alvoEsp &&
				!st.tfPass &&
				st.leakedOverlays === 0 &&
				(alvoEsp === '/'
					? st.quartoAtivo && st.canvasOp >= 0.99 && st.pausado === false
					: !st.quartoAtivo);
			res.volta10.push({ ...cv, ok, ...st });
		}
	} finally {
		await ctx.close();
	}

	const ok =
		Boolean(res.quartoParadoBack?.ok) &&
		res.backIda10.every((x) => x.ok) &&
		res.escIda10.every((x) => x.ok) &&
		res.volta10.every((x) => x.ok);
	return {
		ok,
		quartoParadoBack: res.quartoParadoBack,
		backIdaPass: `${res.backIda10.filter((x) => x.ok).length}/${res.backIda10.length}`,
		escIdaPass: `${res.escIda10.filter((x) => x.ok).length}/${res.escIda10.length}`,
		voltaPass: `${res.volta10.filter((x) => x.ok).length}/${res.volta10.length}`,
		backIdaFalhas: res.backIda10.filter((x) => !x.ok),
		escIdaFalhas: res.escIda10.filter((x) => !x.ok),
		voltaFalhas: res.volta10.filter((x) => !x.ok),
	};
}

// =========================================================================
// ITEM 3 + R2: Passaporte 3D, Link Direto, Sem JS, Reduzido, Rolagem, FPS, 10 Voltas, Folha
// =========================================================================
async function testarItem3ER2(browser, erros) {
	const out = {};

	// 3a. Vindo da sala: passaporte 3D vivo, abre/gira com rolagem, 1 contexto, 0 rAF parado, 0 overflow, 10 voltas
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		page.on('console', (m) => { if (m.type() === 'error') erros.push(`[i3-desk] ${m.text()}`); });
		page.on('pageerror', (e) => erros.push(`[i3-desk] pageerror: ${e.message}`));
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, { width: 1440, height: 900, isMobile: false });
			await page.mouse.move(pt.x, pt.y);
			await dormir(60);

			// Medir FPS morph desktop
			await page.evaluate(() => {
				window.__dts = [];
				window.__lastT = 0;
				window.__rec = true;
				const f = (t) => {
					if (!window.__rec) return;
					if (window.__lastT > 0) window.__dts.push(t - window.__lastT);
					window.__lastT = t;
					requestAnimationFrame(f);
				};
				requestAnimationFrame(f);
			});
			await page.mouse.click(pt.x, pt.y);
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			const deskMorphFps = await page.evaluate(() => {
				window.__rec = false;
				const dts = window.__dts.filter((d) => d > 0 && d < 2000);
				const tot = dts.reduce((a, b) => a + b, 0);
				return {
					fps: tot > 0 ? Number(((dts.length * 1000) / tot).toFixed(1)) : 0,
					maxMs: dts.length ? Number(Math.max(...dts).toFixed(1)) : 0,
					frames: dts.length,
				};
			});

			await dormir(250);
			const pp3dTopo = await page.evaluate(() => {
				const st = window.__tfProduto?.getState?.();
				const c = document.querySelector('[data-palco]');
				const ppHtml = document.querySelector('#tf-hero-passport');
				const palco = window.__wrRotas?.obterEstatisticasPalco();
				return {
					passport3dAtivo: document.documentElement.dataset.tfPassport3d === '1',
					canvasOp: c ? Number(getComputedStyle(c).opacity) : 0,
					canvasVis: c ? getComputedStyle(c).visibility : '',
					ppHtmlOp: ppHtml ? Number(getComputedStyle(ppHtml).opacity) : -1,
					contextoId: palco?.contextoId ?? null,
					pausado: palco?.pausado ?? null,
					rafPending: st?.rafPending ?? null,
					passportDeg: st?.passportDeg ?? null,
				};
			});

			// Rolagem calma por ato (roda 100px, trackpad 20x8px, PageDown, Space)
			const spans = await page.evaluate(() => {
				const vh = window.innerHeight;
				const s = (sel) => {
					const el = document.querySelector(sel);
					return el ? Math.max(1, el.getBoundingClientRect().height - vh) : 1;
				};
				return {
					hero: s('[data-tf-chapter="hero"]'),
					journey: s('[data-tf-chapter="journey"]'),
					seo: s('[data-tf-chapter="seo"]'),
					panel: s('[data-tf-chapter="panel"]'),
				};
			});
			await page.mouse.move(720, 450);
			await page.mouse.wheel(0, 100);
			await dormir(160);
			const yWheel = await page.evaluate(() => window.scrollY);
			const wheelPct = Number(((yWheel / spans.hero) * 100).toFixed(2));

			await page.evaluate(() => window.scrollTo(0, 0));
			await dormir(120);
			for (let k = 0; k < 20; k++) {
				await page.mouse.wheel(0, 8);
				await dormir(12);
			}
			await dormir(160);
			const yTrack = await page.evaluate(() => window.scrollY);
			const trackPct = Number(((yTrack / spans.hero) * 100).toFixed(2));

			await page.evaluate(() => window.scrollTo(0, 0));
			await dormir(100);
			await page.keyboard.press('PageDown');
			await dormir(120);
			const yPgDn = await page.evaluate(() => window.scrollY);

			// Medir FPS rolagem desktop + verificar passaporte 3D abre/gira e some no capítulo 2
			await page.evaluate(() => {
				window.scrollTo(0, 0);
				window.__dts = [];
				window.__lastT = 0;
				window.__rec = true;
				const f = (t) => {
					if (!window.__rec) return;
					if (window.__lastT > 0) window.__dts.push(t - window.__lastT);
					window.__lastT = t;
					requestAnimationFrame(f);
				};
				requestAnimationFrame(f);
			});
			let maxOverDesk = 0;
			let degAberto = 0;
			let degDesign = 0;
			let canvasOffCap2 = false;
			for (let i = 0; i <= 40; i++) {
				const frac = i / 40;
				await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), frac);
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
				const m = await page.evaluate(() => {
					const st = window.__tfProduto?.getState?.();
					const c = document.querySelector('[data-palco]');
					return {
						over: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
						heroP: st?.heroP ?? 0,
						journeyP: st?.journeyP ?? 0,
						deg: st?.passportDeg ?? 0,
						canvasOp: c ? Number(getComputedStyle(c).opacity) : 0,
					};
				});
				if (m.over > maxOverDesk) maxOverDesk = m.over;
				if (m.heroP >= 0.30 && m.heroP <= 0.42 && m.deg > degAberto) degAberto = m.deg;
				if (m.heroP >= 0.62 && m.heroP <= 0.78) degDesign = m.deg;
				if (m.journeyP >= 0.25 && m.canvasOp <= 0.01) canvasOffCap2 = true;
			}
			const deskScrollFps = await page.evaluate(() => {
				window.__rec = false;
				const dts = window.__dts.filter((d) => d > 0 && d < 2000);
				const tot = dts.reduce((a, b) => a + b, 0);
				return { fps: tot > 0 ? Number(((dts.length * 1000) / tot).toFixed(1)) : 0, frames: dts.length };
			});

			// 0 rAF parado
			await dormir(250);
			const idleDesk = await page.evaluate(async () => {
				const st0 = window.__tfProduto?.getState?.();
				const q0 = window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0;
				await new Promise((r) => setTimeout(r, 450));
				const st1 = window.__tfProduto?.getState?.();
				const q1 = window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0;
				return { raf0: st0?.rafPending, raf1: st1?.rafPending, drawsDelta: q1 - q0 };
			});

			// 10 voltas com 1 contexto WebGL
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.locator('.tf-back-pill').first().click();
			await aguardarRotaPronta(page, '/', 9000);
			const statsIni10 = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco());
			let ok10 = true;
			for (let k = 0; k < 10; k++) {
				await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
				await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
				await page.evaluate(() => window.history.back());
				await aguardarRotaPronta(page, '/', 9000);
			}
			const statsFim10 = await page.evaluate(() => ({
				palco: window.__wrRotas?.obterEstatisticasPalco(),
				leakedOverlays: document.querySelectorAll('[data-tf-morph-overlay]').length,
				canvasOp: Number(getComputedStyle(document.querySelector('[data-palco]')).opacity),
			}));
			ok10 =
				statsFim10.palco?.contextoId === statsIni10?.contextoId &&
				statsFim10.palco?.perdasContexto === 0 &&
				statsFim10.palco?.geometries === statsIni10?.geometries &&
				statsFim10.palco?.textures === statsIni10?.textures &&
				statsFim10.leakedOverlays === 0 &&
				statsFim10.canvasOp >= 0.99;

			out.desktop = {
				ok:
					pp3dTopo.passport3dAtivo &&
					pp3dTopo.canvasOp >= 0.99 &&
					pp3dTopo.ppHtmlOp <= 0.01 &&
					pp3dTopo.contextoId === 1 &&
					degAberto >= 120 &&
					degDesign >= 90 &&
					canvasOffCap2 &&
					wheelPct <= 3.5 &&
					trackPct <= 5.5 &&
					yPgDn >= 400 &&
					maxOverDesk === 0 &&
					idleDesk.raf1 === false &&
					idleDesk.drawsDelta === 0 &&
					ok10,
				deskMorphFps,
				deskScrollFps,
				pp3dTopo,
				degAberto,
				degDesign,
				canvasOffCap2,
				rolagem: { wheelPct, trackPct, yPgDn },
				maxOverDesk,
				idleDesk,
				voltas10: { ok: ok10, ini: statsIni10, fim: statsFim10 },
			};
		} finally {
			await ctx.close();
		}
	}

	// 3b. Mobile 390x844 dpr 3 CPU 4x: morph + scroll 3D passport >= 30 fps, swipe, 0 overflow, 0 rAF parado
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		const cdp = await ctx.newCDPSession(page);
		page.on('console', (m) => { if (m.type() === 'error') erros.push(`[i3-mob] ${m.text()}`); });
		page.on('pageerror', (e) => erros.push(`[i3-mob] pageerror: ${e.message}`));
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, { width: 390, height: 844, isMobile: true });

			// CPU 4x para morph + scroll 3D
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
			await page.evaluate(() => {
				window.__dts = [];
				window.__lastT = 0;
				window.__rec = true;
				const f = (t) => {
					if (!window.__rec) return;
					if (window.__lastT > 0) window.__dts.push(t - window.__lastT);
					window.__lastT = t;
					requestAnimationFrame(f);
				};
				requestAnimationFrame(f);
			});
			await page.touchscreen.tap(pt.x, pt.y);
			await aguardarRotaPronta(page, '/obras/tracefarm/', 12000);
			const mobMorph4x = await page.evaluate(() => {
				window.__rec = false;
				const dts = window.__dts.filter((d) => d > 0 && d < 2000);
				const sorted = dts.slice().sort((a, b) => a - b);
				const tot = dts.reduce((a, b) => a + b, 0);
				return {
					fps: tot > 0 ? Number(((dts.length * 1000) / tot).toFixed(1)) : 0,
					p50Ms: sorted.length ? Number(sorted[Math.floor(sorted.length * 0.5)].toFixed(1)) : 0,
					maxMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(1)) : 0,
					frames: dts.length,
				};
			});

			// FPS scroll no Capítulo 1 (passaporte 3D abrindo e girando sob CPU 4x!)
			await page.evaluate(() => {
				window.__dts = [];
				window.__lastT = 0;
				window.__rec = true;
				const f = (t) => {
					if (!window.__rec) return;
					if (window.__lastT > 0) window.__dts.push(t - window.__lastT);
					window.__lastT = t;
					requestAnimationFrame(f);
				};
				requestAnimationFrame(f);
			});
			let maxOverMob = 0;
			for (let i = 0; i <= 20; i++) {
				const frac = (i / 20) * 0.24; // todo o Capítulo 1 com 3D ativo!
				await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), frac);
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
			}
			const mobScroll3d4x = await page.evaluate(() => {
				window.__rec = false;
				const dts = window.__dts.filter((d) => d > 0 && d < 2000);
				const tot = dts.reduce((a, b) => a + b, 0);
				return {
					fps: tot > 0 ? Number(((dts.length * 1000) / tot).toFixed(1)) : 0,
					frames: dts.length,
					passport3dAtivo: document.documentElement.dataset.tfPassport3d === '1',
				};
			});

			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
			for (let i = 0; i <= 20; i++) {
				await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), i / 20);
				const ov = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
				if (ov > maxOverMob) maxOverMob = ov;
			}
			const idleMob = await page.evaluate(() => window.__tfProduto?.getState?.()?.rafPending ?? null);

			out.mobile4x = {
				ok:
					mobMorph4x.fps >= 30 &&
					mobScroll3d4x.fps >= 30 &&
					mobScroll3d4x.passport3dAtivo &&
					maxOverMob === 0 &&
					idleMob === false,
				mobMorph4x,
				mobScroll3d4x,
				maxOverMob,
				idleMob,
			};
		} finally {
			await ctx.close();
		}
	}

	// 3c. Link direto /obras/tracefarm/ em 3G: h1 antes de qualquer byte de Three, depois 3D carrega ocioso com 1 contexto
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		const cdp = await ctx.newCDPSession(page);
		page.on('console', (m) => { if (m.type() === 'error') erros.push(`[i3-direto] ${m.text()}`); });
		page.on('pageerror', (e) => erros.push(`[i3-direto] pageerror: ${e.message}`));
		try {
			await cdp.send('Network.emulateNetworkConditions', {
				offline: false,
				downloadThroughput: (500 * 1024) / 8,
				uploadThroughput: (250 * 1024) / 8,
				latency: 350,
			});
			const t0 = Date.now();
			let firstThreeMs = null;
			page.on('response', (r) => {
				const u = r.url();
				if (firstThreeMs === null && (u.includes('/pecas.') || u.includes('/modo-quarto.') || u.includes('/passaporte-3d.'))) {
					firstThreeMs = Date.now() - t0;
				}
			});
			const pNav = page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load', timeout: 30000 });
			await page.waitForSelector('h1', { state: 'visible', timeout: 15000 });
			const h1Ms = Date.now() - t0;
			const threeBeforeH1 = firstThreeMs !== null;
			await pNav;
			await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: -1, uploadThroughput: -1, latency: 0 });

			let ativo3d = false;
			try {
				await page.waitForFunction(() => document.documentElement.dataset.tfPassport3d === '1', undefined, { timeout: 12000 });
				ativo3d = true;
			} catch {}
			const stDir = await page.evaluate(() => ({
				quartoPrecarregadoOcioso: window.__wrRotas?.obterTelemetria()?.quartoPrecarregadoOcioso ?? false,
				contextoId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? null,
				passport3dAtivo: document.documentElement.dataset.tfPassport3d === '1',
			}));
			out.linkDireto = {
				ok: !threeBeforeH1 && ativo3d && stDir.quartoPrecarregadoOcioso && stDir.contextoId === 1,
				h1Ms,
				firstThreeMs,
				threeBeforeH1,
				...stDir,
			};
		} finally {
			await ctx.close();
		}
	}

	// 3d. Sem JS, Sem WebGL, Movimento Reduzido -> passaporte HTML/SVG estático bonito visível
	{
		// Sem JS
		const ctxNoJs = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
		const pNoJs = await ctxNoJs.newPage();
		await pNoJs.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		const noJs = await pNoJs.evaluate(() => {
			const pp = document.querySelector('#tf-hero-passport');
			const r = pp?.getBoundingClientRect();
			const h1 = document.querySelector('main h1');
			return {
				h1Ok: Boolean(h1 && h1.getBoundingClientRect().height > 20),
				ppVis: Boolean(pp && r && r.width > 120 && r.height > 180 && Number(getComputedStyle(pp).opacity) >= 0.99),
				overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
				temHex: Boolean(document.querySelector('.tf-pp-hex')),
				temMark: Boolean(document.querySelector('.tf-pp-mark')),
			};
		});
		await ctxNoJs.close();

		// Sem WebGL
		const ctxNoGl = await browser.newContext({ viewport: { width: 1440, height: 900 } });
		await ctxNoGl.addInitScript(() => {
			const orig = HTMLCanvasElement.prototype.getContext;
			HTMLCanvasElement.prototype.getContext = function (t, ...rest) {
				if (t === 'webgl' || t === 'webgl2' || t === 'experimental-webgl') return null;
				return orig.call(this, t, ...rest);
			};
		});
		const pNoGl = await ctxNoGl.newPage();
		await pNoGl.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await dormir(1200);
		const noGl = await pNoGl.evaluate(() => {
			const pp = document.querySelector('#tf-hero-passport');
			const r = pp?.getBoundingClientRect();
			return {
				passport3dAtivo: document.documentElement.dataset.tfPassport3d === '1',
				ppVis: Boolean(pp && r && r.width > 120 && r.height > 180 && Number(getComputedStyle(pp).opacity) >= 0.99),
				overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
			};
		});
		await ctxNoGl.close();

		// Movimento reduzido
		const ctxRed = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
		const pRed = await ctxRed.newPage();
		await pRed.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await dormir(900);
		const red = await pRed.evaluate(() => {
			const pp = document.querySelector('#tf-hero-passport');
			const r = pp?.getBoundingClientRect();
			return {
				passport3dAtivo: document.documentElement.dataset.tfPassport3d === '1',
				scrollAtivo: document.documentElement.classList.contains('tf-scroll-ativo'),
				ppVis: Boolean(pp && r && r.width > 120 && r.height > 180 && Number(getComputedStyle(pp).opacity) >= 0.99),
				overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
			};
		});
		await ctxRed.close();

		out.fallbacks = {
			ok:
				noJs.h1Ok && noJs.ppVis && noJs.overflow === 0 && !noJs.temHex && noJs.temMark &&
				!noGl.passport3dAtivo && noGl.ppVis && noGl.overflow === 0 &&
				!red.passport3dAtivo && !red.scrollAtivo && red.ppVis && red.overflow === 0,
			noJs,
			noGl,
			red,
		};
	}

	out.ok = Boolean(out.desktop?.ok && out.mobile4x?.ok && out.linkDireto?.ok && out.fallbacks?.ok);
	return out;
}

// =========================================================================
// CAPTURAS + FOLHA DE 20 MOMENTOS (só no --modo=completo)
// =========================================================================
async function capturar20Momentos(browser) {
	fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
	const frames = [];

	const ctxD = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await ctxD.newPage();
	try {
		await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
		await aguardarQuartoENavProntos(page);
		const pt = await encontrarPontoVitrineTraceFarm(page, { width: 1440, height: 900, isMobile: false });
		await page.mouse.move(pt.x, pt.y);
		await dormir(60);

		const snap = async (idx, nome) => {
			const arq = path.join(CAPTURAS_DIR, `${String(idx).padStart(2, '0')}-${nome}.png`);
			const buf = await page.screenshot({ path: arq });
			frames.push({ label: `${String(idx).padStart(2, '0')} · ${nome}`, buf });
		};

		await snap(1, 'quarto-hover-tracefarm');

		// Travar morph da ida para capturar t=0.18, 0.45, 0.72, 0.92
		await page.evaluate(() => { window.__tfMorphTravar = true; });
		await page.mouse.click(pt.x, pt.y);
		await page.waitForFunction(() => Boolean(window.__tfMorphDebug), undefined, { timeout: 9000 });
		for (const [idx, t, lbl] of [[2, 0.18, 'morph-ida-t18'], [3, 0.45, 'morph-ida-t45'], [4, 0.72, 'morph-ida-t72'], [5, 0.92, 'morph-ida-t92']]) {
			await page.evaluate((v) => window.__tfMorphDebug.setProgress(v), t);
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			await snap(idx, lbl);
		}
		await page.evaluate(() => {
			window.__tfMorphTravar = false;
			window.__tfMorphDebug?.finish();
		});
		await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
		await dormir(250);

		// 06..15: Rolagem em desktop (Passaporte 3D fechado, abrindo, aberto, Design 3D, Marketing FLIP meio e assentado, SEO, Dev, Fechamento)
		const pontosDesk = [
			[6, 0.0, 'hero-3d-fechado'],
			[7, 0.06, 'hero-3d-abrindo'],
			[8, 0.10, 'hero-3d-dossie'],
			[9, 0.16, 'design-3d-camadas'],
			[10, 0.30, 'caminho-etapas'],
			[11, 0.355, 'mkt-flip-meio'],
			[12, 0.40, 'mkt-ego-assentado'],
			[13, 0.46, 'mkt-cliente-final'],
			[14, 0.64, 'seo-arvore-serp'],
			[15, 0.86, 'dev-painel-metricas'],
			[16, 1.0, 'fechamento-paisagem'],
		];
		for (const [idx, frac, lbl] of pontosDesk) {
			await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), frac);
			await dormir(140);
			await snap(idx, lbl);
		}

		// 17: Volta ao Quarto limpo
		await page.evaluate(() => window.scrollTo(0, 0));
		await page.locator('.tf-back-pill').first().click();
		await aguardarRotaPronta(page, '/', 9000);
		await dormir(200);
		await snap(17, 'volta-quarto-limpo');
	} finally {
		await ctxD.close();
	}

	// 18..20: Mobile 390x844 (entrou pela Vitrine -> sem barra móvel presa!, passaporte 3D aberto, Design/Marketing)
	const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
	const pM = await ctxM.newPage();
	try {
		await pM.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
		await aguardarQuartoENavProntos(pM);
		const ptM = await encontrarPontoVitrineTraceFarm(pM, { width: 390, height: 844, isMobile: true });
		await pM.touchscreen.tap(ptM.x, ptM.y);
		await aguardarRotaPronta(pM, '/obras/tracefarm/', 9000);
		await dormir(250);

		const snapM = async (idx, nome) => {
			const arq = path.join(CAPTURAS_DIR, `${String(idx).padStart(2, '0')}-${nome}.png`);
			const buf = await pM.screenshot({ path: arq });
			frames.push({ label: `${String(idx).padStart(2, '0')} · ${nome}`, buf });
		};
		await snapM(18, 'mobile-hero-3d-sem-barra');
		await pM.evaluate(() => window.__tfProduto?.scrollToFraction?.(0.10));
		await dormir(150);
		await snapM(19, 'mobile-3d-dossie');
		await pM.evaluate(() => window.__tfProduto?.scrollToFraction?.(0.16));
		await dormir(150);
		await snapM(20, 'mobile-design-3d');
	} finally {
		await ctxM.close();
	}

	// Monta folha 5 colunas x 4 linhas (20 momentos)
	const cols = 5, rows = 4, tw = 384, th = 240, pad = 12, labelH = 26;
	const W = cols * tw + (cols + 1) * pad;
	const H = rows * (th + labelH) + (rows + 1) * pad;
	const composites = [];
	for (let i = 0; i < Math.min(20, frames.length); i++) {
		const c = i % cols;
		const r = Math.floor(i / cols);
		const x = pad + c * (tw + pad);
		const y = pad + r * (th + labelH + pad);
		const thumb = await sharp(frames[i].buf).resize(tw, th, { fit: 'contain', background: '#eaeae6' }).png().toBuffer();
		composites.push({ input: thumb, left: x, top: y });
		const svgLbl = Buffer.from(
			`<svg width="${tw}" height="${labelH}" xmlns="http://www.w3.org/2000/svg"><rect width="${tw}" height="${labelH}" fill="#243535"/><text x="8" y="17" font-family="Arial,sans-serif" font-size="12" font-weight="600" fill="#ffe100">${frames[i].label}</text></svg>`,
		);
		composites.push({ input: svgLbl, left: x, top: y + th });
	}
	fs.mkdirSync(path.dirname(FOLHA_DEST), { recursive: true });
	await sharp({ create: { width: W, height: H, channels: 4, background: '#f4f4f4' } })
		.composite(composites)
		.png()
		.toFile(FOLHA_DEST);
	return { folha: FOLHA_DEST, capturasDir: CAPTURAS_DIR, totalFrames: frames.length };
}

// =========================================================================
// MAIN
// =========================================================================
await aguardarRamLivre(`tracefarm-r3 (${MODO})`);
if (!PULAR_BUILD) rodarBuild();

const server = await subirServidorDist(PORTA);
const browser = await chromium.launch({
	channel: 'chrome',
	headless: true,
	args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
});

const timer = setTimeout(async () => {
	console.error('[timeout] 15 min excedido!');
	try { await browser.close(); } catch {}
	server.close(() => process.exit(1));
}, TIMEOUT_GLOBAL_MS);
timer.unref?.();

const erros = [];
const resumo = { modo: MODO, timestamp: new Date().toISOString(), erros };

try {
	console.log(`[r3:${MODO}] Item 1 (UI do Quarto limpa ao entrar pela Vitrine)...`);
	resumo.item1 = await testarItem1(browser, erros);
	console.log(`  Item 1: ${resumo.item1.ok ? 'PASS' : 'FAIL'}`);

	console.log(`[r3:${MODO}] Item 2 (10x back ida, 10x Esc ida, 10x volta, /?quarto=parado)...`);
	resumo.item2 = await testarItem2(browser, erros);
	console.log(`  Item 2: ${resumo.item2.ok ? 'PASS' : 'FAIL'} · parado=${resumo.item2.quartoParadoBack?.ok} · backIda=${resumo.item2.backIdaPass} · escIda=${resumo.item2.escIdaPass} · volta=${resumo.item2.voltaPass}`);

	if (MODO === 'completo' || MODO === 'item3') {
		console.log(`[r3:${MODO}] Item 3 + R2 (Passaporte 3D, FPS CPU 4x, rolagem, link direto, fallbacks, 10 voltas)...`);
		resumo.item3 = await testarItem3ER2(browser, erros);
		console.log(`  Item 3+R2: ${resumo.item3.ok ? 'PASS' : 'FAIL'} · desk=${resumo.item3.desktop?.ok} · mob4x=${resumo.item3.mobile4x?.ok} (morph=${resumo.item3.mobile4x?.mobMorph4x?.fps}fps, scroll3d=${resumo.item3.mobile4x?.mobScroll3d4x?.fps}fps) · direto=${resumo.item3.linkDireto?.ok} · fallbacks=${resumo.item3.fallbacks?.ok}`);
	}

	if (MODO === 'completo') {
		console.log(`[r3:${MODO}] Capturando 20 momentos e folha...`);
		resumo.capturas = await capturar20Momentos(browser);
		console.log(`  Folha: ${resumo.capturas.folha} (${resumo.capturas.totalFrames} quadros)`);
	}

	resumo.consoleLimpo = erros.length === 0;
	resumo.ok =
		resumo.item1.ok &&
		resumo.item2.ok &&
		(resumo.item3 ? resumo.item3.ok : true) &&
		resumo.consoleLimpo;
} finally {
	clearTimeout(timer);
	try { await browser.close(); } catch {}
	await new Promise((r) => server.close(() => r()));
}

fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
fs.writeFileSync(OUT_JSON, JSON.stringify(resumo, null, 2), 'utf8');
console.log(`[r3:${MODO}] SALVO em ${OUT_JSON} · FINAL=${resumo.ok ? 'PASS' : 'FAIL'} · erros=${erros.length}`);
if (MODO !== 'controle' && !resumo.ok) {
	process.exit(1);
}
