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

const PORTA = Number(process.env.WR_GAUNTLET_PORT || 4423);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const REF_BASE_COMMIT = '0981091';
const CONTROLE_R1_COMMIT = '47877f8';
const CONTROLE_R2_COMMIT = 'b927ba2';
const HOME_GZ_R2_B927BA2 = 269602;
const TETO_MODO_QUARTO_Q3_GZ = 43630;

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q4-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q4', `rodada-${rodada}`);
const tmpRealDir = fs.realpathSync.native(os.tmpdir());
const tempBaseDir = path.join(tmpRealDir, `wr-q4-r${rodada}-${Date.now()}`);
const tempRefRepoDir = path.join(tempBaseDir, 'ref-0981091');
const tempControleRepoDir = path.join(tempBaseDir, 'controle-47877f8');
const tempControleR2RepoDir = path.join(tempBaseDir, 'controle-b927ba2');
const tempCapturasDir = path.join(tempBaseDir, 'capturas');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(tempCapturasDir, { recursive: true });

// Limites estritos do briefing Q4
const META_FOLGA_MIN_M = 0.25;
const META_MARGEM_MIN_PCT = 5.0;
const META_MARGEM_MAX_PCT = 8.0;
const META_ANGULO_MAX_GRAUS = 0.1;
const META_DURACAO_MIN_S = 0.85;
const META_DURACAO_MAX_S = 1.3;
const META_SEG_DIF_MAX_U = 0.008;
const META_PIOR_QUADRO_4X_MS = 50.0;
const META_DELTA_BYTES_HOME_GZ = 12 * 1024;
const META_ARTEFATOS_MAX_BYTES = 8 * 1024 * 1024;
const OBRAS_LANCAMENTO = ['tracefarm', 'clipes', 'pde', 'setac2'];

const VIEWPORTS = [
	{ id: '1440x900', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080', label: '1920×1080 dpr 1,25', width: 1920, height: 1080, dpr: 1.25, isMobile: false, hasTouch: false },
	{ id: '390x844', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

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

function servidorRespondendo(url) {
	return new Promise((resolve) => {
		const req = http.get(url, (res) => {
			res.resume();
			resolve((res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 500);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(800, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function subirServidorChaveavel(distInicial, porta) {
	if (await servidorRespondendo(`http://${HOST}:${porta}`)) {
		throw new Error(`Porta ${porta} já está ocupada.`);
	}
	let distAtivo = distInicial;
	const server = http.createServer((req, res) => {
		const reqPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
		const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
		let full = path.join(distAtivo, rel);
		if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
			full = path.join(full, 'index.html');
		}
		if (!full.startsWith(distAtivo) || !fs.existsSync(full)) {
			res.writeHead(404);
			res.end('Not found');
			return;
		}
		const ext = path.extname(full).toLowerCase();
		res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
		fs.createReadStream(full).pipe(res);
	});
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(porta, HOST, resolve);
	});
	return {
		server,
		definirDist(novoDist) {
			distAtivo = novoDist;
		},
		fechar() {
			return new Promise((resolve) => server.close(resolve));
		},
	};
}

async function abrirNavegador() {
	const argsD3d11 = [
		'--enable-webgl',
		'--ignore-gpu-blocklist',
		'--use-angle=d3d11',
		'--enable-features=BackForwardCache',
	];
	const ignoreDefaultArgs = ['--disable-back-forward-cache'];
	return chromium.launch({
		channel: 'chrome',
		headless: true,
		ignoreDefaultArgs,
		args: argsD3d11,
	});
}

function anexarColetaConsole(page, contextoNome, bucket) {
	page.on('console', (msg) => {
		const tipo = msg.type();
		const texto = msg.text();
		if (tipo === 'error') {
			bucket.erros.push({ contexto: contextoNome, texto });
		} else if (tipo === 'warning' && /webgl|three|shader|glsl/i.test(texto)) {
			bucket.avisosWebgl.push({ contexto: contextoNome, texto });
		}
	});
	page.on('pageerror', (err) => {
		bucket.pageErrors.push({ contexto: contextoNome, texto: err.message });
	});
}

async function aguardar2Raf(page) {
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function aguardarProntoQuarto(page) {
	await page.waitForFunction(
		() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrQuarto),
		undefined,
		{ timeout: 20000 },
	);
}

async function aguardarNavegacaoPronta(page) {
	await page.waitForFunction(
		() =>
			document.documentElement.dataset.quartoPronto === '1' &&
			Boolean(window.__wrNavegacao?.obterEstado()?.ativa),
		undefined,
		{ timeout: 20000 },
	);
}

async function aguardarAssentar(page, timeoutMs = 4000) {
	await page.waitForFunction(
		() => {
			const st = window.__wrNavegacao?.obterEstado();
			return Boolean(st && st.ativa && !st.emMovimento && !st.emViagem);
		},
		undefined,
		{ timeout: timeoutMs },
	);
	await aguardar2Raf(page);
}

async function salvarPngOtimizado(bufOrPath, destinoPath, larguraMax = null) {
	let pipe = sharp(bufOrPath);
	if (larguraMax) {
		const meta = await sharp(bufOrPath).metadata();
		if (meta.width && meta.width > larguraMax) {
			pipe = pipe.resize({ width: larguraMax });
		}
	}
	await pipe.png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(destinoPath);
}

async function compararPng(pathA, pathB, opcoes = {}) {
	const { limiar = 0.1, ignorarBasePx = 0, ignorarRects = [] } = opcoes;
	const rawA = await sharp(pathA).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const rawB = await sharp(pathB).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const w = rawA.info.width;
	const h = rawA.info.height;
	if (w !== rawB.info.width || h !== rawB.info.height) {
		throw new Error(`Dimensões divergentes: ${w}×${h} vs ${rawB.info.width}×${rawB.info.height}`);
	}
	const hCmp = Math.max(1, h - Math.max(0, Math.round(ignorarBasePx)));
	const bytes = w * hCmp * 4;
	const bufA = ignorarRects.length > 0 ? Buffer.from(rawA.data.subarray(0, bytes)) : rawA.data.subarray(0, bytes);
	const bufB = ignorarRects.length > 0 ? Buffer.from(rawB.data.subarray(0, bytes)) : rawB.data.subarray(0, bytes);
	for (const r of ignorarRects) {
		if (!r) continue;
		const x0 = Math.max(0, Math.floor(r.x));
		const y0 = Math.max(0, Math.floor(r.y));
		const x1 = Math.min(w, Math.ceil(r.x + r.width));
		const y1 = Math.min(hCmp, Math.ceil(r.y + r.height));
		for (let y = y0; y < y1; y++) {
			for (let x = x0; x < x1; x++) {
				const o = (y * w + x) * 4;
				bufA[o] = bufB[o];
				bufA[o + 1] = bufB[o + 1];
				bufA[o + 2] = bufB[o + 2];
				bufA[o + 3] = bufB[o + 3];
			}
		}
	}
	const diff = pixelmatch(bufA, bufB, null, w, hCmp, {
		threshold: limiar,
	});
	const total = w * hCmp;
	return {
		largura: w,
		alturaComparada: hCmp,
		pixelsDiferentes: diff,
		porcentagem: Number(((diff / total) * 100).toFixed(4)),
	};
}

function medirDistGzipHome(distDir) {
	const htmlPath = path.join(distDir, 'index.html');
	const astroDir = path.join(distDir, '_astro');
	const gz = (p) => zlib.gzipSync(fs.readFileSync(p), { level: 9 }).length;

	const indexHtmlGz = gz(htmlPath);
	const html = fs.readFileSync(htmlPath, 'utf8');
	const arquivos = fs.readdirSync(astroDir);

	const detalhes = { 'index.html': indexHtmlGz };
	let totalHomeGz = indexHtmlGz;
	let telemetriaGz = 0;

	// Inclui todos os assets JS/CSS da home `/`, excluindo apenas chunks lazy de telemetria/medidor/debug/protótipos e imagens
	for (const arq of [...arquivos].sort()) {
		if (!/\.(?:js|css)$/i.test(arq)) continue;
		const sz = gz(path.join(astroDir, arq));
		if (/^telemetria\./i.test(arq)) {
			telemetriaGz += sz;
			continue;
		}
		if (/^(medidor|debug|prototipo)\./i.test(arq)) continue;
		detalhes[arq] = sz;
		totalHomeGz += sz;
	}

	return { totalHomeGz, telemetriaGz, detalhes };
}

function medirModoQuartoENavegacaoGz(distDir) {
	const astroDir = path.join(distDir, '_astro');
	const arquivos = fs.existsSync(astroDir) ? fs.readdirSync(astroDir).sort() : [];
	const gz = (p) => zlib.gzipSync(fs.readFileSync(p), { level: 9 }).length;
	let modoQuartoGz = 0;
	let navegacaoGz = 0;
	const arquivosModoQuarto = [];
	const arquivosNavegacao = [];
	for (const nome of arquivos) {
		if (!nome.endsWith('.js')) continue;
		const s = gz(path.join(astroDir, nome));
		if (nome.startsWith('modo-quarto.') || nome.startsWith('vitrines.')) {
			modoQuartoGz += s;
			arquivosModoQuarto.push(nome);
		} else if (nome.startsWith('navegacao.')) {
			navegacaoGz += s;
			arquivosNavegacao.push(nome);
		}
	}
	return { modoQuartoGz, navegacaoGz, arquivosModoQuarto, arquivosNavegacao };
}

async function rodarCasosCriticoR2(browser, distDir, rotulo, consoleBucketOpt) {
	// Caso 1: Arrasto solto sobre header, Voltar, fora da janela, blur e lostpointercapture
	let caso1ArrastoSoltoFora;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		if (consoleBucketOpt) anexarColetaConsole(page, `c1-${rotulo}`, consoleBucketOpt);
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);

		const lerEstadoCursor = () =>
			page.evaluate(() => ({
				st: window.__wrNavegacao.obterEstado(),
				cursor: document.querySelector('[data-nav-superficie]')?.style?.cursor ?? '',
			}));

		// 1a. Soltar sobre <header>
		await page.mouse.move(720, 450);
		await page.mouse.down();
		await page.mouse.move(820, 260, { steps: 6 });
		await page.mouse.move(820, 20, { steps: 4 });
		await page.mouse.up();
		await page.waitForTimeout(1300);
		const aposHeaderUp = await lerEstadoCursor();
		await page.mouse.move(460, 460, { steps: 6 });
		await page.waitForTimeout(300);
		const aposHeaderHover = await lerEstadoCursor();
		const soltarHeaderOk =
			aposHeaderUp.cursor !== 'grabbing' &&
			aposHeaderHover.cursor !== 'grabbing' &&
			!aposHeaderHover.st.emMovimento &&
			Math.abs(aposHeaderHover.st.yawGraus - aposHeaderUp.st.yawGraus) < 0.5;

		// 1b. Soltar sobre botão Voltar (sem acionar clique acidental nem travar cursor)
		await page.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', true));
		await aguardar2Raf(page);
		const rectVoltar = await page.evaluate(() =>
			document.querySelector('[data-nav-voltar]')?.getBoundingClientRect().toJSON() ?? null,
		);
		let soltarVoltarOk = false;
		if (rectVoltar) {
			await page.mouse.move(720, 450);
			await page.mouse.down();
			await page.mouse.move(rectVoltar.left + rectVoltar.width * 0.5, rectVoltar.top + rectVoltar.height * 0.5, {
				steps: 6,
			});
			await page.mouse.up();
			await page.waitForTimeout(350);
			const aposVoltar = await lerEstadoCursor();
			soltarVoltarOk =
				aposVoltar.st.nivel === 'obra' &&
				!aposVoltar.st.emMovimento &&
				aposVoltar.cursor !== 'grabbing';
		}
		await page.evaluate(() => window.__wrNavegacao.voltarAoQuarto(true));
		await aguardar2Raf(page);

		// 1c. Soltar fora da janela
		await page.mouse.move(720, 450);
		await page.mouse.down();
		await page.mouse.move(620, 400, { steps: 5 });
		await page.mouse.move(-30, -30, { steps: 3 });
		await page.mouse.up();
		await page.waitForTimeout(1300);
		const aposFora = await lerEstadoCursor();
		const soltarForaOk = aposFora.cursor !== 'grabbing' && !aposFora.st.emMovimento;

		// 1d. blur durante arrasto
		await page.mouse.move(720, 450);
		await page.mouse.down();
		await page.mouse.move(790, 420, { steps: 5 });
		await page.evaluate(() => window.dispatchEvent(new Event('blur')));
		await page.mouse.up();
		await page.waitForTimeout(1300);
		const aposBlur = await lerEstadoCursor();
		const blurOk = aposBlur.cursor !== 'grabbing' && !aposBlur.st.emMovimento;

		// 1e. lostpointercapture encerra arrasto
		await page.evaluate(() => {
			const sup = document.querySelector('[data-nav-superficie]');
			sup?.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 77, pointerType: 'mouse', button: 0, clientX: 720, clientY: 450, bubbles: true }));
			sup?.dispatchEvent(new PointerEvent('pointermove', { pointerId: 77, pointerType: 'mouse', clientX: 780, clientY: 430, bubbles: true }));
			sup?.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 77, pointerType: 'mouse', bubbles: true }));
		});
		await page.waitForTimeout(1300);
		const aposLost = await lerEstadoCursor();
		const lostCaptureOk = aposLost.cursor !== 'grabbing' && !aposLost.st.emMovimento;

		await ctx.close();
		caso1ArrastoSoltoFora = {
			soltarHeaderOk,
			cursorPosHeader: aposHeaderHover.cursor,
			emMovPosHeader: aposHeaderHover.st.emMovimento,
			deltaYawHoverPosHeader: Number(Math.abs(aposHeaderHover.st.yawGraus - aposHeaderUp.st.yawGraus).toFixed(3)),
			soltarVoltarOk,
			soltarForaOk,
			blurOk,
			lostCaptureOk,
			ok: soltarHeaderOk && soltarVoltarOk && soltarForaOk && blurOk && lostCaptureOk,
		};
	}

	// Caso 2: Etiqueta e destaque 3D só no nível 'quarto'; no celular nome permanece visível na barra sem duplicar
	let caso2EtiquetaEDestaqueSoNoQuarto;
	{
		const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctxDesk.newPage();
		if (consoleBucketOpt) anexarColetaConsole(page, `c2-desk-${rotulo}`, consoleBucketOpt);
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);

		const ptTfQuarto = await page.evaluate(() => window.__wrNavegacao.obterPontoVitrineTela('tracefarm'));
		await page.mouse.move(ptTfQuarto.x, ptTfQuarto.y);
		await aguardar2Raf(page);
		const etiquetaQuarto = await page.evaluate(() => {
			const et = document.querySelector('[data-nav-etiqueta]');
			return { visivel: Boolean(et && !et.hasAttribute('hidden')), texto: et?.textContent?.trim() ?? '' };
		});

		await page.mouse.click(ptTfQuarto.x, ptTfQuarto.y);
		await aguardarAssentar(page);

		// Fora da Vitrine na Obra aproximada
		await page.mouse.move(10, 10);
		await aguardar2Raf(page);
		const pOff = path.join(tempCapturasDir, `c2-${rotulo}-off.png`);
		await page.screenshot({ path: pOff });

		// Hover sobre a Vitrine já aproximada
		const ptTfObra = await page.evaluate(() => window.__wrNavegacao.obterPontoVitrineTela('tracefarm'));
		await page.mouse.move(ptTfObra.x, ptTfObra.y);
		await aguardar2Raf(page);
		const etiquetaHoverObraOculta = await page.evaluate(() => {
			const et = document.querySelector('[data-nav-etiqueta]');
			return Boolean(!et || et.hasAttribute('hidden'));
		});
		const pHover = path.join(tempCapturasDir, `c2-${rotulo}-hover.png`);
		await page.screenshot({ path: pHover });

		// Foco de teclado no item da Obra já aproximada
		await page.mouse.move(10, 10);
		await page.evaluate(() => {
			const btn = document.querySelector('main [data-quarto-obras] [data-obra-link="tracefarm"], main [data-quarto-obras] [data-obra-botao="tracefarm"]');
			if (btn instanceof HTMLElement) btn.focus();
		});
		await aguardar2Raf(page);
		const etiquetaFocoObraOculta = await page.evaluate(() => {
			const et = document.querySelector('[data-nav-etiqueta]');
			return Boolean(!et || et.hasAttribute('hidden'));
		});
		const pFoco = path.join(tempCapturasDir, `c2-${rotulo}-foco.png`);
		await page.screenshot({ path: pFoco });

		const diffHover = await compararPng(pOff, pHover, { limiar: 0.05 });
		const diffFoco = await compararPng(pOff, pFoco, { limiar: 0.05 });
		await ctxDesk.close();

		// Celular: no nível 'obra', barra móvel continua exibindo o nome e etiqueta flutuante continua oculta
		const ctxMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pageMob = await ctxMob.newPage();
		if (consoleBucketOpt) anexarColetaConsole(pageMob, `c2-mob-${rotulo}`, consoleBucketOpt);
		await pageMob.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(pageMob);
		await pageMob.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', true));
		await aguardar2Raf(pageMob);
		const mobInfo = await pageMob.evaluate(() => {
			const barra = document.querySelector('[data-nav-barra-movel]');
			const nome = document.querySelector('[data-nav-nome-movel]');
			const et = document.querySelector('[data-nav-etiqueta]');
			return {
				barraVisivel: Boolean(barra && !barra.hasAttribute('hidden')),
				nome: nome?.textContent?.trim() ?? '',
				etiquetaOculta: Boolean(!et || et.hasAttribute('hidden')),
			};
		});
		await ctxMob.close();

		const movelOk = mobInfo.barraVisivel && mobInfo.nome === 'TraceFarm' && mobInfo.etiquetaOculta;
		caso2EtiquetaEDestaqueSoNoQuarto = {
			etiquetaQuartoOk: etiquetaQuarto.visivel && etiquetaQuarto.texto === 'TraceFarm',
			etiquetaHoverObraOculta,
			etiquetaFocoObraOculta,
			diffHoverObraPct: diffHover.porcentagem,
			diffFocoObraPct: diffFoco.porcentagem,
			movel: mobInfo,
			ok:
				etiquetaQuarto.visivel &&
				etiquetaQuarto.texto === 'TraceFarm' &&
				etiquetaHoverObraOculta &&
				etiquetaFocoObraOculta &&
				diffHover.porcentagem === 0 &&
				diffFoco.porcentagem === 0 &&
				movelOk,
		};
	}

	// Caso 3: Enter no botão Voltar devolve foco ao item da Obra na lista
	let caso3EnterVoltarDevolveFoco;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		if (consoleBucketOpt) anexarColetaConsole(page, `c3-${rotulo}`, consoleBucketOpt);
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);

		await page.evaluate(() => {
			const btn = document.querySelector('main [data-quarto-obras] [data-obra-link="setac2"], main [data-quarto-obras] [data-obra-botao="setac2"]');
			if (btn instanceof HTMLElement) btn.focus();
		});
		await page.keyboard.press('Enter');
		await aguardarAssentar(page);
		const obraAntes = await page.evaluate(() => window.__wrNavegacao.obterEstado().obraAtual);

		await page.evaluate(() => {
			const voltar = document.querySelector('[data-nav-voltar]');
			if (voltar instanceof HTMLElement) voltar.focus();
		});
		await page.keyboard.press('Enter');
		await aguardarAssentar(page);

		const posVoltar = await page.evaluate(() => {
			const el = document.activeElement;
			const et = document.querySelector('[data-nav-etiqueta]');
			return {
				nivel: window.__wrNavegacao.obterEstado().nivel,
				tag: el?.tagName ?? '',
				obraFocada: el instanceof HTMLElement ? (el.dataset.obraLink ?? el.dataset.obraBotao ?? el.closest('[data-obra-id]')?.getAttribute('data-obra-id') ?? null) : null,
				etiquetaVisivel: Boolean(et && !et.hasAttribute('hidden') && et.getAttribute('data-foco') === '1'),
				etiquetaTexto: et?.textContent?.trim() ?? '',
			};
		});
		await ctx.close();

		caso3EnterVoltarDevolveFoco = {
			obraAntes,
			...posVoltar,
			ok:
				obraAntes === 'setac2' &&
				posVoltar.nivel === 'quarto' &&
				posVoltar.obraFocada === 'setac2' &&
				posVoltar.etiquetaVisivel &&
				posVoltar.etiquetaTexto.includes('SETAC'),
		};
	}

	// Caso 4: Arrasto com foco não aloca por quadro (cantos em cache em poses.ts)
	let caso4ArrastoComFocoSemAlocacao;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		if (consoleBucketOpt) anexarColetaConsole(page, `c4-${rotulo}`, consoleBucketOpt);
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);

		await page.evaluate(() => {
			const btn = document.querySelector('main [data-quarto-obras] [data-obra-link="pde"], main [data-quarto-obras] [data-obra-botao="pde"]');
			if (btn instanceof HTMLElement) btn.focus();
		});
		await aguardar2Raf(page);

		const cdp = await ctx.newCDPSession(page);
		await cdp.send('HeapProfiler.enable');
		await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16 });

		// Dirige arrasto contínuo ao longo de 70 quadros reais (rAF) com foco ativo
		await page.evaluate(async () => {
			const sup = document.querySelector('[data-nav-superficie]');
			const btn = document.querySelector('main [data-quarto-obras] [data-obra-link="pde"], main [data-quarto-obras] [data-obra-botao="pde"]');
			if (btn instanceof HTMLElement) btn.focus();
			sup?.dispatchEvent(
				new PointerEvent('pointerdown', {
					pointerId: 55,
					pointerType: 'mouse',
					button: 0,
					clientX: 720,
					clientY: 450,
					bubbles: true,
				}),
			);
			if (btn instanceof HTMLElement) btn.focus();
			for (let f = 0; f < 70; f++) {
				const x = 720 + Math.round(Math.sin(f * 0.25) * 140);
				const y = 450 + Math.round(Math.cos(f * 0.2) * 30);
				sup?.dispatchEvent(
					new PointerEvent('pointermove', {
						pointerId: 55,
						pointerType: 'mouse',
						clientX: x,
						clientY: y,
						bubbles: true,
					}),
				);
				await new Promise((r) => requestAnimationFrame(r));
			}
			sup?.dispatchEvent(
				new PointerEvent('pointerup', {
					pointerId: 55,
					pointerType: 'mouse',
					clientX: 720,
					clientY: 450,
					bubbles: true,
				}),
			);
		});
		await aguardarAssentar(page);

		const { profile } = await cdp.send('HeapProfiler.stopSampling');
		await cdp.send('HeapProfiler.disable');

		const idsCantos = new Set();
		const percorrer = (node, emCantos) => {
			const fn = node.callFrame?.functionName ?? '';
			const dentro = emCantos || fn.includes('obterCantosTotalMundo') || fn.includes('projetarCaixaMundo');
			if (dentro) idsCantos.add(node.id);
			if (Array.isArray(node.children)) {
				for (const filho of node.children) percorrer(filho, dentro);
			}
		};
		percorrer(profile.head, false);

		let amostrasCantos = 0;
		let bytesCantos = 0;
		for (const s of profile.samples ?? []) {
			if (idsCantos.has(s.nodeId)) {
				amostrasCantos++;
				bytesCantos += s.size ?? 0;
			}
		}
		const stFinal = await page.evaluate(() => window.__wrNavegacao.obterEstado());
		await ctx.close();

		caso4ArrastoComFocoSemAlocacao = {
			amostrasCantos,
			bytesCantos,
			focoPermaneceu: stFinal.obraFocoTeclado === 'pde',
			ok: stFinal.obraFocoTeclado === 'pde' && amostrasCantos === 0 && bytesCantos === 0,
		};
	}

	// Caso 5: navegacao/ sob demanda durante a descida, teto modo-quarto < 43.630 B gz, atraso com toque preservado e falha graciosa
	let caso5NavegacaoSobDemanda;
	{
		const bytesMq = medirModoQuartoENavegacaoGz(distDir);
		const modoQuartoCabeTeto = bytesMq.modoQuartoGz < TETO_MODO_QUARTO_Q3_GZ;
		const chunkSeparado = bytesMq.navegacaoGz > 0;

		let foraDoT0 = false;
		let prontoNaDescida = false;
		let toqueAntesDeCarregarOk = false;
		let falhaGraciosaOk = false;

		if (chunkSeparado) {
			// 5a. Não carrega navegacao.*.js em t=0
			const ctxT0 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageT0 = await ctxT0.newPage();
			const reqsT0 = [];
			pageT0.on('request', (r) => {
				if (/\/_astro\/navegacao\.[^/]+\.js/.test(r.url())) reqsT0.push(r.url());
			});
			await pageT0.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'load' });
			await aguardarProntoQuarto(pageT0);
			await pageT0.waitForTimeout(250);
			foraDoT0 = reqsT0.length === 0;
			await ctxT0.close();

			// 5b. Carrega durante a descida e fica pronto assim que a descida conclui
			const ctxDesc = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageDesc = await ctxDesc.newPage();
			if (consoleBucketOpt) anexarColetaConsole(pageDesc, `c5-desc-${rotulo}`, consoleBucketOpt);
			const reqsDesc = [];
			pageDesc.on('request', (r) => {
				if (/\/_astro\/navegacao\.[^/]+\.js/.test(r.url())) reqsDesc.push(r.url());
			});
			await pageDesc.goto(`${URL_BASE}/?quarto=entrada`, { waitUntil: 'load' });
			await pageDesc.waitForFunction(
				() => Boolean(window.__wrQuarto?.obterEstado()?.concluida),
				undefined,
				{ timeout: 15000 },
			);
			const stNaConclusao = await pageDesc.evaluate(() => window.__wrNavegacao?.obterEstado() ?? null);
			prontoNaDescida = reqsDesc.length >= 1 && Boolean(stNaConclusao?.ativa);
			await ctxDesc.close();

			// 5c. Download atrasado: toque dado antes de carregar não se perde nem trava
			const ctxAtraso = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageAtraso = await ctxAtraso.newPage();
			if (consoleBucketOpt) anexarColetaConsole(pageAtraso, `c5-atraso-${rotulo}`, consoleBucketOpt);
			let liberarChunk = null;
			const esperaChunk = new Promise((resolve) => {
				liberarChunk = resolve;
			});
			await pageAtraso.route('**/_astro/navegacao.*.js', async (route) => {
				await esperaChunk;
				await route.continue();
			});
			await pageAtraso.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
			await pageAtraso.waitForFunction(
				() => Boolean(window.__wrQuarto && window.__wrVitrines),
				undefined,
				{ timeout: 15000 },
			);
			const estadoAntesChunk = await pageAtraso.evaluate(() => window.__wrNavegacao?.obterEstado() ?? null);
			const pontoTf = await pageAtraso.evaluate(() => {
				const tf = window.__wrVitrines.medirChegada().obras.find((o) => o.id === 'tracefarm');
				if (!tf) return null;
				return {
					x: Math.round((tf.bboxTela.minX + tf.bboxTela.maxX) * 0.5),
					y: Math.round((tf.bboxTela.minY + tf.bboxTela.maxY) * 0.5),
				};
			});
			if (pontoTf) {
				await pageAtraso.mouse.click(pontoTf.x, pontoTf.y);
			}
			await pageAtraso.waitForTimeout(150);
			liberarChunk?.();
			await aguardarNavegacaoPronta(pageAtraso);
			await aguardarAssentar(pageAtraso);
			const estadoAposChunk = await pageAtraso.evaluate(() => window.__wrNavegacao.obterEstado());
			toqueAntesDeCarregarOk =
				estadoAntesChunk === null &&
				estadoAposChunk.ativa &&
				estadoAposChunk.nivel === 'obra' &&
				estadoAposChunk.obraAtual === 'tracefarm';
			await ctxAtraso.close();

			// 5d. Falha no download: Quarto segue vivo e entrada conclui sem exceção
			const ctxFalha = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageFalha = await ctxFalha.newPage();
			const pageErrorsFalha = [];
			pageFalha.on('pageerror', (err) => pageErrorsFalha.push(err.message));
			await pageFalha.route('**/_astro/navegacao.*.js', (route) => route.abort('failed'));
			await pageFalha.goto(`${URL_BASE}/?quarto=entrada`, { waitUntil: 'load' });
			await pageFalha.waitForFunction(
				() => Boolean(window.__wrQuarto?.obterEstado()?.concluida),
				undefined,
				{ timeout: 15000 },
			);
			await pageFalha.mouse.click(720, 450);
			await pageFalha.waitForTimeout(200);
			const infoFalha = await pageFalha.evaluate(() => {
				const canvas = document.querySelector('[data-palco]');
				const r = canvas?.getBoundingClientRect();
				return {
					quartoAtivo: document.documentElement.classList.contains('quarto-ativo'),
					navEstado: document.documentElement.dataset.navEstado ?? '',
					concluida: Boolean(window.__wrQuarto?.obterEstado()?.concluida),
					canvasVivo: Boolean(r && r.width > 0 && r.height > 0 && getComputedStyle(canvas).opacity === '1'),
				};
			});
			falhaGraciosaOk =
				pageErrorsFalha.length === 0 &&
				infoFalha.quartoAtivo &&
				infoFalha.concluida &&
				infoFalha.canvasVivo &&
				infoFalha.navEstado === 'indisponivel';
			await ctxFalha.close();
		}

		caso5NavegacaoSobDemanda = {
			...bytesMq,
			tetoModoQuartoGz: TETO_MODO_QUARTO_Q3_GZ,
			modoQuartoCabeTeto,
			chunkSeparado,
			foraDoT0,
			prontoNaDescida,
			toqueAntesDeCarregarOk,
			falhaGraciosaOk,
			ok:
				modoQuartoCabeTeto &&
				chunkSeparado &&
				foraDoT0 &&
				prontoNaDescida &&
				toqueAntesDeCarregarOk &&
				falhaGraciosaOk,
		};
	}

	return {
		caso1ArrastoSoltoFora,
		caso2EtiquetaEDestaqueSoNoQuarto,
		caso3EnterVoltarDevolveFoco,
		caso4ArrastoComFocoSemAlocacao,
		caso5NavegacaoSobDemanda,
		ok:
			caso1ArrastoSoltoFora.ok &&
			caso2EtiquetaEDestaqueSoNoQuarto.ok &&
			caso3EnterVoltarDevolveFoco.ok &&
			caso4ArrastoComFocoSemAlocacao.ok &&
			caso5NavegacaoSobDemanda.ok,
	};
}

async function contarOuvintesCdp(cdp, expr) {
	const { result } = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: false });
	if (!result?.objectId) return -1;
	const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
	await cdp.send('Runtime.releaseObject', { objectId: result.objectId }).catch(() => {});
	return listeners.length;
}

async function rodarCasosCriticoR3(browser, rotulo, consoleBucketOpt, salvarCaptura = false) {
	// Caso 1: Ciclo de vida (pausar, retomar, destruir), troca de <main> 20x sem duplicar ouvintes
	let caso1CicloVidaTrocaMain20x;
	{
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		if (consoleBucketOpt) anexarColetaConsole(page, `r3-c1-${rotulo}`, consoleBucketOpt);
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);

		const temApi = await page.evaluate(
			() =>
				typeof window.__wrNavegacao?.pausar === 'function' &&
				typeof window.__wrNavegacao?.retomar === 'function' &&
				typeof window.__wrNavegacao?.destruir === 'function',
		);

		if (!temApi) {
			await ctx.close();
			caso1CicloVidaTrocaMain20x = { temApi: false, ok: false };
		} else {
			const cdp = await ctx.newCDPSession(page);
			const medirOuvintes = async () => ({
				win: await contarOuvintesCdp(cdp, 'window'),
				doc: await contarOuvintesCdp(cdp, 'document'),
				sup: await contarOuvintesCdp(cdp, "document.querySelector('[data-nav-superficie]')"),
				lista: await contarOuvintesCdp(cdp, "document.querySelector('main [data-quarto-obras]')"),
			});

			await page.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', true));
			await aguardar2Raf(page);

			// Pausar: nenhum gesto, tecla, rAF nem popstate age
			await page.evaluate(() => {
				window.__wrNavegacao.pausar();
				window.__wrQuarto.zerarContadoresRender();
			});
			await page.mouse.move(720, 450);
			await page.mouse.down();
			await page.mouse.move(860, 420, { steps: 4 });
			await page.mouse.up();
			await page.mouse.wheel(0, 120);
			await page.keyboard.press('ArrowRight');
			await page.keyboard.press('Escape');
			await page.evaluate(() => {
				window.dispatchEvent(new PopStateEvent('popstate', { state: { wr: { nivel: 'quarto', obra: null } } }));
			});
			await page.waitForTimeout(300);
			const estadoPausado = await page.evaluate(() => ({
				st: window.__wrNavegacao.obterEstado(),
				renders: window.__wrQuarto.obterContadoresRender().renders,
				navOculto: Boolean(document.querySelector('[data-quarto-nav]')?.hasAttribute('hidden')),
				navEstado: document.documentElement.dataset.navEstado ?? '',
			}));
			const pausadaSilenciosaOk =
				estadoPausado.st.pausada === true &&
				estadoPausado.st.ativa === false &&
				estadoPausado.st.nivel === 'obra' &&
				estadoPausado.st.obraAtual === 'tracefarm' &&
				estadoPausado.renders === 0 &&
				estadoPausado.navOculto &&
				estadoPausado.navEstado === 'pausada';

			// Trocar <main> e retomar: lista reencontrada, estado preservado, Esc/clique funcionam no novo <main>
			await page.evaluate(() => {
				const antigo = document.querySelector('main');
				const novo = document.createElement('main');
				novo.innerHTML = '<ul data-quarto-obras="1" aria-label="Obras"></ul>';
				antigo?.replaceWith(novo);
				window.__wrNavegacao.retomar(novo.querySelector('[data-quarto-obras]'));
			});
			await aguardar2Raf(page);
			const aposRetomar = await page.evaluate(() => ({
				st: window.__wrNavegacao.obterEstado(),
				itens: document.querySelectorAll('main [data-quarto-obras] li[data-obra-id]').length,
				navEstado: document.documentElement.dataset.navEstado ?? '',
			}));
			await page.keyboard.press('Escape');
			await aguardarAssentar(page);
			const aposEscNovoMain = await page.evaluate(() => ({
				nivel: window.__wrNavegacao.obterEstado().nivel,
				foco: document.activeElement instanceof HTMLElement ? (document.activeElement.dataset.obraLink ?? document.activeElement.dataset.obraBotao ?? document.activeElement.closest('[data-obra-id]')?.getAttribute('data-obra-id') ?? null) : null,
				focoNoMainAtual: Boolean(document.querySelector('main')?.contains(document.activeElement)),
			}));
			await page.evaluate(() => {
				const btn = document.querySelector('main [data-quarto-obras] [data-obra-link="pde"], main [data-quarto-obras] [data-obra-botao="pde"]');
				if (btn instanceof HTMLElement) btn.click();
			});
			await aguardarAssentar(page);
			const aposCliqueNovoMain = await page.evaluate(() => window.__wrNavegacao.obterEstado().obraAtual);

			const retomarNovoMainOk =
				aposRetomar.st.ativa === true &&
				!aposRetomar.st.pausada &&
				aposRetomar.st.nivel === 'obra' &&
				aposRetomar.st.obraAtual === 'tracefarm' &&
				aposRetomar.itens >= 4 &&
				aposRetomar.navEstado === 'pronta' &&
				aposEscNovoMain.nivel === 'quarto' &&
				aposEscNovoMain.foco === 'tracefarm' &&
				aposEscNovoMain.focoNoMainAtual &&
				aposCliqueNovoMain === 'pde';

			// 20x: pausar -> trocar <main> -> retomar (contagem de ouvintes estável)
			let ouvAntes = null;
			let ouvDepois = null;
			for (let k = 0; k < 20; k++) {
				await page.evaluate(() => {
					window.__wrNavegacao.pausar();
					const antigo = document.querySelector('main');
					const novo = document.createElement('main');
					novo.innerHTML = '<ul data-quarto-obras="1" aria-label="Obras"></ul>';
					antigo?.replaceWith(novo);
					window.__wrNavegacao.retomar(novo.querySelector('[data-quarto-obras]'));
				});
				if (k === 0) ouvAntes = await medirOuvintes();
				if (k === 19) ouvDepois = await medirOuvintes();
			}
			const ouvintesEstaveis20x =
				Boolean(ouvAntes && ouvDepois) &&
				ouvAntes.win === ouvDepois.win &&
				ouvAntes.doc === ouvDepois.doc &&
				ouvAntes.sup === ouvDepois.sup &&
				ouvAntes.lista === ouvDepois.lista &&
				ouvDepois.sup > 0 &&
				ouvDepois.lista > 0;

			// Destruir: remove todos os ouvintes e limpa atributos DOM
			await page.evaluate(() => window.__wrNavegacao.destruir());
			await aguardar2Raf(page);
			const ouvDestruir = await medirOuvintes();
			const domDestruir = await page.evaluate(() => {
				const nav = document.querySelector('[data-quarto-nav]');
				const sup = document.querySelector('[data-nav-superficie]');
				const voltar = document.querySelector('[data-nav-voltar]');
				return {
					navOculto: Boolean(nav?.hasAttribute('hidden')),
					semNavEstado: !('navEstado' in document.documentElement.dataset),
					cursorLimpo: (sup?.style?.cursor ?? '') === '',
					voltarTabIndex: voltar instanceof HTMLElement ? voltar.tabIndex : -99,
				};
			});
			const destruirLimpoOk =
				ouvDestruir.sup === 0 &&
				ouvDestruir.lista === 0 &&
				ouvDestruir.win < ouvDepois.win &&
				domDestruir.navOculto &&
				domDestruir.semNavEstado &&
				domDestruir.cursorLimpo &&
				domDestruir.voltarTabIndex === -1;

			await ctx.close();
			caso1CicloVidaTrocaMain20x = {
				temApi: true,
				pausadaSilenciosaOk,
				retomarNovoMainOk,
				ouvAntes,
				ouvDepois,
				ouvintesEstaveis20x,
				ouvDestruir,
				domDestruir,
				destruirLimpoOk,
				ok: pausadaSilenciosaOk && retomarNovoMainOk && ouvintesEstaveis20x && destruirLimpoOk,
			};
		}
	}

	// Caso 2: Pinça na fronteira do import() + retry após falha de rede
	let caso2PincaFronteiraERetryChunk;
	{
		// 2a. Pinça de 2 dedos cruzando a fronteira do import()
		const ctx2a = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page2a = await ctx2a.newPage();
		if (consoleBucketOpt) anexarColetaConsole(page2a, `r3-c2a-${rotulo}`, consoleBucketOpt);
		let liberarChunk = null;
		const esperaChunk = new Promise((r) => {
			liberarChunk = r;
		});
		await page2a.route('**/_astro/navegacao.*.js', async (route) => {
			await esperaChunk;
			await route.continue();
		});
		await page2a.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await page2a.waitForFunction(() => Boolean(window.__wrQuarto && window.__wrVitrines), undefined, { timeout: 15000 });
		const ptMob = await page2a.evaluate(() => {
			const tf = window.__wrVitrines.medirChegada().obras.find((o) => o.id === 'tracefarm');
			return {
				x: Math.round((tf.bboxTela.minX + tf.bboxTela.maxX) * 0.5),
				y: Math.round((tf.bboxTela.minY + tf.bboxTela.maxY) * 0.5),
			};
		});
		// 1º dedo encosta ANTES do import() resolver
		await page2a.evaluate(({ x, y }) => {
			window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 201, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
		}, ptMob);
		liberarChunk?.();
		await aguardarNavegacaoPronta(page2a);
		// 2º dedo encosta DEPOIS do import() resolver, ambos movem e soltam
		await page2a.evaluate(({ x, y }) => {
			const sup = document.querySelector('[data-nav-superficie]');
			sup?.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 202, pointerType: 'touch', clientX: x + 44, clientY: y + 18, bubbles: true }));
			sup?.dispatchEvent(new PointerEvent('pointermove', { pointerId: 202, pointerType: 'touch', clientX: x + 96, clientY: y + 36, bubbles: true }));
			window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 201, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
			window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 202, pointerType: 'touch', clientX: x + 96, clientY: y + 36, bubbles: true }));
		}, ptMob);
		await page2a.waitForTimeout(450);
		const stPosPinca = await page2a.evaluate(() => window.__wrNavegacao.obterEstado());
		// Confirma que não travou após a pinça (próximo gesto funciona)
		await page2a.click('[data-nav-prox]');
		await aguardarAssentar(page2a);
		const stPosProximoGesto = await page2a.evaluate(() => window.__wrNavegacao.obterEstado());
		await ctx2a.close();
		const pincaFronteiraOk =
			stPosPinca.nivel === 'quarto' &&
			stPosPinca.obraAtual === null &&
			!stPosPinca.emMovimento &&
			stPosProximoGesto.obraEnquadrada !== 'tracefarm';

		// 2b. Falha de rede no chunk tenta de novo no próximo gesto
		const ctx2b = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page2b = await ctx2b.newPage();
		const pageErrors2b = [];
		page2b.on('pageerror', (err) => pageErrors2b.push(err.message));
		let bloquear = true;
		let tentativasRede = 0;
		await page2b.route('**/_astro/navegacao.*.js', (route) => {
			tentativasRede++;
			if (bloquear) route.abort('failed');
			else route.continue();
		});
		await page2b.goto(`${URL_BASE}/?quarto=entrada`, { waitUntil: 'load' });
		await page2b.waitForFunction(() => Boolean(window.__wrQuarto?.obterEstado()?.concluida), undefined, { timeout: 15000 });
		await page2b.waitForTimeout(200);
		const navAntesRetry = await page2b.evaluate(() => document.documentElement.dataset.navEstado ?? '');
		bloquear = false;
		const ptDesk = await page2b.evaluate(() => {
			const tf = window.__wrVitrines.medirChegada().obras.find((o) => o.id === 'tracefarm');
			return {
				x: Math.round((tf.bboxTela.minX + tf.bboxTela.maxX) * 0.5),
				y: Math.round((tf.bboxTela.minY + tf.bboxTela.maxY) * 0.5),
			};
		});
		await page2b.mouse.click(ptDesk.x, ptDesk.y);
		let recuperouOk = false;
		try {
			await page2b.waitForFunction(
				() =>
					document.documentElement.dataset.navEstado === 'pronta' &&
					Boolean(window.__wrNavegacao?.obterEstado()?.ativa) &&
					!window.__wrNavegacao.obterEstado().emMovimento,
				undefined,
				{ timeout: 4500 },
			);
			recuperouOk = true;
		} catch {
			recuperouOk = false;
		}
		const posRetry = await page2b.evaluate(() => ({
			navEstado: document.documentElement.dataset.navEstado ?? '',
			st: window.__wrNavegacao?.obterEstado() ?? null,
		}));
		await ctx2b.close();
		const retryChunkOk =
			pageErrors2b.length === 0 &&
			navAntesRetry === 'indisponivel' &&
			tentativasRede >= 2 &&
			recuperouOk &&
			posRetry.navEstado === 'pronta' &&
			posRetry.st?.ativa === true &&
			posRetry.st?.nivel === 'obra' &&
			posRetry.st?.obraAtual === 'tracefarm';

		caso2PincaFronteiraERetryChunk = {
			pincaFronteiraOk,
			nivelPosPinca: stPosPinca.nivel,
			obraPosPinca: stPosPinca.obraAtual,
			retryChunkOk,
			navAntesRetry,
			tentativasRede,
			navPosRetry: posRetry.navEstado,
			obraPosRetry: posRetry.st?.obraAtual ?? null,
			ok: pincaFronteiraOk && retryChunkOk,
		};
	}

	// Caso 3: 844x390 dpr 3 (paisagem baixa) — TraceFarm não recuada além do briefing, margem 5..8% na área útil e barra sem sobrepor
	let caso3Paisagem844x390TraceFarm;
	{
		const ctx = await browser.newContext({
			viewport: { width: 844, height: 390 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		if (consoleBucketOpt) anexarColetaConsole(page, `r3-c3-${rotulo}`, consoleBucketOpt);
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);
		await page.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', true));
		await aguardar2Raf(page);
		if (salvarCaptura) {
			const buf = await page.screenshot();
			await salvarPngOtimizado(buf, path.join(outDir, 'obra-tracefarm-844x390.png'), 1080);
		}
		const info = await page.evaluate(() => {
			const rel = window.__wrNavegacao.medirTodasAsViagens();
			const enq = rel.enquadramentos.find((e) => e.id === 'tracefarm');
			const pose = window.__wrNavegacao.obterPoseAtual();
			const tf = window.__wrVitrines.medirChegada().obras.find((o) => o.id === 'tracefarm');
			const barra = document.querySelector('[data-nav-barra-movel]');
			const br = barra && !barra.hasAttribute('hidden') ? barra.getBoundingClientRect() : null;
			const alvoOk = (sel) => {
				const r = document.querySelector(sel)?.getBoundingClientRect();
				return Boolean(r && r.width >= 44 && r.height >= 44);
			};
			const distHorizM =
				pose && tf
					? Number(
							(
								Math.hypot(pose.posicao[0] - pose.alvo[0], pose.posicao[2] - pose.alvo[2]) *
								(1.65 / 0.2896)
							).toFixed(3),
						)
					: 99;
			const semSobreposicaoBarra = Boolean(
				br &&
					tf?.bboxTela &&
					(br.right + 12 <= tf.bboxTela.minX ||
						br.left >= tf.bboxTela.maxX + 12 ||
						br.top >= tf.bboxTela.maxY + 4),
			);
			return {
				enq,
				distHorizM,
				barraRect: br ? { x: Math.round(br.left), y: Math.round(br.top), w: Math.round(br.width), h: Math.round(br.height) } : null,
				vitrineBbox: tf?.bboxTela ?? null,
				semSobreposicaoBarra,
				alvos44Ok: alvoOk('[data-nav-voltar]') && alvoOk('[data-nav-ant]') && alvoOk('[data-nav-prox]') && alvoOk('[data-nav-nome-movel]'),
			};
		});
		await ctx.close();
		const enq = info.enq;
		const margemOk = Boolean(enq && enq.inteiraNaAreaUtil && enq.margemMinPct >= 5.0 && enq.margemMinPct <= 8.0 && enq.anguloFrenteGraus <= 0.1);
		const semRecuoExcessivoOk = Boolean(enq && enq.folgaPoseMetros >= 0.9 && info.distHorizM <= 2.85);
		caso3Paisagem844x390TraceFarm = {
			...info,
			margemOk,
			semRecuoExcessivoOk,
			ok: margemOk && semRecuoExcessivoOk && info.semSobreposicaoBarra && info.alvos44Ok,
		};
	}

	return {
		caso1CicloVidaTrocaMain20x,
		caso2PincaFronteiraERetryChunk,
		caso3Paisagem844x390TraceFarm,
		ok:
			caso1CicloVidaTrocaMain20x.ok &&
			caso2PincaFronteiraERetryChunk.ok &&
			caso3Paisagem844x390TraceFarm.ok,
	};
}

function prepararDistCommit(commitSha, destDir) {
	fs.mkdirSync(destDir, { recursive: true });
	const tarPath = path.join(tempBaseDir, `${commitSha}.tar`);
	const arch = rodarComando('git', ['archive', '--format=tar', '-o', `"${tarPath}"`, commitSha]);
	if (!arch.ok) throw new Error(`git archive ${commitSha} falhou: ${arch.stderr}`);
	const ext = rodarComando('tar', ['-xf', `"${tarPath}"`, '-C', `"${destDir}"`]);
	if (!ext.ok) throw new Error(`tar -xf ${commitSha} falhou: ${ext.stderr}`);

	const nmSrc = path.join(ROOT_DIR, 'node_modules');
	const nmDst = path.join(destDir, 'node_modules');
	if (!fs.existsSync(nmDst)) {
		fs.symlinkSync(nmSrc, nmDst, 'junction');
	}
	const build = rodarComando('npm', ['run', 'build'], destDir);
	if (!build.ok) {
		throw new Error(`Build de referência ${commitSha} falhou:\n${build.stdout}\n${build.stderr}`);
	}
	return path.join(destDir, 'dist');
}

async function montarFolhaQuadros(quadros, destinoPath, titulo) {
	const cols = quadros.length;
	const tileW = 320;
	const meta0 = await sharp(quadros[0].buf).metadata();
	const tileH = Math.round((tileW * meta0.height) / meta0.width);
	const pad = 10;
	const topoTitulo = 34;
	const legendaH = 22;
	const totalW = cols * tileW + (cols + 1) * pad;
	const totalH = topoTitulo + tileH + legendaH + pad * 2;

	const composites = [];
	const labelsSvg = [];

	for (let i = 0; i < cols; i++) {
		const q = quadros[i];
		const left = pad + i * (tileW + pad);
		const top = topoTitulo + pad;
		const resized = await sharp(q.buf).resize(tileW, tileH).png().toBuffer();
		composites.push({ input: resized, left, top });
		labelsSvg.push(
			`<text x="${left + 4}" y="${top + tileH + 15}" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#171717">${q.rotulo}</text>`,
		);
	}

	const headerSvg = Buffer.from(
		`<svg width="${totalW}" height="${totalH}" xmlns="http://www.w3.org/2000/svg">
			<rect width="${totalW}" height="${totalH}" fill="#FAFAF8"/>
			<text x="${pad}" y="23" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#171717">${titulo}</text>
			${labelsSvg.join('')}
		</svg>`,
	);

	await sharp(headerSvg)
		.composite(composites)
		.png({ compressionLevel: 9, adaptiveFiltering: true })
		.toFile(destinoPath);
}

const SCRIPT_HOOK_WEBGL = `
(() => {
	window.__wrGlStats = { compileShader: 0, linkProgram: 0, texUploads: 0, ativo: false };
	const wrapProto = (proto) => {
		if (!proto || proto.__wrWrappedQ4) return;
		proto.__wrWrappedQ4 = true;
		const wrap = (nome, campo) => {
			const orig = proto[nome];
			if (typeof orig !== 'function') return;
			proto[nome] = function (...args) {
				if (window.__wrGlStats.ativo) window.__wrGlStats[campo]++;
				return orig.apply(this, args);
			};
		};
		wrap('compileShader', 'compileShader');
		wrap('linkProgram', 'linkProgram');
		wrap('texImage2D', 'texUploads');
		wrap('texSubImage2D', 'texUploads');
		wrap('texStorage2D', 'texUploads');
	};
	if (window.WebGLRenderingContext) wrapProto(window.WebGLRenderingContext.prototype);
	if (window.WebGL2RenderingContext) wrapProto(window.WebGL2RenderingContext.prototype);
})();
`;

function somarTamanhoPasta(dir) {
	let total = 0;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) total += somarTamanhoPasta(full);
		else total += fs.statSync(full).size;
	}
	return total;
}

// ============================================================================
// Execução do Gate Q4 (porta 4423, 1 servidor, 1 navegador)
// ============================================================================
console.log(`[Q4 rodada ${rodada}] 1/8 Rodando astro check e astro build...`);
const resCheck = rodarComando('npm', ['run', 'check']);
const resBuild = resCheck.ok ? rodarComando('npm', ['run', 'build']) : { ok: false, stdout: '', stderr: 'ignorado' };
if (!resCheck.ok || !resBuild.ok) {
	console.error('Check/Build falhou:', resCheck.stderr || resBuild.stderr);
	process.exit(1);
}

console.log(`[Q4 rodada ${rodada}] 2/8 Construindo referência ${REF_BASE_COMMIT} para diff de chegada e bytes gzip...`);
const distAtual = path.join(ROOT_DIR, 'dist');
const distRef = prepararDistCommit(REF_BASE_COMMIT, tempRefRepoDir);
const bytesAtual = medirDistGzipHome(distAtual);
const bytesRef = medirDistGzipHome(distRef);
const deltaHomeGz = bytesAtual.totalHomeGz - bytesRef.totalHomeGz;

console.log(
	`  Bytes home gzip: ref=${bytesRef.totalHomeGz} B -> atual=${bytesAtual.totalHomeGz} B (delta=${deltaHomeGz >= 0 ? '+' : ''}${deltaHomeGz} B, limite <= ${META_DELTA_BYTES_HOME_GZ} B) · telemetria lazy=${bytesAtual.telemetriaGz} B`,
);

const consoleBucket = { erros: [], avisosWebgl: [], pageErrors: [] };
const resultados = {
	rodada,
	commitRef: REF_BASE_COMMIT,
	checkBuild: { checkOk: resCheck.ok, buildOk: resBuild.ok },
	bytes: {
		refHomeGz: bytesRef.totalHomeGz,
		atualHomeGz: bytesAtual.totalHomeGz,
		deltaHomeGz,
		folgaVs12KbGz: META_DELTA_BYTES_HOME_GZ - deltaHomeGz,
		ganhoVsR2Gz: HOME_GZ_R2_B927BA2 - bytesAtual.totalHomeGz,
		telemetriaLazyGz: bytesAtual.telemetriaGz,
		detalhesAtual: bytesAtual.detalhes,
		ok: deltaHomeGz <= META_DELTA_BYTES_HOME_GZ,
		folga1KbOk: META_DELTA_BYTES_HOME_GZ - deltaHomeGz >= 1024 && HOME_GZ_R2_B927BA2 - bytesAtual.totalHomeGz >= 1024,
	},
	viagens: {},
	gestosReais: {},
	chegada: {},
	desempenhoMemoria: {},
	acessibilidade: {},
	sabotagens: {},
	correcoesCriticoR2: {},
	controle47877f8: {},
	correcoesCriticoR3: {},
	controleB927ba2: {},
	artefatos: {},
};

let srv = null;
let browser = null;

try {
	srv = await subirServidorChaveavel(distRef, PORTA);
	browser = await abrirNavegador();

	// === A. Capturas de referência 0981091 (t=0 e pose final em 1440x900 e 390x844) ===
	console.log(`[Q4 rodada ${rodada}] 3/8 Capturando referência ${REF_BASE_COMMIT} (chegada t=0 e final)...`);
	const refCapturas = {};
	for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: vp.isMobile,
			hasTouch: vp.hasTouch,
		});
		const page = await ctx.newPage();
		const pT0 = path.join(tempCapturasDir, `ref-${vp.id}-t0.png`);
		const pFim = path.join(tempCapturasDir, `ref-${vp.id}-fim.png`);
		await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'load' });
		await aguardarProntoQuarto(page);
		await aguardar2Raf(page);
		await page.screenshot({ path: pT0 });

		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarProntoQuarto(page);
		await aguardar2Raf(page);
		await page.screenshot({ path: pFim });
		refCapturas[vp.id] = { t0: pT0, fim: pFim };
		await ctx.close();
	}

	// Chaveia o mesmo servidor para a build atual!
	srv.definirDist(distAtual);

	// === B. Critério 3: Chegada idêntica à 0981091 + pular com toque não aproxima ===
	console.log(`[Q4 rodada ${rodada}] 4/8 Testando paridade da chegada (t=0, pose final) e pulo por toque...`);
	{
		const paridade = {};
		for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `chegada-${vp.id}`, consoleBucket);
			const pT0 = path.join(tempCapturasDir, `atual-${vp.id}-t0.png`);
			const pFim = path.join(tempCapturasDir, `atual-${vp.id}-fim.png`);

			await page.goto(`${URL_BASE}/?quarto=entrada&t=0`, { waitUntil: 'load' });
			await aguardarProntoQuarto(page);
			await aguardar2Raf(page);
			await page.screenshot({ path: pT0 });

			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
			await aguardarNavegacaoPronta(page);
			await aguardar2Raf(page);
			const rectsHtmlQ6 = await page.evaluate((dpr) => {
				const out = [];
				for (const sel of ['header > div > nav', '[data-frase-inicial]']) {
					const el = document.querySelector(sel);
					if (!el) continue;
					const cs = getComputedStyle(el);
					if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.01) continue;
					const r = el.getBoundingClientRect();
					if (r.width > 0 && r.height > 0) {
						out.push({
							x: (r.x - 2) * dpr,
							y: (r.y - 2) * dpr,
							width: (r.width + 4) * dpr,
							height: (r.height + 4) * dpr,
						});
					}
				}
				return out;
			}, vp.dpr);
			await page.screenshot({ path: pFim });

			const diffT0 = await compararPng(refCapturas[vp.id].t0, pT0);
			// No celular, a barra HTML inferior da Q4 ocupa os ~80 px inferiores; ignora também os novos elementos HTML da Q6 (<nav> e frase) sem alterar o limite 0%
			const ignorarBasePx = vp.isMobile ? 80 * vp.dpr : 0;
			const diffFim = await compararPng(refCapturas[vp.id].fim, pFim, { ignorarBasePx, ignorarRects: rectsHtmlQ6 });

			paridade[vp.id] = {
				diffT0Pct: diffT0.porcentagem,
				diffFimForaHtmlPct: diffFim.porcentagem,
				ok: diffT0.porcentagem === 0 && diffFim.porcentagem === 0,
			};
			await ctx.close();
		}

		// Pular chegada com toque bem em cima da posição da TraceFarm não pode aproximar Obra
		const ctxPulo = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pagePulo = await ctxPulo.newPage();
		anexarColetaConsole(pagePulo, 'pulo-toque', consoleBucket);
		await pagePulo.goto(`${URL_BASE}/?quarto=entrada`, { waitUntil: 'load' });
		await aguardarProntoQuarto(pagePulo);
		await pagePulo.waitForTimeout(260);
		await pagePulo.touchscreen.tap(210, 480);
		await pagePulo.waitForTimeout(550);
		const stAposPulo = await pagePulo.evaluate(() => window.__wrNavegacao?.obterEstado() ?? null);
		await ctxPulo.close();

		const puloNaoAproximaOk = Boolean(stAposPulo && stAposPulo.ativa && stAposPulo.nivel === 'quarto' && stAposPulo.obraAtual === null);
		resultados.chegada = {
			paridade,
			puloToque: { estadoAposPulo: stAposPulo, ok: puloNaoAproximaOk },
			ok: Object.values(paridade).every((p) => p.ok) && puloNaoAproximaOk,
		};
		console.log(`  Chegada: 1440 t0=${paridade['1440x900'].diffT0Pct}% fim=${paridade['1440x900'].diffFimForaHtmlPct}% · 390 t0=${paridade['390x844'].diffT0Pct}% fimForaHtml=${paridade['390x844'].diffFimForaHtmlPct}% · puloNaoAproxima=${puloNaoAproximaOk}`);
	}

	// === C. Critério 1 + Artefatos: Todas as viagens (4 Obras + ?futuras) nos 3 tamanhos + capturas ===
	console.log(`[Q4 rodada ${rodada}] 5/8 Medindo todas as viagens (4 e 7 Vitrines) nos 3 viewports e gerando capturas...`);
	{
		let folgaMinGlobal = Infinity;
		let maxSegDifGlobal = 0;
		let piorMargemMin = Infinity;
		let piorMargemMax = -Infinity;
		let piorAngulo = 0;
		let todosOk = true;

		for (const vp of VIEWPORTS) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `viagens-${vp.id}`, consoleBucket);

			// 4 Obras de lançamento
			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
			await aguardarNavegacaoPronta(page);
			await aguardar2Raf(page);
			const rel4 = await page.evaluate(() => window.__wrNavegacao.medirTodasAsViagens());

			// Captura cada Obra aproximada nos 3 viewports
			for (const obraId of OBRAS_LANCAMENTO) {
				await page.evaluate((id) => window.__wrNavegacao.aproximarObra(id, true), obraId);
				await aguardar2Raf(page);
				const buf = await page.screenshot();
				await salvarPngOtimizado(
					buf,
					path.join(outDir, `obra-${obraId}-${vp.id}.png`),
					vp.id === '1920x1080' ? 1280 : vp.id === '390x844' ? 585 : 1080,
				);
			}
			await page.evaluate(() => window.__wrNavegacao.voltarAoQuarto(true));
			await aguardar2Raf(page);

			// Capturas especiais em 1440x900: visão geral com destaque (hover) e com foco (Tab)
			if (vp.id === '1440x900') {
				const ptTf = await page.evaluate(() => window.__wrNavegacao.obterPontoVitrineTela('tracefarm'));
				if (ptTf) {
					await page.mouse.move(ptTf.x, ptTf.y);
					await aguardar2Raf(page);
					const bufDest = await page.screenshot();
					await salvarPngOtimizado(bufDest, path.join(outDir, 'visao-geral-destaque.png'), 1080);
					await page.mouse.move(10, 10);
					await aguardar2Raf(page);
				}

				await page.evaluate(() => {
					const btn = document.querySelector('main [data-quarto-obras] [data-obra-link="pde"], main [data-quarto-obras] [data-obra-botao="pde"]');
					if (btn instanceof HTMLElement) btn.focus();
				});
				await aguardar2Raf(page);
				const bufFoco = await page.screenshot();
				await salvarPngOtimizado(bufFoco, path.join(outDir, 'visao-geral-foco.png'), 1080);
				await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null));
				await aguardar2Raf(page);
			}

			// Folhas de quadros em paisagem (1440x900) e retrato (390x844)
			if (vp.id === '1440x900' || vp.id === '390x844') {
				const modoNome = vp.id === '1440x900' ? 'paisagem' : 'retrato';
				const capturarFolhaViagem = async (nomeArq, titulo, iniciarFn) => {
					const quadros = [];
					const prom = page.evaluate(iniciarFn);
					for (const ms of [40, 220, 450, 720, 1050]) {
						await page.waitForTimeout(ms === 40 ? 40 : 210);
						const buf = await page.screenshot();
						quadros.push({ buf, rotulo: `~${ms} ms` });
					}
					await prom;
					await aguardarAssentar(page);
					const bufFim = await page.screenshot();
					quadros.push({ buf: bufFim, rotulo: 'assentada' });
					await montarFolhaQuadros(quadros, path.join(outDir, nomeArq), titulo);
				};

				await capturarFolhaViagem(
					`folha-quarto-para-tracefarm-${modoNome}.png`,
					`Quarto -> TraceFarm (${vp.label})`,
					() => window.__wrNavegacao.aproximarObra('tracefarm', false),
				);
				await capturarFolhaViagem(
					`folha-tracefarm-para-pde-${modoNome}.png`,
					`TraceFarm -> PDE Solver Studio (${vp.label})`,
					() => window.__wrNavegacao.aproximarObra('pde', false),
				);
				await capturarFolhaViagem(
					`folha-volta-pde-para-quarto-${modoNome}.png`,
					`Volta PDE -> Quarto (${vp.label})`,
					() => window.__wrNavegacao.voltarAoQuarto(false),
				);
			}

			// 7 Vitrines (?futuras)
			await page.goto(`${URL_BASE}/?quarto&futuras`, { waitUntil: 'load' });
			await aguardarNavegacaoPronta(page);
			await aguardar2Raf(page);
			const rel7 = await page.evaluate(() => window.__wrNavegacao.medirTodasAsViagens());

			const avaliarRel = (r) => {
				for (const v of r.viagens) {
					if (v.folgaMinimaMetros < folgaMinGlobal) folgaMinGlobal = v.folgaMinimaMetros;
					if (v.maxSegundaDiferencaPosU > maxSegDifGlobal) maxSegDifGlobal = v.maxSegundaDiferencaPosU;
				}
				for (const e of r.enquadramentos) {
					if (e.margemMinPct < piorMargemMin) piorMargemMin = e.margemMinPct;
					if (e.margemMinPct > piorMargemMax) piorMargemMax = e.margemMinPct;
					if (e.anguloFrenteGraus > piorAngulo) piorAngulo = e.anguloFrenteGraus;
				}
				const durOk = r.viagens.every((v) => v.duracaoS >= META_DURACAO_MIN_S && v.duracaoS <= META_DURACAO_MAX_S);
				const segDifOk = r.maxSegundaDiferencaGlobalU <= META_SEG_DIF_MAX_U;
				return r.todasFolgaOk && r.todosEnquadramentosOk && r.todasInterrupcoesOk && durOk && segDifOk;
			};

			const ok4 = avaliarRel(rel4);
			const ok7 = avaliarRel(rel7);
			if (!ok4 || !ok7) todosOk = false;

			resultados.viagens[vp.id] = {
				quatroObras: {
					qtdViagens: rel4.viagens.length,
					folgaMinMetros: rel4.folgaMinimaGlobalMetros,
					maxSegDifU: rel4.maxSegundaDiferencaGlobalU,
					enquadramentos: rel4.enquadramentos,
					interrupcoes: rel4.interrupcoes,
					ok: ok4,
				},
				seteVitrines: {
					qtdViagens: rel7.viagens.length,
					folgaMinMetros: rel7.folgaMinimaGlobalMetros,
					maxSegDifU: rel7.maxSegundaDiferencaGlobalU,
					enquadramentos: rel7.enquadramentos,
					interrupcoes: rel7.interrupcoes,
					ok: ok7,
				},
			};
			await ctx.close();
		}

		resultados.viagens.resumo = {
			folgaMinimaGlobalMetros: Number(folgaMinGlobal.toFixed(3)),
			maxSegundaDiferencaGlobalU: Number(maxSegDifGlobal.toFixed(5)),
			faixaMargemMinPct: [Number(piorMargemMin.toFixed(2)), Number(piorMargemMax.toFixed(2))],
			piorAnguloFrenteGraus: Number(piorAngulo.toFixed(3)),
			ok: todosOk && folgaMinGlobal >= META_FOLGA_MIN_M && piorAngulo <= META_ANGULO_MAX_GRAUS,
		};
		console.log(`  Viagens: folgaMin=${folgaMinGlobal.toFixed(3)}m · margemMin=[${piorMargemMin.toFixed(2)}%, ${piorMargemMax.toFixed(2)}%] · angMax=${piorAngulo.toFixed(3)}° · ok=${resultados.viagens.resumo.ok}`);
	}

	// === D. Critério 2: Gestos reais (ponteiro, roda + 40 eventos trackpad, toque, pointercancel, 2 dedos, teclado, 10x back, cliques rápidos, rotação, aba oculta, reload empilhado, Q5 aoEntrar) ===
	console.log(`[Q4 rodada ${rodada}] 6/8 Testando gestos reais, histórico 10x, rotação, aba oculta e gancho Q5...`);
	{
		// D1. Desktop: drag look, hover, click approach, second click Q5, wheel single + 40-event trackpad inertia, rapid clicks, 10x browser back + exit, reload with stacked state
		const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctxDesk.newPage();
		anexarColetaConsole(page, 'gestos-desk', consoleBucket);

		// Abre outra página antes para testar que voltar no Quarto sai do site
		await page.goto(`${URL_BASE}/prototipo-t1/`, { waitUntil: 'load' });
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);

		// Arrastar para olhar
		await page.mouse.move(720, 450);
		await page.mouse.down();
		await page.mouse.move(900, 410, { steps: 8 });
		await page.mouse.up();
		await page.waitForTimeout(380);
		const stArrasto = await page.evaluate(() => window.__wrNavegacao.obterEstado());
		const arrastoOk = Math.abs(stArrasto.yawGraus) > 4 && Math.abs(stArrasto.yawGraus) <= 35 && Math.abs(stArrasto.pitchGraus) <= 10;

		// Voltar olhar ao centro com arrasto inverso para garantir TraceFarm clicável
		await page.mouse.move(900, 410);
		await page.mouse.down();
		await page.mouse.move(720, 450, { steps: 6 });
		await page.mouse.up();
		await aguardarAssentar(page);

		// Hover + etiqueta HTML + cursor pointer + clique aproxima + 2º clique chama aoEntrar (Q5)
		await page.evaluate(() => window.__wrNavegacao.registrarEscutaEntrar());
		const ptTf = await page.evaluate(() => window.__wrNavegacao.obterPontoVitrineTela('tracefarm'));
		await page.mouse.move(ptTf.x, ptTf.y);
		await aguardar2Raf(page);
		const hoverInfo = await page.evaluate(() => {
			const et = document.querySelector('[data-nav-etiqueta]');
			const sup = document.querySelector('[data-nav-superficie]');
			return {
				visivel: Boolean(et && !et.hasAttribute('hidden')),
				texto: et?.textContent?.trim() ?? '',
				cursor: sup instanceof HTMLElement ? sup.style.cursor : '',
			};
		});
		await page.mouse.click(ptTf.x, ptTf.y);
		await aguardarAssentar(page);
		const stAposClique1 = await page.evaluate(() => window.__wrNavegacao.obterEstado());

		// 2º clique na Obra aproximada dispara gancho Q5 aoEntrar
		const ptTfPerto = await page.evaluate(() => window.__wrNavegacao.obterPontoVitrineTela('tracefarm'));
		await page.mouse.click(ptTfPerto.x, ptTfPerto.y);
		await aguardar2Raf(page);
		const eventosEntrar = await page.evaluate(() => window.__wrNavegacao.obterEventosEntrar());
		const q5GanchoOk = eventosEntrar.includes('tracefarm');

		// Roda: pulso único (TraceFarm -> Clipes)
		await page.mouse.move(720, 450);
		await page.mouse.wheel(0, 100);
		await aguardarAssentar(page);
		const obraAposPulso = await page.evaluate(() => window.__wrNavegacao.obterEstado().obraAtual);

		// Roda: inércia de trackpad com 40 eventos (deve trocar exatamente 1 Obra: Clipes -> PDE)
		await page.waitForTimeout(260);
		for (let i = 0; i < 40; i++) {
			const delta = Math.max(2, Math.round(52 * Math.exp(-i / 14)));
			await page.mouse.wheel(0, delta);
			await page.waitForTimeout(32);
		}
		await aguardarAssentar(page);
		const obraApos40 = await page.evaluate(() => window.__wrNavegacao.obterEstado().obraAtual);
		const rodaOk = obraAposPulso === 'clipes' && obraApos40 === 'pde';

		// Cliques rápidos em Obras diferentes (a última vence)
		await page.evaluate(() => window.__wrNavegacao.voltarAoQuarto(true));
		await aguardar2Raf(page);
		const ptsRapidos = await page.evaluate(() => ({
			tf: window.__wrNavegacao.obterPontoVitrineTela('tracefarm'),
			pde: window.__wrNavegacao.obterPontoVitrineTela('pde'),
			setac: window.__wrNavegacao.obterPontoVitrineTela('setac2'),
		}));
		await page.mouse.click(ptsRapidos.tf.x, ptsRapidos.tf.y);
		await page.waitForTimeout(140);
		await page.mouse.click(ptsRapidos.pde.x, ptsRapidos.pde.y);
		await page.waitForTimeout(140);
		await page.evaluate(() => {
			const p = window.__wrNavegacao.obterPontoVitrineTela('setac2');
			if (p && p.visivel) {
				const sup = document.querySelector('[data-nav-superficie]');
				sup?.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, clientX: p.x, clientY: p.y, bubbles: true }));
				sup?.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, clientX: p.x, clientY: p.y, bubbles: true }));
			} else {
				void window.__wrNavegacao.aproximarObra('setac2', false);
			}
		});
		await aguardarAssentar(page);
		const ultimaVenceuOk = (await page.evaluate(() => window.__wrNavegacao.obterEstado().obraAtual)) === 'setac2';

		// Voltar ao Quarto para começar teste de 10x voltar do navegador
		await page.evaluate(() => window.__wrNavegacao.voltarAoQuarto(false));
		await aguardarAssentar(page);

		// Voltar do navegador 10 vezes seguidas (Quarto -> Obra A -> Obra B substitui -> Back volta ao Quarto)
		let voltasOk = 0;
		for (let k = 0; k < 10; k++) {
			const oa = OBRAS_LANCAMENTO[k % 4];
			const ob = OBRAS_LANCAMENTO[(k + 1) % 4];
			await page.evaluate((id) => window.__wrNavegacao.aproximarObra(id, false), oa);
			await page.waitForTimeout(180);
			await page.evaluate((id) => window.__wrNavegacao.aproximarObra(id, false), ob);
			await aguardarAssentar(page);
			await page.goBack();
			await aguardarAssentar(page);
			const st = await page.evaluate(() => window.__wrNavegacao.obterEstado());
			if (st.nivel === 'quarto' && st.obraAtual === null) voltasOk++;
		}

		// Recarregar com entrada empilhada abre na visão geral sem erro
		await page.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', false));
		await aguardarAssentar(page);
		await page.reload({ waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);
		await page.waitForTimeout(150);
		const stAposReload = await page.evaluate(() => ({
			nav: window.__wrNavegacao.obterEstado(),
			histWr: window.history.state?.wr ?? null,
		}));
		const reloadEmpilhadoOk = stAposReload.nav.nivel === 'quarto' && stAposReload.histWr?.nivel === 'quarto';

		// Voltar do navegador na visão geral sai do site (volta para /prototipo-t1/, podendo restaurar do bfcache)
		await page.goBack({ waitUntil: 'commit', timeout: 8000 });
		await page.waitForTimeout(200);
		const saiuDoSiteOk = page.url().includes('/prototipo-t1');

		// Aba escondida no meio da viagem: pausa sem desenhar e conclui limpa ao voltar
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);
		const cdp = await ctxDesk.newCDPSession(page);
		const viagemOcultaProm = page.evaluate(() => window.__wrNavegacao.aproximarObra('pde', false));
		await page.waitForTimeout(250);
		await cdp.send('Page.setWebLifecycleState', { state: 'frozen' }).catch(() => {});
		await page.evaluate(() => {
			Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
			document.dispatchEvent(new Event('visibilitychange'));
			window.__wrQuarto.zerarContadoresRender();
		});
		await page.waitForTimeout(400);
		const rendersEscondida = await page.evaluate(() => window.__wrQuarto.obterContadoresRender().renders);
		await page.evaluate(() => {
			Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await cdp.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
		await viagemOcultaProm;
		await aguardarAssentar(page);
		const stAposAba = await page.evaluate(() => window.__wrNavegacao.obterEstado());
		const abaEscondidaOk = rendersEscondida === 0 && stAposAba.nivel === 'obra' && stAposAba.obraAtual === 'pde';
		await ctxDesk.close();

		// D2. Celular: swipe, tap, pointercancel, 2 dedos (pinça), girar aparelho no meio da viagem
		const ctxMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pageMob = await ctxMob.newPage();
		anexarColetaConsole(pageMob, 'gestos-mob', consoleBucket);
		await pageMob.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(pageMob);

		// Nome da Obra enquadrada sempre visível
		const barraInicial = await pageMob.evaluate(() => {
			const barra = document.querySelector('[data-nav-barra-movel]');
			const nome = document.querySelector('[data-nav-nome-movel]');
			return { visivel: Boolean(barra && !barra.hasAttribute('hidden')), nome: nome?.textContent?.trim() ?? '' };
		});

		// Swipe horizontal na superfície troca de Obra enquadrada
		await pageMob.evaluate(() => {
			const sup = document.querySelector('[data-nav-superficie]');
			sup.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 420, bubbles: true }));
			sup.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 140, clientY: 425, bubbles: true }));
			sup.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 120, clientY: 428, bubbles: true }));
		});
		await aguardarAssentar(pageMob);
		const obraAposSwipe = await pageMob.evaluate(() => window.__wrNavegacao.obterEstado().obraEnquadrada);

		// pointercancel não dispara troca nem aproximação
		await pageMob.evaluate(() => {
			const sup = document.querySelector('[data-nav-superficie]');
			sup.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 420, bubbles: true }));
			sup.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 420, bubbles: true }));
		});
		await aguardar2Raf(pageMob);
		const stAposCancel = await pageMob.evaluate(() => window.__wrNavegacao.obterEstado());
		const pointerCancelOk = stAposCancel.nivel === 'quarto' && stAposCancel.obraEnquadrada === obraAposSwipe;

		// Dois dedos (pinça): não dispara swipe nem aproximação
		await pageMob.evaluate(() => {
			const sup = document.querySelector('[data-nav-superficie]');
			sup.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, pointerType: 'touch', clientX: 150, clientY: 420, bubbles: true }));
			sup.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 4, pointerType: 'touch', clientX: 250, clientY: 420, bubbles: true }));
			sup.dispatchEvent(new PointerEvent('pointermove', { pointerId: 4, pointerType: 'touch', clientX: 320, clientY: 420, bubbles: true }));
			sup.dispatchEvent(new PointerEvent('pointerup', { pointerId: 4, pointerType: 'touch', clientX: 320, clientY: 420, bubbles: true }));
			sup.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, pointerType: 'touch', clientX: 150, clientY: 420, bubbles: true }));
		});
		await aguardar2Raf(pageMob);
		const stAposPinca = await pageMob.evaluate(() => window.__wrNavegacao.obterEstado());
		const touchActionOk = await pageMob.evaluate(() => {
			const sup = document.querySelector('[data-nav-superficie]');
			return sup ? getComputedStyle(sup).touchAction : '';
		});
		const doisDedosOk = stAposPinca.nivel === 'quarto' && stAposPinca.obraEnquadrada === obraAposSwipe && touchActionOk.includes('pinch-zoom');

		// Seta da barra móvel como alternativa ao gesto + tocar aproxima
		await pageMob.click('[data-nav-ant]');
		await aguardarAssentar(pageMob);
		const obraAposSetaAnt = await pageMob.evaluate(() => window.__wrNavegacao.obterEstado().obraEnquadrada);
		await pageMob.click('[data-nav-nome-movel]');
		await aguardarAssentar(pageMob);
		const stAposToqueNome = await pageMob.evaluate(() => window.__wrNavegacao.obterEstado());

		// Girar aparelho no meio da viagem (390x844 -> 844x390 durante TraceFarm -> PDE)
		const viagemRotProm = pageMob.evaluate(() => window.__wrNavegacao.aproximarObra('pde', false));
		await pageMob.waitForTimeout(350);
		await pageMob.setViewportSize({ width: 844, height: 390 });
		await viagemRotProm;
		await aguardarAssentar(pageMob);
		const stAposRot = await pageMob.evaluate(() => ({
			estado: window.__wrNavegacao.obterEstado(),
			enq: window.__wrNavegacao.medirTodasAsViagens().enquadramentos.find((e) => e.id === 'pde'),
		}));
		const rotacaoMeioViagemOk = Boolean(
			stAposRot.estado.nivel === 'obra' &&
				stAposRot.estado.obraAtual === 'pde' &&
				stAposRot.enq?.inteiraNaAreaUtil,
		);
		await ctxMob.close();

		resultados.gestosReais = {
			arrastoOlhar: { yaw: stArrasto.yawGraus, pitch: stArrasto.pitchGraus, ok: arrastoOk },
			hoverEClique: {
				hoverInfo,
				obraAposClique1: stAposClique1.obraAtual,
				q5GanchoOk,
				ok: hoverInfo.visivel && hoverInfo.texto === 'TraceFarm' && hoverInfo.cursor === 'pointer' && stAposClique1.obraAtual === 'tracefarm' && q5GanchoOk,
			},
			rodaEInercia40: { obraAposPulso, obraApos40, ok: rodaOk },
			cliquesRapidosUltimaVence: { ok: ultimaVenceuOk },
			voltarNavegador10x: { voltasOk, reloadEmpilhadoOk, saiuDoSiteOk, ok: voltasOk === 10 && reloadEmpilhadoOk && saiuDoSiteOk },
			abaEscondidaMeioViagem: { rendersEscondida, ok: abaEscondidaOk },
			celular: {
				barraInicial,
				obraAposSwipe,
				obraAposSetaAnt,
				obraAposToque: stAposToqueNome.obraAtual,
				pointerCancelOk,
				doisDedosOk,
				touchAction: touchActionOk,
				rotacaoMeioViagemOk,
				ok:
					barraInicial.visivel &&
					barraInicial.nome === 'TraceFarm' &&
					obraAposSwipe === 'clipes' &&
					obraAposSetaAnt === 'tracefarm' &&
					stAposToqueNome.obraAtual === 'tracefarm' &&
					pointerCancelOk &&
					doisDedosOk &&
					rotacaoMeioViagemOk,
			},
		};
		resultados.gestosReais.ok =
			resultados.gestosReais.arrastoOlhar.ok &&
			resultados.gestosReais.hoverEClique.ok &&
			resultados.gestosReais.rodaEInercia40.ok &&
			resultados.gestosReais.cliquesRapidosUltimaVence.ok &&
			resultados.gestosReais.voltarNavegador10x.ok &&
			resultados.gestosReais.abaEscondidaMeioViagem.ok &&
			resultados.gestosReais.celular.ok;
		console.log(`  Gestos reais: ok=${resultados.gestosReais.ok} (back10x=${voltasOk}/10, reload=${reloadEmpilhadoOk}, sai=${saiuDoSiteOk}, 40ev=${rodaOk}, mob=${resultados.gestosReais.celular.ok})`);
	}

	// === E. Critério 4: 0 desenhos parado, 0 compilações/texturas, CPU 4x <= 50ms, 50 viagens memória ===
	console.log(`[Q4 rodada ${rodada}] 7/8 Medindo 0 desenhos parado, 0 compilações/texturas, CPU 4x e 50 viagens de memória...`);
	{
		// E1. Parado (0 desenhos), 0 compilações/texturas GL e 50 viagens de memória
		const ctxGl = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await ctxGl.addInitScript(SCRIPT_HOOK_WEBGL);
		const pageGl = await ctxGl.newPage();
		anexarColetaConsole(pageGl, 'perf-gl-mem', consoleBucket);
		await pageGl.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(pageGl);

		// Parado na visão geral (1,2 s)
		await pageGl.evaluate(() => window.__wrQuarto.zerarContadoresRender());
		await pageGl.waitForTimeout(1200);
		const paradoQuarto = await pageGl.evaluate(() => window.__wrQuarto.obterContadoresRender());

		// Liga contador GL (compilações e envios de textura durante viagens)
		await pageGl.evaluate(() => {
			window.__wrGlStats.compileShader = 0;
			window.__wrGlStats.linkProgram = 0;
			window.__wrGlStats.texUploads = 0;
			window.__wrGlStats.ativo = true;
		});

		await pageGl.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', false));
		await aguardarAssentar(pageGl);
		await pageGl.evaluate(() => window.__wrNavegacao.aproximarObra('pde', false));
		await aguardarAssentar(pageGl);

		// Parado numa Obra aproximada (1,2 s)
		await pageGl.evaluate(() => window.__wrQuarto.zerarContadoresRender());
		await pageGl.waitForTimeout(1200);
		const paradoObra = await pageGl.evaluate(() => window.__wrQuarto.obterContadoresRender());

		const glStats = await pageGl.evaluate(() => ({ ...window.__wrGlStats }));

		// 50 viagens sem crescer geometria, textura, programa nem memória JS
		// Primeiro visita as 4 Obras uma vez para estabilizar VBOs que estavam fora do frustum na chegada
		for (const alvo of OBRAS_LANCAMENTO) {
			await pageGl.evaluate((id) => window.__wrNavegacao.aproximarObra(id, true), alvo);
		}
		await aguardar2Raf(pageGl);
		const memAntes = await pageGl.evaluate(() => ({
			gpu: window.__wrQuarto.obterEstado().infoMemoria,
			heap: performance.memory ? performance.memory.usedJSHeapSize : null,
		}));
		for (let i = 0; i < 50; i++) {
			const alvo = OBRAS_LANCAMENTO[i % OBRAS_LANCAMENTO.length];
			await pageGl.evaluate((id) => window.__wrNavegacao.aproximarObra(id, true), alvo);
		}
		await pageGl.evaluate(() => window.__wrNavegacao.voltarAoQuarto(true));
		await aguardar2Raf(pageGl);
		const memDepois = await pageGl.evaluate(() => ({
			gpu: window.__wrQuarto.obterEstado().infoMemoria,
			heap: performance.memory ? performance.memory.usedJSHeapSize : null,
		}));
		await ctxGl.close();

		// E2. 0 compilações/texturas no celular (390x844 dpr 3)
		const ctxGlMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		await ctxGlMob.addInitScript(SCRIPT_HOOK_WEBGL);
		const pageGlMob = await ctxGlMob.newPage();
		await pageGlMob.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(pageGlMob);
		await pageGlMob.evaluate(() => {
			window.__wrGlStats.compileShader = 0;
			window.__wrGlStats.linkProgram = 0;
			window.__wrGlStats.texUploads = 0;
			window.__wrGlStats.ativo = true;
		});
		await pageGlMob.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', false));
		await aguardarAssentar(pageGlMob);
		const glStatsMob = await pageGlMob.evaluate(() => ({ ...window.__wrGlStats }));
		await ctxGlMob.close();

		// E3. Pior quadro em movimento sob CPU 4x (sem hooks invasivos no protótipo GL)
		const medirCpu4xViewport = async (vp, viagensAlvo) => {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `perf-4x-${vp.id}`, consoleBucket);
			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
			await aguardarNavegacaoPronta(page);
			const cdp = await ctx.newCDPSession(page);
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
			await page.waitForTimeout(250);

			const voltas = [];
			for (const alvo of viagensAlvo) {
				const res = await page.evaluate(async (oid) => {
					const deltas = [];
					let ativo = true;
					await new Promise((r) => requestAnimationFrame(r));
					let prev = performance.now();
					const loop = (agora) => {
						deltas.push(agora - prev);
						prev = agora;
						if (ativo) requestAnimationFrame(loop);
					};
					requestAnimationFrame(loop);
					await window.__wrNavegacao.aproximarObra(oid, false);
					ativo = false;
					const validos = deltas.slice(1).sort((a, b) => a - b);
					return {
						alvo: oid,
						maxMs: Number((validos[validos.length - 1] ?? 0).toFixed(2)),
						medMs: Number((validos[Math.floor(validos.length / 2)] ?? 0).toFixed(2)),
						quadros: validos.length,
					};
				}, alvo);
				voltas.push(res);
			}
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
			await ctx.close();
			return voltas;
		};

		const [perfDesk1, perfDesk2] = await medirCpu4xViewport(VIEWPORTS[0], ['tracefarm', 'pde']);
		const [perfMob] = await medirCpu4xViewport(VIEWPORTS[2], ['tracefarm']);

		const piorQuadro4xMs = Math.max(perfDesk1.maxMs, perfDesk2.maxMs, perfMob.maxMs);
		const gpuEstavel =
			memDepois.gpu.geometries <= memAntes.gpu.geometries &&
			memDepois.gpu.textures <= memAntes.gpu.textures &&
			memDepois.gpu.programs <= memAntes.gpu.programs;
		const heapDeltaMb =
			memAntes.heap && memDepois.heap
				? Number(((memDepois.heap - memAntes.heap) / (1024 * 1024)).toFixed(2))
				: null;
		const heapEstavel = heapDeltaMb === null || heapDeltaMb < 4.0;
		const zeroGlOk =
			glStats.compileShader === 0 &&
			glStats.linkProgram === 0 &&
			glStats.texUploads === 0 &&
			glStatsMob.compileShader === 0 &&
			glStatsMob.linkProgram === 0 &&
			glStatsMob.texUploads === 0;
		const zeroParadoOk =
			paradoQuarto.renders === 0 &&
			paradoQuarto.passesSombra === 0 &&
			paradoObra.renders === 0 &&
			paradoObra.passesSombra === 0;

		resultados.desempenhoMemoria = {
			paradoQuarto,
			paradoObra,
			zeroParadoOk,
			glStatsDesk: glStats,
			glStatsMob,
			zeroGlOk,
			cpu4x: {
				deskQuartoTraceFarm: perfDesk1,
				deskTraceFarmPde: perfDesk2,
				mobQuartoTraceFarm: perfMob,
				piorQuadro4xMs,
				ok: piorQuadro4xMs <= META_PIOR_QUADRO_4X_MS,
			},
			memoria50Viagens: {
				antes: memAntes,
				depois: memDepois,
				heapDeltaMb,
				ok: gpuEstavel && heapEstavel,
			},
			ok: zeroParadoOk && zeroGlOk && piorQuadro4xMs <= META_PIOR_QUADRO_4X_MS && gpuEstavel && heapEstavel,
		};
		console.log(`  Perf/Mem: parado=${paradoQuarto.renders}/${paradoObra.renders} · GL=${glStats.compileShader + glStats.linkProgram + glStats.texUploads + glStatsMob.compileShader + glStatsMob.linkProgram + glStatsMob.texUploads} · pior4x=${piorQuadro4xMs}ms (d1=${perfDesk1.maxMs}, d2=${perfDesk2.maxMs}, mob=${perfMob.maxMs}) · mem50=${gpuEstavel} (${JSON.stringify(memAntes.gpu)}->${JSON.stringify(memDepois.gpu)}, heapDelta=${heapDeltaMb}MB)`);
	}

	// === F. Critério 5 (Acessibilidade) + Critério 6 (4 Sabotagens) ===
	console.log(`[Q4 rodada ${rodada}] 8/8 Testando acessibilidade (Tab, foco, aria-live, 44px, 200%, reduzido) e 4 sabotagens...`);
	{
		// F1. Tab, foco visível, Enter, Esc devolve foco, aria-live, zoom 200%, alvos >= 44px
		const ctxA11y = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctxA11y.newPage();
		anexarColetaConsole(page, 'a11y', consoleBucket);
		await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(page);

		const ordemTab = [];
		let focoVisivelOk = true;
		// Tab a partir do início até percorrer todos os itens da lista [data-quarto-obras]
		for (let i = 0; i < 12; i++) {
			await page.keyboard.press('Tab');
			const info = await page.evaluate(() => {
				const el = document.activeElement;
				const obraId = el instanceof HTMLElement ? (el.dataset.obraLink ?? el.dataset.obraBotao ?? el.closest('[data-obra-id]')?.getAttribute('data-obra-id') ?? null) : null;
				const et = document.querySelector('[data-nav-etiqueta]');
				const etVisivel = Boolean(et && !et.hasAttribute('hidden') && et.getAttribute('data-foco') === '1');
				const live = document.querySelector('[data-nav-live]')?.textContent?.trim() ?? '';
				return { obraId, etVisivel, live };
			});
			if (info.obraId) {
				ordemTab.push(info.obraId);
				if (!info.etVisivel) focoVisivelOk = false;
				if (ordemTab.length === 4) break;
			}
		}

		// Enter aproxima a 4ª Obra (setac2), Esc volta e devolve o foco para o botão da setac2
		await page.keyboard.press('Enter');
		await aguardarAssentar(page);
		const stAposEnter = await page.evaluate(() => ({
			obra: window.__wrNavegacao.obterEstado().obraAtual,
			live: document.querySelector('[data-nav-live]')?.textContent?.trim() ?? '',
			btnVoltarRect: document.querySelector('[data-nav-voltar]')?.getBoundingClientRect().toJSON() ?? null,
		}));
		await page.keyboard.press('Escape');
		await aguardarAssentar(page);
		const focoAposEsc = await page.evaluate(() => {
			const el = document.activeElement;
			return el instanceof HTMLElement ? (el.dataset.obraLink ?? el.dataset.obraBotao ?? el.closest('[data-obra-id]')?.getAttribute('data-obra-id') ?? null) : null;
		});

		const listaUnicaOk = await page.evaluate(
			() =>
				document.querySelectorAll('[data-quarto-obras]').length === 1 &&
				document.querySelectorAll('main [data-quarto-obras]').length === 1,
		);

		// Zoom 200% (equivale a viewport CSS 720x450 em tela 1440x900)
		await page.setViewportSize({ width: 720, height: 450 });
		await page.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', true));
		await aguardar2Raf(page);
		const zoom200Info = await page.evaluate(() => {
			const rel = window.__wrNavegacao.medirTodasAsViagens();
			const tf = rel.enquadramentos.find((e) => e.id === 'tracefarm');
			const voltar = document.querySelector('[data-nav-voltar]')?.getBoundingClientRect();
			const logo = (document.querySelector('header > div > a') ?? document.querySelector('header a'))?.getBoundingClientRect();
			const semSobreposicaoLogo = !voltar || !logo || voltar.left >= logo.right + 8;
			return { inteira: Boolean(tf?.inteiraNaAreaUtil), margemMin: tf?.margemMinPct ?? 0, semSobreposicaoLogo };
		});
		await ctxA11y.close();

		// Alvos >= 44px no celular
		const ctxAlvos = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 3,
			isMobile: true,
			hasTouch: true,
		});
		const pageAlvos = await ctxAlvos.newPage();
		await pageAlvos.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(pageAlvos);
		await pageAlvos.evaluate(() => window.__wrNavegacao.aproximarObra('tracefarm', true));
		await aguardar2Raf(pageAlvos);
		const alvosMob = await pageAlvos.evaluate(() => {
			const medir = (sel) => {
				const r = document.querySelector(sel)?.getBoundingClientRect();
				return r ? { w: Math.round(r.width), h: Math.round(r.height), ok: r.width >= 44 && r.height >= 44 } : { w: 0, h: 0, ok: false };
			};
			return {
				voltar: medir('[data-nav-voltar]'),
				ant: medir('[data-nav-ant]'),
				prox: medir('[data-nav-prox]'),
				nome: medir('[data-nav-nome-movel]'),
			};
		});
		await ctxAlvos.close();

		// Movimento reduzido: sem viagem de câmera, troca por esmaecimento
		const ctxRed = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			deviceScaleFactor: 1,
			reducedMotion: 'reduce',
		});
		const pageRed = await ctxRed.newPage();
		anexarColetaConsole(pageRed, 'reduzido', consoleBucket);
		await pageRed.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(pageRed);
		const reduzidoInfo = await pageRed.evaluate(async () => {
			const st0 = window.__wrNavegacao.obterEstado();
			const poseAntes = window.__wrNavegacao.obterPoseAtual().posicao;
			const amostrasOpacidade = [];
			const posicoesMeio = [];
			let coletando = true;
			const poll = () => {
				if (!coletando) return;
				const canvas = document.querySelector('[data-palco]');
				amostrasOpacidade.push(Number(canvas instanceof HTMLElement ? canvas.style.opacity || '1' : '1'));
				posicoesMeio.push(window.__wrNavegacao.obterPoseAtual().posicao);
				requestAnimationFrame(poll);
			};
			requestAnimationFrame(poll);
			await window.__wrNavegacao.aproximarObra('tracefarm', false);
			coletando = false;
			const poseDepois = window.__wrNavegacao.obterPoseAtual().posicao;
			const minOp = Math.min(...amostrasOpacidade);
			// Nenhuma pose intermediária entre poseAntes e poseDepois (só salta de uma para outra durante esmaecimento)
			const temPoseIntermediaria = posicoesMeio.some((p) => {
				const dA = Math.hypot(p[0] - poseAntes[0], p[1] - poseAntes[1], p[2] - poseAntes[2]);
				const dB = Math.hypot(p[0] - poseDepois[0], p[1] - poseDepois[1], p[2] - poseDepois[2]);
				return dA > 1e-4 && dB > 1e-4;
			});
			return {
				flagReduzido: st0.movimentoReduzido,
				minOpacidade: Number(minOp.toFixed(3)),
				temPoseIntermediaria,
				ok: st0.movimentoReduzido && minOp < 0.7 && !temPoseIntermediaria,
			};
		});
		await ctxRed.close();

		const alvos44Ok =
			Boolean(stAposEnter.btnVoltarRect && stAposEnter.btnVoltarRect.width >= 44 && stAposEnter.btnVoltarRect.height >= 44) &&
			Object.values(alvosMob).every((a) => a.ok);

		resultados.acessibilidade = {
			listaUnicaOk,
			ordemTab,
			focoVisivelOk,
			enterAproximaOk: stAposEnter.obra === 'setac2',
			escDevolveFocoOk: focoAposEsc === 'setac2',
			ariaLiveOk: stAposEnter.live.includes('SETAC'),
			alvos44: { desktopVoltar: stAposEnter.btnVoltarRect, mobile: alvosMob, ok: alvos44Ok },
			zoom200: { ...zoom200Info, ok: zoom200Info.inteira && zoom200Info.semSobreposicaoLogo },
			movimentoReduzido: reduzidoInfo,
			ok:
				listaUnicaOk &&
				ordemTab.join(',') === OBRAS_LANCAMENTO.join(',') &&
				focoVisivelOk &&
				stAposEnter.obra === 'setac2' &&
				focoAposEsc === 'setac2' &&
				stAposEnter.live.includes('SETAC') &&
				alvos44Ok &&
				zoom200Info.inteira &&
				zoom200Info.semSobreposicaoLogo &&
				reduzidoInfo.ok,
		};

		// F2. 4 Sabotagens obrigatórias (todas TÊM de reprovar!)
		const ctxSab = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const pageSab = await ctxSab.newPage();
		await pageSab.goto(`${URL_BASE}/prototipo-t1/`, { waitUntil: 'load' });
		await pageSab.goto(`${URL_BASE}/?quarto`, { waitUntil: 'load' });
		await aguardarNavegacaoPronta(pageSab);

		// Sabotagem 1: Vitrine no caminho
		await pageSab.evaluate(() => window.__wrNavegacao.definirSabotagem('vitrine-no-caminho'));
		const sab1Rel = await pageSab.evaluate(() => window.__wrNavegacao.medirTodasAsViagens());
		const sab1Reprovou = !sab1Rel.todasFolgaOk && sab1Rel.folgaMinimaGlobalMetros < META_FOLGA_MIN_M;

		// Sabotagem 2: Roda sem trava
		await pageSab.evaluate(() => window.__wrNavegacao.definirSabotagem('roda-sem-trava'));
		await pageSab.mouse.move(720, 450);
		await pageSab.mouse.wheel(0, 80);
		await pageSab.waitForTimeout(40);
		await pageSab.mouse.wheel(0, 80);
		await pageSab.waitForTimeout(40);
		await pageSab.mouse.wheel(0, 80);
		await aguardarAssentar(pageSab);
		const obraSab2 = await pageSab.evaluate(() => window.__wrNavegacao.obterEstado().obraAtual);
		const sab2Reprovou = obraSab2 !== 'tracefarm';

		// Sabotagem 3: Laço que não para
		await pageSab.evaluate(() => window.__wrNavegacao.definirSabotagem('laco-nao-para'));
		await pageSab.evaluate(() => window.__wrQuarto.zerarContadoresRender());
		await pageSab.waitForTimeout(450);
		const rendersSab3 = await pageSab.evaluate(() => window.__wrQuarto.obterContadoresRender().renders);
		const sab3Reprovou = rendersSab3 > 0;

		// Sabotagem 4: Voltar que pula nível (sai direto do site em vez de voltar ao Quarto)
		await pageSab.evaluate(() => window.__wrNavegacao.definirSabotagem('voltar-pula-nivel'));
		await pageSab.click('[data-nav-voltar]');
		await pageSab.waitForTimeout(500);
		const sab4Reprovou = pageSab.url().includes('/prototipo-t1');
		await ctxSab.close();

		resultados.sabotagens = {
			vitrineNoCaminho: { folgaMinM: sab1Rel.folgaMinimaGlobalMetros, reprovouComoEsperado: sab1Reprovou },
			rodaSemTrava: { obraFinal: obraSab2, reprovouComoEsperado: sab2Reprovou },
			lacoNaoPara: { rendersParado: rendersSab3, reprovouComoEsperado: sab3Reprovou },
			voltarPulaNivel: { saiuDiretoSite: sab4Reprovou, reprovouComoEsperado: sab4Reprovou },
			ok: sab1Reprovou && sab2Reprovou && sab3Reprovou && sab4Reprovou,
		};
		console.log(`  A11y: ok=${resultados.acessibilidade.ok} · Sabotagens: 4/4 reprovaram=${resultados.sabotagens.ok}`);
	}

	// === G. Casos 1 a 5 da crítica R1 + Controle obrigatório na 47877f8 (reprova 5/5) ===
	console.log(`[Q4 rodada ${rodada}] 9/9 Validando casos 1..5 da crítica no HEAD e controle obrigatório na ${CONTROLE_R1_COMMIT}...`);
	{
		srv.definirDist(distAtual);
		const r2Head = await rodarCasosCriticoR2(browser, distAtual, 'head', consoleBucket);
		resultados.correcoesCriticoR2 = r2Head;

		const distControle = prepararDistCommit(CONTROLE_R1_COMMIT, tempControleRepoDir);
		srv.definirDist(distControle);
		const r2Controle = await rodarCasosCriticoR2(browser, distControle, 'controle-47877f8', null);
		const reprovouPorCaso = {
			caso1Reprovou: !r2Controle.caso1ArrastoSoltoFora.ok,
			caso2Reprovou: !r2Controle.caso2EtiquetaEDestaqueSoNoQuarto.ok,
			caso3Reprovou: !r2Controle.caso3EnterVoltarDevolveFoco.ok,
			caso4Reprovou: !r2Controle.caso4ArrastoComFocoSemAlocacao.ok,
			caso5Reprovou: !r2Controle.caso5NavegacaoSobDemanda.ok,
		};
		resultados.controle47877f8 = {
			commit: CONTROLE_R1_COMMIT,
			...reprovouPorCaso,
			detalhes: r2Controle,
			ok: Object.values(reprovouPorCaso).every(Boolean),
		};
		srv.definirDist(distAtual);
		console.log(
			`  Casos R2 (HEAD): ok=${r2Head.ok} [c1=${r2Head.caso1ArrastoSoltoFora.ok}, c2=${r2Head.caso2EtiquetaEDestaqueSoNoQuarto.ok}, c3=${r2Head.caso3EnterVoltarDevolveFoco.ok}, c4=${r2Head.caso4ArrastoComFocoSemAlocacao.ok}, c5=${r2Head.caso5NavegacaoSobDemanda.ok}]`,
		);
		console.log(
			`  Controle ${CONTROLE_R1_COMMIT} (reprovou 5/5): ok=${resultados.controle47877f8.ok} [c1=${reprovouPorCaso.caso1Reprovou}, c2=${reprovouPorCaso.caso2Reprovou}, c3=${reprovouPorCaso.caso3Reprovou}, c4=${reprovouPorCaso.caso4Reprovou}, c5=${reprovouPorCaso.caso5Reprovou}]`,
		);
	}

	// === H. Casos 1 a 3 da rodada 3 + Controle obrigatório na b927ba2 (reprova 3/3) ===
	console.log(`[Q4 rodada ${rodada}] 10/10 Validando casos 1..3 da R3 no HEAD e controle obrigatório na ${CONTROLE_R2_COMMIT}...`);
	{
		srv.definirDist(distAtual);
		const r3Head = await rodarCasosCriticoR3(browser, 'head', consoleBucket, true);
		resultados.correcoesCriticoR3 = r3Head;

		const distControleR2 = prepararDistCommit(CONTROLE_R2_COMMIT, tempControleR2RepoDir);
		srv.definirDist(distControleR2);
		const r3Controle = await rodarCasosCriticoR3(browser, 'controle-b927ba2', null, false);
		const reprovouR3 = {
			caso1Reprovou: !r3Controle.caso1CicloVidaTrocaMain20x.ok,
			caso2Reprovou: !r3Controle.caso2PincaFronteiraERetryChunk.ok,
			caso3Reprovou: !r3Controle.caso3Paisagem844x390TraceFarm.ok,
		};
		resultados.controleB927ba2 = {
			commit: CONTROLE_R2_COMMIT,
			...reprovouR3,
			detalhes: r3Controle,
			ok: Object.values(reprovouR3).every(Boolean),
		};
		srv.definirDist(distAtual);
		console.log(
			`  Casos R3 (HEAD): ok=${r3Head.ok} [c1=${r3Head.caso1CicloVidaTrocaMain20x.ok}, c2=${r3Head.caso2PincaFronteiraERetryChunk.ok}, c3=${r3Head.caso3Paisagem844x390TraceFarm.ok}]`,
		);
		console.log(
			`  Controle ${CONTROLE_R2_COMMIT} (reprovou 3/3): ok=${resultados.controleB927ba2.ok} [c1=${reprovouR3.caso1Reprovou}, c2=${reprovouR3.caso2Reprovou}, c3=${reprovouR3.caso3Reprovou}]`,
		);
	}
} finally {
	if (browser) await browser.close();
	if (srv) await srv.fechar();
	fs.rmSync(tempBaseDir, { recursive: true, force: true });
}

const totalBytesArtefatos = somarTamanhoPasta(outDir);
resultados.artefatos = {
	totalBytes: totalBytesArtefatos,
	totalMb: Number((totalBytesArtefatos / (1024 * 1024)).toFixed(2)),
	limiteMb: 8,
	ok: totalBytesArtefatos <= META_ARTEFATOS_MAX_BYTES,
};

resultados.console = {
	erros: consoleBucket.erros,
	avisosWebgl: consoleBucket.avisosWebgl,
	pageErrors: consoleBucket.pageErrors,
	ok: consoleBucket.erros.length === 0 && consoleBucket.avisosWebgl.length === 0 && consoleBucket.pageErrors.length === 0,
};

const resumoPass = {
	checkBuildConsole: resultados.checkBuild.checkOk && resultados.checkBuild.buildOk && resultados.console.ok,
	viagens4e7Nos3Tamanhos: resultados.viagens.resumo.ok,
	gestosHistoricoRotacaoAba: resultados.gestosReais.ok,
	chegadaIdenticaEPuloToque: resultados.chegada.ok,
	paradoZeroGlCpu4x50Viagens: resultados.desempenhoMemoria.ok,
	bytesHomeAte12KbGz: resultados.bytes.ok,
	bytesHomeFolga1KbGz: resultados.bytes.folga1KbOk,
	acessibilidade: resultados.acessibilidade.ok,
	sabotagens4de4: resultados.sabotagens.ok,
	correcoesCriticoR2: resultados.correcoesCriticoR2.ok,
	controle47877f8Reprovou5de5: resultados.controle47877f8.ok,
	correcoesCriticoR3: resultados.correcoesCriticoR3.ok,
	controleB927ba2Reprovou3de3: resultados.controleB927ba2.ok,
	artefatosAte8Mb: resultados.artefatos.ok,
};

resultados.passGeral = Object.values(resumoPass).every(Boolean);
resultados.resumoPass = resumoPass;

fs.writeFileSync(path.join(outDir, 'resumo.json'), JSON.stringify(resultados, null, 2), 'utf8');

console.log('\n=== RESUMO GATE Q4 ===');
for (const [k, v] of Object.entries(resumoPass)) {
	console.log(`  ${v ? 'PASS' : 'FAIL'}  ${k}`);
}
console.log(`  Artefatos: ${resultados.artefatos.totalMb} MB (<= 8 MB)`);
console.log(`  Geral: ${resultados.passGeral ? 'PASS' : 'FAIL'}`);

process.exit(resultados.passGeral ? 0 : 1);
