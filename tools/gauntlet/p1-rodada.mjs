import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = 4406;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const ROTA_P1 = '/prototipo-p1';

const TEMPOS_CAPTURA = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5];
const LIMIAR_PIXELMATCH = 0.1;

// Metas objetivas (sem afrouxar limites; FAIL honesto vale mais que verde artificial)
const META_DESVIO_TROCA_PX_FISICO = 0.5;
const META_PIXELMATCH_TROCA_PCT = 0.5;
const META_PULAR_MS = 300;
const META_PIXELMATCH_PULAR_PCT = 0.25;
const META_PIXELMATCH_REDUZIDO_PCT = 0.25;
const META_LEGIB_FRACAO_PISO = 0.6;
const META_LEGIB_FRACAO_QUADRO = 0.6;
const META_LEGIB_ALTURA_PX = 60;

const VIEWPORTS_TROCA = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr2', label: '1920×1080 dpr 2', width: 1920, height: 1080, dpr: 2, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

const VIEWPORTS_CAPTURA = [
	{ id: '1440x900', label: 'Paisagem 1440×900 (dpr 1)', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '390x844', label: 'Retrato 390×844 (dpr 3)', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

const argRodada = process.argv[2];
if (!argRodada || !/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/p1-rodada.mjs <numero-da-rodada>');
	process.exit(1);
}

const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'p1', `rodada-${rodada}`);
const capturasDir = path.join(outDir, 'capturas');
fs.mkdirSync(capturasDir, { recursive: true });

function rodarComandoRaiz(comando, args) {
	const inicio = Date.now();
	const linha = `${comando} ${args.join(' ')}`;
	const res = spawnSync(linha, {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 10 * 1024 * 1024,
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
			resolve((res.statusCode ?? 500) < 500);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(1000, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function aguardarServidor(url, timeoutMs = 25000) {
	const limite = Date.now() + timeoutMs;
	while (Date.now() < limite) {
		if (await servidorRespondendo(url)) return true;
		await new Promise((r) => setTimeout(r, 250));
	}
	return false;
}

function encerrarProcesso(proc) {
	if (!proc || proc.killed) return;
	if (process.platform === 'win32' && proc.pid) {
		spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
	} else {
		proc.kill('SIGTERM');
	}
}

function encontrarChromiumCache() {
	const localAppData = process.env.LOCALAPPDATA;
	if (!localAppData) return null;
	const base = path.join(localAppData, 'ms-playwright');
	if (!fs.existsSync(base)) return null;
	const dirs = fs
		.readdirSync(base, { withFileTypes: true })
		.filter((d) => d.isDirectory())
		.map((d) => d.name)
		.sort()
		.reverse();

	// Prefere chromium completo (chrome.exe) com WebGL/GPU ou SwiftShader
	for (const nome of dirs) {
		if (!nome.startsWith('chromium-')) continue;
		const candidatos = [
			path.join(base, nome, 'chrome-win64', 'chrome.exe'),
			path.join(base, nome, 'chrome-win', 'chrome.exe'),
		];
		for (const c of candidatos) {
			if (fs.existsSync(c)) return c;
		}
	}
	for (const nome of dirs) {
		if (!nome.startsWith('chromium_headless_shell-')) continue;
		const candidatos = [
			path.join(base, nome, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
			path.join(base, nome, 'chrome-win', 'headless_shell.exe'),
		];
		for (const c of candidatos) {
			if (fs.existsSync(c)) return c;
		}
	}
	return null;
}

async function abrirNavegador() {
	const argsGpu = ['--enable-webgl', '--ignore-gpu-blocklist'];
	const argsSw = [
		'--enable-webgl',
		'--ignore-gpu-blocklist',
		'--use-gl=angle',
		'--use-angle=swiftshader-webgl',
		'--enable-unsafe-swiftshader',
	];

	const defaultExec = chromium.executablePath();
	const cacheExec = encontrarChromiumCache();
	const candidatosExec = [];
	if (defaultExec && fs.existsSync(defaultExec)) candidatosExec.push(defaultExec);
	if (cacheExec && cacheExec !== defaultExec) candidatosExec.push(cacheExec);

	for (const execPath of candidatosExec) {
		for (const args of [argsGpu, argsSw]) {
			try {
				return await chromium.launch({ headless: true, executablePath: execPath, args });
			} catch {
				// tenta próximo perfil
			}
		}
	}
	// Último recurso: canal chrome instalado na máquina
	return await chromium.launch({ channel: 'chrome', headless: true, args: argsSw });
}

function anexarColetaConsole(page, contextoNome, bucket) {
	page.on('console', (msg) => {
		const tipo = msg.type();
		const texto = msg.text();
		if (tipo === 'error') {
			bucket.erros.push({ contexto: contextoNome, texto });
		} else if (tipo === 'warning') {
			bucket.avisos.push({ contexto: contextoNome, texto });
		}
	});
	page.on('pageerror', (err) => {
		bucket.pageErrors.push({ contexto: contextoNome, texto: err.message || String(err) });
	});
}

function escaparXml(str) {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function criarEtiquetaSvg(largura, altura, texto, fundo = '#171717', cor = '#FAFAF8', fontSize = 14) {
	return Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}">
			<rect width="100%" height="100%" fill="${fundo}"/>
			<text x="10" y="${Math.round(altura * 0.68)}" font-family="Segoe UI, system-ui, sans-serif" font-size="${fontSize}" font-weight="600" fill="${cor}">${escaparXml(texto)}</text>
		</svg>`,
	);
}

async function compararImagensPng(pathA, pathB, diffOutPath) {
	const metaA = await sharp(pathA).metadata();
	const w = metaA.width;
	const h = metaA.height;

	const rgbaA = await sharp(pathA).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
	const rgbaB = await sharp(pathB).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer();

	const diffPng = new PNG({ width: w, height: h });
	const pixelsDiferentes = pixelmatch(rgbaA, rgbaB, diffPng.data, w, h, {
		threshold: LIMIAR_PIXELMATCH,
	});
	const totalPixels = w * h;
	const porcentagem = Number(((pixelsDiferentes / totalPixels) * 100).toFixed(4));

	if (diffOutPath) {
		fs.writeFileSync(diffOutPath, PNG.sync.write(diffPng));
	}

	return {
		largura: w,
		altura: h,
		totalPixels,
		pixelsDiferentes,
		porcentagem,
		diffImagem: diffOutPath ? path.relative(ROOT_DIR, diffOutPath).replace(/\\/g, '/') : null,
	};
}

async function gerarFolhaContatoFormato(vp, capturasTempo, arquivoSaida, tituloExtra = '') {
	const ehRetrato = vp.height > vp.width;
	const cols = 4;
	const rows = Math.ceil(TEMPOS_CAPTURA.length / cols);
	const cellW = ehRetrato ? 220 : 360;
	const cellH = ehRetrato ? 476 : 225;
	const labelH = 26;
	const tituloH = 42;
	const pad = 16;
	const gap = 12;

	const contentW = cols * cellW + (cols - 1) * gap;
	const totalW = pad * 2 + contentW;
	const blockH = labelH + cellH;
	const totalH = pad * 2 + tituloH + gap + rows * blockH + (rows - 1) * gap;

	const overlays = [
		{
			input: criarEtiquetaSvg(
				contentW,
				tituloH,
				`P1 Rodada ${rodada} — ${vp.label}${tituloExtra}`,
				'#171717',
				'#FAFAF8',
				15,
			),
			left: pad,
			top: pad,
		},
	];

	for (let i = 0; i < TEMPOS_CAPTURA.length; i++) {
		const t = TEMPOS_CAPTURA[i];
		const r = Math.floor(i / cols);
		const c = i % cols;
		const x = pad + c * (cellW + gap);
		const y = pad + tituloH + gap + r * (blockH + gap);

		overlays.push({
			input: criarEtiquetaSvg(
				cellW,
				labelH,
				`t = ${t.toFixed(2).replace('.', ',')} s`,
				'#3A3A36',
				'#FAFAF8',
				13,
			),
			left: x,
			top: y,
		});

		const imgPath = capturasTempo[String(t)];
		if (imgPath && fs.existsSync(imgPath)) {
			const thumb = await sharp(imgPath)
				.resize(cellW, cellH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
				.png()
				.toBuffer();
			overlays.push({ input: thumb, left: x, top: y + labelH });
		}
	}

	await sharp({
		create: {
			width: totalW,
			height: totalH,
			channels: 4,
			background: { r: 242, g: 241, b: 238, alpha: 1 },
		},
	})
		.composite(overlays)
		.png()
		.toFile(arquivoSaida);

	return path.relative(ROOT_DIR, arquivoSaida).replace(/\\/g, '/');
}

async function aguardar2Raf(page) {
	await page.evaluate(
		() =>
			new Promise((resolve) => {
				requestAnimationFrame(() => requestAnimationFrame(resolve));
			}),
	);
}

// === 1. astro check & astro build ===
console.log(`[P1 rodada ${rodada}] 1/7 Rodando astro check e astro build...`);
const checkRes = rodarComandoRaiz('npx', ['astro', 'check']);
const buildRes = checkRes.ok
	? rodarComandoRaiz('npx', ['astro', 'build'])
	: { comando: 'npx astro build', exitCode: 1, ok: false, duracaoMs: 0, stdout: '', stderr: 'Ignorado pois astro check falhou.' };
console.log(`  astro check: ${checkRes.ok ? 'OK' : 'FALHOU'} (${checkRes.duracaoMs} ms)`);
console.log(`  astro build: ${buildRes.ok ? 'OK' : 'FALHOU'} (${buildRes.duracaoMs} ms)`);

if (!checkRes.ok || !buildRes.ok) {
	fs.writeFileSync(
		path.join(outDir, 'metricas.json'),
		`${JSON.stringify({ rodada, checkRes, buildRes }, null, 2)}\n`,
		'utf8',
	);
	process.exit(1);
}

// === 2. Subir astro preview isolado na porta 4406 ===
if (await servidorRespondendo(URL_BASE)) {
	console.error(`Porta ${PORTA} já está ocupada! Encerre o processo anterior antes de rodar o gate.`);
	process.exit(1);
}

console.log(`[P1 rodada ${rodada}] 2/7 Subindo astro preview isolado na porta ${PORTA}...`);
const previewProc = spawn(
	process.platform === 'win32' ? 'npx.cmd' : 'npx',
	['astro', 'preview', '--host', HOST, '--port', String(PORTA)],
	{ cwd: ROOT_DIR, stdio: 'pipe', shell: process.platform === 'win32' },
);
let servidorAtivo = true;
const encerrarSeAtivo = () => {
	if (!servidorAtivo) return;
	servidorAtivo = false;
	encerrarProcesso(previewProc);
};
process.on('exit', encerrarSeAtivo);
process.on('SIGINT', () => {
	encerrarSeAtivo();
	process.exit(130);
});

const consoleMensagens = { erros: [], avisos: [], pageErrors: [] };
const trocaProjecao = [];
const telemetriaPorVp = {};
const legibilidadePadrao = {};
const legibilidadeVarianteB = {};
const folhasContato = {};
const capturasTopo = {};
let pularResumo = null;
let reduzidoResumo = null;
let erroGate = null;

try {
	const srvOk = await aguardarServidor(`${URL_BASE}${ROTA_P1}`);
	if (!srvOk) throw new Error(`astro preview não respondeu em ${URL_BASE}${ROTA_P1}`);

	const browser = await abrirNavegador();
	try {
		// === 3. Troca ortográfica → perspectiva em 1440×900 dpr1, 1920×1080 dpr2, 390×844 dpr3 ===
		console.log(`[P1 rodada ${rodada}] 3/7 Medindo troca ortográfica → perspectiva nos 3 viewports...`);
		for (const vp of VIEWPORTS_TROCA) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `troca-${vp.id}`, consoleMensagens);

			await page.goto(`${URL_BASE}${ROTA_P1}?t=0&congelar&sem-ui`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			const metricaVert = await page.evaluate(() => window.__wrP1.getOrthoVsPerspError());

			// Captura t=0 em perspectiva (quadro 0 da entrada)
			const imgPersp = path.join(capturasDir, `troca-${vp.id}-persp.png`);
			await page.screenshot({ path: imgPersp });

			// Captura t=0 em ortográfica pura (splash 2,60 s)
			await page.evaluate(() => window.__wrP1.setCameraMode('ortho'));
			await aguardar2Raf(page);
			const imgOrtho = path.join(capturasDir, `troca-${vp.id}-ortho.png`);
			await page.screenshot({ path: imgOrtho });

			const diff = await compararImagensPng(
				imgOrtho,
				imgPersp,
				path.join(capturasDir, `troca-${vp.id}-diff.png`),
			);

			const ok =
				metricaVert.desvioMaxPxFisico <= META_DESVIO_TROCA_PX_FISICO &&
				diff.porcentagem <= META_PIXELMATCH_TROCA_PCT;
			trocaProjecao.push({
				id: vp.id,
				label: vp.label,
				...metricaVert,
				pixelmatchPct: diff.porcentagem,
				pixelsDiferentes: diff.pixelsDiferentes,
				diffImagem: diff.diffImagem,
				ok,
			});
			console.log(
				`  ${vp.id.padEnd(15)} | fov0=${metricaVert.fovInicialGraus.toFixed(3)}° | desvio=${metricaVert.desvioMaxPxFisico.toFixed(3)} px_fis | diff=${diff.porcentagem}% | ${ok ? 'PASS' : 'FAIL'}`,
			);
			await ctx.close();
		}

		// === 4. Telemetria (200 amostras), capturas nos 7 tempos, folhas de contato e legibilidade ===
		console.log(`[P1 rodada ${rodada}] 4/7 Coletando telemetria (200 amostras), capturas e legibilidade...`);
		const finaisPadraoPorVp = {};

		for (const vp of VIEWPORTS_CAPTURA) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `capturas-${vp.id}`, consoleMensagens);

			await page.goto(`${URL_BASE}${ROTA_P1}?t=0&congelar&sem-ui`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			const tel = await page.evaluate(() => window.__wrP1.sampleTelemetry(200));
			telemetriaPorVp[vp.id] = tel;

			const capturasTempo = {};
			for (const t of TEMPOS_CAPTURA) {
				await page.evaluate((tempo) => window.__wrP1.seek(tempo), t);
				await aguardar2Raf(page);
				const arq = path.join(capturasDir, `${vp.id}-t-${t.toFixed(2)}s.png`);
				await page.screenshot({ path: arq });
				capturasTempo[String(t)] = arq;
			}
			finaisPadraoPorVp[vp.id] = capturasTempo['1.5'];

			// Legibilidade da Variante A (padrão, 1 sol real)
			const legA = await page.evaluate(() => window.__wrP1.measureShadowLegibility());
			legibilidadePadrao[vp.id] = legA;

			// Captura quadro final também com Variante B (sombra desenhada) para comparação visual direta
			await page.evaluate(() => {
				window.__wrP1.setVariant('b');
				window.__wrP1.seek(1.5);
			});
			await aguardar2Raf(page);
			const arqVarB = path.join(capturasDir, `${vp.id}-t-1.50s-variante-b.png`);
			await page.screenshot({ path: arqVarB });
			const legB = await page.evaluate(() => window.__wrP1.measureShadowLegibility());
			legibilidadeVarianteB[vp.id] = {
				...legB,
				captura: path.relative(ROOT_DIR, arqVarB).replace(/\\/g, '/'),
			};

			// Gera folha de contato deste formato
			const folhaPath = path.join(outDir, `folha-contato-${vp.id}.png`);
			folhasContato[vp.id] = await gerarFolhaContatoFormato(vp, capturasTempo, folhaPath);

			console.log(
				`  ${vp.id.padEnd(9)} | folgaMin=${tel.folgaMinimaSolidos} | velMax=${tel.velocidadeMaxPxPorS}px/s | accMax=${tel.aceleracaoMaxPxPorS2}px/s² | W(A)=${(legA.w.fracaoNoPiso * 100).toFixed(0)}%piso/${(legA.w.fracaoNoQuadro * 100).toFixed(0)}%q | R(A)=${(legA.r.fracaoNoPiso * 100).toFixed(0)}%piso/${(legA.r.fracaoNoQuadro * 100).toFixed(0)}%q`,
			);
			await ctx.close();
		}

		// === 5. Captura em câmera de cima (topo) mostrando as sombras no piso (padrão e variante B) ===
		console.log(`[P1 rodada ${rodada}] 5/7 Capturando câmera de cima (topo) das sombras no piso...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'camera-topo', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P1}?t=1.5&congelar&sem-ui&camera=topo`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			const topoA = path.join(outDir, 'topo-sombras-sol-real.png');
			await page.screenshot({ path: topoA });
			capturasTopo.solReal = path.relative(ROOT_DIR, topoA).replace(/\\/g, '/');

			await page.evaluate(() => window.__wrP1.setVariant('b'));
			await aguardar2Raf(page);
			const topoB = path.join(outDir, 'topo-sombras-variante-b.png');
			await page.screenshot({ path: topoB });
			capturasTopo.varianteB = path.relative(ROOT_DIR, topoB).replace(/\\/g, '/');
			await ctx.close();
		}

		// === 6. Teste de Pular (clique desktop, tecla Escape, toque celular) + pixelmatch com t=1.5 ===
		console.log(`[P1 rodada ${rodada}] 6/7 Testando pular (≤ 300 ms + pixelmatch) em desktop e celular...`);
		{
			// 6a. Desktop 1440×900: clique / tecla Escape durante a animação
			const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageDesk = await ctxDesk.newPage();
			anexarColetaConsole(pageDesk, 'pular-desktop', consoleMensagens);
			await pageDesk.goto(`${URL_BASE}${ROTA_P1}?sem-ui`, { waitUntil: 'networkidle' });
			await pageDesk.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await pageDesk.waitForTimeout(550); // já entrou na descida após espera de 0,4 s

			const t0Desk = Date.now();
			await pageDesk.keyboard.press('Escape');
			await pageDesk.waitForFunction(() => window.__wrP1.getState().concluida === true, undefined, { timeout: 2000 });
			const durWallDesk = Date.now() - t0Desk;
			await aguardar2Raf(pageDesk);
			const stDesk = await pageDesk.evaluate(() => window.__wrP1.getState());
			const imgPularDesk = path.join(capturasDir, 'pular-1440x900.png');
			await pageDesk.screenshot({ path: imgPularDesk });
			const diffDesk = await compararImagensPng(
				finaisPadraoPorVp['1440x900'],
				imgPularDesk,
				path.join(capturasDir, 'pular-1440x900-diff.png'),
			);
			await ctxDesk.close();

			// 6b. Celular 390×844 dpr 3: toque real na tela durante a entrada
			const ctxMob = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 3,
				isMobile: true,
				hasTouch: true,
			});
			const pageMob = await ctxMob.newPage();
			anexarColetaConsole(pageMob, 'pular-mobile', consoleMensagens);
			await pageMob.goto(`${URL_BASE}${ROTA_P1}?sem-ui`, { waitUntil: 'networkidle' });
			await pageMob.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await pageMob.waitForTimeout(550);

			const t0Mob = Date.now();
			await pageMob.touchscreen.tap(195, 420);
			await pageMob.waitForFunction(() => window.__wrP1.getState().concluida === true, undefined, { timeout: 2000 });
			const durWallMob = Date.now() - t0Mob;
			await aguardar2Raf(pageMob);
			const stMob = await pageMob.evaluate(() => window.__wrP1.getState());
			const imgPularMob = path.join(capturasDir, 'pular-390x844.png');
			await pageMob.screenshot({ path: imgPularMob });
			const diffMob = await compararImagensPng(
				finaisPadraoPorVp['390x844'],
				imgPularMob,
				path.join(capturasDir, 'pular-390x844-diff.png'),
			);
			await ctxMob.close();

			const deskMs = stDesk.ultimoPularMs ?? durWallDesk;
			const mobMs = stMob.ultimoPularMs ?? durWallMob;
			pularResumo = {
				desktopEscape: {
					duracaoInternaMs: deskMs,
					duracaoWallMs: durWallDesk,
					pixelmatchPct: diffDesk.porcentagem,
					ok: deskMs <= META_PULAR_MS && diffDesk.porcentagem <= META_PIXELMATCH_PULAR_PCT,
				},
				mobileToque: {
					duracaoInternaMs: mobMs,
					duracaoWallMs: durWallMob,
					pixelmatchPct: diffMob.porcentagem,
					ok: mobMs <= META_PULAR_MS && diffMob.porcentagem <= META_PIXELMATCH_PULAR_PCT,
				},
				ok:
					deskMs <= META_PULAR_MS &&
					diffDesk.porcentagem <= META_PIXELMATCH_PULAR_PCT &&
					mobMs <= META_PULAR_MS &&
					diffMob.porcentagem <= META_PIXELMATCH_PULAR_PCT,
			};
			console.log(
				`  pular desktop(Esc)=${deskMs}ms diff=${diffDesk.porcentagem}% | mobile(toque)=${mobMs}ms diff=${diffMob.porcentagem}% | ${pularResumo.ok ? 'PASS' : 'FAIL'}`,
			);
		}

		// === 7. Movimento reduzido (prefers-reduced-motion: reduce) ===
		console.log(`[P1 rodada ${rodada}] 7/7 Verificando prefers-reduced-motion (sem movimento de câmera)...`);
		{
			const ctxRed = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
				reducedMotion: 'reduce',
			});
			const pageRed = await ctxRed.newPage();
			anexarColetaConsole(pageRed, 'movimento-reduzido', consoleMensagens);
			await pageRed.goto(`${URL_BASE}${ROTA_P1}?sem-ui`, { waitUntil: 'networkidle' });
			await pageRed.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await pageRed.waitForFunction(() => window.__wrP1.getState().concluida === true, undefined, { timeout: 3000 });
			await aguardar2Raf(pageRed);

			const stRed = await pageRed.evaluate(() => window.__wrP1.getState());
			const imgRed = path.join(capturasDir, 'reduzido-1440x900.png');
			await pageRed.screenshot({ path: imgRed });
			const diffRed = await compararImagensPng(
				finaisPadraoPorVp['1440x900'],
				imgRed,
				path.join(capturasDir, 'reduzido-1440x900-diff.png'),
			);
			await ctxRed.close();

			reduzidoResumo = {
				movimentoReduzidoDetectado: stRed.movimentoReduzido,
				cameraMoveuEmReduzido: stRed.cameraMoveuEmReduzido,
				duracaoEsmaecimentoMs: stRed.ultimoPularMs,
				pixelmatchVsFinalPct: diffRed.porcentagem,
				ok:
					stRed.movimentoReduzido === true &&
					stRed.cameraMoveuEmReduzido === false &&
					diffRed.porcentagem <= META_PIXELMATCH_REDUZIDO_PCT,
			};
			console.log(
				`  reduzido: ativo=${stRed.movimentoReduzido} cameraMoveu=${stRed.cameraMoveuEmReduzido} diff=${diffRed.porcentagem}% | ${reduzidoResumo.ok ? 'PASS' : 'FAIL'}`,
			);
		}
	} finally {
		await browser.close();
	}
} catch (err) {
	erroGate = err instanceof Error ? err.stack || err.message : String(err);
	console.error('[P1] Erro fatal no gate:', erroGate);
} finally {
	encerrarSeAtivo();
}

// === Consolidação PASS/FAIL ===
function avaliarLegibilidade(legPorVp) {
	const itens = {};
	let todosOk = true;
	for (const [vpId, d] of Object.entries(legPorVp)) {
		const wOk =
			d.w.fracaoNoPiso >= META_LEGIB_FRACAO_PISO &&
			d.w.fracaoNoQuadro >= META_LEGIB_FRACAO_QUADRO &&
			d.w.alturaPx >= META_LEGIB_ALTURA_PX &&
			d.w.vaoPrincipalAberto === true;
		const rOk =
			d.r.fracaoNoPiso >= META_LEGIB_FRACAO_PISO &&
			d.r.fracaoNoQuadro >= META_LEGIB_FRACAO_QUADRO &&
			d.r.alturaPx >= META_LEGIB_ALTURA_PX &&
			d.r.vaoPrincipalAberto === true;
		const ok = wOk && rOk;
		if (!ok) todosOk = false;
		itens[vpId] = { wOk, rOk, ok };
	}
	return { ok: todosOk && Object.keys(legPorVp).length === VIEWPORTS_CAPTURA.length, porViewport: itens };
}

const legibAvalPadrao = avaliarLegibilidade(legibilidadePadrao);
const legibAvalVarB = avaliarLegibilidade(legibilidadeVarianteB);

const avisosWebgl = consoleMensagens.avisos.filter((a) => /webgl|three|shader|gl_/i.test(a.texto));
const consoleOk =
	consoleMensagens.erros.length === 0 &&
	consoleMensagens.pageErrors.length === 0 &&
	avisosWebgl.length === 0;

const trocaOk = trocaProjecao.length === VIEWPORTS_TROCA.length && trocaProjecao.every((x) => x.ok);
const telemetriaOk =
	Object.keys(telemetriaPorVp).length === VIEWPORTS_CAPTURA.length &&
	Object.values(telemetriaPorVp).every(
		(t) =>
			t.amostras >= 180 &&
			t.yawConstanteOk &&
			t.rollConstanteOk &&
			t.pitchMonotonoOk &&
			t.fovMonotonoOk &&
			t.hlrSumiuAntesPerspectivaOk &&
			t.folgaSolidosOk &&
			t.semSaltoOk,
	);

const gates = [
	{ id: 'build', nome: 'astro check e astro build sem erros', ok: checkRes.ok && buildRes.ok },
	{ id: 'troca', nome: 'Troca ortográfica → perspectiva (≤ 0,5 px físico + pixelmatch)', ok: trocaOk },
	{ id: 'telemetria', nome: 'Telemetria (≥ 180 amostras: yaw/roll/pitch/fov/folga/continuidade/HLR)', ok: telemetriaOk },
	{ id: 'legibilidade-sol-real', nome: 'Legibilidade W e R no piso — padrão (1 sol real)', ok: legibAvalPadrao.ok },
	{ id: 'legibilidade-variante-b', nome: 'Legibilidade W e R no piso — ?variante=b (sombra desenhada)', ok: legibAvalVarB.ok },
	{ id: 'pular', nome: 'Pular em ≤ 300 ms com quadro final idêntico (desktop + celular)', ok: Boolean(pularResumo?.ok) },
	{ id: 'reduzido', nome: 'prefers-reduced-motion sem movimento de câmera e quadro final idêntico', ok: Boolean(reduzidoResumo?.ok) },
	{ id: 'console', nome: 'Console sem erro nem aviso de WebGL', ok: consoleOk },
];

const todosPassaram = !erroGate && gates.every((g) => g.ok);

const metricas = {
	rodada,
	geradoEm: new Date().toISOString(),
	porta: PORTA,
	erroGate,
	todosPassaram,
	gates,
	checkRes: { ok: checkRes.ok, duracaoMs: checkRes.duracaoMs },
	buildRes: { ok: buildRes.ok, duracaoMs: buildRes.duracaoMs },
	trocaProjecao,
	telemetriaPorVp,
	legibilidadePadrao,
	legibilidadePadraoAvaliacao: legibAvalPadrao,
	legibilidadeVarianteB,
	legibilidadeVarianteBAvaliacao: legibAvalVarB,
	pularResumo,
	reduzidoResumo,
	folhasContato,
	capturasTopo,
	consoleMensagens: {
		erros: consoleMensagens.erros,
		pageErrors: consoleMensagens.pageErrors,
		avisosWebgl,
		totalAvisosOutros: consoleMensagens.avisos.length - avisosWebgl.length,
	},
};

fs.writeFileSync(path.join(outDir, 'metricas.json'), `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

const linhasMd = [
	`# P1 Rodada ${rodada} — Resumo do Gate`,
	'',
	`Gerado em: ${metricas.geradoEm}`,
	'',
	'## Tabela PASS / FAIL',
	'',
	'| Gate | Status |',
	'|---|---|',
	...gates.map((g) => `| ${g.nome} | **${g.ok ? 'PASS' : 'FAIL'}** |`),
	'',
	'## Troca ortográfica → perspectiva (t = 0)',
	'',
	'| Viewport | FOV inicial | Desvio máx. (px físico) | Pixelmatch (%) | Status |',
	'|---|---:|---:|---:|---|',
	...trocaProjecao.map(
		(t) =>
			`| ${t.label} | ${t.fovInicialGraus.toFixed(3)}° | ${t.desvioMaxPxFisico.toFixed(3)} px | ${t.pixelmatchPct}% | ${t.ok ? 'PASS' : 'FAIL'} |`,
	),
	'',
	'## Telemetria da trajetória (201 amostras)',
	'',
	'| Viewport | Yaw Δ | Roll Δ | Pitch | FOV | FOV @ HLR=0 | Folga mín. sólidos | Vel. máx. | Acel. máx. |',
	'|---|---:|---:|---|---|---:|---:|---:|---:|',
	...Object.entries(telemetriaPorVp).map(
		([id, t]) =>
			`| ${id} | ${t.yawDesvioMaxGraus}° | ${t.rollDesvioMaxGraus}° | ${t.pitchInicioGraus}° → ${t.pitchFimGraus}° (${t.pitchMonotonoOk ? 'monót.' : 'FALHA'}) | ${t.fovInicioGraus}° → ${t.fovFimGraus}° (${t.fovMonotonoOk ? 'monót.' : 'FALHA'}) | ${t.fovEmHlrFimGraus}° | ${t.folgaMinimaSolidos} u (t=${t.folgaMinimaEmT}s) | ${t.velocidadeMaxPxPorS} px/s | ${t.aceleracaoMaxPxPorS2} px/s² |`,
	),
	'',
	'## Legibilidade das sombras no piso (t = 1,5 s)',
	'',
	`### Padrão (1 sol real — azimute ${legibilidadePadrao['1440x900']?.solFinal?.azimuteGraus ?? '-'}°, elevação ${legibilidadePadrao['1440x900']?.solFinal?.elevacaoGraus ?? '-'}°)`,
	'',
	'| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Piso na tela | Porta/Janela | Status |',
	'|---|---|---:|---:|---:|---|---:|---|---|',
	...Object.entries(legibilidadePadrao).flatMap(([vpId, d]) => {
		const av = legibAvalPadrao.porViewport[vpId];
		return [
			`| ${vpId} | W | ${(d.w.fracaoNoPiso * 100).toFixed(1)}% | ${(d.w.fracaoNoQuadro * 100).toFixed(1)}% | ${d.w.alturaPx} px | ${d.w.vaoPrincipalAberto ? 'sim' : 'NÃO'} | ${(d.fracaoPisoTelaVertical * 100).toFixed(1)}% | ${d.portaVisivel ? 'sim' : 'não'}/${d.janelaVisivel ? 'sim' : 'não'} | ${av?.wOk ? 'PASS' : 'FAIL'} |`,
			`| ${vpId} | R | ${(d.r.fracaoNoPiso * 100).toFixed(1)}% | ${(d.r.fracaoNoQuadro * 100).toFixed(1)}% | ${d.r.alturaPx} px | ${d.r.vaoPrincipalAberto ? 'sim' : 'NÃO'} | ${(d.fracaoPisoTelaVertical * 100).toFixed(1)}% | ${d.portaVisivel ? 'sim' : 'não'}/${d.janelaVisivel ? 'sim' : 'não'} | ${av?.rOk ? 'PASS' : 'FAIL'} |`,
		];
	}),
	'',
	'### Alternativa `?variante=b` (sombra projetada desenhada no piso)',
	'',
	'| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Status |',
	'|---|---|---:|---:|---:|---|---|',
	...Object.entries(legibilidadeVarianteB).flatMap(([vpId, d]) => {
		const av = legibAvalVarB.porViewport[vpId];
		return [
			`| ${vpId} | W | ${(d.w.fracaoNoPiso * 100).toFixed(1)}% | ${(d.w.fracaoNoQuadro * 100).toFixed(1)}% | ${d.w.alturaPx} px | sim | ${av?.wOk ? 'PASS' : 'FAIL'} |`,
			`| ${vpId} | R | ${(d.r.fracaoNoPiso * 100).toFixed(1)}% | ${(d.r.fracaoNoQuadro * 100).toFixed(1)}% | ${d.r.alturaPx} px | sim | ${av?.rOk ? 'PASS' : 'FAIL'} |`,
		];
	}),
	'',
	'## Pular e movimento reduzido',
	'',
	`- Pular desktop (Esc): ${pularResumo?.desktopEscape?.duracaoInternaMs} ms (wall ${pularResumo?.desktopEscape?.duracaoWallMs} ms), diff vs final = ${pularResumo?.desktopEscape?.pixelmatchPct}% → **${pularResumo?.desktopEscape?.ok ? 'PASS' : 'FAIL'}**`,
	`- Pular celular (toque): ${pularResumo?.mobileToque?.duracaoInternaMs} ms (wall ${pularResumo?.mobileToque?.duracaoWallMs} ms), diff vs final = ${pularResumo?.mobileToque?.pixelmatchPct}% → **${pularResumo?.mobileToque?.ok ? 'PASS' : 'FAIL'}**`,
	`- Movimento reduzido: detectado=${reduzidoResumo?.movimentoReduzidoDetectado}, câmera moveu=${reduzidoResumo?.cameraMoveuEmReduzido}, diff vs final = ${reduzidoResumo?.pixelmatchVsFinalPct}% → **${reduzidoResumo?.ok ? 'PASS' : 'FAIL'}**`,
	'',
	'## Artefatos visuais',
	'',
	`- Folha de contato 1440×900: \`${folhasContato['1440x900'] ?? '-'}\``,
	`- Folha de contato 390×844: \`${folhasContato['390x844'] ?? '-'}\``,
	`- Câmera de cima (sol real): \`${capturasTopo.solReal ?? '-'}\``,
	`- Câmera de cima (variante B): \`${capturasTopo.varianteB ?? '-'}\``,
	`- Console: ${consoleMensagens.erros.length} erro(s), ${consoleMensagens.pageErrors.length} pageerror(s), ${avisosWebgl.length} aviso(s) WebGL`,
];

fs.writeFileSync(path.join(outDir, 'resumo.md'), `${linhasMd.join('\n')}\n`, 'utf8');

console.log(`\n[P1 rodada ${rodada}] Concluído. Resumo em docs/gauntlet/p1/rodada-${rodada}/resumo.md`);
for (const g of gates) {
	console.log(`  [${g.ok ? 'PASS' : 'FAIL'}] ${g.nome}`);
}

process.exit(todosPassaram ? 0 : 1);
