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
const OUT_JSON =
	process.argv.find((a) => a.startsWith('--out='))?.slice('--out='.length) ??
	path.join(ROOT_DIR, 'docs', 'gauntlet', 'produto', 'rodada-4', `resultado-${MODO}.json`);
const CAPTURAS_DIR =
	process.argv.find((a) => a.startsWith('--capturas='))?.slice('--capturas='.length) ??
	path.resolve('C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/r5-capturas');
const FOLHA_DEST = path.join(ROOT_DIR, 'docs', 'gauntlet', 'produto', 'capturas', 'folha-20-momentos.png');

const VPS_R5 = [
	{ id: '320x568', width: 320, height: 568, dpr: 3, isMobile: true, hasTouch: true, land: false },
	{ id: '568x320', width: 568, height: 320, dpr: 3, isMobile: true, hasTouch: true, land: true },
	{ id: '360x640', width: 360, height: 640, dpr: 3, isMobile: true, hasTouch: true, land: false },
	{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, land: false },
	{ id: '740x360', width: 740, height: 360, dpr: 3, isMobile: true, hasTouch: true, land: true },
	{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true, land: true },
];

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
		const gb = (livre / 1024 ** 3).toFixed(2);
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
	if (!vp.isMobile) {
		for (let fy = 0.42; fy <= 0.66; fy += 0.04) {
			for (let fx = 0.48; fx <= 0.68; fx += 0.03) {
				const x = Math.round(vp.width * fx);
				const y = Math.round(vp.height * fy);
				await page.mouse.move(x, y);
				await dormir(20);
				const hov = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.obraHover ?? null);
				if (hov === 'tracefarm') return { x, y };
			}
		}
		return { x: Math.round(vp.width * 0.57), y: Math.round(vp.height * 0.54) };
	}

	const achado = await page.evaluate(() => {
		const sup = document.querySelector('[data-nav-superficie]');
		if (!sup) return null;
		const w = window.innerWidth;
		const h = window.innerHeight;
		for (let fy = 0.34; fy <= 0.72; fy += 0.04) {
			for (let fx = 0.38; fx <= 0.84; fx += 0.04) {
				const x = Math.round(w * fx);
				const y = Math.round(h * fy);
				sup.dispatchEvent(
					new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true }),
				);
				if (window.__wrNavegacao?.obterEstado()?.obraHover === 'tracefarm') {
					sup.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: true }));
					return { x, y };
				}
			}
		}
		return null;
	});
	if (achado) return achado;
	return vp.width < vp.height ? { x: 268, y: 450 } : { x: Math.round(vp.width * 0.56), y: Math.round(vp.height * 0.54) };
}

async function rolarAteHeroP(page, alvoHeroP) {
	const frac = await page.evaluate((target) => {
		const hero = document.querySelector('[data-tf-chapter="hero"]');
		const vh = window.innerHeight || 900;
		const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
		if (!hero) return 0;
		const r = hero.getBoundingClientRect();
		const top = r.top + window.scrollY;
		const span = Math.max(1, r.height - vh);
		const y = top + target * span;
		return Math.min(1, Math.max(0, y / maxScroll));
	}, alvoHeroP);
	await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), frac);
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function rolarAteSecaoP(page, secao, alvoP) {
	const frac = await page.evaluate(
		({ sec, target }) => {
			const el = document.querySelector(`[data-tf-chapter="${sec}"]`);
			const vh = window.innerHeight || 900;
			const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
			if (!el) return 0;
			const r = el.getBoundingClientRect();
			const top = r.top + window.scrollY;
			const span = Math.max(1, r.height - vh);
			const y = top + target * span;
			return Math.min(1, Math.max(0, y / maxScroll));
		},
		{ sec: secao, target: alvoP },
	);
	await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), frac);
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function inspecionarPixelsPassaporte(buf, dpr, layoutInfo) {
	const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
	const W = info.width;
	const H = info.height;
	const ch = info.channels;
	const sx = (v) => Math.min(W - 1, Math.max(0, Math.round(v * dpr)));
	const sy = (v) => Math.min(H - 1, Math.max(0, Math.round(v * dpr)));

	const hdrY = sy(layoutInfo.hdrBot + 2);
	const xMin = sx(Math.max(0, layoutInfo.slotLeft - layoutInfo.slotWidth * 0.6));
	const xMax = sx(Math.min(layoutInfo.vpW, layoutInfo.slotRight + layoutInfo.slotWidth * 0.5));
	const yMin = hdrY;
	const yMax = sy(layoutInfo.vpH);

	const ehCorPassaporte = (r, g, b) => {
		const verdeCapa = g > r + 10 && g >= b && g >= 35 && r < 95 && b < 95;
		const amareloSelo = r > 210 && g > 190 && b < 80;
		const bordaEscura = r < 65 && g < 80 && b < 80;
		return verdeCapa || amareloSelo || bordaEscura;
	};

	let pixelsPassaporte = 0;
	let minPy = H;
	let maxPy = 0;
	let minPx = W;
	let maxPx = 0;

	const slotYStart = sy(Math.max(0, layoutInfo.slotTop - 16));
	const slotYEnd = sy(Math.min(layoutInfo.vpH, layoutInfo.slotBottom + 16));

	for (let y = Math.max(yMin, slotYStart); y < Math.min(yMax, slotYEnd); y++) {
		for (let x = xMin; x <= xMax; x++) {
			const idx = (y * W + x) * ch;
			if (ehCorPassaporte(data[idx], data[idx + 1], data[idx + 2])) {
				pixelsPassaporte++;
				if (y < minPy) minPy = y;
				if (y > maxPy) maxPy = y;
				if (x < minPx) minPx = x;
				if (x > maxPx) maxPx = x;
			}
		}
	}

	let bordaInfCortada = false;
	for (let y = Math.max(0, H - Math.max(2, Math.round(dpr))); y < H; y++) {
		for (let x = xMin; x <= xMax; x++) {
			const idx = (y * W + x) * ch;
			if (ehCorPassaporte(data[idx], data[idx + 1], data[idx + 2])) {
				bordaInfCortada = true;
				break;
			}
		}
		if (bordaInfCortada) break;
	}

	let bordaDirCortada = false;
	for (let y = Math.max(yMin, slotYStart); y < Math.min(yMax, slotYEnd); y++) {
		for (let x = Math.max(0, W - Math.max(2, Math.round(dpr))); x < W; x++) {
			const idx = (y * W + x) * ch;
			if (ehCorPassaporte(data[idx], data[idx + 1], data[idx + 2])) {
				bordaDirCortada = true;
				break;
			}
		}
		if (bordaDirCortada) break;
	}

	return {
		pixelsPassaporte,
		bordaInfCortada,
		bordaDirCortada,
		bboxCss:
			pixelsPassaporte > 0
				? {
						left: Math.round(minPx / dpr),
						top: Math.round(minPy / dpr),
						right: Math.round(maxPx / dpr),
						bottom: Math.round(maxPy / dpr),
					}
				: null,
	};
}

// =========================================================================
// ITEM 1: Perda de WebGL no Cap. 1 -> reserva HTML na hora; restore -> 3D volta sem warning
// =========================================================================
async function testarItem1(browser, erros, incluirSabotagem) {
	const rodarCaso = async (sabotar) => {
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		const avisosWebgl = [];
		const errosLocais = [];
		page.on('console', (m) => {
			const txt = m.text();
			if (m.type() === 'error') errosLocais.push(txt);
			if (m.type() === 'warning' && /INVALID_OPERATION|deleteVertexArray|delete:|WebGL:/i.test(txt)) {
				avisosWebgl.push(txt);
			}
		});
		page.on('pageerror', (e) => errosLocais.push(`pageerror: ${e.message}`));

		if (sabotar) {
			await page.route('**/passaporte-3d.*.js', async (route) => {
				const res = await route.fetch();
				let body = await res.text();
				body = body.replaceAll('webglcontextlost', 'wr_sabotado_lost').replaceAll('webglcontextrestored', 'wr_sabotado_rest');
				await route.fulfill({ response: res, body });
			});
		}

		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			await rolarAteHeroP(page, 0.5);
			await dormir(150);

			const antes = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const pp = document.querySelector('#tf-hero-passport');
				return {
					pp3d: document.documentElement.dataset.tfPassport3d ?? null,
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					ppHtmlOp: pp ? Number(getComputedStyle(pp).opacity) : -1,
					deg: window.__tfProduto?.getState?.()?.passportDeg ?? 0,
				};
			});

			// Perde WebGL estando no Capítulo 1
			await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const gl = c?.getContext('webgl2') || c?.getContext('webgl');
				window.__extR4 = gl?.getExtension('WEBGL_lose_context') ?? null;
				window.__extR4?.loseContext();
			});
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

			// IMEDIATO (sem rolar!): HTML fallback já deve aparecer na hora!
			const duranteImediato = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const pp = document.querySelector('#tf-hero-passport');
				const r = pp?.getBoundingClientRect();
				return {
					pp3d: document.documentElement.dataset.tfPassport3d ?? null,
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					canvasVis: c ? getComputedStyle(c).visibility : '',
					ppHtmlOp: pp ? Number(getComputedStyle(pp).opacity) : -1,
					ppRectOk: Boolean(r && r.width > 120 && r.height > 180),
				};
			});

			// Rola durante a perda -> HTML fallback segue visível, zero buraco branco
			await rolarAteHeroP(page, 0.55);
			await dormir(100);
			const duranteAposRolar = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const pp = document.querySelector('#tf-hero-passport');
				return {
					pp3d: document.documentElement.dataset.tfPassport3d ?? null,
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					ppHtmlOp: pp ? Number(getComputedStyle(pp).opacity) : -1,
				};
			});

			// Restaura contexto + rola -> 3D volta na hora, 0 warnings!
			await page.evaluate(() => window.__extR4?.restoreContext());
			await dormir(200);
			await rolarAteHeroP(page, 0.62);
			await dormir(150);

			const aposRestaurar = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const pp = document.querySelector('#tf-hero-passport');
				const r = pp?.getBoundingClientRect();
				return {
					pp3d: document.documentElement.dataset.tfPassport3d ?? null,
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					canvasVis: c ? getComputedStyle(c).visibility : '',
					ppHtmlOp: pp ? Number(getComputedStyle(pp).opacity) : -1,
					slot: r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null,
				};
			});
			const bufRest = await page.screenshot();
			const pxRest = await inspecionarPixelsPassaporte(bufRest, 1, {
				hdrBot: 68,
				vpW: 1440,
				vpH: 900,
				slotLeft: aposRestaurar.slot?.left ?? 800,
				slotTop: aposRestaurar.slot?.top ?? 200,
				slotRight: aposRestaurar.slot?.right ?? 1100,
				slotBottom: aposRestaurar.slot?.bottom ?? 600,
				slotWidth: aposRestaurar.slot?.width ?? 250,
			});

			// Volta ao Quarto para disparar desmontar() + retomar() -> deve ter 0 warnings INVALID_OPERATION!
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.locator('.tf-back-pill').first().click();
			await aguardarRotaPronta(page, '/', 9000);
			await dormir(200);

			const aposVoltaQuarto = await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const st = window.__wrRotas?.obterEstatisticasPalco();
				return {
					path: location.pathname,
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					canvasOp: c ? Number(getComputedStyle(c).opacity) : -1,
					pausado: st?.pausado ?? null,
				};
			});

			// Segundo caso: perder contexto e voltar ao Quarto ainda perdido (0 warnings no desmontar)
			await page.evaluate(() => window.__wrRotas.entrarNaObra('tracefarm'));
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			await rolarAteHeroP(page, 0.45);
			await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const gl = c?.getContext('webgl2') || c?.getContext('webgl');
				window.__extR4b = gl?.getExtension('WEBGL_lose_context') ?? null;
				window.__extR4b?.loseContext();
			});
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			const semRestaurarAntesVolta = await page.evaluate(() => ({
				pp3d: document.documentElement.dataset.tfPassport3d ?? null,
				ppHtmlOp: Number(getComputedStyle(document.querySelector('#tf-hero-passport')).opacity),
			}));
			await page.evaluate(() => window.__extR4b?.restoreContext());
			await dormir(150);
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.locator('.tf-back-pill').first().click();
			await aguardarRotaPronta(page, '/', 9000);
			await dormir(150);

			if (!sabotar && errosLocais.length) {
				erros.push(...errosLocais.map((e) => `[i1] ${e}`));
			}

			const ok =
				antes.pp3d === '1' &&
				antes.canvasOp >= 0.99 &&
				duranteImediato.pp3d === null &&
				duranteImediato.ppHtmlOp >= 0.99 &&
				duranteImediato.ppRectOk &&
				duranteImediato.canvasOp <= 0.01 &&
				duranteAposRolar.pp3d === null &&
				duranteAposRolar.ppHtmlOp >= 0.99 &&
				duranteAposRolar.canvasOp <= 0.01 &&
				aposRestaurar.pp3d === '1' &&
				aposRestaurar.canvasOp >= 0.99 &&
				aposRestaurar.ppHtmlOp <= 0.01 &&
				pxRest.pixelsPassaporte >= 500 &&
				aposVoltaQuarto.path === '/' &&
				aposVoltaQuarto.quartoAtivo &&
				aposVoltaQuarto.canvasOp >= 0.99 &&
				aposVoltaQuarto.pausado === false &&
				semRestaurarAntesVolta.pp3d === null &&
				semRestaurarAntesVolta.ppHtmlOp >= 0.99 &&
				avisosWebgl.length === 0 &&
				errosLocais.length === 0;

			return {
				ok,
				antes,
				duranteImediato,
				duranteAposRolar,
				aposRestaurar,
				pxRest,
				aposVoltaQuarto,
				semRestaurarAntesVolta,
				avisosWebglCount: avisosWebgl.length,
				avisosWebgl: avisosWebgl.slice(0, 15),
				errosLocais,
			};
		} finally {
			await ctx.close();
		}
	};

	const principal = await rodarCaso(false);
	let sabotagem = null;
	if (incluirSabotagem) {
		const sab = await rodarCaso(true);
		sabotagem = { ok: !sab.ok, reprovouComoEsperado: !sab.ok, avisosWebglCount: sab.avisosWebglCount, duranteImediato: sab.duranteImediato };
	}
	return { ok: principal.ok && (sabotagem ? sabotagem.ok : true), principal, sabotagem };
}

// =========================================================================
// ITEM 2: 844x390 dpr 3, 740x360, 568x320 — passaporte inteiro e visível em todos os momentos
// =========================================================================
async function testarItem2(browser, erros, incluirSabotagem) {
	const vps = [
		{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '740x360', width: 740, height: 360, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '568x320', width: 568, height: 320, dpr: 3, isMobile: true, hasTouch: true },
	];
	const momentos = [
		{ id: 'entrada', heroP: 0.0 },
		{ id: 'abrindo', heroP: 0.32 },
		{ id: 'dossie_050', heroP: 0.5 },
		{ id: 'design_074', heroP: 0.74 },
		{ id: 'design_086', heroP: 0.86 },
	];

	const medirViewport = async (vp, sabotarCss) => {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		if (!sabotarCss) {
			page.on('console', (m) => {
				if (m.type() === 'error') erros.push(`[i2-${vp.id}] ${m.text()}`);
			});
			page.on('pageerror', (e) => erros.push(`[i2-${vp.id}] pageerror: ${e.message}`));
		}
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, vp);
			await page.touchscreen.tap(pt.x, pt.y);
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			await dormir(200);

			if (sabotarCss) {
				await page.addStyleTag({
					content: `.tf-hero-grid { grid-template-columns: minmax(0, 1fr) !important; }`,
				});
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			}

			const resultadosMomentos = [];
			for (const mom of momentos) {
				await rolarAteHeroP(page, mom.heroP);
				await dormir(80);
				const st = await page.evaluate(() => {
					const c = document.querySelector('[data-palco]');
					const pp = document.querySelector('#tf-hero-passport');
					const hdr = document.querySelector('#tf-header');
					const copy = document.querySelector('.tf-hero-copy');
					const pal = document.querySelector('.tf-palette-strip');
					const r = pp?.getBoundingClientRect();
					const hr = hdr?.getBoundingClientRect();
					const cr = copy?.getBoundingClientRect();
					const pr = pal?.getBoundingClientRect();
					const hdrBot = hr ? Math.round(hr.bottom) : 0;
					const copySobreSlot =
						Boolean(cr && r) &&
						Math.max(0, Math.min(cr.right, r.right) - Math.max(cr.left, r.left)) > 2 &&
						Math.max(0, Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top)) > 2;
					return {
						pp3d: document.documentElement.dataset.tfPassport3d ?? null,
						canvasOp: c ? Number(getComputedStyle(c).opacity) : 0,
						canvasVis: c ? getComputedStyle(c).visibility : '',
						overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
						hdrBot,
						vpW: window.innerWidth,
						vpH: window.innerHeight,
						slot: r
							? {
									left: Math.round(r.left),
									top: Math.round(r.top),
									right: Math.round(r.right),
									bottom: Math.round(r.bottom),
									width: Math.round(r.width),
									height: Math.round(r.height),
								}
							: null,
						palBottom: pr ? Math.round(pr.bottom) : null,
						copySobreSlot,
					};
				});
				const buf = await page.screenshot();
				const px = await inspecionarPixelsPassaporte(buf, vp.dpr, {
					hdrBot: st.hdrBot,
					vpW: st.vpW,
					vpH: st.vpH,
					slotLeft: st.slot?.left ?? vp.width * 0.5,
					slotTop: st.slot?.top ?? st.hdrBot,
					slotRight: st.slot?.right ?? vp.width,
					slotBottom: st.slot?.bottom ?? vp.height,
					slotWidth: st.slot?.width ?? 120,
				});

				const slotDentro =
					Boolean(st.slot) &&
					st.slot.width >= 55 &&
					st.slot.height >= 80 &&
					st.slot.top >= st.hdrBot - 1 &&
					st.slot.bottom <= st.vpH + 1 &&
					st.slot.left >= 0 &&
					st.slot.right <= st.vpW + 1;
				const ok =
					st.pp3d === '1' &&
					st.canvasOp >= 0.99 &&
					st.canvasVis === 'visible' &&
					st.overflow === 0 &&
					slotDentro &&
					!st.copySobreSlot &&
					px.pixelsPassaporte >= 300 &&
					!px.bordaInfCortada &&
					!px.bordaDirCortada;

				resultadosMomentos.push({ id: mom.id, heroP: mom.heroP, ok, slotDentro, st, px });
			}

			return {
				ok: resultadosMomentos.every((m) => m.ok),
				momentos: resultadosMomentos,
			};
		} finally {
			await ctx.close();
		}
	};

	const detalhes = {};
	for (const vp of vps) {
		detalhes[vp.id] = await medirViewport(vp, false);
	}

	// Fallback HTML (sem JS) nas 3 telas paisagem
	const noJsLand = {};
	for (const vp of vps) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			javaScriptEnabled: false,
		});
		const p = await ctx.newPage();
		try {
			await p.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
			const st = await p.evaluate(() => {
				const pp = document.querySelector('#tf-hero-passport');
				const hdr = document.querySelector('#tf-header');
				const r = pp?.getBoundingClientRect();
				const hr = hdr?.getBoundingClientRect();
				return {
					ppVis: Boolean(pp && r && r.width >= 55 && r.height >= 80 && Number(getComputedStyle(pp).opacity) >= 0.99),
					dentro: Boolean(r && hr && r.top >= hr.bottom - 1 && r.bottom <= window.innerHeight + 1),
					overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
				};
			});
			noJsLand[vp.id] = { ok: st.ppVis && st.dentro && st.overflow === 0, ...st };
		} finally {
			await ctx.close();
		}
	}

	let sabotagem = null;
	if (incluirSabotagem) {
		const sab = await medirViewport(vps[0], true);
		sabotagem = { ok: !sab.ok, reprovouComoEsperado: !sab.ok, entradaOk: sab.momentos[0]?.ok, dossieOk: sab.momentos[2]?.ok };
	}

	return {
		ok:
			Object.values(detalhes).every((d) => d.ok) &&
			Object.values(noJsLand).every((d) => d.ok) &&
			(sabotagem ? sabotagem.ok : true),
		detalhes,
		noJsLand,
		sabotagem,
	};
}

// =========================================================================
// ITEM 3: Marketing FLIP sem sobreposição ilegível & Dev H2 nunca fatiado pela cortina
// =========================================================================
async function testarItem3(browser, erros, incluirSabotagem) {
	const vps = [
		{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
		{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
		{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
	];

	const medirMarketingEDev = async (vp, sabotagemTipo) => {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		if (!sabotagemTipo) {
			page.on('console', (m) => {
				if (m.type() === 'error') erros.push(`[i3-${vp.id}] ${m.text()}`);
			});
			page.on('pageerror', (e) => erros.push(`[i3-${vp.id}] pageerror: ${e.message}`));
		}
		try {
			await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
			await page.waitForFunction(() => Boolean(window.__tfProduto), undefined, { timeout: 9000 });

			// 3A. Marketing FLIP varredura fina (inclui explicitamente 0.453 e retorno 0.675)
			const pontosMkt = [
				0.39, 0.43, 0.442, 0.448, 0.453, 0.458, 0.463, 0.468, 0.474, 0.48, 0.488, 0.55,
				0.648, 0.658, 0.668, 0.675, 0.682, 0.692, 0.75,
			];
			let maxOverlapPx2 = 0;
			let piorPontoMkt = null;
			let ordemEgoCorreta = false;
			let ordemClienteCorreta = false;

			for (const jp of pontosMkt) {
				await rolarAteSecaoP(page, 'journey', jp);
				if (sabotagemTipo === 'mkt') {
					await page.evaluate(() => {
						const cards = Array.from(document.querySelectorAll('.tf-stage-card'));
						cards.forEach((c, idx) => {
							const ego = Number(c.dataset.egoSlot ?? idx);
							const dx = (ego - idx) * 210 * 0.25;
							c.style.setProperty('--st-o', '0.85');
							c.style.setProperty('--flip-x', `${dx}px`);
							c.style.setProperty('--flip-y', `${idx % 2 === 0 ? -38 : 38}px`);
						});
					});
				}
				const med = await page.evaluate(() => {
					const cards = Array.from(document.querySelectorAll('.tf-stage-card'));
					const rects = cards.map((c, idx) => {
						const r = c.getBoundingClientRect();
						const op = Number(getComputedStyle(c).opacity);
						return {
							stage: Number(c.dataset.stage ?? idx + 1),
							op,
							left: r.left,
							top: r.top,
							right: r.right,
							bottom: r.bottom,
						};
					});
					let maxArea = 0;
					let par = null;
					for (let i = 0; i < rects.length; i++) {
						if (rects[i].op <= 0.04) continue;
						for (let j = i + 1; j < rects.length; j++) {
							if (rects[j].op <= 0.04) continue;
							const ow = Math.max(0, Math.min(rects[i].right, rects[j].right) - Math.max(rects[i].left, rects[j].left));
							const oh = Math.max(0, Math.min(rects[i].bottom, rects[j].bottom) - Math.max(rects[i].top, rects[j].top));
							const area = ow * oh;
							if (area > maxArea) {
								maxArea = area;
								par = [rects[i].stage, rects[j].stage, Math.round(ow), Math.round(oh)];
							}
						}
					}
					const visiveis = rects.filter((r) => r.op >= 0.85);
					const ordemX = visiveis
						.slice()
						.sort((a, b) => (Math.abs(a.top - b.top) > 40 ? a.top - b.top : a.left - b.left))
						.map((r) => r.stage);
					return { maxArea: Math.round(maxArea), par, ordemX, journeyP: window.__tfProduto?.getState?.()?.journeyP ?? 0 };
				});

				if (med.maxArea > maxOverlapPx2) {
					maxOverlapPx2 = med.maxArea;
					piorPontoMkt = { jp, ...med };
				}
				if (Math.abs(jp - 0.55) < 0.02) {
					ordemEgoCorreta = JSON.stringify(med.ordemX) === JSON.stringify([6, 4, 2, 5, 1, 3]);
				}
				if (Math.abs(jp - 0.75) < 0.02) {
					ordemClienteCorreta = JSON.stringify(med.ordemX) === JSON.stringify([1, 2, 3, 4, 5, 6]);
				}
			}

			// 3B. Dev painel varredura fina (panelP = 0.40..0.56 e 0.90..0.99) -> zero clipPath no H2 e zero fantasma
			const pontosDev = [0.38, 0.40, 0.42, 0.44, 0.468, 0.48, 0.50, 0.52, 0.54, 0.56, 0.70, 0.92, 0.95];
			let h2Cortado = false;
			let fantasmaDev = false;
			let devAssentadoOk = false;
			let piorPontoDev = null;

			for (const pp of pontosDev) {
				await rolarAteSecaoP(page, 'panel', pp);
				if (sabotagemTipo === 'dev') {
					await page.evaluate(() => {
						const ds = document.querySelector('.tf-panel-dark-site');
						if (ds) ds.style.clipPath = 'inset(0px 0px 45% 0px)';
					});
				}
				const med = await page.evaluate(() => {
					const ds = document.querySelector('.tf-panel-dark-site');
					const dd = document.querySelector('.tf-panel-dark-dev');
					const ls = document.querySelector('.tf-panel-light-site');
					const ld = document.querySelector('.tf-panel-light-dev');
					const h2 = document.querySelector('#tf-painel-h2');
					const cs = (el) => (el ? getComputedStyle(el) : null);
					const clips = [cs(ds)?.clipPath, cs(dd)?.clipPath, cs(ls)?.clipPath, cs(ld)?.clipPath, cs(h2)?.clipPath];
					const dsOp = Number(cs(ds)?.opacity ?? 1);
					const ddOp = Number(cs(dd)?.opacity ?? 0);
					const lsOp = Number(cs(ls)?.opacity ?? 1);
					const ldOp = Number(cs(ld)?.opacity ?? 0);
					return {
						panelP: window.__tfProduto?.getState?.()?.panelP ?? 0,
						clips,
						dsOp,
						ddOp,
						lsOp,
						ldOp,
					};
				});
				const temClip = med.clips.some((c) => c && c !== 'none');
				const temFantasma = Math.min(med.dsOp, med.ddOp) > 0.02 || Math.min(med.lsOp, med.ldOp) > 0.02;
				if (temClip) {
					h2Cortado = true;
					piorPontoDev = { pp, motivo: 'clip', ...med };
				}
				if (temFantasma) {
					fantasmaDev = true;
					piorPontoDev = { pp, motivo: 'fantasma', ...med };
				}
				if (Math.abs(pp - 0.70) < 0.02) {
					devAssentadoOk = med.ddOp >= 0.99 && med.ldOp >= 0.99 && med.dsOp <= 0.01 && med.lsOp <= 0.01;
				}
			}

			const ok =
				maxOverlapPx2 === 0 &&
				ordemEgoCorreta &&
				ordemClienteCorreta &&
				!h2Cortado &&
				!fantasmaDev &&
				devAssentadoOk;

			return {
				ok,
				maxOverlapPx2,
				piorPontoMkt,
				ordemEgoCorreta,
				ordemClienteCorreta,
				h2Cortado,
				fantasmaDev,
				devAssentadoOk,
				piorPontoDev,
			};
		} finally {
			await ctx.close();
		}
	};

	const detalhes = {};
	for (const vp of vps) {
		detalhes[vp.id] = await medirMarketingEDev(vp, null);
	}

	let sabotagem = null;
	if (incluirSabotagem) {
		const sabMkt = await medirMarketingEDev(vps[0], 'mkt');
		const sabDev = await medirMarketingEDev(vps[0], 'dev');
		sabotagem = {
			ok: !sabMkt.ok && sabMkt.maxOverlapPx2 > 1000 && !sabDev.ok && sabDev.h2Cortado,
			mktReprovou: !sabMkt.ok,
			mktOverlapSabotadoPx2: sabMkt.maxOverlapPx2,
			devReprovou: !sabDev.ok,
			devCortadoSabotado: sabDev.h2Cortado,
		};
	}

	return {
		ok: Object.values(detalhes).every((d) => d.ok) && (sabotagem ? sabotagem.ok : true),
		detalhes,
		sabotagem,
	};
}

// =========================================================================
// REGRESSÕES R3 + R2: rolagem calma, FPS desktop & celular CPU 4x, 0 rAF parado,
// 0 px overflow, 10 voltas com 1 contexto, link direto 3G, fallbacks
// =========================================================================
async function testarRegressaoR3R2(browser, erros) {
	const out = {};

	// Desktop 1440x900
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		page.on('console', (m) => {
			if (m.type() === 'error') erros.push(`[r3-desk] ${m.text()}`);
		});
		page.on('pageerror', (e) => erros.push(`[r3-desk] pageerror: ${e.message}`));
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, { width: 1440, height: 900, isMobile: false });
			await page.mouse.move(pt.x, pt.y);
			await dormir(60);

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

			await dormir(200);
			const spans = await page.evaluate(() => {
				const vh = window.innerHeight;
				const s = (sel) => {
					const el = document.querySelector(sel);
					return el ? Math.max(1, el.getBoundingClientRect().height - vh) : 1;
				};
				const top = (sel) => {
					const el = document.querySelector(sel);
					return el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : 0;
				};
				return {
					hero: s('[data-tf-chapter="hero"]'),
					journey: s('[data-tf-chapter="journey"]'),
					seo: s('[data-tf-chapter="seo"]'),
					panel: s('[data-tf-chapter="panel"]'),
					tops: {
						hero: top('[data-tf-chapter="hero"]'),
						journey: top('[data-tf-chapter="journey"]'),
						seo: top('[data-tf-chapter="seo"]'),
						panel: top('[data-tf-chapter="panel"]'),
					},
				};
			});
			const rolagemPorAto = {};
			for (const ato of ['hero', 'journey', 'seo', 'panel']) {
				const baseY = spans.tops[ato];
				const span = spans[ato];
				await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), baseY);
				await dormir(320);
				await page.mouse.move(720, 450);
				await page.mouse.wheel(0, 100);
				await dormir(220);
				const yW = await page.evaluate((b) => window.scrollY - b, baseY);
				const wPct = Number(((yW / span) * 100).toFixed(2));

				await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), baseY);
				await dormir(220);
				for (let k = 0; k < 20; k++) {
					await page.mouse.wheel(0, 8);
					await dormir(12);
				}
				await dormir(220);
				const yT = await page.evaluate((b) => window.scrollY - b, baseY);
				const tPct = Number(((yT / span) * 100).toFixed(2));

				await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), baseY);
				await dormir(220);
				await page.keyboard.press('PageDown');
				await dormir(350);
				const yP = await page.evaluate((b) => window.scrollY - b, baseY);
				rolagemPorAto[ato] = {
					wheelPct: wPct,
					trackPct: tPct,
					yPgDn: Math.round(yP),
					ok: wPct <= 3.5 && tPct <= 5.5 && yP >= 400,
				};
			}
			const wheelPct = rolagemPorAto.hero.wheelPct;
			const trackPct = rolagemPorAto.hero.trackPct;
			const yPgDn = rolagemPorAto.hero.yPgDn;
			const rolagemPorAtoOk = Object.values(rolagemPorAto).every((a) => a.ok);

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
				await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), i / 40);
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
				if (m.heroP >= 0.3 && m.heroP <= 0.42 && m.deg > degAberto) degAberto = m.deg;
				if (m.heroP >= 0.62 && m.heroP <= 0.78) degDesign = m.deg;
				if (m.journeyP >= 0.25 && m.canvasOp <= 0.01) canvasOffCap2 = true;
			}
			const deskScrollFps = await page.evaluate(() => {
				window.__rec = false;
				const dts = window.__dts.filter((d) => d > 0 && d < 2000);
				const tot = dts.reduce((a, b) => a + b, 0);
				return { fps: tot > 0 ? Number(((dts.length * 1000) / tot).toFixed(1)) : 0, frames: dts.length };
			});

			await dormir(200);
			const idleDesk = await page.evaluate(async () => {
				const q0 = window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0;
				await new Promise((r) => setTimeout(r, 400));
				const st1 = window.__tfProduto?.getState?.();
				const q1 = window.__wrRotas?.obterEstatisticasPalco()?.quadrosDesenhados ?? 0;
				return { rafPending: st1?.rafPending, drawsDelta: q1 - q0 };
			});

			// 10 voltas com 1 contexto
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.locator('.tf-back-pill').first().click();
			await aguardarRotaPronta(page, '/', 9000);
			const statsIni10 = await page.evaluate(() => window.__wrRotas?.obterEstatisticasPalco());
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
			const ok10 =
				statsFim10.palco?.contextoId === statsIni10?.contextoId &&
				statsFim10.palco?.perdasContexto === 0 &&
				statsFim10.palco?.geometries === statsIni10?.geometries &&
				statsFim10.palco?.textures === statsIni10?.textures &&
				statsFim10.leakedOverlays === 0 &&
				statsFim10.canvasOp >= 0.99;

			out.desktop = {
				ok:
					degAberto >= 120 &&
					degDesign >= 90 &&
					canvasOffCap2 &&
					wheelPct <= 3.5 &&
					trackPct <= 5.5 &&
					yPgDn >= 400 &&
					rolagemPorAtoOk &&
					maxOverDesk === 0 &&
					idleDesk.rafPending === false &&
					idleDesk.drawsDelta === 0 &&
					ok10,
				deskMorphFps,
				deskScrollFps,
				degAberto,
				degDesign,
				canvasOffCap2,
				rolagem: { wheelPct, trackPct, yPgDn, rolagemPorAto },
				maxOverDesk,
				idleDesk,
				voltas10: { ok: ok10, ini: statsIni10, fim: statsFim10 },
			};
		} finally {
			await ctx.close();
		}
	}

	// Celular 390x844 dpr 3 CPU 4x
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		const cdp = await ctx.newCDPSession(page);
		page.on('console', (m) => {
			if (m.type() === 'error') erros.push(`[r3-mob] ${m.text()}`);
		});
		page.on('pageerror', (e) => erros.push(`[r3-mob] pageerror: ${e.message}`));
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, { width: 390, height: 844, isMobile: true });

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
			for (let i = 0; i <= 20; i++) {
				await page.evaluate((fr) => window.__tfProduto?.scrollToFraction?.(fr), (i / 20) * 0.24);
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
			let maxOverMob = 0;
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

	// Link direto 3G + Fallbacks
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		const cdp = await ctx.newCDPSession(page);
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
			await cdp.send('Network.emulateNetworkConditions', {
				offline: false,
				downloadThroughput: -1,
				uploadThroughput: -1,
				latency: 0,
			});
			let ativo3d = false;
			try {
				await page.waitForFunction(() => document.documentElement.dataset.tfPassport3d === '1', undefined, { timeout: 12000 });
				ativo3d = true;
			} catch {}
			const stDir = await page.evaluate(() => ({
				quartoPrecarregadoOcioso: window.__wrRotas?.obterTelemetria()?.quartoPrecarregadoOcioso ?? false,
				contextoId: window.__wrRotas?.obterEstatisticasPalco()?.contextoId ?? null,
			}));
			out.linkDireto = { ok: !threeBeforeH1 && ativo3d && stDir.quartoPrecarregadoOcioso && stDir.contextoId === 1, h1Ms, firstThreeMs, threeBeforeH1, ...stDir };
		} finally {
			await ctx.close();
		}

		// Sem JS + Movimento reduzido
		const ctxNoJs = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
		const pNoJs = await ctxNoJs.newPage();
		await pNoJs.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		const noJs = await pNoJs.evaluate(() => {
			const pp = document.querySelector('#tf-hero-passport');
			const r = pp?.getBoundingClientRect();
			return {
				h1Ok: Boolean(document.querySelector('main h1')?.getBoundingClientRect().height > 20),
				ppVis: Boolean(pp && r && r.width > 120 && r.height > 180 && Number(getComputedStyle(pp).opacity) >= 0.99),
				overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
				temMark: Boolean(document.querySelector('.tf-pp-mark')),
			};
		});
		await ctxNoJs.close();

		const ctxRed = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
		const pRed = await ctxRed.newPage();
		await pRed.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await dormir(800);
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
			ok: noJs.h1Ok && noJs.ppVis && noJs.overflow === 0 && noJs.temMark && !red.passport3dAtivo && !red.scrollAtivo && red.ppVis && red.overflow === 0,
			noJs,
			red,
		};
	}

	out.ok = Boolean(out.desktop?.ok && out.mobile4x?.ok && out.linkDireto?.ok && out.fallbacks?.ok);
	return out;
}

// =========================================================================
// RODADA 5 (TELAS PEQUENAS DPR 3): ITENS 1, 2 E 3 + SABOTAGENS
// =========================================================================
async function abrirExposicaoR5(page, vp, viaVitrine) {
	page.setDefaultTimeout(15000);
	if (viaVitrine) {
		await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
		await aguardarQuartoENavProntos(page);
		const pt = await encontrarPontoVitrineTraceFarm(page, vp);
		await page.touchscreen.tap(pt.x, pt.y);
		await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
		await dormir(160);
	} else {
		await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
		await page.waitForFunction(() => Boolean(window.__tfProduto), undefined, { timeout: 9000 });
	}
}

async function testarR5Item1(browser, erros, incluirSabotagem) {
	const medirSpecRuler = async (page) =>
		page.evaluate(() => {
			const hdr = document.querySelector('#tf-header');
			const hdrBot = hdr ? Math.round(hdr.getBoundingClientRect().bottom) : 0;
			const vpW = window.innerWidth;
			const vpH = window.innerHeight;
			const spec = document.querySelector('.tf-spec-tag')?.getBoundingClientRect();
			const stage = document.querySelector('.tf-stage')?.getBoundingClientRect();
			const rcap = document.querySelector('.tf-ruler-cap span')?.getBoundingClientRect();
			const h1 = document.querySelector('.tf-h1')?.getBoundingClientRect();
			const overlap = (a, b) => {
				if (!a || !b) return 0;
				const ow = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
				const oh = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
				return Math.round(ow * oh);
			};
			const dentro = (r) =>
				Boolean(r && r.width > 0 && r.height > 0 && r.top >= hdrBot - 1 && r.bottom <= vpH + 1 && r.left >= -1 && r.right <= vpW + 1);
			return {
				overlapSpecRuler: overlap(spec, rcap),
				overlapStageRuler: overlap(stage, rcap),
				specDentro: dentro(spec),
				rcapDentro: dentro(rcap),
				h1Dentro: dentro(h1),
				overflowX: Math.max(0, document.documentElement.scrollWidth - vpW),
			};
		});

	const rodar = async (sabotar) => {
		const detalhes = {};
		const vpsLista = sabotar ? [VPS_R5.find((v) => v.id === '568x320')] : VPS_R5;
		for (const vp of vpsLista) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			if (!sabotar) {
				page.on('console', (m) => {
					if (m.type() === 'error') erros.push(`[r5-i1-${vp.id}] ${m.text()}`);
				});
				page.on('pageerror', (e) => erros.push(`[r5-i1-${vp.id}] pageerror: ${e.message}`));
			}
			try {
				await abrirExposicaoR5(page, vp, vp.id === '568x320' || vp.id === '390x844');
				if (sabotar) {
					await page.addStyleTag({
						content: `.tf-hero-copy{gap:0.16rem !important;}.tf-stage-wrap{margin-bottom:0 !important;}.tf-h1-wrap{margin-top:0 !important;}.tf-ruler-cap span{top:-0.88rem !important;font-size:0.54rem !important;line-height:1.5 !important;}`,
					});
				}
				const momentos = [];
				for (const hp of [0.0, 0.5, 0.74, 0.86]) {
					await rolarAteHeroP(page, hp);
					await dormir(50);
					const m = await medirSpecRuler(page);
					const ok = m.overlapSpecRuler === 0 && m.overlapStageRuler === 0 && m.specDentro && m.rcapDentro && m.h1Dentro && m.overflowX === 0;
					momentos.push({ heroP: hp, ok, ...m });
				}
				detalhes[vp.id] = { ok: momentos.every((x) => x.ok), momentos };
			} finally {
				await ctx.close();
			}
		}

		if (!sabotar) {
			for (const vp of VPS_R5) {
				for (const modoExtra of ['noJS', 'reducedMotion']) {
					const ctx = await browser.newContext({
						viewport: { width: vp.width, height: vp.height },
						deviceScaleFactor: vp.dpr,
						isMobile: vp.isMobile,
						hasTouch: vp.hasTouch,
						javaScriptEnabled: modoExtra !== 'noJS',
						reducedMotion: modoExtra === 'reducedMotion' ? 'reduce' : 'no-preference',
					});
					const page = await ctx.newPage();
					try {
						await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
						if (modoExtra === 'reducedMotion') await dormir(250);
						const m = await medirSpecRuler(page);
						const ok = m.overlapSpecRuler === 0 && m.overlapStageRuler === 0 && m.h1Dentro && m.overflowX === 0;
						detalhes[`${vp.id}-${modoExtra}`] = { ok, ...m };
					} finally {
						await ctx.close();
					}
				}
			}
		}
		return { ok: Object.values(detalhes).every((d) => d.ok), detalhes };
	};

	const principal = await rodar(false);
	let sabotagem = null;
	if (incluirSabotagem) {
		const sab = await rodar(true);
		const overlapSab = sab.detalhes['568x320']?.momentos?.find((m) => m.heroP === 0.74)?.overlapSpecRuler ?? 0;
		sabotagem = { ok: !sab.ok && overlapSab > 100, reprovouComoEsperado: !sab.ok, overlapSabotadoPx2: overlapSab };
	}
	return { ok: principal.ok && (sabotagem ? sabotagem.ok : true), principal, sabotagem };
}

async function testarR5Item2(browser, erros, incluirSabotagem) {
	const medirPassaporteInterno = async (page) =>
		page.evaluate(() => {
			const hdr = document.querySelector('#tf-header');
			const hdrBot = hdr ? Math.round(hdr.getBoundingClientRect().bottom) : 0;
			const vpW = window.innerWidth;
			const vpH = window.innerHeight;
			const book = document.querySelector('#tf-hero-passport');
			const ppPage = document.querySelector('.tf-pp-page');
			const br = book?.getBoundingClientRect();
			const pr = ppPage?.getBoundingClientRect();
			const bookDentro = Boolean(
				br && br.width >= 55 && br.height >= 80 && br.top >= hdrBot - 1 && br.bottom <= vpH + 1 && br.left >= -1 && br.right <= vpW + 1,
			);
			const kids = ppPage ? Array.from(ppPage.children) : [];
			const qr = document.querySelector('.tf-qr-svg');
			const footP = document.querySelector('.tf-pp-foot p');
			const lot = document.querySelector('.tf-pp-lot');
			const kicker = document.querySelector('.tf-pp-kicker');
			const coverBody = document.querySelector('.tf-pp-cover-body');
			const coverFront = document.querySelector('.tf-pp-cover-front');
			const backInner = document.querySelector('.tf-pp-back-inner');
			const backCover = document.querySelector('.tf-pp-cover-back');

			let maxOver = 0;
			for (const el of [...kids, qr, footP].filter(Boolean)) {
				const r = el.getBoundingClientRect();
				if (pr) {
					maxOver = Math.max(
						maxOver,
						Math.round(r.bottom - pr.bottom),
						Math.round(r.right - pr.right),
						Math.round(pr.top - r.top),
						Math.round(pr.left - r.left),
					);
				}
			}
			const overlap = (a, b) => {
				if (!a || !b) return 0;
				const ow = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
				const oh = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
				return Math.round(ow * oh);
			};
			let maxSibOverlap = 0;
			for (let i = 0; i < kids.length; i++) {
				for (let j = i + 1; j < kids.length; j++) {
					maxSibOverlap = Math.max(maxSibOverlap, overlap(kids[i].getBoundingClientRect(), kids[j].getBoundingClientRect()));
				}
			}
			const lotRect = lot?.getBoundingClientRect();
			const lotLh = lot ? parseFloat(getComputedStyle(lot).lineHeight) || parseFloat(getComputedStyle(lot).fontSize) * 1.4 : 12;
			const lotUmaLinha = Boolean(lotRect && lotRect.height <= lotLh * 1.65);
			const lotKickerOverlap = overlap(lotRect, kicker?.getBoundingClientRect());

			const scrollOverH = ppPage ? Math.max(0, ppPage.scrollHeight - ppPage.clientHeight) : 99;
			const scrollOverW = ppPage ? Math.max(0, ppPage.scrollWidth - ppPage.clientWidth) : 99;
			const coverScrollOver = coverBody ? Math.max(0, coverBody.scrollHeight - coverBody.clientHeight) : 0;
			const backScrollOver = backInner ? Math.max(0, backInner.scrollHeight - backInner.clientHeight) : 0;
			const coverOk =
				Boolean(coverFront && coverBody) &&
				coverScrollOver <= 1 &&
				coverBody.getBoundingClientRect().bottom <= coverFront.getBoundingClientRect().bottom + 1;
			const backOk =
				Boolean(backCover && backInner) &&
				backScrollOver <= 1 &&
				backInner.getBoundingClientRect().bottom <= backCover.getBoundingClientRect().bottom + 1;

			return {
				pp3d: document.documentElement.dataset.tfPassport3d ?? null,
				ppHtmlOp: book ? Number(getComputedStyle(book).opacity) : 0,
				bookDentro,
				maxOver,
				scrollOverH,
				scrollOverW,
				maxSibOverlap,
				lotUmaLinha,
				lotKickerOverlap,
				coverOk,
				backOk,
				overflowX: Math.max(0, document.documentElement.scrollWidth - vpW),
			};
		});

	const rodar = async (sabotar) => {
		const detalhes = {};
		const vpsLista = sabotar ? [VPS_R5.find((v) => v.id === '568x320'), VPS_R5.find((v) => v.id === '390x844')] : VPS_R5;

		// 1. Sem JS & Movimento reduzido
		for (const vp of vpsLista) {
			for (const modoExtra of sabotar ? ['noJS'] : ['noJS', 'reducedMotion']) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
					javaScriptEnabled: modoExtra !== 'noJS',
					reducedMotion: modoExtra === 'reducedMotion' ? 'reduce' : 'no-preference',
				});
				const page = await ctx.newPage();
				try {
					if (sabotar) {
						await page.route('**/assets/tracefarm/tracefarm-produto.css', async (route) => {
							const res = await route.fetch();
							const css = await res.text();
							await route.fulfill({
								response: res,
								body: `${css}\n.tf-pp-page{padding:0.75rem !important;overflow:visible !important;}.tf-pp-fields div{font-size:0.78rem !important;}.tf-qr-svg{width:1.85rem !important;height:1.85rem !important;}.tf-pp-foot p{font-size:0.62rem !important;}.tf-pp-lot{white-space:normal !important;}`,
							});
						});
					}
					await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
					if (modoExtra === 'reducedMotion') await dormir(250);
					const m = await medirPassaporteInterno(page);
					const ok =
						m.ppHtmlOp >= 0.99 &&
						m.bookDentro &&
						m.maxOver <= 0 &&
						m.scrollOverH <= 1 &&
						m.scrollOverW <= 1 &&
						m.maxSibOverlap === 0 &&
						m.lotUmaLinha &&
						m.lotKickerOverlap === 0 &&
						m.coverOk &&
						m.backOk &&
						m.overflowX === 0;
					detalhes[`${vp.id}-${modoExtra}`] = { ok, ...m };
				} finally {
					await ctx.close();
				}
			}
		}

		// 2. WebGL perdido (loseContext) em heroP=0.50 e 0.74
		for (const vp of vpsLista) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			if (!sabotar) {
				page.on('console', (m) => {
					if (m.type() === 'error') erros.push(`[r5-i2-${vp.id}] ${m.text()}`);
				});
				page.on('pageerror', (e) => erros.push(`[r5-i2-${vp.id}] pageerror: ${e.message}`));
			}
			try {
				await abrirExposicaoR5(page, vp, vp.id === '568x320' || vp.id === '390x844');
				if (sabotar) {
					await page.addStyleTag({
						content: `.tf-pp-page{padding:0.75rem !important;overflow:visible !important;}.tf-pp-fields div{font-size:0.78rem !important;}.tf-qr-svg{width:1.85rem !important;height:1.85rem !important;}.tf-pp-foot p{font-size:0.62rem !important;}.tf-pp-lot{white-space:normal !important;}`,
					});
				}
				await page.evaluate(() => {
					const c = document.querySelector('[data-palco]');
					const gl = c?.getContext('webgl2') || c?.getContext('webgl');
					window.__extR5 = gl?.getExtension('WEBGL_lose_context') ?? null;
					window.__extR5?.loseContext();
				});
				await Promise.race([
					page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))),
					dormir(250),
				]);
				for (const hp of [0.5, 0.74]) {
					await rolarAteHeroP(page, hp);
					await dormir(50);
					const m = await medirPassaporteInterno(page);
					const ok =
						m.pp3d === null &&
						m.ppHtmlOp >= 0.99 &&
						m.bookDentro &&
						m.maxOver <= 0 &&
						m.scrollOverH <= 1 &&
						m.scrollOverW <= 1 &&
						m.maxSibOverlap === 0 &&
						m.lotUmaLinha &&
						m.lotKickerOverlap === 0 &&
						m.coverOk &&
						m.backOk &&
						m.overflowX === 0;
					detalhes[`${vp.id}-webglLost-${hp}`] = { ok, ...m };
				}
			} finally {
				await ctx.close();
			}
		}
		return { ok: Object.values(detalhes).every((d) => d.ok), detalhes };
	};

	const principal = await rodar(false);
	let sabotagem = null;
	if (incluirSabotagem) {
		const sab = await rodar(true);
		const leak568 = sab.detalhes['568x320-noJS']?.maxOver ?? 0;
		const leak390 = sab.detalhes['390x844-webglLost-0.5']?.maxOver ?? 0;
		sabotagem = {
			ok: !sab.ok && (leak568 > 2 || leak390 > 2),
			reprovouComoEsperado: !sab.ok,
			leak568NoJs: leak568,
			leak390WebglLost: leak390,
		};
	}
	return { ok: principal.ok && (sabotagem ? sabotagem.ok : true), principal, sabotagem };
}

async function testarR5Item3(browser, erros, incluirSabotagem) {
	const auditarSticky = async (page, secName, vp) =>
		page.evaluate(({ sec, isLand }) => {
			const hdr = document.querySelector('#tf-header');
			const hdrBot = hdr ? Math.round(hdr.getBoundingClientRect().bottom) : 0;
			const vpW = window.innerWidth;
			const vpH = window.innerHeight;
			const overflowX = Math.max(0, document.documentElement.scrollWidth - vpW);
			const rootEl =
				sec === 'footer'
					? document.querySelector('[data-tf-chapter="footer"]')
					: document.querySelector(`[data-tf-chapter="${sec}"] .tf-sticky`);
			if (!rootEl) return { ok: false, motivo: 'sem-secao' };

			const sels =
				'h1,h2,h3,p,li,a,article,.tf-stage,.tf-spec-tag,.tf-ruler-cap span,.tf-discipline-rail,.tf-passport-book,.tf-palette-strip,.tf-passport-caption,.tf-step-07,.tf-serp-card,.tf-wf-row,.tf-ficha-strip,.tf-re-node,.tf-re-sum';
			const clipped = [];
			for (const el of rootEl.querySelectorAll(sels)) {
				let cur = el;
				let vis = true;
				while (cur && cur !== document.body) {
					const cs = getComputedStyle(cur);
					if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) <= 0.05) {
						vis = false;
						break;
					}
					cur = cur.parentElement;
				}
				if (!vis) continue;
				const r = el.getBoundingClientRect();
				if (r.width === 0 || r.height === 0) continue;
				const checkY = sec !== 'footer';
				if (r.left < -2 || r.right > vpW + 2 || (checkY && (r.top < hdrBot - 2 || r.bottom > vpH + 2))) {
					clipped.push({
						el: el.tagName + (el.className ? `.${String(el.className).split(' ')[0]}` : ''),
						top: Math.round(r.top),
						bot: Math.round(r.bottom),
						left: Math.round(r.left),
						right: Math.round(r.right),
					});
				}
			}

			let twoColsPanel = true;
			let wfOverlap = 0;
			if (sec === 'panel') {
				const dk = document.querySelector('.tf-panel-dark')?.getBoundingClientRect();
				const lt = document.querySelector('.tf-panel-light')?.getBoundingClientRect();
				if (isLand && dk && lt) {
					twoColsPanel = dk.right <= lt.left + 2 && Math.abs(dk.top - lt.top) < 6;
				}
				for (const row of document.querySelectorAll('.tf-wf-row')) {
					if (Number(getComputedStyle(row.closest('.tf-panel-dark-dev')).opacity) <= 0.05) continue;
					const ch = Array.from(row.children).map((c) => c.getBoundingClientRect());
					for (let i = 0; i < ch.length; i++) {
						for (let j = i + 1; j < ch.length; j++) {
							const ow = Math.max(0, Math.min(ch[i].right, ch[j].right) - Math.max(ch[i].left, ch[j].left));
							const oh = Math.max(0, Math.min(ch[i].bottom, ch[j].bottom) - Math.max(ch[i].top, ch[j].top));
							wfOverlap = Math.max(wfOverlap, Math.round(ow * oh));
						}
					}
				}
			}

			let journeyOverlap = 0;
			if (sec === 'journey') {
				const cards = Array.from(document.querySelectorAll('.tf-stage-card')).filter(
					(c) => Number(getComputedStyle(c).opacity) > 0.05,
				);
				for (let i = 0; i < cards.length; i++) {
					const a = cards[i].getBoundingClientRect();
					for (let j = i + 1; j < cards.length; j++) {
						const b = cards[j].getBoundingClientRect();
						const ow = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
						const oh = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
						journeyOverlap = Math.max(journeyOverlap, Math.round(ow * oh));
					}
				}
			}

			return {
				ok: overflowX === 0 && clipped.length === 0 && twoColsPanel && wfOverlap === 0 && journeyOverlap === 0,
				overflowX,
				hdrBot,
				vpH,
				clippedCount: clipped.length,
				clippedSample: clipped.slice(0, 5),
				twoColsPanel,
				wfOverlap,
				journeyOverlap,
			};
		}, { sec: secName, isLand: vp.land });

	const rodar = async (sabotar) => {
		const detalhes = {};
		const vpsLista = sabotar ? [VPS_R5.find((v) => v.id === '568x320')] : VPS_R5;

		for (const vp of vpsLista) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			if (!sabotar) {
				page.on('console', (m) => {
					if (m.type() === 'error') erros.push(`[r5-i3-${vp.id}] ${m.text()}`);
				});
				page.on('pageerror', (e) => erros.push(`[r5-i3-${vp.id}] pageerror: ${e.message}`));
			}
			try {
				await abrirExposicaoR5(page, vp, false);
				if (sabotar) {
					await page.addStyleTag({
						content: `.tf-split-panel{grid-template-columns:minmax(0,1fr) !important;}.tf-panel-dark,.tf-panel-light{padding:1.4rem !important;}.tf-stages{grid-template-columns:minmax(0,1fr) !important;gap:0.8rem !important;}.tf-stage-text p{font-size:0.82rem !important;}.tf-step-07{margin-top:1.5rem !important;padding:1.2rem !important;}`,
					});
				}
				const casos = [
					['hero', 0.0],
					['hero', 0.5],
					['hero', 0.74],
					['journey', 0.25],
					['journey', 0.453],
					['journey', 0.55],
					['journey', 0.75],
					['seo', 0.65],
					['panel', 0.25],
					['panel', 0.468],
					['panel', 0.72],
					['footer', 1.0],
				];
				const resCasos = [];
				for (const [sec, p] of casos) {
					await rolarAteSecaoP(page, sec, p);
					await dormir(50);
					const r = await auditarSticky(page, sec, vp);
					resCasos.push({ sec, p, ...r });
				}
				detalhes[vp.id] = { ok: resCasos.every((c) => c.ok), casos: resCasos };
			} finally {
				await ctx.close();
			}
		}

		if (!sabotar) {
			for (const vp of VPS_R5) {
				for (const modoExtra of ['noJS', 'reducedMotion']) {
					const ctx = await browser.newContext({
						viewport: { width: vp.width, height: vp.height },
						deviceScaleFactor: vp.dpr,
						isMobile: vp.isMobile,
						hasTouch: vp.hasTouch,
						javaScriptEnabled: modoExtra !== 'noJS',
						reducedMotion: modoExtra === 'reducedMotion' ? 'reduce' : 'no-preference',
					});
					const page = await ctx.newPage();
					try {
						await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
						if (modoExtra === 'reducedMotion') await dormir(250);
						const st = await page.evaluate(() => {
							const vpW = window.innerWidth;
							const overflowX = Math.max(0, document.documentElement.scrollWidth - vpW);
							const outX = [];
							for (const el of document.querySelectorAll('h1,h2,h3,p,li,a,article,.tf-serp-card,.tf-wf-row,.tf-ficha-strip,.tf-re-node,.tf-re-sum,.tf-pp-page')) {
								const cs = getComputedStyle(el);
								if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) <= 0.05) continue;
								const r = el.getBoundingClientRect();
								if (r.width === 0 || r.height === 0) continue;
								if (r.left < -2 || r.right > vpW + 2) {
									outX.push(el.tagName + (el.className ? `.${String(el.className).split(' ')[0]}` : ''));
								}
							}
							const clipOver = [];
							const ppEl = document.querySelector('.tf-pp-page');
							if (ppEl && (ppEl.scrollWidth > ppEl.clientWidth + 2 || ppEl.scrollHeight > ppEl.clientHeight + 2)) {
								clipOver.push({ cls: 'tf-pp-page', sw: ppEl.scrollWidth, cw: ppEl.clientWidth, sh: ppEl.scrollHeight, ch: ppEl.clientHeight });
							}
							const dk = document.querySelector('.tf-panel-dark');
							if (dk) {
								const dr = dk.getBoundingClientRect();
								for (const ch of dk.querySelectorAll('p,h2,h3,span,strong')) {
									const cr = ch.getBoundingClientRect();
									if (cr.width > 0 && (cr.right > dr.right + 1 || cr.bottom > dr.bottom + 1 || cr.left < dr.left - 1)) {
										clipOver.push({ cls: ch.className || ch.tagName, rightOver: Math.round(cr.right - dr.right), botOver: Math.round(cr.bottom - dr.bottom) });
									}
								}
							}
							return { ok: overflowX === 0 && outX.length === 0 && clipOver.length === 0, overflowX, outX: outX.slice(0, 5), clipOver };
						});
						detalhes[`${vp.id}-${modoExtra}`] = st;
					} finally {
						await ctx.close();
					}
				}
			}
		}

		return { ok: Object.values(detalhes).every((d) => d.ok), detalhes };
	};

	const principal = await rodar(false);
	let sabotagem = null;
	if (incluirSabotagem) {
		const sab = await rodar(true);
		const c568 = sab.detalhes['568x320']?.casos ?? [];
		const panel72 = c568.find((c) => c.sec === 'panel' && c.p === 0.72);
		const jrn25 = c568.find((c) => c.sec === 'journey' && c.p === 0.25);
		sabotagem = {
			ok: !sab.ok && Boolean(panel72 && !panel72.ok) && Boolean(jrn25 && !jrn25.ok),
			reprovouComoEsperado: !sab.ok,
			panel72Ok: panel72?.ok,
			panel72TwoCols: panel72?.twoColsPanel,
			panel72Clipped: panel72?.clippedCount,
			jrn25Clipped: jrn25?.clippedCount,
		};
	}
	return { ok: principal.ok && (sabotagem ? sabotagem.ok : true), principal, sabotagem };
}

// =========================================================================
// CAPTURAS + FOLHA DE 20 MOMENTOS (só no --modo=completo)
// =========================================================================
async function capturar20Momentos(browser) {
	fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
	const frames = [];
	const snap = async (page, idx, nome) => {
		const arq = path.join(CAPTURAS_DIR, `${String(idx).padStart(2, '0')}-${nome}.png`);
		const buf = await page.screenshot({ path: arq });
		frames.push({ label: `${String(idx).padStart(2, '0')} · ${nome}`, buf });
	};

	// 01..12 Desktop 1440x900 (inclui WebGL loss/restore, Marketing 0.453, Dev 0.468)
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, { width: 1440, height: 900, isMobile: false });
			await page.mouse.move(pt.x, pt.y);
			await dormir(60);
			await snap(page, 1, 'quarto-hover');

			await page.mouse.click(pt.x, pt.y);
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			await dormir(200);
			await snap(page, 2, 'hero-3d-fechado');

			await rolarAteHeroP(page, 0.5);
			await dormir(100);
			await snap(page, 3, 'hero-3d-dossie');

			await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const gl = c?.getContext('webgl2') || c?.getContext('webgl');
				window.__extCap = gl?.getExtension('WEBGL_lose_context') ?? null;
				window.__extCap?.loseContext();
			});
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			await snap(page, 4, 'webgl-perdido-html');

			await page.evaluate(() => window.__extCap?.restoreContext());
			await dormir(200);
			await rolarAteHeroP(page, 0.52);
			await dormir(100);
			await snap(page, 5, 'webgl-restaurado-3d');

			await rolarAteHeroP(page, 0.74);
			await dormir(100);
			await snap(page, 6, 'design-3d-camadas');

			await rolarAteSecaoP(page, 'journey', 0.453);
			await dormir(80);
			await snap(page, 7, 'mkt-flip-0453');

			await rolarAteSecaoP(page, 'journey', 0.55);
			await dormir(80);
			await snap(page, 8, 'mkt-ego-assentado');

			await rolarAteSecaoP(page, 'seo', 0.65);
			await dormir(80);
			await snap(page, 9, 'seo-arvore-serp');

			await rolarAteSecaoP(page, 'panel', 0.468);
			await dormir(80);
			await snap(page, 10, 'dev-transicao-0468');

			await rolarAteSecaoP(page, 'panel', 0.72);
			await dormir(80);
			await snap(page, 11, 'dev-assentado');

			await page.evaluate(() => window.scrollTo(0, 0));
			await page.locator('.tf-back-pill').first().click();
			await aguardarRotaPronta(page, '/', 9000);
			await dormir(150);
			await snap(page, 12, 'volta-quarto-limpo');
		} finally {
			await ctx.close();
		}
	}

	// 13..18 Celular paisagem (844x390 dpr 3, 568x320 dpr 3)
	for (const [idxBase, vp] of [
		[13, { id: '844x390', width: 844, height: 390, dpr: 3 }],
		[16, { id: '568x320', width: 568, height: 320, dpr: 3 }],
	]) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, { ...vp, isMobile: true });
			await page.touchscreen.tap(pt.x, pt.y);
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			await dormir(180);
			await snap(page, idxBase, `land-${vp.id}-entrada`);

			await rolarAteHeroP(page, 0.5);
			await dormir(80);
			await snap(page, idxBase + 1, `land-${vp.id}-dossie`);

			await rolarAteHeroP(page, 0.74);
			await dormir(80);
			await snap(page, idxBase + 2, `land-${vp.id}-design`);
		} finally {
			await ctx.close();
		}
	}

	// 19..20 Celular retrato 390x844 dpr 3 (dossie + design)
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		try {
			await page.goto(`${URL_BASE}/?quarto=parado&gate`, { waitUntil: 'load' });
			await aguardarQuartoENavProntos(page);
			const pt = await encontrarPontoVitrineTraceFarm(page, { width: 390, height: 844, isMobile: true });
			await page.touchscreen.tap(pt.x, pt.y);
			await aguardarRotaPronta(page, '/obras/tracefarm/', 9000);
			await dormir(180);
			await rolarAteHeroP(page, 0.5);
			await dormir(80);
			await snap(page, 19, 'mob-390-dossie');
			await rolarAteHeroP(page, 0.74);
			await dormir(80);
			await snap(page, 20, 'mob-390-design');
		} finally {
			await ctx.close();
		}
	}

	// Capturas R5 em tamanho cheio para todas as telas pequenas (dpr 3)
	for (const vp of VPS_R5) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		try {
			await abrirExposicaoR5(page, vp, false);
			await dormir(750);
			await rolarAteHeroP(page, 0.74);
			await dormir(80);
			await page.screenshot({ path: path.join(CAPTURAS_DIR, `r5-${vp.id}-design.png`) });
			await rolarAteSecaoP(page, 'journey', 0.25);
			await dormir(60);
			await page.screenshot({ path: path.join(CAPTURAS_DIR, `r5-${vp.id}-caminho.png`) });
			await rolarAteSecaoP(page, 'seo', 0.65);
			await dormir(60);
			await page.screenshot({ path: path.join(CAPTURAS_DIR, `r5-${vp.id}-seo.png`) });
			await rolarAteSecaoP(page, 'panel', 0.72);
			await dormir(60);
			await page.screenshot({ path: path.join(CAPTURAS_DIR, `r5-${vp.id}-dev.png`) });
		} finally {
			await ctx.close();
		}
		if (vp.id === '568x320' || vp.id === '320x568' || vp.id === '360x640' || vp.id === '390x844') {
			const ctxNj = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr, javaScriptEnabled: false });
			const pNj = await ctxNj.newPage();
			try {
				await pNj.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
				await pNj.screenshot({ path: path.join(CAPTURAS_DIR, `r5-${vp.id}-nojs.png`) });
			} finally {
				await ctxNj.close();
			}
		}
	}
	{
		const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
		const page = await ctx.newPage();
		try {
			await abrirExposicaoR5(page, { id: '390x844', width: 390, height: 844, isMobile: true }, true);
			await rolarAteHeroP(page, 0.5);
			await page.evaluate(() => {
				const c = document.querySelector('[data-palco]');
				const gl = c?.getContext('webgl2') || c?.getContext('webgl');
				gl?.getExtension('WEBGL_lose_context')?.loseContext();
			});
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			await page.screenshot({ path: path.join(CAPTURAS_DIR, `r5-390x844-webgl-lost.png`) });
		} finally {
			await ctx.close();
		}
	}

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
await aguardarRamLivre(`tracefarm-r4 (${MODO})`);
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
const rodarSab = MODO === 'completo' || MODO.startsWith('item') || MODO.startsWith('r5-item');

try {
	if (MODO === 'controle' || MODO === 'completo' || MODO === 'item1') {
		console.log(`[r4:${MODO}] Item 1 (Perda WebGL Cap.1 + HTML imediato + restore 0 warnings)...`);
		resumo.item1 = await testarItem1(browser, erros, rodarSab);
		console.log(`  Item 1: ${resumo.item1.ok ? 'PASS' : 'FAIL'} (warnings=${resumo.item1.principal?.avisosWebglCount})`);
	}

	if (MODO === 'controle' || MODO === 'completo' || MODO === 'item2') {
		console.log(`[r4:${MODO}] Item 2 (Paisagem 844x390 dpr 3, 740x360 dpr 3, 568x320 dpr 3)...`);
		resumo.item2 = await testarItem2(browser, erros, rodarSab);
		console.log(`  Item 2: ${resumo.item2.ok ? 'PASS' : 'FAIL'}`);
	}

	if (MODO === 'controle' || MODO === 'completo' || MODO === 'item3') {
		console.log(`[r4:${MODO}] Item 3 (Marketing FLIP 0 colisao & Dev H2 sem corte)...`);
		resumo.item3 = await testarItem3(browser, erros, rodarSab);
		console.log(`  Item 3: ${resumo.item3.ok ? 'PASS' : 'FAIL'}`);
	}

	if (MODO === 'controle' || MODO === 'completo' || MODO === 'r5-item1') {
		console.log(`[r5:${MODO}] R5 Item 1 (spec-tag x ruler-cap 0 px2 em 6 telas pequenas dpr 3)...`);
		resumo.r5Item1 = await testarR5Item1(browser, erros, rodarSab);
		console.log(`  R5 Item 1: ${resumo.r5Item1.ok ? 'PASS' : 'FAIL'}`);
	}

	if (MODO === 'controle' || MODO === 'completo' || MODO === 'r5-item2') {
		console.log(`[r5:${MODO}] R5 Item 2 (.tf-pp-page sem vazamento QR/rodape em noJS, reduzido e perda WebGL)...`);
		resumo.r5Item2 = await testarR5Item2(browser, erros, rodarSab);
		console.log(`  R5 Item 2: ${resumo.r5Item2.ok ? 'PASS' : 'FAIL'}`);
	}

	if (MODO === 'controle' || MODO === 'completo' || MODO === 'r5-item3') {
		console.log(`[r5:${MODO}] R5 Item 3 (Caminho, SEO e Dev sem cortes nas 6 telas pequenas dpr 3)...`);
		resumo.r5Item3 = await testarR5Item3(browser, erros, rodarSab);
		console.log(`  R5 Item 3: ${resumo.r5Item3.ok ? 'PASS' : 'FAIL'}`);
	}

	if (MODO === 'completo') {
		console.log(`[r4:${MODO}] Regressoes R3+R2 (FPS, rolagem por ato, 10 voltas, 3G, fallbacks)...`);
		resumo.regressaoR3R2 = await testarRegressaoR3R2(browser, erros);
		console.log(`  Regressoes R3+R2: ${resumo.regressaoR3R2.ok ? 'PASS' : 'FAIL'}`);

		console.log(`[r4:${MODO}] Capturando 20 momentos, folha e telas pequenas...`);
		resumo.capturas = await capturar20Momentos(browser);
		console.log(`  Folha: ${resumo.capturas.folha} (${resumo.capturas.totalFrames} quadros)`);
	}

	resumo.consoleLimpo = erros.length === 0;
	resumo.ok =
		(resumo.item1 ? resumo.item1.ok : true) &&
		(resumo.item2 ? resumo.item2.ok : true) &&
		(resumo.item3 ? resumo.item3.ok : true) &&
		(resumo.r5Item1 ? resumo.r5Item1.ok : true) &&
		(resumo.r5Item2 ? resumo.r5Item2.ok : true) &&
		(resumo.r5Item3 ? resumo.r5Item3.ok : true) &&
		(resumo.regressaoR3R2 ? resumo.regressaoR3R2.ok : true) &&
		resumo.consoleLimpo;
} finally {
	clearTimeout(timer);
	try { await browser.close(); } catch {}
	server.closeAllConnections?.();
	await new Promise((r) => server.close(() => r()));
}

fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
fs.writeFileSync(OUT_JSON, JSON.stringify(resumo, null, 2), 'utf8');
console.log(`[r4:${MODO}] SALVO em ${OUT_JSON} · FINAL=${resumo.ok ? 'PASS' : 'FAIL'} · erros=${erros.length}`);
if (MODO !== 'controle' && !resumo.ok) {
	process.exit(1);
}
