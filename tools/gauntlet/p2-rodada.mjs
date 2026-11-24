import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = 4408;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const ROTA_P2 = '/prototipo-p2';
const ROTA_P1 = '/prototipo-p1';

// Metas objetivas do briefing P2
const META_PAISAGEM_PRINCIPAL_VIDRO_PX = 200;
const META_PAISAGEM_MIN_VIDRO_PX = 120;
const META_RETRATO_PRINCIPAL_VIDRO_PX = 120;
const META_OCLUSAO_MAX = 0.15;
const META_PASSAGEM_MIN_M = 1.2;
const META_MANCHAS_WR_MIN = 0.6;
const META_FOLGA_VIAGEM_MIN_M = 0.25;
const META_DRAW_CALLS_MAX = 120;
const META_CUSTO_PIORA_MAX_PCT = 30.0;
const META_LUMINANCIA_MIN_SRGB = 105.0;
const META_TAMANHO_DIR_MAX_MB = 10.0;

const COMPOSICOES = [
	{ id: 'a', nome: 'A — Arco' },
	{ id: 'b', nome: 'B — Primeiro plano' },
	{ id: 'c', nome: 'C — Caminho até a porta' },
];

const OBRAS_LANCAMENTO = ['tracefarm', 'pde', 'setac2', 'clipes'];

const argRodada = process.argv[2];
if (!argRodada || !/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/p2-rodada.mjs <numero-da-rodada>');
	process.exit(1);
}

const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'p2', `rodada-${rodada}`);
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

async function aguardar2Raf(page) {
	await page.evaluate(
		() =>
			new Promise((resolve) => {
				requestAnimationFrame(() => requestAnimationFrame(resolve));
			}),
	);
}

async function capturarPngCompacto(page, destinoPath) {
	const buf = await page.screenshot({ type: 'png' });
	await sharp(buf).png({ compressionLevel: 9, effort: 8, adaptiveFiltering: true }).toFile(destinoPath);
	return buf;
}

function lumSrgb(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function medirLuminanciaObrasNoPng(pngBuf, dpr, obrasMetricas) {
	const { data, info } = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const w = info.width;
	const h = info.height;
	const resultado = {};

	for (const obra of obrasMetricas) {
		const pts = obra.pontosAmostraTela ?? [];
		const vals = [];
		for (const [cx, cy] of pts) {
			const px = Math.min(w - 1, Math.max(0, Math.round(cx * dpr)));
			const py = Math.min(h - 1, Math.max(0, Math.round(cy * dpr)));
			const off = (py * w + px) * 4;
			const l = lumSrgb(data[off], data[off + 1], data[off + 2]);
			vals.push(l);
		}
		if (vals.length === 0) {
			resultado[obra.id] = { mediaSrgb: null, p10Srgb: null, p90Srgb: null, n: 0, precisaLuzPropria: false };
			continue;
		}
		vals.sort((a, b) => a - b);
		const media = vals.reduce((s, v) => s + v, 0) / vals.length;
		const p10 = vals[Math.floor((vals.length - 1) * 0.1)];
		const p90 = vals[Math.floor((vals.length - 1) * 0.9)];
		// Precisa de luz própria se está predominantemente na sombra (sol direto < 35% ou luminância média < 145 sRGB)
		const precisaLuzPropria = media < 150 || obra.fracaoSolDiretoGeo < 0.35;
		resultado[obra.id] = {
			mediaSrgb: Number(media.toFixed(1)),
			p10Srgb: Number(p10.toFixed(1)),
			p90Srgb: Number(p90.toFixed(1)),
			n: vals.length,
			solDiretoGeoPct: Math.round((obra.fracaoSolDiretoGeo ?? 0) * 100),
			precisaLuzPropria,
		};
	}
	return resultado;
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
			<text x="12" y="${Math.round(altura * 0.68)}" font-family="Segoe UI, system-ui, sans-serif" font-size="${fontSize}" font-weight="600" fill="${cor}">${escaparXml(texto)}</text>
		</svg>`,
	);
}

/**
 * Gera docs/gauntlet/p2/rodada-1/folha-comparacao.png com as três composições lado a lado
 * (paisagem 1440×900, retrato 390×844 e planta vista de cima), rotuladas, para o dono ver de uma vez.
 */
async function gerarFolhaComparacao(itens, arquivoSaida) {
	const colW = 540;
	const landH = 338; // 540 × 338 (16:10)
	const subH = 260;
	const portW = Math.round((390 / 844) * subH); // 120
	const gapMini = 10;
	const planW = colW - portW - gapMini; // 410
	const planH = subH;
	const tituloH = 46;
	const colHeaderH = 32;
	const subHeaderH = 24;
	const pad = 18;
	const gapCol = 16;

	const contentW = itens.length * colW + (itens.length - 1) * gapCol;
	const totalW = pad * 2 + contentW;
	const totalH =
		pad * 2 + tituloH + 12 + colHeaderH + subHeaderH + landH + 10 + subHeaderH + subH;

	const overlays = [
		{
			input: criarEtiquetaSvg(
				contentW,
				tituloH,
				`P2 Rodada ${rodada} — Comparação das 3 Composições do Quarto (A · B · C) — Paisagem 1440×900 · Retrato 390×844 · Planta`,
				'#171717',
				'#FAFAF8',
				16,
			),
			left: pad,
			top: pad,
		},
	];

	for (let i = 0; i < itens.length; i++) {
		const it = itens[i];
		const x = pad + i * (colW + gapCol);
		const yTop = pad + tituloH + 12;

		overlays.push({
			input: criarEtiquetaSvg(
				colW,
				colHeaderH,
				`${it.nome}  |  TF: ${it.tfLandPx}px (L) / ${it.tfPortPx}px (R)  |  Pass.: ${it.passMinM}m`,
				'#232320',
				'#FAFAF8',
				13,
			),
			left: x,
			top: yTop,
		});

		overlays.push({
			input: criarEtiquetaSvg(colW, subHeaderH, 'Chegada paisagem (1440×900 · 4 Obras)', '#E6E5E0', '#171717', 11),
			left: x,
			top: yTop + colHeaderH,
		});

		const imgLand = await sharp(it.imgLand)
			.resize(colW, landH, { fit: 'cover' })
			.png()
			.toBuffer();
		overlays.push({ input: imgLand, left: x, top: yTop + colHeaderH + subHeaderH });

		const ySub = yTop + colHeaderH + subHeaderH + landH + 10;
		overlays.push({
			input: criarEtiquetaSvg(portW, subHeaderH, 'Retrato (390×844)', '#E6E5E0', '#171717', 11),
			left: x,
			top: ySub,
		});
		overlays.push({
			input: criarEtiquetaSvg(planW, subHeaderH, 'Planta vista de cima (4 Obras)', '#E6E5E0', '#171717', 11),
			left: x + portW + gapMini,
			top: ySub,
		});

		const imgPort = await sharp(it.imgPort)
			.resize(portW, subH, { fit: 'cover' })
			.png()
			.toBuffer();
		const imgPlan = await sharp(it.imgPlan)
			.resize(planW, planH, { fit: 'contain', background: { r: 245, g: 244, b: 240, alpha: 1 } })
			.png()
			.toBuffer();

		overlays.push({ input: imgPort, left: x, top: ySub + subHeaderH });
		overlays.push({ input: imgPlan, left: x + portW + gapMini, top: ySub + subHeaderH });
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
		.png({ compressionLevel: 9, effort: 8 })
		.toFile(arquivoSaida);
}

function somarTamanhoPastaBytes(dir) {
	let total = 0;
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, ent.name);
		if (ent.isDirectory()) total += somarTamanhoPastaBytes(p);
		else total += fs.statSync(p).size;
	}
	return total;
}

// === 1. astro check & astro build ===
console.log(`[P2 rodada ${rodada}] 1/8 Rodando astro check e astro build...`);
const checkRes = rodarComandoRaiz('npx', ['astro', 'check']);
const buildRes = checkRes.ok
	? rodarComandoRaiz('npx', ['astro', 'build'])
	: { comando: 'npx astro build', exitCode: 1, ok: false, duracaoMs: 0, stdout: '', stderr: 'Ignorado pois astro check falhou.' };
console.log(`  astro check: ${checkRes.ok ? 'OK' : 'FALHOU'} (${checkRes.duracaoMs} ms)`);
console.log(`  astro build: ${buildRes.ok ? 'OK' : 'FALHOU'} (${buildRes.duracaoMs} ms)`);

if (!checkRes.ok || !buildRes.ok) {
	console.error(checkRes.stderr || checkRes.stdout);
	console.error(buildRes.stderr || buildRes.stdout);
	process.exit(1);
}

// === 2. Subir astro preview isolado na porta 4408 ===
if (await servidorRespondendo(URL_BASE)) {
	console.error(`Porta ${PORTA} já está ocupada! Encerre o processo anterior antes de rodar o gate.`);
	process.exit(1);
}

console.log(`[P2 rodada ${rodada}] 2/8 Subindo astro preview isolado em ${URL_BASE}...`);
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
const resultadosComp = {};
const comparacaoBases = {};
let navegacaoInterativaResumo = null;
let sabotagemResumo = null;
let custoResumo = null;
let reduzidoResumo = null;
let entradaPularResumo = null;
let erroGate = null;

try {
	const srvOk = await aguardarServidor(`${URL_BASE}${ROTA_P2}`);
	if (!srvOk) throw new Error(`astro preview não respondeu em ${URL_BASE}${ROTA_P2}`);

	const browser = await abrirNavegador();
	try {
		// === 3. Capturas e medições em Paisagem (1440×900) para A, B e C ===
		console.log(`[P2 rodada ${rodada}] 3/8 Medindo e capturando paisagem (1440×900) + planta + obras aproximadas...`);
		{
			const ctx = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'paisagem-1440', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P2}?comp=a&sem-entrada&limpo`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p2Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			for (const comp of COMPOSICOES) {
				await page.evaluate((id) => {
					window.__wrP2.setCameraTopo(false);
					window.__wrP2.setSabotagem('nenhuma');
					window.__wrP2.setBase('pedestal');
					window.__wrP2.setFuturas(false);
					window.__wrP2.setComp(id);
				}, comp.id);
				await page.evaluate(() => window.__wrP2.voltarAoQuarto(true));
				await aguardar2Raf(page);

				// Chegada 4 Obras (1440×900)
				const met4 = await page.evaluate(() => window.__wrP2.medirChegada());
				const path4 = path.join(capturasDir, `comp-${comp.id}-chegada-4-1440.png`);
				const buf4 = await capturarPngCompacto(page, path4);
				const lum4 = await medirLuminanciaObrasNoPng(buf4, 1, met4.obras);

				// Comparação base baixa na chegada (só captura para A e B para referência visual + métricas para todas)
				await page.evaluate(() => window.__wrP2.setBase('baixa'));
				await aguardar2Raf(page);
				const metBaixa = await page.evaluate(() => window.__wrP2.medirChegada());
				let pathBaixa = null;
				if (comp.id === 'a' || comp.id === 'b') {
					pathBaixa = path.join(capturasDir, `comp-${comp.id}-base-baixa-1440.png`);
					await capturarPngCompacto(page, pathBaixa);
				}
				comparacaoBases[comp.id] = {
					pedestalTfPx: met4.obras.find((o) => o.principal)?.alturaVidroPx ?? 0,
					baixaTfPx: metBaixa.obras.find((o) => o.principal)?.alturaVidroPx ?? 0,
					baixaMinPx: Math.min(...metBaixa.obras.map((o) => o.alturaVidroPx)),
					baixaMaxOclusao: Math.max(...metBaixa.obras.map((o) => o.fracaoCobertaPorOutras)),
					pathBaixa: pathBaixa ? path.relative(ROOT_DIR, pathBaixa).replace(/\\/g, '/') : null,
				};

				// Volta para pedestal e mede 7 Vitrines
				await page.evaluate(() => {
					window.__wrP2.setBase('pedestal');
					window.__wrP2.setFuturas(true);
				});
				await aguardar2Raf(page);
				const met7 = await page.evaluate(() => window.__wrP2.medirChegada());
				const path7 = path.join(capturasDir, `comp-${comp.id}-chegada-7-1440.png`);
				await capturarPngCompacto(page, path7);

				// Planta vista de cima (7 e 4)
				await page.evaluate(() => window.__wrP2.setCameraTopo(true));
				await aguardar2Raf(page);
				const pathPlanta7 = path.join(capturasDir, `comp-${comp.id}-planta-7.png`);
				await capturarPngCompacto(page, pathPlanta7);

				await page.evaluate(() => window.__wrP2.setFuturas(false));
				await aguardar2Raf(page);
				const pathPlanta4 = path.join(capturasDir, `comp-${comp.id}-planta-4.png`);
				await capturarPngCompacto(page, pathPlanta4);

				await page.evaluate(() => window.__wrP2.setCameraTopo(false));
				await aguardar2Raf(page);

				// Telemetria de TODAS as viagens (4 Obras e 7 Vitrines) + interrupção
				const viagens4 = await page.evaluate(() => window.__wrP2.amostrarTodasViagens());
				const interrupcao = await page.evaluate(() =>
					window.__wrP2.testarInterrupcao('tracefarm', 'setac2'),
				);

				await page.evaluate(() => window.__wrP2.setFuturas(true));
				await aguardar2Raf(page);
				const viagens7 = await page.evaluate(() => window.__wrP2.amostrarTodasViagens());
				await page.evaluate(() => window.__wrP2.setFuturas(false));
				await aguardar2Raf(page);

				// Aproximação de cada Obra em 1440×900 (captura + medição de enquadramento)
				const enquadramentos1440 = {};
				const capturasObras1440 = {};
				for (const obraId of OBRAS_LANCAMENTO) {
					await page.evaluate((id) => window.__wrP2.irParaObra(id, true), obraId);
					await aguardar2Raf(page);
					const enq = await page.evaluate(() => window.__wrP2.medirEnquadramentoAtual());
					const pObra = path.join(capturasDir, `comp-${comp.id}-obra-${obraId}-1440.png`);
					await capturarPngCompacto(page, pObra);
					enquadramentos1440[obraId] = enq;
					capturasObras1440[obraId] = path.relative(ROOT_DIR, pObra).replace(/\\/g, '/');
				}

				resultadosComp[comp.id] = {
					id: comp.id,
					nome: comp.nome,
					paisagem4: met4,
					luminancia4: lum4,
					paisagem7: met7,
					viagens4,
					viagens7,
					interrupcao,
					enquadramentos1440,
					capturas: {
						chegada4Land: path4,
						chegada7Land: path7,
						planta4: pathPlanta4,
						planta7: pathPlanta7,
						obras1440: capturasObras1440,
					},
				};

				const tf = met4.obras.find((o) => o.principal);
				const minPx = Math.min(...met4.obras.map((o) => o.alturaVidroPx));
				const maxOc = Math.max(...met4.obras.map((o) => o.fracaoCobertaPorOutras));
				console.log(
					`  Comp ${comp.id.toUpperCase()} (1440): TF=${tf?.alturaVidroPx}px min=${minPx}px maxOcl=${(maxOc * 100).toFixed(1)}% pass4=${met4.passagemMinimaMetros}m pass7=${met7.passagemMinimaMetros}m manchasWR=${(met4.manchasWRVisiveisFrac * 100).toFixed(1)}% calls4=${met4.drawCalls} calls7=${met7.drawCalls} folgaViag=${viagens4.folgaMinimaGlobalMetros}m`,
				);
			}
			await ctx.close();
		}

		// === 4. Capturas e medições em Retrato (390×844) para A, B e C ===
		console.log(`[P2 rodada ${rodada}] 4/8 Medindo e capturando retrato (390×844) + obras aproximadas + alvos >= 44px...`);
		{
			const ctx = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 1,
				isMobile: true,
				hasTouch: true,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'retrato-390', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P2}?comp=a&sem-entrada&limpo`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p2Pronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			// Verifica acessibilidade móvel: touch-action pinch-zoom, meta viewport sem user-scalable=no,
			// nome da Obra enquadrada visível e botões >= 44px
			const checagemMovel = await page.evaluate(() => {
				const meta = document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
				const palco = document.querySelector('[data-p2-palco]');
				const touchAction = palco ? getComputedStyle(palco).touchAction : '';
				const nomeEl = document.querySelector('[data-p2-nome-enquadrada]');
				const nomeVisivel = Boolean(nomeEl && nomeEl.textContent?.trim() && nomeEl.getBoundingClientRect().height > 0);
				const botoesVisiveis = Array.from(document.querySelectorAll('button')).filter((b) => {
					const r = b.getBoundingClientRect();
					return r.width > 0 && r.height > 0;
				});
				const minAlvoPx = Math.min(
					...botoesVisiveis.map((b) => {
						const r = b.getBoundingClientRect();
						return Math.min(r.width, r.height);
					}),
				);
				return {
					metaSemUserScalableNo: !/user-scalable\s*=\s*no/i.test(meta),
					touchAction,
					pincaPreservada: touchAction.includes('pinch-zoom'),
					nomeEnquadradaVisivel: nomeVisivel,
					nomeTexto: nomeEl?.textContent?.trim() ?? '',
					minAlvoPx: Number(minAlvoPx.toFixed(1)),
					alvos44pxOk: minAlvoPx >= 44,
				};
			});

			for (const comp of COMPOSICOES) {
				await page.evaluate((id) => {
					window.__wrP2.setCameraTopo(false);
					window.__wrP2.setSabotagem('nenhuma');
					window.__wrP2.setBase('pedestal');
					window.__wrP2.setFuturas(false);
					window.__wrP2.setComp(id);
				}, comp.id);
				await page.evaluate(() => window.__wrP2.voltarAoQuarto(true));
				await aguardar2Raf(page);

				const met4 = await page.evaluate(() => window.__wrP2.medirChegada());
				const path4 = path.join(capturasDir, `comp-${comp.id}-chegada-4-390.png`);
				await capturarPngCompacto(page, path4);

				await page.evaluate(() => window.__wrP2.setFuturas(true));
				await aguardar2Raf(page);
				const met7 = await page.evaluate(() => window.__wrP2.medirChegada());
				const path7 = path.join(capturasDir, `comp-${comp.id}-chegada-7-390.png`);
				await capturarPngCompacto(page, path7);

				await page.evaluate(() => window.__wrP2.setFuturas(false));
				await aguardar2Raf(page);

				const enquadramentos390 = {};
				const capturasObras390 = {};
				for (const obraId of OBRAS_LANCAMENTO) {
					await page.evaluate((id) => window.__wrP2.irParaObra(id, true), obraId);
					await aguardar2Raf(page);
					const enq = await page.evaluate(() => window.__wrP2.medirEnquadramentoAtual());
					const pObra = path.join(capturasDir, `comp-${comp.id}-obra-${obraId}-390.png`);
					await capturarPngCompacto(page, pObra);
					enquadramentos390[obraId] = enq;
					capturasObras390[obraId] = path.relative(ROOT_DIR, pObra).replace(/\\/g, '/');
				}

				resultadosComp[comp.id].retrato4 = met4;
				resultadosComp[comp.id].retrato7 = met7;
				resultadosComp[comp.id].enquadramentos390 = enquadramentos390;
				resultadosComp[comp.id].checagemMovel = checagemMovel;
				resultadosComp[comp.id].capturas.chegada4Port = path4;
				resultadosComp[comp.id].capturas.chegada7Port = path7;
				resultadosComp[comp.id].capturas.obras390 = capturasObras390;

				const tf = met4.obras.find((o) => o.principal);
				const outrasVis = met4.obras.filter((o) => !o.principal && o.parcialmenteNoQuadro).length;
				console.log(
					`  Comp ${comp.id.toUpperCase()} (390):  TF=${tf?.alturaVidroPx}px inteira=${tf?.inteiraNoQuadro} outrasParciais=${outrasVis} movelAlvos=${checagemMovel.minAlvoPx}px`,
				);
			}
			await ctx.close();
		}

		// === 5. Testes de navegação interativa (painel, ?limpo, porta, roda, Esc, history.back, entrada + pular, reduzido) ===
		console.log(`[P2 rodada ${rodada}] 5/8 Testando navegação interativa, histórico, porta, entrada/pular e movimento reduzido...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'interacao-desktop', consoleMensagens);

			// 5a. Entrada P1 toca ao carregar e clique pula imediatamente
			await page.goto(`${URL_BASE}${ROTA_P2}?comp=a`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p2Pronto === '1', undefined, { timeout: 15000 });
			const antesPular = await page.evaluate(() => window.__wrP2.getState().entradaConcluida);
			await page.waitForTimeout(480);
			await page.mouse.click(720, 450);
			await page.waitForFunction(() => window.__wrP2.getState().entradaConcluida === true, undefined, { timeout: 2500 });
			await aguardar2Raf(page);
			const painelVisivelSemLimpo = await page.evaluate(() => !document.querySelector('[data-p2-painel]')?.hidden);

			entradaPularResumo = {
				entradaIniciouNaoConcluida: antesPular === false,
				pulouComCliqueOk: true,
				painelVisivelPadrao: painelVisivelSemLimpo,
				ok: antesPular === false && painelVisivelSemLimpo,
			};

			// 5b. Alternar painel A -> B -> C, 4 -> 7, pedestal -> baixa sem recarregar
			const navCountAntes = await page.evaluate(() => performance.getEntriesByType('navigation').length);
			await page.click('[data-p2-comp="b"]');
			await page.click('[data-p2-futuras]');
			await page.click('[data-p2-base]');
			const stPainel = await page.evaluate(() => window.__wrP2.getState());
			const navCountDepois = await page.evaluate(() => performance.getEntriesByType('navigation').length);
			const painelSemReloadOk =
				stPainel.comp === 'b' &&
				stPainel.futuras === true &&
				stPainel.base === 'baixa' &&
				navCountAntes === navCountDepois;

			// Restaura padrão A / 4 / pedestal
			await page.click('[data-p2-comp="a"]');
			await page.click('[data-p2-futuras]');
			await page.click('[data-p2-base]');

			// 5c. Menu de Obras em HTML leva direto à Obra + Voltar via botão + Esc + history.back
			await page.click('[data-p2-menu-lista] button[data-obra-id="pde"]');
			await page.waitForFunction(() => !window.__wrP2.getState().emViagem && window.__wrP2.getState().obraAtual === 'pde', undefined, { timeout: 6000 });
			const urlNaObra = page.url();
			await page.keyboard.press('Escape');
			await page.waitForFunction(() => !window.__wrP2.getState().emViagem && window.__wrP2.getState().nivel === 'quarto', undefined, { timeout: 6000 });
			const voltouEscOk = await page.evaluate(() => window.__wrP2.getState().nivel === 'quarto');

			// Vai por clique no Menu e testa history.back()
			await page.click('[data-p2-menu-lista] button[data-obra-id="clipes"]');
			await page.waitForFunction(() => !window.__wrP2.getState().emViagem && window.__wrP2.getState().obraAtual === 'clipes', undefined, { timeout: 6000 });
			await page.goBack();
			await page.waitForFunction(() => !window.__wrP2.getState().emViagem && window.__wrP2.getState().nivel === 'quarto', undefined, { timeout: 6000 });
			const voltouBrowserOk = await page.evaluate(() => window.__wrP2.getState().nivel === 'quarto');

			// 5d. Roda do mouse: 1 gesto = 1 Obra (trava até assentar mesmo com 2 eventos rápidos)
			await page.waitForTimeout(240);
			await page.mouse.move(720, 450);
			await page.mouse.wheel(0, 140);
			await page.mouse.wheel(0, 140);
			await page.waitForFunction(() => !window.__wrP2.getState().emViagem && window.__wrP2.getState().obraAtual !== null, undefined, { timeout: 6000 });
			const obraAposRodaDupla = await page.evaluate(() => window.__wrP2.getState().obraAtual);
			const rodaTrava1ObraOk = obraAposRodaDupla === 'tracefarm';

			// 5e. Botão Voltar sempre no mesmo lugar
			await page.click('[data-p2-voltar]');
			await page.waitForFunction(() => !window.__wrP2.getState().emViagem && window.__wrP2.getState().nivel === 'quarto', undefined, { timeout: 6000 });
			const voltouBotaoOk = await page.evaluate(() => window.__wrP2.getState().nivel === 'quarto');

			// 5f. Arrastar olha em volta dentro dos limites (±35°, ±10°)
			await page.mouse.move(720, 450);
			await page.mouse.down();
			await page.mouse.move(1020, 380, { steps: 10 });
			await page.mouse.up();
			await page.waitForTimeout(350);
			const olharPos = await page.evaluate(() => {
				const s = window.__wrP2.getState();
				return { yaw: s.yawOffsetGraus, pitch: s.pitchOffsetGraus };
			});
			const olharOk = Math.abs(olharPos.yaw) > 2 && Math.abs(olharPos.yaw) <= 35.1 && Math.abs(olharPos.pitch) <= 10.1;

			// 5g. Porta reage (fresta de luz) mas não leva a lugar nenhum
			await page.evaluate(() => window.__wrP2.setDoorHover(true));
			const stPorta = await page.evaluate(() => window.__wrP2.getState());
			const portaOk = stPorta.portaHover === true && stPorta.nivel === 'quarto';

			// 5h. ?limpo esconde o painel
			await page.goto(`${URL_BASE}${ROTA_P2}?comp=a&sem-entrada&limpo`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p2Pronto === '1', undefined, { timeout: 15000 });
			const limpoEscondePainelOk = await page.evaluate(() => document.querySelector('[data-p2-painel]')?.hidden === true);

			navegacaoInterativaResumo = {
				painelSemReloadOk,
				urlContemObra: urlNaObra.includes('obra=pde'),
				voltouEscOk,
				voltouBrowserOk,
				voltouBotaoOk,
				rodaTrava1ObraOk,
				obraAposRodaDupla,
				olharPos,
				olharOk,
				portaOk,
				limpoEscondePainelOk,
				ok:
					painelSemReloadOk &&
					urlNaObra.includes('obra=pde') &&
					voltouEscOk &&
					voltouBrowserOk &&
					voltouBotaoOk &&
					rodaTrava1ObraOk &&
					olharOk &&
					portaOk &&
					limpoEscondePainelOk,
			};
			await ctx.close();

			// 5i. Movimento reduzido: sem viagem de câmera, troca por esmaecimento
			const ctxRed = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
				reducedMotion: 'reduce',
			});
			const pageRed = await ctxRed.newPage();
			anexarColetaConsole(pageRed, 'movimento-reduzido', consoleMensagens);
			await pageRed.goto(`${URL_BASE}${ROTA_P2}?comp=a&limpo`, { waitUntil: 'networkidle' });
			await pageRed.waitForFunction(() => window.__wrP2.getState().entradaConcluida === true, undefined, { timeout: 4000 });
			await pageRed.evaluate(() => window.__wrP2.irParaObra('setac2', false));
			const stRed = await pageRed.evaluate(() => window.__wrP2.getState());
			reduzidoResumo = {
				detectado: stRed.movimentoReduzido,
				cameraMoveuEmReduzido: stRed.cameraMoveuEmReduzido,
				chegouNaObra: stRed.obraAtual === 'setac2',
				ok: stRed.movimentoReduzido && !stRed.cameraMoveuEmReduzido && stRed.obraAtual === 'setac2',
			};
			await ctxRed.close();
		}

		// === 6. Prova negativa: SABOTAGEM (oclusão > 15% e colisão < 0,25 m DEVEM DAR FAIL!) ===
		console.log(`[P2 rodada ${rodada}] 6/8 Provando que o gate reprova (sabotagem de oclusão e de colisão)...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'sabotagem', consoleMensagens);
			await page.goto(`${URL_BASE}${ROTA_P2}?comp=a&sem-entrada&limpo`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.p2Pronto === '1', undefined, { timeout: 15000 });

			// Sabotagem 1: uma Vitrine escondida atrás da outra
			await page.evaluate(() => window.__wrP2.setSabotagem('oclusao'));
			await aguardar2Raf(page);
			const metSabOcl = await page.evaluate(() => window.__wrP2.medirChegada());
			const maxOclSab = Math.max(...metSabOcl.obras.map((o) => o.fracaoCobertaPorOutras));
			const sabOclusaoReprovou = maxOclSab > META_OCLUSAO_MAX;

			// Sabotagem 2: uma Vitrine no caminho da câmera (desvio desativado)
			await page.evaluate(() => window.__wrP2.setSabotagem('colisao'));
			await aguardar2Raf(page);
			const viagSabCol = await page.evaluate(() => window.__wrP2.amostrarTodasViagens());
			const sabColisaoReprovou = !viagSabCol.todasPassaram && viagSabCol.folgaMinimaGlobalMetros < META_FOLGA_VIAGEM_MIN_M;

			sabotagemResumo = {
				oclusaoSabotada: {
					maxFracaoCoberta: maxOclSab,
					limite: META_OCLUSAO_MAX,
					statusEsperado: 'FAIL',
					statusObtido: sabOclusaoReprovou ? 'FAIL' : 'PASS',
					provouReprovacao: sabOclusaoReprovou,
				},
				colisaoSabotada: {
					folgaMinimaMetros: viagSabCol.folgaMinimaGlobalMetros,
					limite: META_FOLGA_VIAGEM_MIN_M,
					statusEsperado: 'FAIL',
					statusObtido: sabColisaoReprovou ? 'FAIL' : 'PASS',
					provouReprovacao: sabColisaoReprovou,
				},
				ok: sabOclusaoReprovou && sabColisaoReprovou,
			};
			console.log(
				`  Sabotagem oclusão: max=${(maxOclSab * 100).toFixed(1)}% (>15% → ${sabOclusaoReprovou ? 'FAIL confirmado' : 'ERRO'}) | Sabotagem colisão: folga=${viagSabCol.folgaMinimaGlobalMetros}m (<0,25m → ${sabColisaoReprovou ? 'FAIL confirmado' : 'ERRO'})`,
			);
			await ctx.close();
		}

		// === 7. Custo por quadro em 1440×900: P2 (4 e 7 Vitrines) vs P1 aprovada (≤ +30%) ===
		console.log(`[P2 rodada ${rodada}] 7/8 Medindo custo por quadro em 1440×900 (P2 vs P1 aprovada, limite ≤ +30%)...`);
		{
			const medirMs = async (url, isP1) => {
				const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
				const page = await ctx.newPage();
				anexarColetaConsole(page, isP1 ? 'perf-p1' : 'perf-p2', consoleMensagens);
				await page.goto(url, { waitUntil: 'networkidle' });
				await page.waitForFunction(
					(p1) => document.documentElement.dataset[p1 ? 'p1Pronto' : 'p2Pronto'] === '1',
					isP1,
					{ timeout: 15000 },
				);
				await aguardar2Raf(page);

				const amostras = await page.evaluate(async (p1) => {
					const sel = p1 ? '[data-p1-canvas]' : '[data-p2-canvas]';
					const canvas = document.querySelector(sel);
					const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
					const renderFn = () => {
						if (p1) window.__wrP1.seek(1.5);
						else window.__wrP2.medirQuadroUnico();
					};
					// Aquecimento
					for (let i = 0; i < 8; i++) renderFn();
					if (gl) gl.finish();

					const tempos = [];
					for (let i = 0; i < 30; i++) {
						const t0 = performance.now();
						renderFn();
						if (gl) gl.finish();
						const t1 = performance.now();
						tempos.push(t1 - t0);
						await new Promise((r) => requestAnimationFrame(r));
					}
					return tempos;
				}, isP1);

				await ctx.close();
				const ord = [...amostras].sort((a, b) => a - b);
				return {
					medianaMs: Number(ord[Math.floor(ord.length * 0.5)].toFixed(2)),
					p95Ms: Number(ord[Math.floor(ord.length * 0.95)].toFixed(2)),
					mediaMs: Number((amostras.reduce((s, v) => s + v, 0) / amostras.length).toFixed(2)),
				};
			};

			const perfP1 = await medirMs(`${URL_BASE}${ROTA_P1}?sala=planta&borda=macia&projetor=espesso&t=1.5&congelar&sem-ui`, true);
			const perfP2_4 = await medirMs(`${URL_BASE}${ROTA_P2}?comp=a&sem-entrada&sem-ui`, false);
			const perfP2_7 = await medirMs(`${URL_BASE}${ROTA_P2}?comp=a&futuras&sem-entrada&sem-ui`, false);

			// Piora percentual (com piso de 1,0 ms no denominador para evitar ruído de timer quando ambos são < 1,5 ms)
			const baseDenom = Math.max(1.0, perfP1.medianaMs);
			const piora4Pct = Number((((perfP2_4.medianaMs - perfP1.medianaMs) / baseDenom) * 100).toFixed(1));
			const piora7Pct = Number((((perfP2_7.medianaMs - perfP1.medianaMs) / baseDenom) * 100).toFixed(1));
			const maxDrawCalls4 = Math.max(...COMPOSICOES.map((c) => resultadosComp[c.id].paisagem4.drawCalls));
			const maxDrawCalls7 = Math.max(...COMPOSICOES.map((c) => resultadosComp[c.id].paisagem7.drawCalls));

			custoResumo = {
				p1Aprovada1440: perfP1,
				p2QuatroObras1440: perfP2_4,
				p2SeteVitrines1440: perfP2_7,
				piora4SobreP1Pct: piora4Pct,
				piora7SobreP1Pct: piora7Pct,
				maxDrawCalls4,
				maxDrawCalls7,
				drawCallsOk: maxDrawCalls7 <= META_DRAW_CALLS_MAX,
				tempoQuadroOk: piora4Pct <= META_CUSTO_PIORA_MAX_PCT && perfP2_4.medianaMs <= 16.6,
				ok: maxDrawCalls7 <= META_DRAW_CALLS_MAX && piora4Pct <= META_CUSTO_PIORA_MAX_PCT,
			};
			console.log(
				`  Perf 1440: P1=${perfP1.medianaMs}ms | P2(4)=${perfP2_4.medianaMs}ms (${piora4Pct >= 0 ? '+' : ''}${piora4Pct}%) | P2(7)=${perfP2_7.medianaMs}ms | drawCalls max=${maxDrawCalls4}/${maxDrawCalls7}`,
			);
		}
	} finally {
		await browser.close();
	}

	// === 8. Folha de comparação lado a lado (paisagem, retrato e planta) ===
	console.log(`[P2 rodada ${rodada}] 8/8 Montando folha-comparacao.png...`);
	const folhaPath = path.join(outDir, 'folha-comparacao.png');
	await gerarFolhaComparacao(
		COMPOSICOES.map((c) => {
			const r = resultadosComp[c.id];
			return {
				id: c.id,
				nome: c.nome,
				tfLandPx: r.paisagem4.obras.find((o) => o.principal)?.alturaVidroPx ?? 0,
				tfPortPx: r.retrato4.obras.find((o) => o.principal)?.alturaVidroPx ?? 0,
				passMinM: r.paisagem4.passagemMinimaMetros,
				imgLand: r.capturas.chegada4Land,
				imgPort: r.capturas.chegada4Port,
				imgPlan: r.capturas.planta4,
			};
		}),
		folhaPath,
	);
} catch (err) {
	erroGate = err instanceof Error ? err.stack || err.message : String(err);
	console.error('[P2] Erro fatal no gate:', erroGate);
} finally {
	encerrarSeAtivo();
}

// === Consolidação PASS / FAIL ===
const avisosWebgl = consoleMensagens.avisos.filter((a) => /webgl|three|shader|gl_/i.test(a.texto));
const consoleOk =
	consoleMensagens.erros.length === 0 &&
	consoleMensagens.pageErrors.length === 0 &&
	avisosWebgl.length === 0;

const avaliarPaisagem = (r) => {
	const m4 = r.paisagem4;
	const tf = m4.obras.find((o) => o.principal);
	const vis4 = m4.obras.filter((o) => o.visivel).length === 4;
	const maxOcl = Math.max(...m4.obras.map((o) => o.fracaoCobertaPorOutras));
	const minPx = Math.min(...m4.obras.map((o) => o.alturaVidroPx));
	return (
		vis4 &&
		maxOcl <= META_OCLUSAO_MAX &&
		(tf?.alturaVidroPx ?? 0) >= META_PAISAGEM_PRINCIPAL_VIDRO_PX &&
		minPx >= META_PAISAGEM_MIN_VIDRO_PX
	);
};

const avaliarRetrato = (r) => {
	const m4 = r.retrato4;
	const tf = m4.obras.find((o) => o.principal);
	const outrasParciais = m4.obras.filter((o) => !o.principal && o.parcialmenteNoQuadro).length;
	return (
		Boolean(tf?.inteiraNoQuadro) &&
		(tf?.alturaVidroPx ?? 0) >= META_RETRATO_PRINCIPAL_VIDRO_PX &&
		outrasParciais >= 1 &&
		Boolean(r.checagemMovel?.alvos44pxOk) &&
		Boolean(r.checagemMovel?.pincaPreservada) &&
		Boolean(r.checagemMovel?.nomeEnquadradaVisivel) &&
		Boolean(r.checagemMovel?.metaSemUserScalableNo)
	);
};

const avaliarEspacoELuz = (r) => {
	const lums = Object.values(r.luminancia4)
		.map((x) => x.mediaSrgb)
		.filter((v) => v !== null);
	const minLum = lums.length > 0 ? Math.min(...lums) : 0;
	return (
		r.paisagem4.passagemMinimaMetros >= META_PASSAGEM_MIN_M &&
		r.paisagem7.passagemMinimaMetros >= META_PASSAGEM_MIN_M &&
		r.paisagem4.portaVisivelFrac >= 0.45 &&
		r.paisagem4.janelaVisivelFrac >= 0.7 &&
		r.paisagem4.manchasWRVisiveisFrac >= META_MANCHAS_WR_MIN &&
		minLum >= META_LUMINANCIA_MIN_SRGB
	);
};

const avaliarViagensEEnquadramento = (r) => {
	const enqLandOk = Object.values(r.enquadramentos1440).every(
		(e) =>
			e &&
			e.anguloFrenteGraus <= 2.5 &&
			e.inteiraNoQuadro &&
			e.margemDentro5a8Pct &&
			e.folgaCameraMetros >= META_FOLGA_VIAGEM_MIN_M,
	);
	const enqPortOk = Object.values(r.enquadramentos390).every(
		(e) =>
			e &&
			e.anguloFrenteGraus <= 2.5 &&
			e.inteiraNoQuadro &&
			e.margemDentro5a8Pct &&
			e.folgaCameraMetros >= META_FOLGA_VIAGEM_MIN_M,
	);
	return (
		r.viagens4.todasPassaram &&
		r.viagens7.todasPassaram &&
		r.interrupcao.semTrancoOk &&
		enqLandOk &&
		enqPortOk
	);
};

const paisagemTodasOk =
	COMPOSICOES.every((c) => resultadosComp[c.id] && avaliarPaisagem(resultadosComp[c.id]));
const retratoTodasOk =
	COMPOSICOES.every((c) => resultadosComp[c.id] && avaliarRetrato(resultadosComp[c.id]));
const espacoLuzTodasOk =
	COMPOSICOES.every((c) => resultadosComp[c.id] && avaliarEspacoELuz(resultadosComp[c.id]));
const viagensTodasOk =
	COMPOSICOES.every((c) => resultadosComp[c.id] && avaliarViagensEEnquadramento(resultadosComp[c.id]));

const tamanhoTotalBytes = somarTamanhoPastaBytes(outDir);
const tamanhoTotalMb = Number((tamanhoTotalBytes / (1024 * 1024)).toFixed(2));
const pesoOk = tamanhoTotalMb <= META_TAMANHO_DIR_MAX_MB;

const gates = [
	{ id: 'build', nome: 'npm run check e npm run build (0 erros)', ok: checkRes.ok && buildRes.ok },
	{ id: 'paisagem', nome: 'Chegada paisagem 1440×900 (4/4 visíveis, oclusão ≤ 15%, principal ≥ 200 px, mín. ≥ 120 px)', ok: paisagemTodasOk },
	{ id: 'retrato', nome: 'Chegada retrato 390×844 (principal ≥ 120 px inteira, +1 parcial, nome visível, alvos ≥ 44 px, pinça)', ok: retratoTodasOk },
	{ id: 'espaco-luz', nome: 'Passagem ≥ 1,2 m (4 e 7), porta/janela, manchas W/R ≥ 60% e nenhuma Vitrine no escuro', ok: espacoLuzTodasOk },
	{ id: 'viagens', nome: 'Viagens (chegada↔Obras, Obra→Obra, interrupção sem tranco, folga ≥ 0,25 m, de frente com 5–8% margem)', ok: viagensTodasOk },
	{ id: 'interacao', nome: 'Navegação (menu HTML, painel sem reload, ?limpo, roda 1=1, Esc/botão/history.back, arrastar, porta)', ok: Boolean(navegacaoInterativaResumo?.ok) },
	{ id: 'entrada-reduzido', nome: 'Entrada P1 + pular com clique + movimento reduzido por esmaecimento sem câmera', ok: Boolean(entradaPularResumo?.ok && reduzidoResumo?.ok) },
	{ id: 'custo', nome: 'Custo (≤ 120 draw calls e quadro 1440×900 ≤ +30% sobre P1)', ok: Boolean(custoResumo?.ok) },
	{ id: 'sabotagem', nome: 'Prova negativa: sabotagem de oclusão e de colisão reprovam (FAIL confirmado)', ok: Boolean(sabotagemResumo?.ok) },
	{ id: 'peso', nome: `Capturas + folha-comparacao.png ≤ ${META_TAMANHO_DIR_MAX_MB} MB (atual: ${tamanhoTotalMb} MB)`, ok: pesoOk },
	{ id: 'console', nome: '0 erros de console, pageerror e avisos WebGL', ok: consoleOk },
];

const todosPassaram = !erroGate && gates.every((g) => g.ok);

const metricasJson = {
	rodada,
	geradoEm: new Date().toISOString(),
	porta: PORTA,
	erroGate,
	todosPassaram,
	tamanhoTotalMb,
	gates,
	resultadosComp,
	comparacaoBases,
	navegacaoInterativaResumo,
	entradaPularResumo,
	reduzidoResumo,
	custoResumo,
	sabotagemResumo,
	consoleMensagens: {
		erros: consoleMensagens.erros,
		pageErrors: consoleMensagens.pageErrors,
		avisosWebgl,
	},
};

fs.writeFileSync(path.join(outDir, 'metricas.json'), `${JSON.stringify(metricasJson, null, 2)}\n`, 'utf8');

const linhasResumo = [
	`# P2 Rodada ${rodada} — Resumo do Gate`,
	'',
	`Gerado em: ${metricasJson.geradoEm} · Peso total das capturas: **${tamanhoTotalMb} MB**`,
	'',
	'## Tabela PASS / FAIL',
	'',
	'| Gate | Status |',
	'|---|---|',
	...gates.map((g) => `| ${g.nome} | **${g.ok ? 'PASS' : 'FAIL'}** |`),
	'',
	'## Altura do vidro (px) na chegada por composição',
	'',
	'| Composição | Formato | TraceFarm | PDE Solver | SETAC² 2026 | Clipes | Oclusão máx. |',
	'|---|---|---:|---:|---:|---:|---:|',
	...COMPOSICOES.flatMap((c) => {
		const r = resultadosComp[c.id];
		if (!r) return [];
		const row = (lbl, m) => {
			const px = (id) => m.obras.find((o) => o.id === id)?.alturaVidroPx ?? '-';
			const maxOc = (Math.max(...m.obras.map((o) => o.fracaoCobertaPorOutras)) * 100).toFixed(1);
			return `| ${c.nome} | ${lbl} | ${px('tracefarm')} px | ${px('pde')} px | ${px('setac2')} px | ${px('clipes')} px | ${maxOc}% |`;
		};
		return [row('1440×900', r.paisagem4), row('390×844', r.retrato4)];
	}),
	'',
	'## Espaço, luz, luminância e viagens',
	'',
	'| Composição | Passagem mín. (4 / 7) | Manchas W/R | Porta / Janela | Folga viagens (4 / 7) | Draw calls (4 / 7) |',
	'|---|---:|---:|---:|---:|---:|',
	...COMPOSICOES.map((c) => {
		const r = resultadosComp[c.id];
		if (!r) return '';
		return `| ${c.nome} | ${r.paisagem4.passagemMinimaMetros} m / ${r.paisagem7.passagemMinimaMetros} m | ${(r.paisagem4.manchasWRVisiveisFrac * 100).toFixed(1)}% | ${Math.round(r.paisagem4.portaVisivelFrac * 100)}% / ${Math.round(r.paisagem4.janelaVisivelFrac * 100)}% | ${r.viagens4.folgaMinimaGlobalMetros} m / ${r.viagens7.folgaMinimaGlobalMetros} m | ${r.paisagem4.drawCalls} / ${r.paisagem7.drawCalls} |`;
	}),
	'',
	'## Luminância média por Vitrine (1440×900 sRGB) e indicação de luz própria',
	'',
	'| Composição | Obra | Luminância média | Sol direto (geo) | Precisa de luz própria? |',
	'|---|---|---:|---:|---|',
	...COMPOSICOES.flatMap((c) => {
		const r = resultadosComp[c.id];
		if (!r) return [];
		return OBRAS_LANCAMENTO.map((id) => {
			const l = r.luminancia4[id];
			return `| ${c.id.toUpperCase()} | ${id} | ${l?.mediaSrgb ?? '-'} sRGB | ${l?.solDiretoGeoPct ?? '-'}% | ${l?.precisaLuzPropria ? 'Sim (sombra parcial/total)' : 'Não (luz natural clara)'} |`;
		});
	}),
	'',
	'## Sabotagem (prova de reprovação)',
	'',
	`- Oclusão sabotada (PDE atrás da TraceFarm): **${((sabotagemResumo?.oclusaoSabotada?.maxFracaoCoberta ?? 0) * 100).toFixed(1)}%** (> 15%) → **${sabotagemResumo?.oclusaoSabotada?.statusObtido}**`,
	`- Colisão sabotada (Clipes no caminho da câmera): folga **${sabotagemResumo?.colisaoSabotada?.folgaMinimaMetros} m** (< 0,25 m) → **${sabotagemResumo?.colisaoSabotada?.statusObtido}**`,
	'',
	'## Custo por quadro (1440×900)',
	'',
	`- P1 aprovada: **${custoResumo?.p1Aprovada1440?.medianaMs} ms** mediana`,
	`- P2 (4 Obras): **${custoResumo?.p2QuatroObras1440?.medianaMs} ms** (${custoResumo?.piora4SobreP1Pct >= 0 ? '+' : ''}${custoResumo?.piora4SobreP1Pct}% sobre P1, limite ≤ +30%)`,
	`- P2 (7 Vitrines): **${custoResumo?.p2SeteVitrines1440?.medianaMs} ms**`,
];

fs.writeFileSync(path.join(outDir, 'resumo.md'), `${linhasResumo.join('\n')}\n`, 'utf8');

console.log(`\n[P2 rodada ${rodada}] Concluído (${tamanhoTotalMb} MB). Resumo em docs/gauntlet/p2/rodada-${rodada}/resumo.md`);
for (const g of gates) {
	console.log(`  [${g.ok ? 'PASS' : 'FAIL'}] ${g.nome}`);
}

process.exit(todosPassaram ? 0 : 1);
