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

// Metas objetivas da Rodada 2 (sem afrouxar limites)
const META_DESVIO_TROCA_PX_FISICO = 0.5;
const META_PIXELMATCH_TROCA_PCT = 0.5;
const META_PULAR_MS = 300;
const META_PIXELMATCH_PULAR_PCT = 0.25;
const META_PIXELMATCH_REDUZIDO_PCT = 0.25;
// Meta explícita do briefing-r2 para Variante C: >= 85% piso, >= 85% quadro nos 3 formatos, sem sobreposição
const META_LEGIB_C_FRACAO_PISO = 0.85;
const META_LEGIB_C_FRACAO_QUADRO = 0.85;
const META_LEGIB_ALTURA_PX = 60;
// Meta de suavidade de contorno (0..0,6 s a 60 Hz): sem degrau súbito (> 12% entre quadros consecutivos de 1/60 s)
const META_CONTORNO_DEGRAU_MAX_PCT = 12.0;

const VIEWPORTS_TROCA = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr2', label: '1920×1080 dpr 2', width: 1920, height: 1080, dpr: 2, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];

const VIEWPORTS_FINAIS = [
	{ id: '1440x900', label: 'Paisagem 1440×900 (dpr 1)', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false, folha: true },
	{ id: '1920x1080', label: 'Paisagem 1920×1080 (dpr 1)', width: 1920, height: 1080, dpr: 1, isMobile: false, hasTouch: false, folha: false },
	{ id: '390x844', label: 'Retrato 390×844 (dpr 3)', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, folha: true },
];

const CANDIDATOS_ENQUADRAMENTO = [
	{ id: 1, nome: 'C1 (h=0,22 · 62°/76° · -8°)' },
	{ id: 2, nome: 'C2 (h=0,28 · 68°/80° · -7° · escolhido)' },
	{ id: 3, nome: 'C3 (h=0,30 · 74°/84° · -5,5°)' },
];

const argRodada = process.argv[2];
if (!argRodada || !/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/p1-rodada.mjs <numero-da-rodada>');
	process.exit(1);
}

const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'p1', `rodada-${rodada}`);
const capturasDir = path.join(outDir, 'capturas');
const enqDir = path.join(outDir, 'enquadramentos');
fs.mkdirSync(capturasDir, { recursive: true });
fs.mkdirSync(enqDir, { recursive: true });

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

/**
 * Conta pixels escuros de contorno (excluindo o miolo sólido da face preta do W):
 * um pixel escuro (lum < 95) só é excluído como miolo sólido se os 4 pontos a ±6 px
 * em cruz também forem pretos (lum < 45). Contornos de 1..6 px são capturados integralmente.
 */
async function contarPixelsContornoPngBuffer(pngBuf) {
	const { data, info } = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const w = info.width;
	const h = info.height;
	const lum = new Uint8Array(w * h);
	let escurosTotais = 0;

	for (let i = 0, p = 0; i < w * h; i++, p += 4) {
		const y = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
		lum[i] = y;
		if (y < 95) escurosTotais++;
	}

	const r = 6;
	let pixelsContorno = 0;
	for (let y = r; y < h - r; y++) {
		const rowOff = y * w;
		for (let x = r; x < w - r; x++) {
			const idx = rowOff + x;
			if (lum[idx] >= 95) continue;
			const ehMioloSolido =
				lum[idx - r] < 45 &&
				lum[idx + r] < 45 &&
				lum[idx - r * w] < 45 &&
				lum[idx + r * w] < 45;
			if (!ehMioloSolido) pixelsContorno++;
		}
	}

	return {
		pixelsContorno,
		escurosTotais,
		coberturaContornoPct: Number(((pixelsContorno / (w * h)) * 100).toFixed(4)),
	};
}

async function gerarFolhaContatoFormato(vp, capturasTempo, arquivoSaida, tituloExtra = ' — Variante C (padrão)') {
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

async function gerarPranchaEnquadramentos(itens, arquivoSaida) {
	const cellL = 420;
	const cellLH = 262;
	const cellP = 140;
	const cellPH = 262;
	const colW = cellL + 8 + cellP;
	const labelH = 28;
	const tituloH = 42;
	const pad = 16;
	const gap = 14;

	const contentW = itens.length * colW + (itens.length - 1) * gap;
	const totalW = pad * 2 + contentW;
	const totalH = pad * 2 + tituloH + gap + labelH + cellLH;

	const overlays = [
		{
			input: criarEtiquetaSvg(
				contentW,
				tituloH,
				`P1 Rodada ${rodada} — Comparação dos 3 candidatos de enquadramento (Variante C, t = 1,50 s)`,
				'#171717',
				'#FAFAF8',
				15,
			),
			left: pad,
			top: pad,
		},
	];

	for (let i = 0; i < itens.length; i++) {
		const it = itens[i];
		const x = pad + i * (colW + gap);
		const y = pad + tituloH + gap;
		overlays.push({
			input: criarEtiquetaSvg(colW, labelH, it.nome, it.id === 2 ? '#171717' : '#4A4A45', '#FAFAF8', 13),
			left: x,
			top: y,
		});
		const thumbL = await sharp(it.imgPaisagemAbs)
			.resize(cellL, cellLH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
			.png()
			.toBuffer();
		const thumbP = await sharp(it.imgRetratoAbs)
			.resize(cellP, cellPH, { fit: 'contain', background: { r: 235, g: 234, b: 230, alpha: 1 } })
			.png()
			.toBuffer();
		overlays.push({ input: thumbL, left: x, top: y + labelH });
		overlays.push({ input: thumbP, left: x + cellL + 8, top: y + labelH });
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
console.log(`[P1 rodada ${rodada}] 1/9 Rodando astro check e astro build...`);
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

console.log(`[P1 rodada ${rodada}] 2/9 Subindo astro preview isolado na porta ${PORTA}...`);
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
const legibilidadePorVariante = { c: {}, a: {}, b: {} };
const folhasContato = {};
const capturasFinaisC = {};
const capturasTopo = {};
const comparacaoEnquadramentos = [];
let pranchaEnquadramentosRel = null;
let contornoResumo = null;
let pularResumo = null;
let reduzidoResumo = null;
let erroGate = null;

try {
	const srvOk = await aguardarServidor(`${URL_BASE}${ROTA_P1}`);
	if (!srvOk) throw new Error(`astro preview não respondeu em ${URL_BASE}${ROTA_P1}`);

	const browser = await abrirNavegador();
	try {
		// === 3. Troca ortográfica → perspectiva em 1440×900 dpr1, 1920×1080 dpr2, 390×844 dpr3 ===
		console.log(`[P1 rodada ${rodada}] 3/9 Medindo troca ortográfica → perspectiva nos 3 viewports...`);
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
			const imgPersp = path.join(capturasDir, `troca-${vp.id}-persp.png`);
			await page.screenshot({ path: imgPersp });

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

		// === 4. Continuidade de pixels escuros de contorno (0 a 0,6 s a cada 1/60 s = 37 amostras) ===
		console.log(`[P1 rodada ${rodada}] 4/9 Medindo cobertura de pixels escuros de contorno (0..0,6 s @ 60 Hz)...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'contorno-60hz', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P1}?t=0&congelar&sem-ui`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });

			const serie = [];
			let degrauMaxPct = 0;
			let degrauMaxT = 0;
			for (let k = 0; k <= 36; k++) {
				const t = Number((k / 60).toFixed(4));
				await page.evaluate((tempo) => window.__wrP1.seek(tempo), t);
				await aguardar2Raf(page);
				const buf = await page.screenshot();
				const c = await contarPixelsContornoPngBuffer(buf);
				let deltaRelPct = 0;
				if (k > 0) {
					const ant = serie[k - 1].pixelsContorno;
					deltaRelPct = Number(((Math.abs(c.pixelsContorno - ant) / Math.max(ant, 1)) * 100).toFixed(2));
					if (deltaRelPct > degrauMaxPct) {
						degrauMaxPct = deltaRelPct;
						degrauMaxT = t;
					}
				}
				serie.push({ k, t, ...c, deltaRelPct });
			}
			await ctx.close();

			contornoResumo = {
				amostras: serie.length,
				intervaloS: '0..0,60 s (1/60 s)',
				limiteDegrauMaxPct: META_CONTORNO_DEGRAU_MAX_PCT,
				degrauMaxPct,
				degrauMaxEmT: degrauMaxT,
				pixelsInicio: serie[0].pixelsContorno,
				pixelsEm012s: serie[7].pixelsContorno,
				pixelsEm025s: serie[15].pixelsContorno,
				pixelsFim060s: serie[36].pixelsContorno,
				ok: degrauMaxPct <= META_CONTORNO_DEGRAU_MAX_PCT,
				serie,
			};
			console.log(
				`  contorno 60Hz: t0=${serie[0].pixelsContorno}px -> t0.12=${serie[7].pixelsContorno}px -> t0.25=${serie[15].pixelsContorno}px -> t0.60=${serie[36].pixelsContorno}px | degrauMax=${degrauMaxPct}% (t=${degrauMaxT}s) | ${contornoResumo.ok ? 'PASS' : 'FAIL'}`,
			);
		}

		// === 5. Telemetria, capturas nos 7 tempos (C padrão), folhas de contato e legibilidade das 3 variantes nos 3 formatos ===
		console.log(`[P1 rodada ${rodada}] 5/9 Coletando telemetria, capturas da Variante C e legibilidade (C, A, B) nos 3 formatos...`);
		const finaisPadraoPorVp = {};

		for (const vp of VIEWPORTS_FINAIS) {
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
			const temposParaEste = vp.folha ? TEMPOS_CAPTURA : [1.5];
			for (const t of temposParaEste) {
				await page.evaluate((tempo) => window.__wrP1.seek(tempo), t);
				await aguardar2Raf(page);
				const arq = path.join(capturasDir, `${vp.id}-t-${t.toFixed(2)}s.png`);
				await page.screenshot({ path: arq });
				capturasTempo[String(t)] = arq;
			}
			finaisPadraoPorVp[vp.id] = capturasTempo['1.5'];
			capturasFinaisC[vp.id] = path.relative(ROOT_DIR, capturasTempo['1.5']).replace(/\\/g, '/');

			// Legibilidade das 3 variantes (C julgada, A e B comparativas)
			for (const v of ['c', 'a', 'b']) {
				const leg = await page.evaluate((vari) => window.__wrP1.measureShadowLegibility(vari), v);
				legibilidadePorVariante[v][vp.id] = leg;
			}

			// Capturas finais comparativas de A e B em 1440×900 e 390×844
			if (vp.folha) {
				for (const v of ['a', 'b']) {
					await page.evaluate((vari) => {
						window.__wrP1.setVariant(vari);
						window.__wrP1.seek(1.5);
					}, v);
					await aguardar2Raf(page);
					const arqV = path.join(capturasDir, `${vp.id}-t-1.50s-variante-${v}.png`);
					await page.screenshot({ path: arqV });
				}
				await page.evaluate(() => {
					window.__wrP1.setVariant('c');
					window.__wrP1.seek(1.5);
				});

				const folhaPath = path.join(outDir, `folha-contato-${vp.id}.png`);
				folhasContato[vp.id] = await gerarFolhaContatoFormato(vp, capturasTempo, folhaPath);
			}

			const lc = legibilidadePorVariante.c[vp.id];
			console.log(
				`  ${vp.id.padEnd(9)} | folga=${tel.folgaMinimaSolidos} | W(C)=${(lc.w.fracaoNoPiso * 100).toFixed(1)}%p/${(lc.w.fracaoNoQuadro * 100).toFixed(1)}%q (${lc.w.alturaPx}px) | R(C)=${(lc.r.fracaoNoPiso * 100).toFixed(1)}%p/${(lc.r.fracaoNoQuadro * 100).toFixed(1)}%q (${lc.r.alturaPx}px) | ovlp=${lc.amostrasSobreposicaoWR}`,
			);
			await ctx.close();
		}

		// === 6. Comparação dos 3 candidatos de enquadramento (C1, C2, C3) em 1440×900 e 390×844 ===
		console.log(`[P1 rodada ${rodada}] 6/9 Capturando os 3 candidatos de enquadramento final...`);
		{
			const itensPrancha = [];
			for (const cand of CANDIDATOS_ENQUADRAMENTO) {
				const metricasCand = {};
				const imgsAbs = {};
				for (const vp of [VIEWPORTS_FINAIS[0], VIEWPORTS_FINAIS[2]]) {
					const ctx = await browser.newContext({
						viewport: { width: vp.width, height: vp.height },
						deviceScaleFactor: vp.dpr,
						isMobile: vp.isMobile,
						hasTouch: vp.hasTouch,
					});
					const page = await ctx.newPage();
					anexarColetaConsole(page, `enq-${cand.id}-${vp.id}`, consoleMensagens);
					await page.goto(`${URL_BASE}${ROTA_P1}?t=1.5&congelar&sem-ui&variante=c&enquadramento=${cand.id}`, {
						waitUntil: 'networkidle',
					});
					await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
					await aguardar2Raf(page);
					const leg = await page.evaluate(() => window.__wrP1.measureShadowLegibility('c'));
					metricasCand[vp.id] = leg;

					// Salva miniatura limpa e leve para referência direta em estado.md
					const rawBuf = await page.screenshot();
					const thumbPath = path.join(enqDir, `c${cand.id}-${vp.id}.png`);
					const targetW = vp.width > vp.height ? 480 : 216;
					await sharp(rawBuf).resize({ width: targetW }).png({ compressionLevel: 9 }).toFile(thumbPath);
					imgsAbs[vp.id] = thumbPath;
					await ctx.close();
				}
				const item = {
					id: cand.id,
					nome: cand.nome,
					imgPaisagem: path.relative(ROOT_DIR, imgsAbs['1440x900']).replace(/\\/g, '/'),
					imgRetrato: path.relative(ROOT_DIR, imgsAbs['390x844']).replace(/\\/g, '/'),
					metricas: metricasCand,
				};
				comparacaoEnquadramentos.push(item);
				itensPrancha.push({
					...item,
					imgPaisagemAbs: imgsAbs['1440x900'],
					imgRetratoAbs: imgsAbs['390x844'],
				});
			}
			pranchaEnquadramentosRel = await gerarPranchaEnquadramentos(
				itensPrancha,
				path.join(outDir, 'comparacao-enquadramentos.png'),
			);
		}

		// === 7. Captura em câmera de cima (topo) das 3 variantes ===
		console.log(`[P1 rodada ${rodada}] 7/9 Capturando câmera de cima (topo) das sombras no piso (C, A, B)...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'camera-topo', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P1}?t=1.5&congelar&sem-ui&camera=topo&variante=c`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			const topoC = path.join(outDir, 'topo-sombras-variante-c.png');
			await page.screenshot({ path: topoC });
			capturasTopo.varianteC = path.relative(ROOT_DIR, topoC).replace(/\\/g, '/');

			await page.evaluate(() => window.__wrP1.setVariant('a'));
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

		// === 8. Pular (desktop Esc + celular toque) ===
		console.log(`[P1 rodada ${rodada}] 8/9 Testando pular (≤ 300 ms + pixelmatch) em desktop e celular...`);
		{
			const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const pageDesk = await ctxDesk.newPage();
			anexarColetaConsole(pageDesk, 'pular-desktop', consoleMensagens);
			await pageDesk.goto(`${URL_BASE}${ROTA_P1}?sem-ui`, { waitUntil: 'networkidle' });
			await pageDesk.waitForFunction(() => document.documentElement.dataset.p1Pronto === '1', undefined, { timeout: 15000 });
			await pageDesk.waitForTimeout(550);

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

		// === 9. Movimento reduzido ===
		console.log(`[P1 rodada ${rodada}] 9/9 Verificando prefers-reduced-motion...`);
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
function avaliarLegibilidade(legPorVp, minPiso, minQuadro) {
	const itens = {};
	let todosOk = true;
	for (const [vpId, d] of Object.entries(legPorVp)) {
		const wOk =
			d.w.fracaoNoPiso >= minPiso &&
			d.w.fracaoNoQuadro >= minQuadro &&
			d.w.alturaPx >= META_LEGIB_ALTURA_PX &&
			d.w.vaoPrincipalAberto === true;
		const rOk =
			d.r.fracaoNoPiso >= minPiso &&
			d.r.fracaoNoQuadro >= minQuadro &&
			d.r.alturaPx >= META_LEGIB_ALTURA_PX &&
			d.r.vaoPrincipalAberto === true;
		const semToqueOk = d.letrasSemSobreposicao === true;
		const ok = wOk && rOk && semToqueOk;
		if (!ok) todosOk = false;
		itens[vpId] = { wOk, rOk, semToqueOk, ok };
	}
	return { ok: todosOk && Object.keys(legPorVp).length === VIEWPORTS_FINAIS.length, porViewport: itens };
}

const avalC = avaliarLegibilidade(legibilidadePorVariante.c, META_LEGIB_C_FRACAO_PISO, META_LEGIB_C_FRACAO_QUADRO);
const avalA = avaliarLegibilidade(legibilidadePorVariante.a, 0.6, 0.6);
const avalB = avaliarLegibilidade(legibilidadePorVariante.b, META_LEGIB_C_FRACAO_PISO, META_LEGIB_C_FRACAO_QUADRO);

const avisosWebgl = consoleMensagens.avisos.filter((a) => /webgl|three|shader|gl_/i.test(a.texto));
const consoleOk =
	consoleMensagens.erros.length === 0 &&
	consoleMensagens.pageErrors.length === 0 &&
	avisosWebgl.length === 0;

const trocaOk = trocaProjecao.length === VIEWPORTS_TROCA.length && trocaProjecao.every((x) => x.ok);
const telemetriaOk =
	Object.keys(telemetriaPorVp).length === VIEWPORTS_FINAIS.length &&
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

// Variante C é a julgada no gate (A e B registradas como comparativo informativo)
const gates = [
	{ id: 'build', nome: 'astro check e astro build sem erros', ok: checkRes.ok && buildRes.ok },
	{ id: 'troca', nome: 'Troca ortográfica → perspectiva (≤ 0,5 px físico + pixelmatch)', ok: trocaOk },
	{ id: 'contorno', nome: `Continuidade do contorno 0..0,6 s @ 60 Hz (degrau máx. ≤ ${META_CONTORNO_DEGRAU_MAX_PCT}%)`, ok: Boolean(contornoResumo?.ok) },
	{ id: 'telemetria', nome: 'Telemetria (≥ 180 amostras: yaw/roll/pitch/fov/folga/continuidade/HLR)', ok: telemetriaOk },
	{ id: 'legibilidade-c', nome: 'Legibilidade Variante C (padrão): ≥85% piso/quadro em 3 formatos, sem toque', ok: avalC.ok },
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
	contornoResumo,
	telemetriaPorVp,
	legibilidadePorVariante,
	avaliacaoLegibilidade: { c: avalC, a: avalA, b: avalB },
	comparacaoEnquadramentos,
	pranchaEnquadramentos: pranchaEnquadramentosRel,
	pularResumo,
	reduzidoResumo,
	folhasContato,
	capturasFinaisC,
	capturasTopo,
	consoleMensagens: {
		erros: consoleMensagens.erros,
		pageErrors: consoleMensagens.pageErrors,
		avisosWebgl,
		totalAvisosOutros: consoleMensagens.avisos.length - avisosWebgl.length,
	},
};

fs.writeFileSync(path.join(outDir, 'metricas.json'), `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

const tabelaVariante = (titulo, variKey, aval) => [
	`### ${titulo}`,
	'',
	'| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Sobrep. W∩R | Piso tela | Porta / Janela | Status |',
	'|---|---|---:|---:|---:|---|---:|---:|---|---|',
	...Object.entries(legibilidadePorVariante[variKey]).flatMap(([vpId, d]) => {
		const av = aval.porViewport[vpId];
		return [
			`| ${vpId} | W | ${(d.w.fracaoNoPiso * 100).toFixed(1)}% | ${(d.w.fracaoNoQuadro * 100).toFixed(1)}% | ${d.w.alturaPx} px | ${d.w.vaoPrincipalAberto ? 'sim' : 'NÃO'} | ${d.amostrasSobreposicaoWR} | ${(d.fracaoPisoTelaVertical * 100).toFixed(1)}% | ${Math.round(d.fracaoPortaVisivel * 100)}% / ${Math.round(d.fracaoJanelaVisivel * 100)}% | ${av?.wOk && av?.semToqueOk ? 'PASS' : 'FAIL'} |`,
			`| ${vpId} | R | ${(d.r.fracaoNoPiso * 100).toFixed(1)}% | ${(d.r.fracaoNoQuadro * 100).toFixed(1)}% | ${d.r.alturaPx} px | ${d.r.vaoPrincipalAberto ? 'sim' : 'NÃO'} | ${d.amostrasSobreposicaoWR} | ${(d.fracaoPisoTelaVertical * 100).toFixed(1)}% | ${Math.round(d.fracaoPortaVisivel * 100)}% / ${Math.round(d.fracaoJanelaVisivel * 100)}% | ${av?.rOk && av?.semToqueOk ? 'PASS' : 'FAIL'} |`,
		];
	}),
	'',
];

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
	'## Continuidade do contorno (0 a 0,60 s @ 60 Hz, 37 amostras)',
	'',
	`- Pixels de contorno: t=0,00 s → \`${contornoResumo?.pixelsInicio}\` px | t=0,12 s → \`${contornoResumo?.pixelsEm012s}\` px | t=0,25 s → \`${contornoResumo?.pixelsEm025s}\` px | t=0,60 s → \`${contornoResumo?.pixelsFim060s}\` px`,
	`- Maior degrau entre quadros consecutivos de 1/60 s: **${contornoResumo?.degrauMaxPct}%** (em t=${contornoResumo?.degrauMaxEmT} s; limite ≤ ${META_CONTORNO_DEGRAU_MAX_PCT}%) → **${contornoResumo?.ok ? 'PASS' : 'FAIL'}**`,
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
	'## Legibilidade das sombras no piso (t = 1,5 s — 3 variantes)',
	'',
	...tabelaVariante('Variante C — Sombra coreografada oblíqua (PADRÃO JULGADO)', 'c', avalC),
	...tabelaVariante('Variante A — 1 sol real físico (comparativo)', 'a', avalA),
	...tabelaVariante('Variante B — Sombra desenhada alinhada à tela (comparativo)', 'b', avalB),
	'## Pular e movimento reduzido',
	'',
	`- Pular desktop (Esc): ${pularResumo?.desktopEscape?.duracaoInternaMs} ms (wall ${pularResumo?.desktopEscape?.duracaoWallMs} ms), diff vs final = ${pularResumo?.desktopEscape?.pixelmatchPct}% → **${pularResumo?.desktopEscape?.ok ? 'PASS' : 'FAIL'}**`,
	`- Pular celular (toque): ${pularResumo?.mobileToque?.duracaoInternaMs} ms (wall ${pularResumo?.mobileToque?.duracaoWallMs} ms), diff vs final = ${pularResumo?.mobileToque?.pixelmatchPct}% → **${pularResumo?.mobileToque?.ok ? 'PASS' : 'FAIL'}**`,
	`- Movimento reduzido: detectado=${reduzidoResumo?.movimentoReduzidoDetectado}, câmera moveu=${reduzidoResumo?.cameraMoveuEmReduzido}, diff vs final = ${reduzidoResumo?.pixelmatchVsFinalPct}% → **${reduzidoResumo?.ok ? 'PASS' : 'FAIL'}**`,
	'',
	'## Artefatos visuais',
	'',
	`- Folha de contato 1440×900 (Variante C): \`${folhasContato['1440x900'] ?? '-'}\``,
	`- Folha de contato 390×844 (Variante C): \`${folhasContato['390x844'] ?? '-'}\``,
	`- Capturas finais C: \`${capturasFinaisC['1440x900']}\`, \`${capturasFinaisC['1920x1080']}\`, \`${capturasFinaisC['390x844']}\``,
	`- Câmera de cima: \`${capturasTopo.varianteC}\` (C), \`${capturasTopo.solReal}\` (A), \`${capturasTopo.varianteB}\` (B)`,
	`- Comparação dos 3 enquadramentos: \`${pranchaEnquadramentosRel}\``,
	`- Console: ${consoleMensagens.erros.length} erro(s), ${consoleMensagens.pageErrors.length} pageerror(s), ${avisosWebgl.length} aviso(s) WebGL`,
];

fs.writeFileSync(path.join(outDir, 'resumo.md'), `${linhasMd.join('\n')}\n`, 'utf8');

console.log(`\n[P1 rodada ${rodada}] Concluído. Resumo em docs/gauntlet/p1/rodada-${rodada}/resumo.md`);
for (const g of gates) {
	console.log(`  [${g.ok ? 'PASS' : 'FAIL'}] ${g.nome}`);
}

process.exit(todosPassaram ? 0 : 1);
