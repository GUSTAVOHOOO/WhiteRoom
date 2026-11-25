import { spawn, spawnSync } from 'node:child_process';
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

const PORTA = 4414;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q3-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q3', `rodada-${rodada}`);
const tempDir = path.join(os.tmpdir(), `wr-q3-r${rodada}-capturas`);
fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(tempDir, { recursive: true, force: true });
fs.mkdirSync(tempDir, { recursive: true });

// Baseline medido em Q3 rodada 1 (commit 75996ab) antes de mover telemetria para import()
const BASELINE_R1_QUARTO_BYTES = {
	modoQuartoRaw: 135571,
	modoQuartoGz: 43630,
};

// Metas do briefing Q3 (rodadas 1 e 2)
const META_OCLUSAO_MAX = 0.15;
const META_TF_PAISAGEM_PX = 200;
const META_TF_RETRATO_PX = 150;
const META_OUTRAS_PAISAGEM_PX = 120;
const META_PASSAGEM_MIN_M = 1.2;
const META_MANCHAS_WR_MIN = 0.6;
const META_PORTA_MIN = 0.7;
const META_JANELA_MIN = 0.7;
const META_LUM_SPREAD_MAX = 0.12;
const META_BRANCO_P99_MAX = 247;
const META_CLIP_PCT_MAX = 1.0;
const META_CHAMADAS_4_MAX = 60;
const META_CUSTO_EXTRA_PCT = 30.0;
const META_FORA_SOMBRA_DIFF_PCT = 0.05;
const META_ARTEFATOS_MAX_BYTES = 8 * 1024 * 1024;
const OBRAS_LANCAMENTO = ['tracefarm', 'pde', 'clipes', 'setac2'];
const TEMPOS_COMPARAR_MODOS = [1.02, 1.14, 1.2, 1.26, 1.38, 1.44];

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

function medirBytesModulosQuarto(distDir) {
	const astroDir = path.join(distDir, '_astro');
	const arquivos = fs.existsSync(astroDir) ? fs.readdirSync(astroDir).sort() : [];
	let modoQuarto = { arquivo: '', raw: 0, gz: 0 };
	let telemetriaVitrines = { arquivo: '', raw: 0, gz: 0 };
	for (const nome of arquivos) {
		if (!nome.endsWith('.js')) continue;
		const buf = fs.readFileSync(path.join(astroDir, nome));
		const gz = zlib.gzipSync(buf, { level: 9 }).length;
		if (nome.startsWith('modo-quarto.')) {
			modoQuarto = { arquivo: nome, raw: buf.length, gz };
		} else if (nome.startsWith('telemetria.')) {
			telemetriaVitrines = { arquivo: nome, raw: buf.length, gz };
		}
	}
	return {
		antesR1: BASELINE_R1_QUARTO_BYTES,
		depoisModoQuarto: modoQuarto,
		telemetriaSobDemanda: telemetriaVitrines,
		deltaModoQuartoGz: modoQuarto.gz - BASELINE_R1_QUARTO_BYTES.modoQuartoGz,
		deltaModoQuartoRaw: modoQuarto.raw - BASELINE_R1_QUARTO_BYTES.modoQuartoRaw,
		telemetriaSeparada: telemetriaVitrines.gz > 0 && modoQuarto.gz < BASELINE_R1_QUARTO_BYTES.modoQuartoGz,
	};
}

function servidorRespondendo(url) {
	return new Promise((resolve) => {
		const req = http.get(url, (res) => {
			res.resume();
			resolve((res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 500);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(1000, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function aguardarServidor(url, timeoutMs = 25000) {
	const inicio = Date.now();
	while (Date.now() - inicio < timeoutMs) {
		if (await servidorRespondendo(url)) return;
		await new Promise((r) => setTimeout(r, 200));
	}
	throw new Error(`Servidor não respondeu em ${url} dentro de ${timeoutMs} ms.`);
}

function matarArvore(proc) {
	if (!proc || proc.killed) return;
	if (process.platform === 'win32' && proc.pid) {
		spawnSync('taskkill', ['/pid', String(proc.pid), '/f', '/t'], { stdio: 'ignore' });
	} else {
		proc.kill('SIGTERM');
	}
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
	try {
		return await chromium.launch({ headless: true, args: argsGpu });
	} catch {
		try {
			return await chromium.launch({ channel: 'chrome', headless: true, args: argsGpu });
		} catch {
			return await chromium.launch({ channel: 'chrome', headless: true, args: argsSw });
		}
	}
}

async function injetarSondaCompilacaoGl(page) {
	await page.addInitScript(() => {
		window.__wrGlComp = { compileShader: 0, linkProgram: 0 };
		const patch = (proto) => {
			if (!proto) return;
			const origCompile = proto.compileShader;
			if (origCompile) {
				proto.compileShader = function (...args) {
					window.__wrGlComp.compileShader++;
					return origCompile.apply(this, args);
				};
			}
			const origLink = proto.linkProgram;
			if (origLink) {
				proto.linkProgram = function (...args) {
					window.__wrGlComp.linkProgram++;
					return origLink.apply(this, args);
				};
			}
		};
		patch(window.WebGLRenderingContext?.prototype);
		patch(window.WebGL2RenderingContext?.prototype);
	});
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
		bucket.pageErrors.push({ contexto: contextoNome, texto: err.message });
	});
}

async function aguardar2Raf(page) {
	await page.evaluate(
		() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
	);
}

function lumSrgb(r, g, b) {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function decodificarRawRgba(pngPathOrBuf) {
	return await sharp(pngPathOrBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

async function compararPngSimples(pathA, pathB, limiar = 0.1) {
	const rawA = await decodificarRawRgba(pathA);
	const rawB = await decodificarRawRgba(pathB);
	if (rawA.info.width !== rawB.info.width || rawA.info.height !== rawB.info.height) {
		throw new Error(
			`Dimensões divergentes: ${rawA.info.width}×${rawA.info.height} vs ${rawB.info.width}×${rawB.info.height}`,
		);
	}
	const w = rawA.info.width;
	const h = rawA.info.height;
	const diff = pixelmatch(rawA.data, rawB.data, null, w, h, { threshold: limiar });
	const total = w * h;
	return {
		largura: w,
		altura: h,
		pixelsDiferentes: diff,
		porcentagem: Number(((diff / total) * 100).toFixed(4)),
	};
}

function pontoEmPoligonoConvexo(px, py, poly) {
	if (!poly || poly.length < 3) return false;
	for (let i = 0; i < poly.length; i++) {
		const a = poly[i];
		const b = poly[(i + 1) % poly.length];
		const c = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
		if (c < -1e-4) return false;
	}
	return true;
}

function medirLuminanciaObras(raw, dpr, obras) {
	const { data, info } = raw;
	const w = info.width;
	const h = info.height;
	const saida = {};

	for (const obra of obras) {
		const vals = [];
		let estourados = 0;
		for (const [cx, cy] of obra.pontosAmostraTela) {
			const px = Math.min(w - 1, Math.max(0, Math.round(cx * dpr)));
			const py = Math.min(h - 1, Math.max(0, Math.round(cy * dpr)));
			const idx = (py * w + px) * 4;
			const r = data[idx];
			const g = data[idx + 1];
			const b = data[idx + 2];
			const l = lumSrgb(r, g, b);
			vals.push(l);
			if (Math.max(r, g, b) >= 253) estourados++;
		}
		vals.sort((a, b) => a - b);
		const media = vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
		const p99 = vals.length > 0 ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.99))] : 0;
		const maxVal = vals.length > 0 ? vals[vals.length - 1] : 0;
		saida[obra.id] = {
			nome: obra.nome,
			amostras: vals.length,
			mediaSrgb: Number(media.toFixed(2)),
			p99Srgb: Number(p99.toFixed(2)),
			maxSrgb: Number(maxVal.toFixed(2)),
			estouradosPct: Number(((estourados / Math.max(1, vals.length)) * 100).toFixed(2)),
		};
	}

	return saida;
}

function avaliarLuminancia4Obras(lumPorObra) {
	const entradas = OBRAS_LANCAMENTO.map((id) => ({ id, ...lumPorObra[id] }));
	const medias = entradas.map((e) => e.mediaSrgb);
	const maxMedia = Math.max(...medias);
	const minMedia = Math.min(...medias);
	const spreadRel = maxMedia > 0 ? (maxMedia - minMedia) / maxMedia : 1;
	const tfMedia = lumPorObra.tracefarm?.mediaSrgb ?? 0;
	const tracefarmMaisClara = entradas.every((e) => e.id === 'tracefarm' || tfMedia > e.mediaSrgb);
	const semEstourarBranco = entradas.every(
		(e) => e.p99Srgb <= META_BRANCO_P99_MAX && e.estouradosPct <= META_CLIP_PCT_MAX,
	);
	return {
		porObra: lumPorObra,
		minSrgb: Number(minMedia.toFixed(2)),
		maxSrgb: Number(maxMedia.toFixed(2)),
		spreadRelativoPct: Number((spreadRel * 100).toFixed(2)),
		tracefarmMaisClara,
		semEstourarBranco,
		ok: spreadRel <= META_LUM_SPREAD_MAX && tracefarmMaisClara && semEstourarBranco,
	};
}

async function medirManchasForaVitrines(pathVazio, pathComVitrines, poligonosExclusaoTela, dpr) {
	const rawVazio = await decodificarRawRgba(pathVazio);
	const rawVit = await decodificarRawRgba(pathComVitrines);
	const w = rawVazio.info.width;
	const h = rawVazio.info.height;
	const poligonosPx = poligonosExclusaoTela.map((poly) =>
		poly.map(([x, y]) => [x * dpr, y * dpr]),
	);

	const bboxes = poligonosPx.map((poly) => ({
		minX: Math.min(...poly.map((p) => p[0])),
		maxX: Math.max(...poly.map((p) => p[0])),
		minY: Math.min(...poly.map((p) => p[1])),
		maxY: Math.max(...poly.map((p) => p[1])),
	}));

	const d0 = rawVazio.data;
	const d1 = rawVit.data;
	let pixelsForaMascara = 0;
	let pixelsAlteradosFora = 0;
	let maxDeltaFora = 0;

	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			let excluido = false;
			for (let k = 0; k < poligonosPx.length; k++) {
				const bb = bboxes[k];
				if (x >= bb.minX && x <= bb.maxX && y >= bb.minY && y <= bb.maxY) {
					if (pontoEmPoligonoConvexo(x, y, poligonosPx[k])) {
						excluido = true;
						break;
					}
				}
			}
			if (excluido) continue;
			pixelsForaMascara++;
			const idx = (y * w + x) * 4;
			const dr = Math.abs(d0[idx] - d1[idx]);
			const dg = Math.abs(d0[idx + 1] - d1[idx + 1]);
			const db = Math.abs(d0[idx + 2] - d1[idx + 2]);
			const dMax = Math.max(dr, dg, db);
			if (dMax > maxDeltaFora) maxDeltaFora = dMax;
			if (dMax > 3) {
				pixelsAlteradosFora++;
			}
		}
	}

	const pctFora = (pixelsAlteradosFora / Math.max(1, pixelsForaMascara)) * 100;
	return {
		pixelsForaMascara,
		pixelsAlteradosFora,
		porcentagemForaMascara: Number(pctFora.toFixed(4)),
		maxDeltaSrgbFora: maxDeltaFora,
		ok: pctFora <= META_FORA_SOMBRA_DIFF_PCT,
	};
}

function medirLuminanciaPontos(raw, dpr, pontos) {
	const { data, info } = raw;
	const w = info.width;
	const h = info.height;
	let soma = 0;
	let n = 0;
	for (const [cx, cy] of pontos) {
		const px = Math.min(w - 1, Math.max(0, Math.round(cx * dpr)));
		const py = Math.min(h - 1, Math.max(0, Math.round(cy * dpr)));
		const idx = (py * w + px) * 4;
		soma += lumSrgb(data[idx], data[idx + 1], data[idx + 2]);
		n++;
	}
	return n > 0 ? Number((soma / n).toFixed(2)) : 0;
}

function escaparXml(str) {
	return String(str)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

async function montarGradeRotulada({ titulo, itens, colunas, cellW, cellH, saidaPath, fonteLabel = 12 }) {
	const pad = 10;
	const headerH = 42;
	const labelH = 24;
	const linhas = Math.ceil(itens.length / colunas);
	const totalW = pad + colunas * (cellW + pad);
	const totalH = headerH + pad + linhas * (cellH + labelH + pad);

	const composites = [];
	const textos = [
		`<text x="${pad}" y="27" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="700" fill="#181816">${escaparXml(titulo)}</text>`,
	];

	for (let i = 0; i < itens.length; i++) {
		const col = i % colunas;
		const lin = Math.floor(i / colunas);
		const x = pad + col * (cellW + pad);
		const y = headerH + pad + lin * (cellH + labelH + pad);
		const buf = await sharp(itens[i].arquivo)
			.resize(cellW, cellH, { fit: 'contain', background: { r: 238, g: 238, b: 234, alpha: 1 } })
			.png()
			.toBuffer();
		composites.push({ input: buf, left: x, top: y });
		textos.push(
			`<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${labelH}" fill="#EFEFE9"/>`,
			`<text x="${x + 6}" y="${y + cellH + 16}" font-family="Segoe UI, Arial, sans-serif" font-size="${fonteLabel}" font-weight="600" fill="#232320">${escaparXml(itens[i].label)}</text>`,
		);
	}

	const svgOverlay = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${textos.join('')}</svg>`,
	);

	await sharp({
		create: {
			width: totalW,
			height: totalH,
			channels: 4,
			background: { r: 246, g: 246, b: 242, alpha: 1 },
		},
	})
		.composite([...composites, { input: svgOverlay, left: 0, top: 0 }])
		.png({ compressionLevel: 9, adaptiveFiltering: true })
		.toFile(saidaPath);

	return path.relative(ROOT_DIR, saidaPath).replace(/\\/g, '/');
}

function calcularTamanhoDirBytes(dir) {
	let total = 0;
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, ent.name);
		if (ent.isDirectory()) total += calcularTamanhoDirBytes(p);
		else total += fs.statSync(p).size;
	}
	return total;
}

async function salvarPngCompacto(srcPath, destPath, larguraMax = null) {
	let pipeline = sharp(srcPath);
	if (larguraMax) {
		const meta = await pipeline.metadata();
		if (meta.width && meta.width > larguraMax) {
			pipeline = pipeline.resize({ width: larguraMax });
		}
	}
	await pipeline.png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(destPath);
}

console.log(`[Q3 rodada ${rodada}] 1/8 Rodando npm run check e npm run build...`);
const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = checkRes.ok ? rodarComandoRaiz('npm', ['run', 'build']) : { ok: false, exitCode: 1 };
console.log(
	`  check: ${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs} ms) | build: ${buildRes.ok ? 'PASS' : 'FAIL'}`,
);
if (!checkRes.ok || !buildRes.ok) {
	console.error(checkRes.stdout || checkRes.stderr);
	console.error(buildRes.stdout || buildRes.stderr);
	process.exit(1);
}

const bytesQuarto = medirBytesModulosQuarto(path.join(ROOT_DIR, 'dist'));
console.log(
	`  bytes modo-quarto (gz): ${bytesQuarto.antesR1.modoQuartoGz} → ${bytesQuarto.depoisModoQuarto.gz} B (${bytesQuarto.deltaModoQuartoGz} B) | telemetria sob demanda: ${bytesQuarto.telemetriaSobDemanda.gz} B gz`,
);

const consoleMensagens = { erros: [], avisos: [], pageErrors: [] };
const resultados = {
	rodada,
	dataIso: new Date().toISOString(),
	porta: PORTA,
	checkBuild: { checkOk: checkRes.ok, buildOk: buildRes.ok },
	bytesQuarto,
	visibilidade: {},
	luminancia: {},
	manchasForaVitrines: null,
	custo: {},
	entrada: {},
	compilacoesEntrada: {},
	paradoEMemoria: null,
	sabotagens: null,
	htmlObras: [],
	console: null,
	criterios: {},
};

const srvProc = spawn(`npx astro preview --host ${HOST} --port ${PORTA}`, {
	cwd: ROOT_DIR,
	shell: true,
	stdio: 'ignore',
});

let erroGate = null;

try {
	await aguardarServidor(`${URL_BASE}/`);
	const browser = await abrirNavegador();

	try {
		// === 2. Referência vazia (&vazio) + Chegada 4/7 Vitrines, luminância, manchas e close-ups ===
		console.log(`[Q3 rodada ${rodada}] 2/8 Capturando &vazio, chegada 4/7 Vitrines, luz própria e close-ups...`);

		const pVazio1440 = path.join(tempDir, 'vazio-1440.png');
		const pVazioT0_1440 = path.join(tempDir, 'vazio-1440-t0.png');
		const pVazioT0_390 = path.join(tempDir, 'vazio-390-t0.png');
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'vazio-1440', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto&vazio`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);
			await page.screenshot({ path: pVazio1440 });
			const stVazio = await page.evaluate(() => window.__wrQuarto.obterEstado());
			resultados.custo.vazio = {
				chamadas: stVazio.infoRender.calls,
				triangulos: stVazio.infoRender.triangles,
			};
			await page.evaluate(() => window.__wrQuarto.seek(0));
			await aguardar2Raf(page);
			await page.screenshot({ path: pVazioT0_1440 });
			await ctx.close();
		}
		{
			const ctx = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 3,
				isMobile: true,
				hasTouch: true,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'vazio-390', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto&vazio&t=0`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);
			await page.screenshot({ path: pVazioT0_390 });
			await ctx.close();
		}

		const pChegada1440 = path.join(tempDir, 'chegada-1440-4.png');
		const pChegada1440SemLuz = path.join(tempDir, 'chegada-1440-sem-luz.png');
		const pChegada1440Sete = path.join(tempDir, 'chegada-1440-7.png');
		const pPlanta4 = path.join(tempDir, 'planta-4.png');
		const pPlanta7 = path.join(tempDir, 'planta-7.png');
		const capturasObras = {};
		let metrica1440_4 = null;
		let metrica1440_7 = null;

		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'chegada-1440', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
			await page.waitForFunction(
				() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 15000 },
			);
			await aguardar2Raf(page);

			await page.screenshot({ path: pChegada1440 });
			metrica1440_4 = await page.evaluate(() => window.__wrVitrines.medirChegada());
			resultados.htmlObras = await page.evaluate(() => window.__wrVitrines.obterHtmlObras());
			const raw1440 = await decodificarRawRgba(pChegada1440);
			resultados.luminancia.comLuzPropria = avaliarLuminancia4Obras(
				medirLuminanciaObras(raw1440, 1, metrica1440_4.obras),
			);
			resultados.manchasForaVitrines = await medirManchasForaVitrines(
				pVazio1440,
				pChegada1440,
				metrica1440_4.poligonosExclusaoTela,
				1,
			);
			resultados.custo.quatroVitrines = {
				chamadas: metrica1440_4.drawCalls,
				triangulos: metrica1440_4.triangles,
			};

			await page.evaluate(() => window.__wrVitrines.definirLuzPropriaAtiva(false));
			await aguardar2Raf(page);
			await page.screenshot({ path: pChegada1440SemLuz });
			const rawSemLuz = await decodificarRawRgba(pChegada1440SemLuz);
			resultados.luminancia.semLuzPropria = avaliarLuminancia4Obras(
				medirLuminanciaObras(rawSemLuz, 1, metrica1440_4.obras),
			);
			await page.evaluate(() => window.__wrVitrines.definirLuzPropriaAtiva(true, 1.0));
			await aguardar2Raf(page);

			await page.evaluate(() => window.__wrQuarto.definirModoCamera('topo'));
			await aguardar2Raf(page);
			await page.screenshot({ path: pPlanta4 });
			await page.evaluate(() => window.__wrQuarto.definirModoCamera('persp'));
			await aguardar2Raf(page);

			for (const obraId of OBRAS_LANCAMENTO) {
				const pFrente = path.join(tempDir, `obra-${obraId}-frente.png`);
				const pTresQ = path.join(tempDir, `obra-${obraId}-3q.png`);
				await page.evaluate((id) => window.__wrVitrines.renderizarVitrineAngulo(id, 'frente'), obraId);
				await aguardar2Raf(page);
				await page.screenshot({ path: pFrente });
				await page.evaluate((id) => window.__wrVitrines.renderizarVitrineAngulo(id, 'tres-quartos'), obraId);
				await aguardar2Raf(page);
				await page.screenshot({ path: pTresQ });
				capturasObras[obraId] = { frente: pFrente, tresQuartos: pTresQ };
			}
			await page.evaluate(() => window.__wrVitrines.restaurarCameraChegada());
			await aguardar2Raf(page);

			await page.evaluate(() => window.__wrVitrines.definirFuturas(true));
			await aguardar2Raf(page);
			await page.screenshot({ path: pChegada1440Sete });
			metrica1440_7 = await page.evaluate(() => window.__wrVitrines.medirChegada());
			resultados.custo.seteVitrines = {
				chamadas: metrica1440_7.drawCalls,
				triangulos: metrica1440_7.triangles,
			};
			await page.evaluate(() => window.__wrQuarto.definirModoCamera('topo'));
			await aguardar2Raf(page);
			await page.screenshot({ path: pPlanta7 });
			await ctx.close();
		}

		// === 3. Entrada densa (0,06 s) + 0 compilações (0,9 a 1,6 s) nos DOIS modos (paisagem e retrato) ===
		console.log(`[Q3 rodada ${rodada}] 3/8 Capturando entrada densa (0,06 s) e contando compilações GL (0,9–1,6 s) em sobem e esmaecem...`);

		const temposEntrada = [];
		for (let k = 0; k <= 25; k++) {
			temposEntrada.push(Number(Math.min(1.5, k * 0.06).toFixed(2)));
		}

		const quadrosPorModo = {
			sobem: { paisagem: {}, retrato: {} },
			esmaecem: { paisagem: {}, retrato: {} },
		};

		const capturarEntradaModo = async (modo, vp) => {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `entrada-${modo}-${vp.id}`, consoleMensagens);
			await injetarSondaCompilacaoGl(page);

			await page.goto(`${URL_BASE}/?quarto&t=0&vitrines=${modo}`, { waitUntil: 'networkidle' });
			await page.waitForFunction(
				() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 15000 },
			);
			await aguardar2Raf(page);

			// t = 0 contra &vazio
			const pT0 = path.join(tempDir, `entrada-${modo}-${vp.id}-t-0.00s.png`);
			await page.screenshot({ path: pT0 });
			const diffT0 = await compararPngSimples(vp.refVazioT0, pT0, 0.1);

			let maxPenM = 0;
			let antes09 = null;
			const frames = [];

			for (const t of temposEntrada) {
				if (t === 0.9) {
					antes09 = await page.evaluate(() => ({
						compileShader: window.__wrGlComp.compileShader,
						linkProgram: window.__wrGlComp.linkProgram,
						programs: window.__wrQuarto.obterEstado().infoMemoria.programs,
					}));
				}
				await page.evaluate((tempo) => window.__wrQuarto.seek(tempo), t);
				await aguardar2Raf(page);
				const inter = await page.evaluate(() => window.__wrVitrines.medirInterpenetracaoAtual());
				if (inter.penetracaoMaxMetros > maxPenM) maxPenM = inter.penetracaoMaxMetros;
				const arq = path.join(tempDir, `entrada-${modo}-${vp.id}-t-${t.toFixed(2)}s.png`);
				if (t > 0) {
					await page.screenshot({ path: arq });
				}
				frames.push({ t, arquivo: arq, penetracaoM: inter.penetracaoMaxMetros });
				quadrosPorModo[modo][vp.id][t.toFixed(2)] = arq;
			}

			// Simula quadros até 1,60 s após o pouso (1,56 e 1,60 s) para fechar a janela 0,9..1,6 s
			await page.evaluate(() => {
				window.__wrQuarto.renderizarQuadroParado();
				window.__wrQuarto.renderizarQuadroParado();
			});
			await aguardar2Raf(page);

			const depois16 = await page.evaluate(() => ({
				compileShader: window.__wrGlComp.compileShader,
				linkProgram: window.__wrGlComp.linkProgram,
				programs: window.__wrQuarto.obterEstado().infoMemoria.programs,
			}));

			await ctx.close();

			const deltaCompile = depois16.compileShader - (antes09?.compileShader ?? 0);
			const deltaLink = depois16.linkProgram - (antes09?.linkProgram ?? 0);
			const deltaPrograms = depois16.programs - (antes09?.programs ?? 0);

			return {
				diffT0Pct: diffT0.porcentagem,
				interpenetracaoMaxMetros: maxPenM,
				compilacoes09a16: {
					antes09,
					depois16,
					deltaCompileShader: deltaCompile,
					deltaLinkProgram: deltaLink,
					deltaPrograms,
					ok: deltaCompile === 0 && deltaLink === 0 && deltaPrograms === 0,
				},
				frames,
			};
		};

		const vpPaisagem = { id: 'paisagem', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false, refVazioT0: pVazioT0_1440 };
		const vpRetrato = { id: 'retrato', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, refVazioT0: pVazioT0_390 };

		const entSobemPais = await capturarEntradaModo('sobem', vpPaisagem);
		const entSobemRet = await capturarEntradaModo('sobem', vpRetrato);
		const entEsmaecemPais = await capturarEntradaModo('esmaecem', vpPaisagem);
		const entEsmaecemRet = await capturarEntradaModo('esmaecem', vpRetrato);

		resultados.entrada = {
			sobem: {
				paisagemDiffT0Pct: entSobemPais.diffT0Pct,
				retratoDiffT0Pct: entSobemRet.diffT0Pct,
				interpenetracaoMaxMetros: Math.max(entSobemPais.interpenetracaoMaxMetros, entSobemRet.interpenetracaoMaxMetros),
			},
			esmaecem: {
				paisagemDiffT0Pct: entEsmaecemPais.diffT0Pct,
				retratoDiffT0Pct: entEsmaecemRet.diffT0Pct,
				interpenetracaoMaxMetros: Math.max(entEsmaecemPais.interpenetracaoMaxMetros, entEsmaecemRet.interpenetracaoMaxMetros),
			},
			passosAmostrados: temposEntrada.length,
			passoSeg: 0.06,
			ok:
				entSobemPais.diffT0Pct === 0 &&
				entSobemRet.diffT0Pct === 0 &&
				entEsmaecemPais.diffT0Pct === 0 &&
				entEsmaecemRet.diffT0Pct === 0 &&
				entSobemPais.interpenetracaoMaxMetros === 0 &&
				entSobemRet.interpenetracaoMaxMetros === 0 &&
				entEsmaecemPais.interpenetracaoMaxMetros === 0 &&
				entEsmaecemRet.interpenetracaoMaxMetros === 0,
		};

		resultados.compilacoesEntrada = {
			sobemPaisagem: entSobemPais.compilacoes09a16,
			sobemRetrato: entSobemRet.compilacoes09a16,
			esmaecemPaisagem: entEsmaecemPais.compilacoes09a16,
			esmaecemRetrato: entEsmaecemRet.compilacoes09a16,
			ok:
				entSobemPais.compilacoes09a16.ok &&
				entSobemRet.compilacoes09a16.ok &&
				entEsmaecemPais.compilacoes09a16.ok &&
				entEsmaecemRet.compilacoes09a16.ok,
		};

		console.log(
			`  entrada t=0: sobem=${entSobemPais.diffT0Pct}%/${entSobemRet.diffT0Pct}% · esmaecem=${entEsmaecemPais.diffT0Pct}%/${entEsmaecemRet.diffT0Pct}% | pen=0m`,
		);
		console.log(
			`  compilações (0,9–1,6 s): sobem=${entSobemPais.compilacoes09a16.deltaCompileShader}sh/${entSobemPais.compilacoes09a16.deltaLinkProgram}lk/${entSobemPais.compilacoes09a16.deltaPrograms}prog | esmaecem=${entEsmaecemPais.compilacoes09a16.deltaCompileShader}sh/${entEsmaecemPais.compilacoes09a16.deltaLinkProgram}lk/${entEsmaecemPais.compilacoes09a16.deltaPrograms}prog`,
		);

		// Gera as 4 folhas densas (0,06 s, paisagem e retrato, por modo) + comparar-entrada.png (6 tempos lado a lado)
		await montarGradeRotulada({
			titulo: 'Q3 R2 — Entrada modo SOBEM (1440×900 · passo 0,06 s · sólidas do piso + passaporte por último)',
			itens: entSobemPais.frames.map((f) => ({
				arquivo: f.arquivo,
				label: `t=${f.t.toFixed(2).replace('.', ',')}s · pen ${f.penetracaoM}m`,
			})),
			colunas: 5,
			cellW: 210,
			cellH: 131,
			saidaPath: path.join(outDir, 'folha-entrada-sobem-paisagem.png'),
			fonteLabel: 11,
		});
		await montarGradeRotulada({
			titulo: 'Q3 R2 — Entrada modo SOBEM (390×844 dpr 3 · passo 0,06 s)',
			itens: entSobemRet.frames.map((f) => ({
				arquivo: f.arquivo,
				label: `t=${f.t.toFixed(2).replace('.', ',')}s`,
			})),
			colunas: 7,
			cellW: 112,
			cellH: 242,
			saidaPath: path.join(outDir, 'folha-entrada-sobem-retrato.png'),
			fonteLabel: 11,
		});
		await montarGradeRotulada({
			titulo: 'Q3 R2 — Entrada modo ESMAECEM (1440×900 · passo 0,06 s · 0 recompilações)',
			itens: entEsmaecemPais.frames.map((f) => ({
				arquivo: f.arquivo,
				label: `t=${f.t.toFixed(2).replace('.', ',')}s · pen ${f.penetracaoM}m`,
			})),
			colunas: 5,
			cellW: 210,
			cellH: 131,
			saidaPath: path.join(outDir, 'folha-entrada-esmaecem-paisagem.png'),
			fonteLabel: 11,
		});
		await montarGradeRotulada({
			titulo: 'Q3 R2 — Entrada modo ESMAECEM (390×844 dpr 3 · passo 0,06 s)',
			itens: entEsmaecemRet.frames.map((f) => ({
				arquivo: f.arquivo,
				label: `t=${f.t.toFixed(2).replace('.', ',')}s`,
			})),
			colunas: 7,
			cellW: 112,
			cellH: 242,
			saidaPath: path.join(outDir, 'folha-entrada-esmaecem-retrato.png'),
			fonteLabel: 11,
		});

		// comparar-entrada.png: os dois modos lado a lado em 6 tempos (1,02 · 1,14 · 1,20 · 1,26 · 1,38 · 1,44 s)
		const itensComparacao = [];
		for (const t of TEMPOS_COMPARAR_MODOS) {
			const k = t.toFixed(2);
			itensComparacao.push(
				{
					arquivo: quadrosPorModo.sobem.paisagem[k],
					label: `SOBEM · t = ${k.replace('.', ',')} s (sólidas do piso, sombra cresce junto)`,
				},
				{
					arquivo: quadrosPorModo.esmaecem.paisagem[k],
					label: `ESMAECEM · t = ${k.replace('.', ',')} s (opacidade contínua)`,
				},
			);
		}
		await montarGradeRotulada({
			titulo: 'Q3 R2 — Comparação de entrada: SOBEM (esq.) vs ESMAECEM (dir.) em 6 tempos (1440×900)',
			itens: itensComparacao,
			colunas: 2,
			cellW: 540,
			cellH: 338,
			saidaPath: path.join(outDir, 'comparar-entrada.png'),
			fonteLabel: 13,
		});

		// === 4. Retrato 390x844 dpr 3 (4 e 7 Vitrines) ===
		const pRetrato4 = path.join(tempDir, 'chegada-390-4.png');
		const pRetrato7 = path.join(tempDir, 'chegada-390-7.png');
		let metrica390_4 = null;
		{
			const ctx = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 3,
				isMobile: true,
				hasTouch: true,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'chegada-390', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
			await page.waitForFunction(
				() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 15000 },
			);
			await aguardar2Raf(page);
			await page.screenshot({ path: pRetrato4 });
			metrica390_4 = await page.evaluate(() => window.__wrVitrines.medirChegada());

			await page.evaluate(() => window.__wrVitrines.definirFuturas(true));
			await aguardar2Raf(page);
			await page.screenshot({ path: pRetrato7 });
			await ctx.close();
		}

		const map1440 = Object.fromEntries(metrica1440_4.obras.map((o) => [o.id, o]));
		const map390 = Object.fromEntries(metrica390_4.obras.map((o) => [o.id, o]));
		const maxOcl1440 = Math.max(...metrica1440_4.obras.map((o) => o.fracaoCobertaPorOutras));
		const maxOcl390 = Math.max(...metrica390_4.obras.map((o) => o.fracaoCobertaPorOutras));
		const todas4Visiveis1440 = OBRAS_LANCAMENTO.every((id) => map1440[id]?.visivel);
		const outras3Maiores120Px = ['pde', 'clipes', 'setac2'].every(
			(id) => (map1440[id]?.alturaVidroPx ?? 0) >= META_OUTRAS_PAISAGEM_PX,
		);
		const outrasConvidandoRetrato = ['pde', 'clipes', 'setac2'].filter(
			(id) => map390[id]?.parcialmenteNoQuadro,
		).length;

		resultados.visibilidade = {
			paisagem4: {
				todas4Visiveis: todas4Visiveis1440,
				oclusaoMax: Number(maxOcl1440.toFixed(4)),
				alturaVidroPx: Object.fromEntries(
					OBRAS_LANCAMENTO.map((id) => [id, map1440[id]?.alturaVidroPx ?? 0]),
				),
				passagemMinM: metrica1440_4.passagemMinimaMetros,
				parMaisProximo: metrica1440_4.parMaisProximo,
				portaVisivelFrac: metrica1440_4.portaVisivelFrac,
				janelaVisivelFrac: metrica1440_4.janelaVisivelFrac,
				manchasWRVisiveisFrac: metrica1440_4.manchasWRVisiveisFrac,
				interpenetracaoM: metrica1440_4.interpenetracaoParedesMaxM,
			},
			paisagem7: {
				totalVitrines: metrica1440_7.obras.length,
				oclusaoMax: Number(
					Math.max(...metrica1440_7.obras.map((o) => o.fracaoCobertaPorOutras)).toFixed(4),
				),
				passagemMinM: metrica1440_7.passagemMinimaMetros,
				parMaisProximo: metrica1440_7.parMaisProximo,
				portaVisivelFrac: metrica1440_7.portaVisivelFrac,
				janelaVisivelFrac: metrica1440_7.janelaVisivelFrac,
				manchasWRVisiveisFrac: metrica1440_7.manchasWRVisiveisFrac,
			},
			retrato4: {
				tracefarmInteira: Boolean(map390.tracefarm?.inteiraNoQuadro),
				tracefarmVidroPx: map390.tracefarm?.alturaVidroPx ?? 0,
				outrasConvidandoAoGesto: outrasConvidandoRetrato,
				oclusaoMax: Number(maxOcl390.toFixed(4)),
				portaVisivelFrac: metrica390_4.portaVisivelFrac,
				janelaVisivelFrac: metrica390_4.janelaVisivelFrac,
			},
			ok:
				todas4Visiveis1440 &&
				maxOcl1440 <= META_OCLUSAO_MAX &&
				(map1440.tracefarm?.alturaVidroPx ?? 0) >= META_TF_PAISAGEM_PX &&
				outras3Maiores120Px &&
				metrica1440_4.passagemMinimaMetros >= META_PASSAGEM_MIN_M &&
				metrica1440_7.passagemMinimaMetros >= META_PASSAGEM_MIN_M &&
				metrica1440_4.portaVisivelFrac >= META_PORTA_MIN &&
				metrica1440_4.janelaVisivelFrac >= META_JANELA_MIN &&
				metrica1440_4.manchasWRVisiveisFrac >= META_MANCHAS_WR_MIN &&
				Boolean(map390.tracefarm?.inteiraNoQuadro) &&
				(map390.tracefarm?.alturaVidroPx ?? 0) >= META_TF_RETRATO_PX &&
				outrasConvidandoRetrato >= 1 &&
				maxOcl390 <= META_OCLUSAO_MAX,
		};

		console.log(
			`  visibilidade 1440: TF=${map1440.tracefarm.alturaVidroPx}px · PDE=${map1440.pde.alturaVidroPx}px · Clipes=${map1440.clipes.alturaVidroPx}px · SETAC²=${map1440.setac2.alturaVidroPx}px · ocl=${(maxOcl1440 * 100).toFixed(1)}% · pass=${metrica1440_4.passagemMinimaMetros}/${metrica1440_7.passagemMinimaMetros}m · WR=${(metrica1440_4.manchasWRVisiveisFrac * 100).toFixed(1)}%`,
		);
		console.log(
			`  luminância (com luz): TF=${resultados.luminancia.comLuzPropria.porObra.tracefarm.mediaSrgb} · PDE=${resultados.luminancia.comLuzPropria.porObra.pde.mediaSrgb} · Clipes=${resultados.luminancia.comLuzPropria.porObra.clipes.mediaSrgb} · SETAC²=${resultados.luminancia.comLuzPropria.porObra.setac2.mediaSrgb} · spread=${resultados.luminancia.comLuzPropria.spreadRelativoPct}% · manchasFora=${resultados.manchasForaVitrines.porcentagemForaMascara}%`,
		);

		// === 5. Custo (0, 4 e 7 Vitrines) ===
		console.log(`[Q3 rodada ${rodada}] 4/8 Medindo custo por quadro (0, 4 e 7 Vitrines em 1440×900)...`);
		const medirPerf = async (urlQuery) => {
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, `perf-${urlQuery}`, consoleMensagens);
			await page.goto(`${URL_BASE}/${urlQuery}`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);
			const tempos = await page.evaluate(async () => {
				for (let i = 0; i < 16; i++) window.__wrQuarto.renderizarQuadroParado();
				window.__wrQuarto.finalizarGpu();
				const LOTE = 8;
				const amostras = [];
				for (let i = 0; i < 24; i++) {
					const t0 = performance.now();
					for (let k = 0; k < LOTE; k++) {
						window.__wrQuarto.renderizarQuadroParado();
					}
					window.__wrQuarto.finalizarGpu();
					amostras.push((performance.now() - t0) / LOTE);
					await new Promise((r) => requestAnimationFrame(r));
				}
				return amostras;
			});
			await ctx.close();
			const ord = [...tempos].sort((a, b) => a - b);
			return {
				medianaMs: Number(ord[Math.floor(ord.length * 0.35)].toFixed(2)),
				p95Ms: Number(ord[Math.floor(ord.length * 0.95)].toFixed(2)),
			};
		};

		const perf0 = await medirPerf('?quarto&vazio');
		const perf4 = await medirPerf('?quarto');
		const perf7 = await medirPerf('?quarto&futuras');
		resultados.custo.vazio = { ...resultados.custo.vazio, ...perf0 };
		resultados.custo.quatroVitrines = { ...resultados.custo.quatroVitrines, ...perf4 };
		resultados.custo.seteVitrines = { ...resultados.custo.seteVitrines, ...perf7 };

		const deltaMs4Pct = Number(
			(((perf4.medianaMs - perf0.medianaMs) / Math.max(0.1, perf0.medianaMs)) * 100).toFixed(1),
		);
		const limiteMs4 = Math.max(perf0.medianaMs * (1 + META_CUSTO_EXTRA_PCT / 100), perf0.medianaMs + 0.3);
		resultados.custo.deltaMs4SobreVazioPct = deltaMs4Pct;
		resultados.custo.ok =
			resultados.custo.quatroVitrines.chamadas <= META_CHAMADAS_4_MAX &&
			perf4.medianaMs <= limiteMs4;
		console.log(
			`  custo: 0=${resultados.custo.vazio.chamadas}dc/${resultados.custo.vazio.triangulos}tris/${perf0.medianaMs}ms | 4=${resultados.custo.quatroVitrines.chamadas}dc/${resultados.custo.quatroVitrines.triangulos}tris/${perf4.medianaMs}ms (${deltaMs4Pct}%) | 7=${resultados.custo.seteVitrines.chamadas}dc/${resultados.custo.seteVitrines.triangulos}tris/${perf7.medianaMs}ms`,
		);

		// === 6. Pose parada (0 draws/s) e Memória estável em 20 ciclos ===
		console.log(`[Q3 rodada ${rodada}] 5/8 Validando pose parada (0 draws/s) e memória em 20 ciclos...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'parado-memoria', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, { timeout: 15000 });
			await aguardar2Raf(page);

			await page.evaluate(() => window.__wrQuarto.zerarContadoresRender());
			await page.waitForTimeout(1200);
			const paradoCont = await page.evaluate(() => window.__wrQuarto.obterContadoresRender());

			await page.evaluate(() => window.__wrQuarto.zerarContadoresRender());
			await page.evaluate(() => {
				for (let i = 0; i < 5; i++) window.__wrQuarto.renderizarQuadroParado();
			});
			const congeladaCont = await page.evaluate(() => window.__wrQuarto.obterContadoresRender());

			const ciclos = await page.evaluate(() => window.__wrQuarto.ciclarEntradaESaida(20));
			const semCrescimento =
				ciclos.depois.geometries <= ciclos.antes.geometries &&
				ciclos.depois.textures <= ciclos.antes.textures &&
				ciclos.depois.programs <= ciclos.antes.programs;

			resultados.paradoEMemoria = {
				parado1200ms: paradoCont,
				reRender5x: congeladaCont,
				memoria20Ciclos: { antes: ciclos.antes, depois: ciclos.depois, semCrescimento },
				ok:
					paradoCont.renders === 0 &&
					paradoCont.passesSombra === 0 &&
					congeladaCont.renders === 5 &&
					congeladaCont.passesSombra === 0 &&
					semCrescimento,
			};
			console.log(
				`  parado 1,2s: draws=${paradoCont.renders} · shadow5x=${congeladaCont.passesSombra} · mem20x: geom ${ciclos.antes.geometries}→${ciclos.depois.geometries}, tex ${ciclos.antes.textures}→${ciclos.depois.textures}, prog ${ciclos.antes.programs}→${ciclos.depois.programs}`,
			);
			await ctx.close();
		}

		// === 7. As 5 Sabotagens obrigatórias (4 da R1 + needsUpdate em 1,4 s da R2) ===
		console.log(`[Q3 rodada ${rodada}] 6/8 Executando as 5 sabotagens obrigatórias...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'sabotagens', consoleMensagens);
			await injetarSondaCompilacaoGl(page);
			await page.goto(`${URL_BASE}/?quarto`, { waitUntil: 'networkidle' });
			await page.waitForFunction(
				() => document.documentElement.dataset.quartoPronto === '1' && Boolean(window.__wrVitrines),
				undefined,
				{ timeout: 15000 },
			);
			await aguardar2Raf(page);

			const metBase = await page.evaluate(() => window.__wrVitrines.medirChegada());
			const pPeNormal = path.join(tempDir, 'pe-tf-normal.png');
			await page.evaluate(() => window.__wrVitrines.renderizarVitrineAngulo('tracefarm', 'pe'));
			await aguardar2Raf(page);
			await page.screenshot({ path: pPeNormal });

			// Sabotagem 1: Vitrine sem sombra de contato
			await page.evaluate(() => {
				window.__wrVitrines.definirSabotagem('sem-sombra-contato');
				window.__wrVitrines.renderizarVitrineAngulo('tracefarm', 'pe');
			});
			await aguardar2Raf(page);
			const pPeSemSombra = path.join(tempDir, 'pe-tf-sem-sombra.png');
			await page.screenshot({ path: pPeSemSombra });
			const diffSemSombra = await compararPngSimples(pPeNormal, pPeSemSombra, 0.06);

			await page.evaluate(() => window.__wrVitrines.restaurarCameraChegada());
			await aguardar2Raf(page);
			const pChegSemSombra = path.join(tempDir, 'cheg-sem-sombra.png');
			await page.screenshot({ path: pChegSemSombra });
			const rawNormalCheg = await decodificarRawRgba(pChegada1440);
			const rawSemSombraCheg = await decodificarRawRgba(pChegSemSombra);
			const tfMet = metBase.obras.find((o) => o.id === 'tracefarm');
			const lumPeNormal = medirLuminanciaPontos(rawNormalCheg, 1, tfMet.faixaPeTela);
			const lumPeSemSombra = medirLuminanciaPontos(rawSemSombraCheg, 1, tfMet.faixaPeTela);
			const deltaPeSombra = Number((lumPeSemSombra - lumPeNormal).toFixed(2));
			const sab1Reprovou = diffSemSombra.porcentagem > 0.5 && deltaPeSombra > 2.5;

			// Sabotagem 2: Base 3 cm acima do piso
			await page.evaluate(() => {
				window.__wrVitrines.definirSabotagem('base-flutuando-3cm');
				window.__wrVitrines.renderizarVitrineAngulo('tracefarm', 'pe');
			});
			await aguardar2Raf(page);
			const pPe3cm = path.join(tempDir, 'pe-tf-3cm.png');
			await page.screenshot({ path: pPe3cm });
			const diff3cm = await compararPngSimples(pPeNormal, pPe3cm, 0.08);
			const sab2Reprovou = diff3cm.porcentagem > 1.0;

			// Sabotagem 3: Luz própria 3x mais forte
			await page.evaluate(() => {
				window.__wrVitrines.definirSabotagem('luz-propria-3x');
				window.__wrVitrines.restaurarCameraChegada();
			});
			await aguardar2Raf(page);
			const pLuz3x = path.join(tempDir, 'cheg-luz-3x.png');
			await page.screenshot({ path: pLuz3x });
			const rawLuz3x = await decodificarRawRgba(pLuz3x);
			const avalLuz3x = avaliarLuminancia4Obras(medirLuminanciaObras(rawLuz3x, 1, metBase.obras));
			const sab3Reprovou = !avalLuz3x.ok;

			// Sabotagem 4: Uma Obra atrás da outra
			await page.evaluate(() => {
				window.__wrVitrines.definirSabotagem('obra-atras-da-outra');
				window.__wrVitrines.restaurarCameraChegada();
			});
			await aguardar2Raf(page);
			const metOclSab = await page.evaluate(() => window.__wrVitrines.medirChegada());
			const oclSabMax = Math.max(...metOclSab.obras.map((o) => o.fracaoCobertaPorOutras));
			const sab4Reprovou = oclSabMax > META_OCLUSAO_MAX;

			// Sabotagem 5 (R2): forçar needsUpdate em t = 1,4 s e provar que dispara compilação GL (FAIL)
			await page.evaluate(() => {
				window.__wrVitrines.definirSabotagem('nenhuma');
				window.__wrQuarto.seek(1.38);
			});
			await aguardar2Raf(page);
			const antesSab5 = await page.evaluate(() => ({
				compileShader: window.__wrGlComp.compileShader,
				linkProgram: window.__wrGlComp.linkProgram,
				programs: window.__wrQuarto.obterEstado().infoMemoria.programs,
			}));
			await page.evaluate(() => window.__wrVitrines.forcarRecompilacaoEm14s());
			await aguardar2Raf(page);
			const depoisSab5 = await page.evaluate(() => ({
				compileShader: window.__wrGlComp.compileShader,
				linkProgram: window.__wrGlComp.linkProgram,
				programs: window.__wrQuarto.obterEstado().infoMemoria.programs,
			}));
			const sab5DeltaComp = depoisSab5.compileShader - antesSab5.compileShader;
			const sab5DeltaLink = depoisSab5.linkProgram - antesSab5.linkProgram;
			const sab5DeltaProg = depoisSab5.programs - antesSab5.programs;
			const sab5Reprovou = sab5DeltaComp > 0 || sab5DeltaLink > 0 || sab5DeltaProg > 0;

			resultados.sabotagens = {
				semSombraContato: {
					diffClosePePct: diffSemSombra.porcentagem,
					lumPeNormalSrgb: lumPeNormal,
					lumPeSemSombraSrgb: lumPeSemSombra,
					deltaSrgb: deltaPeSombra,
					reprovouComoEsperado: sab1Reprovou,
				},
				base3cmAcimaPiso: {
					diffClosePePct: diff3cm.porcentagem,
					reprovouComoEsperado: sab2Reprovou,
				},
				luzPropria3x: {
					spreadRelativoPct: avalLuz3x.spreadRelativoPct,
					semEstourarBranco: avalLuz3x.semEstourarBranco,
					tfMediaSrgb: avalLuz3x.porObra.tracefarm.mediaSrgb,
					tfP99Srgb: avalLuz3x.porObra.tracefarm.p99Srgb,
					reprovouComoEsperado: sab3Reprovou,
				},
				obraAtrasDaOutra: {
					oclusaoMax: Number(oclSabMax.toFixed(4)),
					reprovouComoEsperado: sab4Reprovou,
				},
				needsUpdateEm14s: {
					deltaCompileShader: sab5DeltaComp,
					deltaLinkProgram: sab5DeltaLink,
					deltaPrograms: sab5DeltaProg,
					reprovouComoEsperado: sab5Reprovou,
				},
				ok: sab1Reprovou && sab2Reprovou && sab3Reprovou && sab4Reprovou && sab5Reprovou,
			};
			console.log(
				`  sabotagens: semSombra=${sab1Reprovou}(+${deltaPeSombra}sRGB) · 3cm=${sab2Reprovou}(${diff3cm.porcentagem}%) · luz3x=${sab3Reprovou}(p99=${avalLuz3x.porObra.tracefarm.p99Srgb}) · atras=${sab4Reprovou}(ocl=${(oclSabMax * 100).toFixed(1)}%) · needsUpdate1.4s=${sab5Reprovou}(+${sab5DeltaComp}sh/+${sab5DeltaLink}lk/+${sab5DeltaProg}prog)`,
			);
			await ctx.close();
		}

		// === 8. Salva capturas finais e monta folha.png (tudo <= 8 MB) ===
		console.log(`[Q3 rodada ${rodada}] 7/8 Salvando capturas em docs/gauntlet/q3/rodada-${rodada}/ e montando folha.png...`);
		await salvarPngCompacto(pChegada1440, path.join(outDir, 'chegada-1440x900.png'));
		await salvarPngCompacto(pChegada1440SemLuz, path.join(outDir, 'chegada-1440x900-sem-luz-propria.png'));
		await salvarPngCompacto(pChegada1440Sete, path.join(outDir, 'chegada-1440x900-7-vitrines.png'));
		await salvarPngCompacto(pRetrato4, path.join(outDir, 'chegada-390x844.png'), 720);
		await salvarPngCompacto(pRetrato7, path.join(outDir, 'chegada-390x844-7-vitrines.png'), 720);
		await salvarPngCompacto(pPlanta4, path.join(outDir, 'planta-4-vitrines.png'), 960);
		await salvarPngCompacto(pPlanta7, path.join(outDir, 'planta-7-vitrines.png'), 960);

		for (const obraId of OBRAS_LANCAMENTO) {
			await salvarPngCompacto(capturasObras[obraId].frente, path.join(outDir, `vitrine-${obraId}-frente.png`), 840);
			await salvarPngCompacto(capturasObras[obraId].tresQuartos, path.join(outDir, `vitrine-${obraId}-3q.png`), 840);
		}

		await montarGradeRotulada({
			titulo: 'Q3 R2 — Kit de Vitrines no Quarto (Composição C · Plaquetas atualizadas · 4 e 7 Vitrines)',
			itens: [
				{ arquivo: pChegada1440, label: '1. Chegada 1440×900 · 4 Obras (com luz própria)' },
				{ arquivo: pChegada1440SemLuz, label: '2. Chegada 1440×900 · sem luz própria' },
				{ arquivo: pChegada1440Sete, label: '3. Chegada 1440×900 · 7 Vitrines (?futuras)' },
				{ arquivo: pPlanta4, label: '4. Planta · 4 Obras (Composição C)' },
				{ arquivo: pPlanta7, label: '5. Planta · 7 Vitrines (fundo aliviado)' },
				{ arquivo: pRetrato4, label: '6. Retrato 390×844 · 4 Obras (dpr 3)' },
				{ arquivo: pRetrato7, label: '7. Retrato 390×844 · 7 Vitrines (dpr 3)' },
				{ arquivo: capturasObras.tracefarm.frente, label: '8. TraceFarm · Frente (base 0,36 m + passaporte)' },
				{ arquivo: capturasObras.tracefarm.tresQuartos, label: '9. TraceFarm · Três quartos' },
				{ arquivo: capturasObras.clipes.frente, label: '10. Clipes · Frente (base 0,60 m)' },
				{ arquivo: capturasObras.clipes.tresQuartos, label: '11. Clipes · Três quartos' },
				{ arquivo: capturasObras.pde.frente, label: '12. PDE Solver Studio · Frente (base 0,80 m)' },
				{ arquivo: capturasObras.pde.tresQuartos, label: '13. PDE Solver Studio · Três quartos' },
				{ arquivo: capturasObras.setac2.frente, label: '14. SETAC² 2026 · Frente (base 1,02 m)' },
				{ arquivo: capturasObras.setac2.tresQuartos, label: '15. SETAC² 2026 · Três quartos' },
			],
			colunas: 3,
			cellW: 380,
			cellH: 238,
			saidaPath: path.join(outDir, 'folha.png'),
			fonteLabel: 12,
		});
	} finally {
		await browser.close();
	}
} catch (err) {
	erroGate = err instanceof Error ? err.stack || err.message : String(err);
	console.error('[Q3] Erro fatal no gate:', erroGate);
} finally {
	matarArvore(srvProc);
	fs.rmSync(tempDir, { recursive: true, force: true });
}

const avisosWebgl = consoleMensagens.avisos.filter((a) => /webgl|three|shader|gl_/i.test(a.texto));
resultados.console = {
	erros: consoleMensagens.erros.length,
	pageErrors: consoleMensagens.pageErrors.length,
	avisosWebgl: avisosWebgl.length,
	detalhesErros: consoleMensagens.erros,
	detalhesPageErrors: consoleMensagens.pageErrors,
	detalhesAvisosWebgl: avisosWebgl,
	ok:
		consoleMensagens.erros.length === 0 &&
		consoleMensagens.pageErrors.length === 0 &&
		avisosWebgl.length === 0,
};

const criterios = {
	checkBuildConsole: checkRes.ok && buildRes.ok && resultados.console.ok,
	visibilidadeChegada: Boolean(resultados.visibilidade?.ok),
	luminanciaVitrines: Boolean(resultados.luminancia?.comLuzPropria?.ok),
	semManchasForaVitrines: Boolean(resultados.manchasForaVitrines?.ok),
	custoChamadasEMs: Boolean(resultados.custo?.ok),
	entradaT0ESemInterpenetracao: Boolean(resultados.entrada?.ok),
	zeroCompilacoes09a16: Boolean(resultados.compilacoesEntrada?.ok),
	telemetriaSobDemanda: Boolean(resultados.bytesQuarto?.telemetriaSeparada),
	poseParadaEMemoria20x: Boolean(resultados.paradoEMemoria?.ok),
	sabotagensReprovaram: Boolean(resultados.sabotagens?.ok),
	nomesEmHtml: resultados.htmlObras.length === 4,
};

resultados.erroGate = erroGate;
resultados.criterios = criterios;
fs.writeFileSync(path.join(outDir, 'metricas.json'), JSON.stringify(resultados, null, 2));

const totalBytes = calcularTamanhoDirBytes(outDir);
criterios.artefatosAte8Mb = totalBytes <= META_ARTEFATOS_MAX_BYTES;
resultados.artefatosBytes = totalBytes;
resultados.artefatosMb = Number((totalBytes / (1024 * 1024)).toFixed(2));
const todosOk = !erroGate && Object.values(criterios).every(Boolean);
resultados.passou = todosOk;
fs.writeFileSync(path.join(outDir, 'metricas.json'), JSON.stringify(resultados, null, 2));

console.log(
	`[Q3 rodada ${rodada}] 8/8 Artefatos: ${resultados.artefatosMb} MB (limite 8 MB) | Resultado: ${todosOk ? 'PASS' : 'FAIL'}`,
);
console.log('Critérios:', JSON.stringify(criterios, null, 2));
if (!todosOk) {
	process.exit(1);
}
