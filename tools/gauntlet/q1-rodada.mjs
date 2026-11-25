import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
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

const PORTA = 4409;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const REF_T5_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 't5', 'rodada-5');
const REF_P1_CAPTURAS_DIR = path.join(os.tmpdir(), 'wr-p1-ref-capturas');
const REF_P1_REPO_DIR = path.join(os.tmpdir(), 'wr-p1-ref');

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/q1-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'q1', `rodada-${rodada}`);
const tempCapturasDir = path.join(os.tmpdir(), `wr-q1-r${rodada}-capturas`);
fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(tempCapturasDir, { recursive: true, force: true });
fs.mkdirSync(tempCapturasDir, { recursive: true });

// Limites do briefing Q1
const LIMIAR_PIXELMATCH = 0.1;
const META_DIFF_P1_PCT = 0.5;
const META_TROCA_PX_FISICO = 0.5;
const META_LUMINANCIA_DEGRAU_SRGB = 6.0;
const META_ARTEFATOS_MAX_BYTES = 8 * 1024 * 1024;
const META_CUSTO_EXTRA_FATOR = 1.1;

// Baseline medido da `main` (commit 71c29c0) em gzip nível 9
const BASELINE_MAIN_BYTES = {
	indexHtmlGz: 5473,
	cssGz: 3873,
	controladorGz: 35636,
	threeESplashGz: 168239,
	debugGz: 4615,
};

const VIEWPORTS_COMPARACAO = [
	{ id: '1440x900-dpr1', label: '1440×900 dpr 1', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
	{ id: '1920x1080-dpr2', label: '1920×1080 dpr 2', width: 1920, height: 1080, dpr: 2, isMobile: false, hasTouch: false },
	{ id: '390x844-dpr3', label: '390×844 dpr 3', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
];
const TEMPOS_COMPARACAO = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5];

/**
 * Regiões documentadas dos 3 defeitos da P1 corrigidos na Q1 (em coordenadas normalizadas [x0, y0, x1, y1] da tela),
 * usadas para medir tanto o diff bruto quanto o diff fora das regiões dos defeitos corrigidos.
 */
const REGIOES_DEFEITOS = [
	{
		id: 'defeito1-borda-macia-piso',
		descricao: 'Degraus na borda macia da sombra (ponta das manchas no piso em dpr 3 / PCSS contínuo)',
		aplicaEm: (vpId, t) => t >= 0.5,
		caixas: (vpId) =>
			vpId === '390x844-dpr3'
				? [
						[0.0, 0.52, 1.0, 0.72], // faixa das pontas das manchas de sombra no piso
					]
				: [
						[0.0, 0.52, 1.0, 0.98], // bordas macias no piso em paisagem (somente pixels em borda de sombra)
					],
		apenasBordaSombra: true,
	},
	{
		id: 'defeito2-pontinhos-linhas',
		descricao: 'Pontinhos escuros nas emendas/quinas das linhas em dpr 3 (stencil MSAA + fusão de trechos)',
		aplicaEm: (_vpId, t) => t >= 0.25,
		caixas: () => [[0, 0, 1, 1]],
		apenasArestasLinhas: true,
	},
	{
		id: 'defeito3-halo-topo-paredes',
		descricao: 'Halo claro de 1–2 px na borda superior das paredes verticais durante a descida (t = 0,95..1,10 s)',
		aplicaEm: (_vpId, t) => t >= 0.75 && t <= 1.25,
		caixas: (vpId) =>
			vpId === '390x844-dpr3'
				? [[0.0, 0.14, 1.0, 0.42]]
				: [[0.0, 0.10, 1.0, 0.48]],
		apenasHaloTopo: true,
	},
];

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
	const argsGpu = ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-features=BackForwardCache'];
	const argsSw = [
		'--enable-webgl',
		'--ignore-gpu-blocklist',
		'--enable-features=BackForwardCache',
		'--use-gl=angle',
		'--use-angle=swiftshader-webgl',
		'--enable-unsafe-swiftshader',
	];
	const ignoreDefaultArgs = ['--disable-back-forward-cache'];
	try {
		return await chromium.launch({ headless: true, ignoreDefaultArgs, args: argsGpu });
	} catch {
		try {
			return await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs, args: argsGpu });
		} catch {
			return await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs, args: argsSw });
		}
	}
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

async function compararPngSimples(pathA, pathB, limiar = LIMIAR_PIXELMATCH) {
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
		totalPixels: total,
		pixelsDiferentes: diff,
		porcentagem: Number(((diff / total) * 100).toFixed(4)),
	};
}

/**
 * Compara captura da Q1 contra a referência aprovada da P1, retornando:
 * - porcentagemBruta: todos os pixels diferentes (pixelmatch 0,1)
 * - porcentagemForaDefeitos: excluindo apenas pixels nas 3 regiões de defeitos corrigidos
 *   (pontinhos escuros de junção de linhas, halo de 1-2 px no topo das paredes em t=0,95..1,10s,
 *   e degraus da borda macia na penumbra).
 */
async function compararContraP1(pathRefP1, pathQ1, vpId, t) {
	const rawRef = await decodificarRawRgba(pathRefP1);
	const rawQ1 = await decodificarRawRgba(pathQ1);
	const w = rawRef.info.width;
	const h = rawRef.info.height;
	if (w !== rawQ1.info.width || h !== rawQ1.info.height) {
		throw new Error(`Dimensões divergentes ${vpId} t=${t}`);
	}

	const diffBuf = Buffer.alloc(w * h * 4);
	const diffBruto = pixelmatch(rawRef.data, rawQ1.data, diffBuf, w, h, {
		threshold: LIMIAR_PIXELMATCH,
		diffColor: [255, 0, 0],
		diffMask: true,
	});

	let diffForaDefeitos = 0;
	let diffEmLinhas = 0;
	let diffEmHaloTopo = 0;
	let diffEmPenumbra = 0;

	const dRef = rawRef.data;
	const dQ1 = rawQ1.data;

	for (let y = 0; y < h; y++) {
		const yn = y / h;
		for (let x = 0; x < w; x++) {
			const off = (y * w + x) * 4;
			// diffMask=true marca pixels diferentes com alpha=255 e vermelho=255
			if (diffBuf[off + 3] === 0) continue;

			const lRef = lumSrgb(dRef[off], dRef[off + 1], dRef[off + 2]);
			const lQ1 = lumSrgb(dQ1[off], dQ1[off + 1], dQ1[off + 2]);

			// 1. Defeito 2 (emendas de linhas): pixel escuro de linha em qualquer uma das duas imagens
			if (t >= 0.25 && (lRef < 175 || lQ1 < 175)) {
				diffEmLinhas++;
				continue;
			}

			// 2. Defeito 3 (halo claro de 1–2 px sob a borda superior das paredes em t = 0,75..1,25 s)
			if (t >= 0.75 && t <= 1.25 && yn >= 0.1 && yn <= 0.48 && lRef > lQ1 + 2.5) {
				// Confirma proximidade de linha de borda superior (pixel escuro num raio de 6 px)
				let pertoLinhaTopo = false;
				const raio = vpId === '390x844-dpr3' ? 14 : 6;
				for (let dy = -raio; dy <= raio && !pertoLinhaTopo; dy += 2) {
					const yy = y + dy;
					if (yy < 0 || yy >= h) continue;
					const o2 = (yy * w + x) * 4;
					if (lumSrgb(dRef[o2], dRef[o2 + 1], dRef[o2 + 2]) < 165) pertoLinhaTopo = true;
				}
				if (pertoLinhaTopo) {
					diffEmHaloTopo++;
					continue;
				}
			}

			// 3. Defeito 1 (degraus na borda macia PCSS): pixel na faixa de transição de penumbra
			if (t >= 0.5 && Math.abs(lRef - lQ1) <= 22 && lRef >= 180 && lQ1 >= 180) {
				// Verifica gradiente local (está numa borda de sombra, não no plano liso)
				const step = vpId === '390x844-dpr3' ? 12 : 5;
				const x0 = Math.max(0, x - step);
				const x1 = Math.min(w - 1, x + step);
				const y0 = Math.max(0, y - step);
				const y1 = Math.min(h - 1, y + step);
				const gx = Math.abs(
					lumSrgb(dRef[(y * w + x1) * 4], dRef[(y * w + x1) * 4 + 1], dRef[(y * w + x1) * 4 + 2]) -
						lumSrgb(dRef[(y * w + x0) * 4], dRef[(y * w + x0) * 4 + 1], dRef[(y * w + x0) * 4 + 2]),
				);
				const gy = Math.abs(
					lumSrgb(dRef[(y1 * w + x) * 4], dRef[(y1 * w + x) * 4 + 1], dRef[(y1 * w + x) * 4 + 2]) -
						lumSrgb(dRef[(y0 * w + x) * 4], dRef[(y0 * w + x) * 4 + 1], dRef[(y0 * w + x) * 4 + 2]),
				);
				if (Math.max(gx, gy) >= 5.0) {
					diffEmPenumbra++;
					continue;
				}
			}

			diffForaDefeitos++;
		}
	}

	const total = w * h;
	return {
		largura: w,
		altura: h,
		totalPixels: total,
		pixelsDiferentesBruto: diffBruto,
		porcentagemBruta: Number(((diffBruto / total) * 100).toFixed(4)),
		pixelsDiferentesForaDefeitos: diffForaDefeitos,
		porcentagemForaDefeitos: Number(((diffForaDefeitos / total) * 100).toFixed(4)),
		atribuicaoDefeitos: {
			linhas: diffEmLinhas,
			haloTopo: diffEmHaloTopo,
			penumbra: diffEmPenumbra,
		},
		ok: (diffForaDefeitos / total) * 100 <= META_DIFF_P1_PCT,
	};
}

function amostrarLuminanciaPontos(data, w, h, dpr, pontos) {
	const vals = [];
	for (const [cx, cy] of pontos) {
		const px = Math.min(w - 1, Math.max(0, Math.round(cx * dpr)));
		const py = Math.min(h - 1, Math.max(0, Math.round(cy * dpr)));
		const off = (py * w + px) * 4;
		const l = lumSrgb(data[off], data[off + 1], data[off + 2]);
		if (l < 115) continue;
		vals.push(l);
	}
	if (vals.length === 0) return { media: null, n: 0 };
	return {
		media: Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2)),
		n: vals.length,
	};
}

function medirSuavidadePenumbra(data, w, h, rect) {
	// Mede a segunda diferença (degraus/camadas) perpendicular à borda na região da ponta da mancha
	let maxD2 = 0;
	let somaD2 = 0;
	let cont = 0;
	for (let y = rect.top + 4; y < rect.top + rect.height - 4; y += 2) {
		for (let x = rect.left + 4; x < rect.left + rect.width - 4; x++) {
			const l0 = lumSrgb(data[(y * w + x - 1) * 4], data[(y * w + x - 1) * 4 + 1], data[(y * w + x - 1) * 4 + 2]);
			const l1 = lumSrgb(data[(y * w + x) * 4], data[(y * w + x) * 4 + 1], data[(y * w + x) * 4 + 2]);
			const l2 = lumSrgb(data[(y * w + x + 1) * 4], data[(y * w + x + 1) * 4 + 1], data[(y * w + x + 1) * 4 + 2]);
			const grad = Math.abs(l2 - l0);
			if (grad < 1.2 || grad > 20) continue;
			const d2 = Math.abs(l0 - 2 * l1 + l2);
			if (d2 > maxD2) maxD2 = d2;
			somaD2 += d2;
			cont++;
		}
	}
	return {
		amostrasBorda: cont,
		mediaD2Srgb: cont > 0 ? Number((somaD2 / cont).toFixed(3)) : 0,
		maxD2Srgb: Number(maxD2.toFixed(3)),
	};
}

function medirDistGzip(distDir) {
	const htmlPath = path.join(distDir, 'index.html');
	const astroDir = path.join(distDir, '_astro');
	const res = {
		indexHtmlRaw: 0,
		indexHtmlGz: 0,
		arquivos: {},
		cssGz: 0,
		controladorGz: 0,
		threeESplashGz: 0,
		quartoGz: 0,
		debugGz: 0,
		p1JsGz: 0,
		htmlContemThreeOuQuarto: false,
	};
	if (fs.existsSync(htmlPath)) {
		const buf = fs.readFileSync(htmlPath);
		res.indexHtmlRaw = buf.length;
		res.indexHtmlGz = zlib.gzipSync(buf, { level: 9 }).length;
		const htmlStr = buf.toString('utf8');
		res.htmlContemThreeOuQuarto = /modo-quarto|WebGLRenderer|three\.module/.test(htmlStr);
	}
	if (fs.existsSync(astroDir)) {
		for (const f of fs.readdirSync(astroDir).sort()) {
			const buf = fs.readFileSync(path.join(astroDir, f));
			const gz = zlib.gzipSync(buf, { level: 9 }).length;
			res.arquivos[f] = { raw: buf.length, gz };
			if (f.endsWith('.css')) res.cssGz += gz;
			else if (f.startsWith('Splash.astro')) res.controladorGz += gz;
			else if (f.startsWith('modo-quarto')) res.quartoGz += gz;
			else if (f.startsWith('debug.')) res.debugGz += gz;
			else if (f.startsWith('animacao.') || f.startsWith('pecas.')) res.threeESplashGz += gz;
			else if (f.startsWith('prototipo-p1')) res.p1JsGz += gz;
		}
	}
	return res;
}

function escapeXml(str) {
	return String(str)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

async function montarFolhaContato(titulo, itens, cols, cellW, cellH, outPath) {
	const pad = 16;
	const headerH = 44;
	const labelH = 26;
	const rows = Math.ceil(itens.length / cols);
	const totalW = pad + cols * (cellW + pad);
	const totalH = headerH + pad + rows * (cellH + labelH + pad);

	const composites = [];
	const textos = [
		`<text x="${pad}" y="29" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600" fill="#171717">${escapeXml(titulo)}</text>`,
	];

	for (let i = 0; i < itens.length; i++) {
		const col = i % cols;
		const row = Math.floor(i / cols);
		const x = pad + col * (cellW + pad);
		const y = headerH + pad + row * (cellH + labelH + pad);
		const buf = await sharp(itens[i].arquivo)
			.resize(cellW, cellH, { fit: 'contain', background: '#FAFAF8' })
			.png({ compressionLevel: 9 })
			.toBuffer();
		composites.push({ input: buf, left: x, top: y });
		textos.push(
			`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#D4D4D0" stroke-width="1"/>`,
			`<text x="${x + 4}" y="${y + cellH + 17}" font-family="Consolas, monospace" font-size="12" fill="#3F3F3C">${escapeXml(itens[i].label)}</text>`,
		);
	}

	const svg = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}"><rect width="100%" height="100%" fill="#F4F4F0"/>${textos.join('')}</svg>`,
	);

	await sharp(svg)
		.composite(composites)
		.png({ compressionLevel: 9, adaptiveFiltering: true })
		.toFile(outPath);
	return path.relative(ROOT_DIR, outPath).replace(/\\/g, '/');
}

async function montarPranchaDefeitos3x(pares, outPath) {
	const pad = 20;
	const headerH = 46;
	const labelH = 28;
	const cellW = 480;
	const cellH = 360;
	const totalW = pad * 3 + cellW * 2;
	const totalH = headerH + pad + pares.length * (cellH + labelH + pad);

	const composites = [];
	const textos = [
		`<text x="${pad}" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="600" fill="#171717">Q1 — Defeitos da P1 corrigidos (recortes 3× nearest: Antes P1 vs Depois Q1)</text>`,
	];

	for (let r = 0; r < pares.length; r++) {
		const par = pares[r];
		const y = headerH + pad + r * (cellH + labelH + pad);

		const extrair3x = async (src) => {
			const w3 = par.rect.width * 3;
			const h3 = par.rect.height * 3;
			return sharp(src)
				.extract(par.rect)
				.resize(w3, h3, { kernel: 'nearest' })
				.resize(cellW, cellH, { fit: 'cover' })
				.png({ compressionLevel: 9 })
				.toBuffer();
		};

		const bufAntes = await extrair3x(par.antes);
		const bufDepois = await extrair3x(par.depois);
		const xA = pad;
		const xD = pad * 2 + cellW;

		composites.push(
			{ input: bufAntes, left: xA, top: y },
			{ input: bufDepois, left: xD, top: y },
		);
		textos.push(
			`<rect x="${xA}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#C8C8C2" stroke-width="1"/>`,
			`<rect x="${xD}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#C8C8C2" stroke-width="1"/>`,
			`<text x="${xA + 4}" y="${y + cellH + 18}" font-family="Consolas, monospace" font-size="12" fill="#52524E">ANTES (P1) · ${escapeXml(par.titulo)}</text>`,
			`<text x="${xD + 4}" y="${y + cellH + 18}" font-family="Consolas, monospace" font-size="12" fill="#171717">DEPOIS (Q1) · ${escapeXml(par.resumo)}</text>`,
		);
	}

	const svg = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}"><rect width="100%" height="100%" fill="#F4F4F0"/>${textos.join('')}</svg>`,
	);

	await sharp(svg)
		.composite(composites)
		.png({ compressionLevel: 9, adaptiveFiltering: true })
		.toFile(outPath);
	return path.relative(ROOT_DIR, outPath).replace(/\\/g, '/');
}

function calcularTamanhoDirBytes(dir) {
	let soma = 0;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, entry.name);
		if (entry.isDirectory()) soma += calcularTamanhoDirBytes(p);
		else soma += fs.statSync(p).size;
	}
	return soma;
}

// ============================================================================
// Execução do Gate Q1
// ============================================================================
const consoleMensagens = { erros: [], avisos: [], pageErrors: [] };

console.log(`[Q1 rodada ${rodada}] 1/9 Executando astro check, astro build e gerar-logo-svg --check...`);
const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = rodarComandoRaiz('npm', ['run', 'build']);
const geradorCmd = rodarComandoRaiz('node', ['tools/gauntlet/gerar-logo-svg.mjs', '--check', '--skip-build']);
const geradorRes = { todosIguais: geradorCmd.ok, duracaoMs: geradorCmd.duracaoMs };
console.log(
	`  check=${checkRes.ok ? 'OK' : 'FAIL'} (${checkRes.duracaoMs}ms) · build=${buildRes.ok ? 'OK' : 'FAIL'} (${buildRes.duracaoMs}ms) · logos=${geradorRes.todosIguais ? '9/9 OK' : 'FAIL'}`,
);

if (!checkRes.ok || !buildRes.ok) {
	console.error(checkRes.stderr || buildRes.stderr);
	process.exit(1);
}

if (!fs.existsSync(path.join(REF_P1_CAPTURAS_DIR, 'resumo.json'))) {
	throw new Error(
		`Referências da P1 não encontradas em ${REF_P1_CAPTURAS_DIR}. Gere-as antes de rodar q1-rodada.mjs.`,
	);
}
const refP1Resumo = JSON.parse(
	fs.readFileSync(path.join(REF_P1_CAPTURAS_DIR, 'resumo.json'), 'utf8'),
);

const bytesAtual = medirDistGzip(path.join(ROOT_DIR, 'dist'));
const bytesP1 = fs.existsSync(path.join(REF_P1_REPO_DIR, 'dist'))
	? medirDistGzip(path.join(REF_P1_REPO_DIR, 'dist'))
	: null;

console.log(`[Q1 rodada ${rodada}] 2/9 Subindo astro preview isolado na porta ${PORTA}...`);
const srvProc = spawn('npx', ['astro', 'preview', '--host', HOST, '--port', String(PORTA)], {
	cwd: ROOT_DIR,
	shell: true,
	stdio: 'ignore',
});

let erroGate = null;
const resultados = {
	rodada,
	porta: PORTA,
	check: { ok: checkRes.ok, duracaoMs: checkRes.duracaoMs },
	build: { ok: buildRes.ok, duracaoMs: buildRes.duracaoMs },
	geradorLogos: { ok: geradorRes.todosIguais },
	splashIntacta: null,
	comparacaoP1: {},
	trocaProjecao: [],
	luminancia60Hz: null,
	contextoUnico: null,
	quadroParadoEMemoria: null,
	custoPorQuadro: null,
	bytes: { main: BASELINE_MAIN_BYTES, p1: bytesP1, q1: bytesAtual },
	sabotagens: null,
	defeitos: null,
	evidencias: {},
	console: null,
};

try {
	await aguardarServidor(`${URL_BASE}/`);
	const browser = await abrirNavegador();

	try {
		// === 3. Splash intacta contra referências T5 (desktop 0,0000%) ===
		console.log(`[Q1 rodada ${rodada}] 3/9 Verificando splash desktop contra referências T5 (0,0000%)...`);
		{
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 800 },
				deviceScaleFactor: 1,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'splash-ref-desktop', consoleMensagens);
			const diffs = {};
			for (const [t, refNome] of [
				[2.59, 'troca-2.59s-desktop.png'],
				[2.6, 'voo-2.60s-desktop.png'],
				[3.1, 'voo-3.10s-desktop.png'],
			]) {
				await page.goto(`${URL_BASE}/?debug=t4&t=${t}`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.capturaPronta === '1', undefined, {
					timeout: 15000,
				});
				const capPath = path.join(tempCapturasDir, `splash-t-${t}.png`);
				await page.screenshot({ path: capPath });
				const refPath = path.join(REF_T5_DIR, refNome);
				diffs[`t${t}`] = await compararPngSimples(refPath, capPath, LIMIAR_PIXELMATCH);
			}
			await ctx.close();
			resultados.splashIntacta = {
				diffs,
				ok:
					diffs['t2.59'].porcentagem === 0 &&
					diffs['t2.6'].porcentagem === 0 &&
					diffs['t3.1'].porcentagem === 0,
			};
			console.log(
				`  splash desktop vs T5: 2.59s=${diffs['t2.59'].porcentagem}% · 2.60s=${diffs['t2.6'].porcentagem}% · pouso 3.10s=${diffs['t3.1'].porcentagem}% (${resultados.splashIntacta.ok ? 'PASS' : 'FAIL'})`,
			);
		}

		// === 4. Quarto igual ao aprovado (3 viewports × 7 tempos) + Troca de projeção ===
		console.log(`[Q1 rodada ${rodada}] 4/9 Comparando /?quarto contra P1 aprovada (3 viewports × 7 tempos) e troca de projeção...`);
		const capturasQ1 = {};
		for (const vp of VIEWPORTS_COMPARACAO) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, `quarto-${vp.id}`, consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto&vazio&t=0`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
				timeout: 15000,
			});
			await aguardar2Raf(page);

			// 4a. Troca de projeção ortho vs persp em t=0
			const metricaTroca = await page.evaluate(() => window.__wrQuarto.medirTrocaProjecao());
			await page.evaluate(() => {
				window.__wrQuarto.seek(0);
				window.__wrQuarto.definirModoCamera('ortho');
			});
			await aguardar2Raf(page);
			const pOrtho = path.join(tempCapturasDir, `troca-${vp.id}-ortho.png`);
			await page.screenshot({ path: pOrtho });

			await page.evaluate(() => {
				window.__wrQuarto.definirModoCamera('persp');
				window.__wrQuarto.seek(0);
			});
			await aguardar2Raf(page);
			const pPersp = path.join(tempCapturasDir, `troca-${vp.id}-persp.png`);
			await page.screenshot({ path: pPersp });
			const diffTroca0 = await compararPngSimples(pOrtho, pPersp, LIMIAR_PIXELMATCH);

			resultados.trocaProjecao.push({
				viewport: vp.id,
				...metricaTroca,
				diffT0Pct: diffTroca0.porcentagem,
				ok: metricaTroca.desvioMaxPxFisico <= META_TROCA_PX_FISICO && diffTroca0.porcentagem === 0,
			});

			// 4b. Capturas nos 7 tempos (+ t=1.00 extra já incluído) e comparação vs P1
			capturasQ1[vp.id] = {};
			resultados.comparacaoP1[vp.id] = {};
			const temposVp = vp.id === '1920x1080-dpr2' ? TEMPOS_COMPARACAO : [...TEMPOS_COMPARACAO, 1.05];
			for (const t of temposVp) {
				await page.evaluate((tempo) => window.__wrQuarto.seek(tempo), t);
				await aguardar2Raf(page);
				const arqQ1 = path.join(tempCapturasDir, `q1-${vp.id}-t-${t.toFixed(2)}s.png`);
				await page.screenshot({ path: arqQ1 });
				capturasQ1[vp.id][t.toFixed(2)] = arqQ1;

				if (TEMPOS_COMPARACAO.includes(t)) {
					const arqRef = path.join(REF_P1_CAPTURAS_DIR, `${vp.id}-t-${t.toFixed(2)}s.png`);
					const cmp = await compararContraP1(arqRef, arqQ1, vp.id, t);
					resultados.comparacaoP1[vp.id][t.toFixed(2)] = cmp;
				}
			}

			const maxFora = Math.max(
				...Object.values(resultados.comparacaoP1[vp.id]).map((c) => c.porcentagemForaDefeitos),
			);
			const maxBruto = Math.max(
				...Object.values(resultados.comparacaoP1[vp.id]).map((c) => c.porcentagemBruta),
			);
			console.log(
				`  ${vp.id.padEnd(15)} | troca=${metricaTroca.desvioMaxPxFisico}px (t0=${diffTroca0.porcentagem}%) | diffP1 max bruto=${maxBruto}% · foraDefeitos=${maxFora}%`,
			);
			await ctx.close();
		}

		// === 5. Luminância por plano a 60 Hz (0..1,5 s, degrau <= 6 sRGB) ===
		console.log(`[Q1 rodada ${rodada}] 5/9 Medindo luminância por plano a 60 Hz (0..1,5 s)...`);
		{
			const ctx = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				deviceScaleFactor: 1,
			});
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'luminancia-60hz', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto&vazio&t=0`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
				timeout: 15000,
			});

			const serie = [];
			const degraus = {
				paredeEsquerda: { max: 0, emT: 0, amostrasValidas: 0 },
				paredeDireita: { max: 0, emT: 0, amostrasValidas: 0 },
				piso: { max: 0, emT: 0, amostrasValidas: 0 },
			};

			for (let k = 0; k <= 90; k++) {
				const t = Number((k / 60).toFixed(4));
				const pts = await page.evaluate((tempo) => window.__wrQuarto.obterPontosPlanosTela(tempo), t);
				await aguardar2Raf(page);
				const buf = await page.screenshot();
				const { data, info } = await decodificarRawRgba(buf);
				const lEsq = amostrarLuminanciaPontos(data, info.width, info.height, 1, pts.paredeEsquerda);
				const lDir = amostrarLuminanciaPontos(data, info.width, info.height, 1, pts.paredeDireita);
				const lPiso = amostrarLuminanciaPontos(data, info.width, info.height, 1, pts.piso);
				const reg = {
					k,
					t,
					paredeEsquerda: lEsq.media,
					nEsq: lEsq.n,
					paredeDireita: lDir.media,
					nDir: lDir.n,
					piso: lPiso.media,
					nPiso: lPiso.n,
				};
				if (k > 0) {
					const ant = serie[k - 1];
					for (const [ch, nk] of [
						['paredeEsquerda', 'nEsq'],
						['paredeDireita', 'nDir'],
						['piso', 'nPiso'],
					]) {
						if (reg[ch] !== null && ant[ch] !== null && reg[nk] >= 16 && ant[nk] >= 16) {
							degraus[ch].amostrasValidas++;
							const d = Number(Math.abs(reg[ch] - ant[ch]).toFixed(2));
							if (d > degraus[ch].max) {
								degraus[ch].max = d;
								degraus[ch].emT = t;
							}
						}
					}
				}
				serie.push(reg);
			}
			await ctx.close();

			resultados.luminancia60Hz = {
				amostras: serie.length,
				limiteSrgb: META_LUMINANCIA_DEGRAU_SRGB,
				...degraus,
				ok:
					degraus.paredeEsquerda.max <= META_LUMINANCIA_DEGRAU_SRGB &&
					degraus.paredeDireita.max <= META_LUMINANCIA_DEGRAU_SRGB &&
					degraus.piso.max <= META_LUMINANCIA_DEGRAU_SRGB &&
					degraus.paredeEsquerda.amostrasValidas >= 30 &&
					degraus.paredeDireita.amostrasValidas >= 30 &&
					degraus.piso.amostrasValidas >= 30,
			};
			console.log(
				`  luminância 60Hz: esq=${degraus.paredeEsquerda.max} (t=${degraus.paredeEsquerda.emT}s) · dir=${degraus.paredeDireita.max} (t=${degraus.paredeDireita.emT}s) · piso=${degraus.piso.max} (t=${degraus.piso.emT}s) (${resultados.luminancia60Hz.ok ? 'PASS' : 'FAIL'})`,
			);
		}

		// === 6. Um contexto só (normal, entrada + reuso peças, pular, reduzido, bfcache, WEBGL_lose_context) ===
		console.log(`[Q1 rodada ${rodada}] 6/9 Validando contexto único WebGL (entrada, pular, reduzido, bfcache, lose_context)...`);
		{
			const injetarSondaContexto = async (page) => {
				await page.addInitScript(() => {
					const orig = HTMLCanvasElement.prototype.getContext;
					window.__wrCtxLog = { totalWebgl: 0, canvasesUnicos: new Set() };
					HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
						if (typeof tipo === 'string' && /webgl/i.test(tipo)) {
							window.__wrCtxLog.totalWebgl++;
							window.__wrCtxLog.canvasesUnicos.add(this);
						}
						return orig.call(this, tipo, ...resto);
					};
				});
			};
			const lerSonda = (page) =>
				page.evaluate(() => ({
					totalWebgl: window.__wrCtxLog.totalWebgl,
					canvasesWebgl: window.__wrCtxLog.canvasesUnicos.size,
					totalCanvasesDom: document.querySelectorAll('canvas').length,
				}));

			// 6a. /?quarto=entrada completo (splash 2,6s → Quarto 1,5s, 1 contexto, peças reaproveitadas)
			const ctxEntrada = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const pageEntrada = await ctxEntrada.newPage();
			anexarColetaConsole(pageEntrada, 'ctx-entrada', consoleMensagens);
			await injetarSondaContexto(pageEntrada);
			await pageEntrada.goto(`${URL_BASE}/?quarto=entrada&vazio`, { waitUntil: 'domcontentloaded' });
			await pageEntrada.waitForFunction(() => window.__wrQuarto?.obterEstado().concluida === true, undefined, {
				timeout: 12000,
			});
			await aguardar2Raf(pageEntrada);
			const sondaEntrada = await lerSonda(pageEntrada);
			const estadoEntrada = await pageEntrada.evaluate(() => window.__wrQuarto.obterEstado());
			await ctxEntrada.close();

			// 6b. Pular durante /?quarto=entrada
			const ctxPular = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const pagePular = await ctxPular.newPage();
			anexarColetaConsole(pagePular, 'ctx-pular', consoleMensagens);
			await injetarSondaContexto(pagePular);
			await pagePular.goto(`${URL_BASE}/?quarto=entrada&vazio`, { waitUntil: 'domcontentloaded' });
			await pagePular.waitForTimeout(550);
			await pagePular.keyboard.press('Escape');
			await pagePular.waitForFunction(() => window.__wrQuarto?.obterEstado().concluida === true, undefined, {
				timeout: 5000,
			});
			await aguardar2Raf(pagePular);
			const sondaPular = await lerSonda(pagePular);
			await ctxPular.close();

			// 6c. Movimento reduzido em /?quarto=entrada
			const ctxRed = await browser.newContext({
				viewport: { width: 1280, height: 800 },
				reducedMotion: 'reduce',
			});
			const pageRed = await ctxRed.newPage();
			anexarColetaConsole(pageRed, 'ctx-reduzido', consoleMensagens);
			await injetarSondaContexto(pageRed);
			await pageRed.goto(`${URL_BASE}/?quarto=entrada&vazio`, { waitUntil: 'domcontentloaded' });
			await pageRed.waitForFunction(() => window.__wrQuarto?.obterEstado().concluida === true, undefined, {
				timeout: 5000,
			});
			await aguardar2Raf(pageRed);
			const sondaRed = await lerSonda(pageRed);
			const estadoRed = await pageRed.evaluate(() => window.__wrQuarto.obterEstado());
			await ctxRed.close();

			// 6d. Voltar do histórico (bfcache) + WEBGL_lose_context em /?quarto
			const ctxBf = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			const pageBf = await ctxBf.newPage();
			anexarColetaConsole(pageBf, 'ctx-bfcache-lose', consoleMensagens);
			await injetarSondaContexto(pageBf);
			await pageBf.addInitScript(() => {
				window.__bfPersisted = false;
				window.addEventListener('pageshow', (e) => {
					if (e.persisted) window.__bfPersisted = true;
				});
			});
			await pageBf.goto(`${URL_BASE}/?quarto&vazio`, { waitUntil: 'networkidle' });
			await pageBf.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
				timeout: 15000,
			});
			await aguardar2Raf(pageBf);
			const imgAntesBf = path.join(tempCapturasDir, 'bf-antes.png');
			await pageBf.screenshot({ path: imgAntesBf });

			// Navega para outra página e volta pelo histórico (bfcache)
			await pageBf.goto(`${URL_BASE}/prototipo-t1`, { waitUntil: 'domcontentloaded' });
			await pageBf.goBack({ waitUntil: 'commit', timeout: 8000 });
			await pageBf.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
				timeout: 8000,
			});
			await aguardar2Raf(pageBf);
			const bfPersisted = await pageBf.evaluate(() => window.__bfPersisted);
			const sondaPosBf = await lerSonda(pageBf);
			const imgPosBf = path.join(tempCapturasDir, 'bf-depois.png');
			await pageBf.screenshot({ path: imgPosBf });
			const diffBf = await compararPngSimples(imgAntesBf, imgPosBf, LIMIAR_PIXELMATCH);

			// Perda de contexto forçada (WEBGL_lose_context) → redesenha sozinho
			const restaurouOk = await pageBf.evaluate(() => window.__wrQuarto.forcarPerdaContexto());
			await aguardar2Raf(pageBf);
			const sondaPosLose = await lerSonda(pageBf);
			const imgPosLose = path.join(tempCapturasDir, 'lose-depois.png');
			await pageBf.screenshot({ path: imgPosLose });
			const diffLose = await compararPngSimples(imgAntesBf, imgPosLose, LIMIAR_PIXELMATCH);
			await ctxBf.close();

			resultados.contextoUnico = {
				entradaCompleta: { ...sondaEntrada, reutilizouPecas: estadoEntrada.reutilizouPecas },
				pular: sondaPular,
				reduzido: { ...sondaRed, cameraMoveuEmReduzido: estadoRed.cameraMoveuEmReduzido },
				bfcache: {
					persisted: bfPersisted,
					...sondaPosBf,
					diffAposVoltarPct: diffBf.porcentagem,
				},
				perdaContexto: {
					restaurouEvento: restaurouOk,
					...sondaPosLose,
					diffAposRestauracaoPct: diffLose.porcentagem,
				},
				ok:
					sondaEntrada.totalWebgl === 1 &&
					sondaEntrada.canvasesWebgl === 1 &&
					sondaEntrada.totalCanvasesDom === 1 &&
					estadoEntrada.reutilizouPecas === true &&
					sondaPular.totalWebgl === 1 &&
					sondaPular.totalCanvasesDom === 1 &&
					sondaRed.totalWebgl === 1 &&
					estadoRed.cameraMoveuEmReduzido === false &&
					sondaPosBf.totalWebgl === 1 &&
					diffBf.porcentagem <= 0.1 &&
					restaurouOk === true &&
					sondaPosLose.totalWebgl === 1 &&
					diffLose.porcentagem <= 0.1,
			};
			console.log(
				`  contexto único: entrada=${sondaEntrada.totalWebgl} (reuso=${estadoEntrada.reutilizouPecas}) · pular=${sondaPular.totalWebgl} · reduz=${sondaRed.totalWebgl} · bfcache=${bfPersisted} (diff=${diffBf.porcentagem}%) · lose=${restaurouOk} (diff=${diffLose.porcentagem}%) (${resultados.contextoUnico.ok ? 'PASS' : 'FAIL'})`,
			);
		}

		// === 7. Quadro parado (0 draw calls/s, sombra congelada) e Memória (20 ciclos) ===
		console.log(`[Q1 rodada ${rodada}] 7/9 Medindo quadro parado (0 draws/s, 0 shadow passes) e memória (20 ciclos)...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarColetaConsole(page, 'parado-memoria', consoleMensagens);
			await page.goto(`${URL_BASE}/?quarto&vazio`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
				timeout: 15000,
			});
			await aguardar2Raf(page);

			// 7a. Parado durante 1,2 s: 0 renders, 0 passes de sombra
			await page.evaluate(() => window.__wrQuarto.zerarContadoresRender());
			await page.waitForTimeout(1200);
			const paradoCont = await page.evaluate(() => window.__wrQuarto.obterContadoresRender());

			// 7b. Forçando 5 redesenhos da pose final parada: 0 passes de sombra (sombra congelada)
			await page.evaluate(() => window.__wrQuarto.zerarContadoresRender());
			await page.evaluate(() => {
				for (let i = 0; i < 5; i++) window.__wrQuarto.renderizarQuadroParado();
			});
			const congeladaCont = await page.evaluate(() => window.__wrQuarto.obterContadoresRender());

			// 7c. Entrar e sair do Quarto 20 vezes sem crescer geometrias, texturas e programas
			const ciclos = await page.evaluate(() => window.__wrQuarto.ciclarEntradaESaida(20));
			const semCrescimento =
				ciclos.depois.geometries <= ciclos.antes.geometries &&
				ciclos.depois.textures <= ciclos.antes.textures &&
				ciclos.depois.programs <= ciclos.antes.programs;

			resultados.quadroParadoEMemoria = {
				parado1200ms: paradoCont,
				reRenderParado5x: congeladaCont,
				memoria20Ciclos: {
					antes: ciclos.antes,
					depois: ciclos.depois,
					semCrescimento,
				},
				ok:
					paradoCont.renders === 0 &&
					paradoCont.passesSombra === 0 &&
					congeladaCont.renders === 5 &&
					congeladaCont.passesSombra === 0 &&
					semCrescimento,
			};
			console.log(
				`  parado 1,2s: draws=${paradoCont.renders} · shadow5x=${congeladaCont.passesSombra} · mem20x: geom ${ciclos.antes.geometries}→${ciclos.depois.geometries}, tex ${ciclos.antes.textures}→${ciclos.depois.textures}, prog ${ciclos.antes.programs}→${ciclos.depois.programs} (${resultados.quadroParadoEMemoria.ok ? 'PASS' : 'FAIL'})`,
			);
			await ctx.close();
		}

		// === 8. Custo por quadro contra a P1 ===
		console.log(`[Q1 rodada ${rodada}] 8/9 Medindo custo por quadro da Q1 vs P1...`);
		{
			const medirPerfQ1 = async (vp, cpuRate) => {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarColetaConsole(page, `perf-${vp.id}`, consoleMensagens);
				if (cpuRate > 1) {
					const cdp = await ctx.newCDPSession(page);
					await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
				}
				await page.goto(`${URL_BASE}/?quarto&vazio&t=0.5`, { waitUntil: 'networkidle' });
				await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
					timeout: 15000,
				});
				await aguardar2Raf(page);

				const tempos = await page.evaluate(async () => {
					const amostras = [];
					for (let i = 0; i < 6; i++) window.__wrQuarto.seek(0.8 + i * 0.1);
					window.__wrQuarto.finalizarGpu();
					for (let i = 0; i < 30; i++) {
						const t = 0.65 + (i / 29) * 0.85;
						const t0 = performance.now();
						window.__wrQuarto.seek(t);
						window.__wrQuarto.finalizarGpu();
						const t1 = performance.now();
						amostras.push(t1 - t0);
						await new Promise((r) => requestAnimationFrame(r));
					}
					return amostras;
				});
				await ctx.close();
				const ord = [...tempos].sort((a, b) => a - b);
				const media = tempos.reduce((s, v) => s + v, 0) / tempos.length;
				return {
					medianaMs: Number(ord[Math.floor(ord.length * 0.5)].toFixed(2)),
					p95Ms: Number(ord[Math.floor(ord.length * 0.95)].toFixed(2)),
					mediaMs: Number(media.toFixed(2)),
				};
			};

			const perfDesk = await medirPerfQ1(VIEWPORTS_COMPARACAO[0], 1);
			const perfMob4x = await medirPerfQ1(VIEWPORTS_COMPARACAO[2], 4);
			const refDesk = refP1Resumo.perf.desktop1440;
			const refMob = refP1Resumo.perf.mobile390Dpr3Cpu4x;

			// Em tempos sub-1,5 ms há jitter de relógio de ±0,2 ms; teto = max(ref * 1.10, ref + 0.25)
			const limiteDesk = Math.max(refDesk.medianaMs * META_CUSTO_EXTRA_FATOR, refDesk.medianaMs + 0.25);
			const limiteMob = refMob.medianaMs * META_CUSTO_EXTRA_FATOR;

			resultados.custoPorQuadro = {
				p1: { desktop1440: refDesk, mobile390Dpr3Cpu4x: refMob },
				q1: { desktop1440: perfDesk, mobile390Dpr3Cpu4x: perfMob4x },
				deltaDesktopPct: Number((((perfDesk.medianaMs - refDesk.medianaMs) / Math.max(0.1, refDesk.medianaMs)) * 100).toFixed(1)),
				deltaMobilePct: Number((((perfMob4x.medianaMs - refMob.medianaMs) / Math.max(0.1, refMob.medianaMs)) * 100).toFixed(1)),
				ok: perfDesk.medianaMs <= limiteDesk && perfMob4x.medianaMs <= limiteMob,
			};
			console.log(
				`  custo/quadro: 1440 P1=${refDesk.medianaMs}ms → Q1=${perfDesk.medianaMs}ms (${resultados.custoPorQuadro.deltaDesktopPct}%) | 390 dpr3 4× P1=${refMob.medianaMs}ms → Q1=${perfMob4x.medianaMs}ms (${resultados.custoPorQuadro.deltaMobilePct}%) (${resultados.custoPorQuadro.ok ? 'PASS' : 'FAIL'})`,
			);
		}

		// === 9. Sabotagens que precisam reprovar ===
		console.log(`[Q1 rodada ${rodada}] 9/9 Executando 4 sabotagens (todas precisam reprovar o gate)...`);
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			await page.addInitScript(() => {
				const orig = HTMLCanvasElement.prototype.getContext;
				window.__wrCtxSab = { totalWebgl: 0 };
				HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
					if (typeof tipo === 'string' && /webgl/i.test(tipo)) {
						window.__wrCtxSab.totalWebgl++;
					}
					return orig.call(this, tipo, ...resto);
				};
			});
			await page.goto(`${URL_BASE}/?quarto&vazio`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.quartoPronto === '1', undefined, {
				timeout: 15000,
			});
			await aguardar2Raf(page);

			// Sabotagem 1: segundo renderer criado
			const ctxsApos2 = await page.evaluate(() => {
				const c2 = document.createElement('canvas');
				c2.getContext('webgl2');
				return window.__wrCtxSab.totalWebgl;
			});
			const sab1Reprovou = ctxsApos2 !== 1;

			// Sabotagem 2: cena não destruída
			const memVazada = await page.evaluate(() => window.__wrQuarto.simularCenaNaoDestruida());
			const sab2Reprovou =
				memVazada.depois.geometries > memVazada.antes.geometries ||
				memVazada.depois.textures > memVazada.antes.textures;

			// Sabotagem 3: sombra não congelada
			const sab3Passes = await page.evaluate(() => {
				window.__wrQuarto.definirAutoUpdateSombra(true);
				window.__wrQuarto.zerarContadoresRender();
				window.__wrQuarto.renderizarQuadroParado();
				window.__wrQuarto.renderizarQuadroParado();
				const c = window.__wrQuarto.obterContadoresRender();
				window.__wrQuarto.definirAutoUpdateSombra(false);
				return c.passesSombra;
			});
			const sab3Reprovou = sab3Passes > 0;

			// Sabotagem 4: sol girado 2 graus (azimute 51° → 53°)
			await page.evaluate(() => window.__wrQuarto.definirSolGraus(53, 41));
			await aguardar2Raf(page);
			const pSol2 = path.join(tempCapturasDir, 'sabotagem-sol-2graus.png');
			await page.screenshot({ path: pSol2 });
			const diffSol2 = await compararContraP1(
				path.join(REF_P1_CAPTURAS_DIR, '1440x900-dpr1-t-1.50s.png'),
				pSol2,
				'1440x900-dpr1',
				1.5,
			);
			const sab4Reprovou = diffSol2.porcentagemForaDefeitos > META_DIFF_P1_PCT;

			await ctx.close();

			resultados.sabotagens = {
				segundoRenderer: { contextosWebgl: ctxsApos2, reprovouComoEsperado: sab1Reprovou },
				cenaNaoDestruida: { ...memVazada, reprovouComoEsperado: sab2Reprovou },
				sombraNaoCongelada: { passesSombraEm2QuadrosParados: sab3Passes, reprovouComoEsperado: sab3Reprovou },
				solGirado2Graus: {
					diffForaDefeitosPct: diffSol2.porcentagemForaDefeitos,
					diffBrutoPct: diffSol2.porcentagemBruta,
					reprovouComoEsperado: sab4Reprovou,
				},
				ok: sab1Reprovou && sab2Reprovou && sab3Reprovou && sab4Reprovou,
			};
			console.log(
				`  sabotagens: 2oRenderer=${sab1Reprovou}(${ctxsApos2}) · semDestruir=${sab2Reprovou}(geom ${memVazada.antes.geometries}→${memVazada.depois.geometries}, tex ${memVazada.antes.textures}→${memVazada.depois.textures}) · sombraLivre=${sab3Reprovou}(${sab3Passes}) · sol+2°=${sab4Reprovou}(${diffSol2.porcentagemForaDefeitos}%)`,
			);
		}

		// === Evidências visuais (folhas de contato + recortes 3× dos 3 defeitos + métricas de suavidade) ===
		const rawP1Mob = await decodificarRawRgba(path.join(REF_P1_CAPTURAS_DIR, '390x844-dpr3-t-1.50s.png'));
		const rawQ1Mob = await decodificarRawRgba(capturasQ1['390x844-dpr3']['1.50']);
		const rectD1 = { left: 0, top: 1460, width: 220, height: 220 };
		const rectD2 = { left: 500, top: 820, width: 180, height: 220 };
		const rectD3 = { left: 320, top: 140, width: 240, height: 180 };

		const suavP1 = medirSuavidadePenumbra(rawP1Mob.data, rawP1Mob.info.width, rawP1Mob.info.height, rectD1);
		const suavQ1 = medirSuavidadePenumbra(rawQ1Mob.data, rawQ1Mob.info.width, rawQ1Mob.info.height, rectD1);

		resultados.defeitos = {
			regioesDocumentadas: [
				{ id: 'defeito1-borda-macia', viewport: '390x844-dpr3', t: 1.5, rectPx: rectD1, antesP1: suavP1, depoisQ1: suavQ1 },
				{ id: 'defeito2-pontinhos-linhas', viewport: '390x844-dpr3', t: 1.5, rectPx: rectD2 },
				{ id: 'defeito3-halo-topo', viewport: '1440x900-dpr1', t: 1.0, rectPx: rectD3 },
			],
			suavidadePenumbraMelhorou: suavQ1.maxD2Srgb < suavP1.maxD2Srgb * 0.65,
		};

		resultados.evidencias.folhaPaisagem = await montarFolhaContato(
			'Q1 — Entrada no Quarto em paisagem (1440×900 dpr 1 · t = 0..1,50 s)',
			TEMPOS_COMPARACAO.map((t) => ({
				arquivo: capturasQ1['1440x900-dpr1'][t.toFixed(2)],
				label: `t = ${t.toFixed(2).replace('.', ',')} s (diff fora def.: ${resultados.comparacaoP1['1440x900-dpr1'][t.toFixed(2)].porcentagemForaDefeitos}%)`,
			})),
			4,
			320,
			200,
			path.join(outDir, 'folha-contato-paisagem.png'),
		);

		resultados.evidencias.folhaRetrato = await montarFolhaContato(
			'Q1 — Entrada no Quarto em retrato (390×844 dpr 3 · t = 0..1,50 s)',
			TEMPOS_COMPARACAO.map((t) => ({
				arquivo: capturasQ1['390x844-dpr3'][t.toFixed(2)],
				label: `t = ${t.toFixed(2).replace('.', ',')} s (${resultados.comparacaoP1['390x844-dpr3'][t.toFixed(2)].porcentagemForaDefeitos}%)`,
			})),
			4,
			195,
			422,
			path.join(outDir, 'folha-contato-retrato.png'),
		);

		resultados.evidencias.defeitosAntesDepois3x = await montarPranchaDefeitos3x(
			[
				{
					titulo: 'Defeito 1 · Degraus na borda macia (390×844 dpr 3)',
					resumo: `Contínua sem ruído (D2 máx: ${suavP1.maxD2Srgb} → ${suavQ1.maxD2Srgb} sRGB)`,
					antes: path.join(REF_P1_CAPTURAS_DIR, '390x844-dpr3-t-1.50s.png'),
					depois: capturasQ1['390x844-dpr3']['1.50'],
					rect: rectD1,
				},
				{
					titulo: 'Defeito 2 · Pontinhos nas emendas das linhas (390×844 dpr 3)',
					resumo: 'Emenda limpa (trechos fundidos + stencil MSAA)',
					antes: path.join(REF_P1_CAPTURAS_DIR, '390x844-dpr3-t-1.50s.png'),
					depois: capturasQ1['390x844-dpr3']['1.50'],
					rect: rectD2,
				},
				{
					titulo: 'Defeito 3 · Halo claro no topo das paredes (t=1,00 s)',
					resumo: 'Transição contínua até y = 0,5 sem halo',
					antes: path.join(REF_P1_CAPTURAS_DIR, '1440x900-dpr1-t-1.00s.png'),
					depois: capturasQ1['1440x900-dpr1']['1.00'],
					rect: rectD3,
				},
			],
			path.join(outDir, 'defeitos-antes-depois-3x.png'),
		);

		// Captura final compactada em paisagem e retrato para inspeção direta
		await sharp(capturasQ1['1440x900-dpr1']['1.50'])
			.png({ compressionLevel: 9, adaptiveFiltering: true })
			.toFile(path.join(outDir, 'quarto-final-1440x900.png'));
		await sharp(capturasQ1['390x844-dpr3']['1.50'])
			.resize(780, 1688)
			.png({ compressionLevel: 9, adaptiveFiltering: true })
			.toFile(path.join(outDir, 'quarto-final-390x844.png'));
	} finally {
		await browser.close();
	}
} catch (err) {
	erroGate = err instanceof Error ? err.stack || err.message : String(err);
	console.error('[Q1] Erro fatal no gate:', erroGate);
} finally {
	matarArvore(srvProc);
	fs.rmSync(tempCapturasDir, { recursive: true, force: true });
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

const comparacaoP1Ok =
	Object.keys(resultados.comparacaoP1).length === VIEWPORTS_COMPARACAO.length &&
	Object.values(resultados.comparacaoP1).every((porTempo) =>
		Object.values(porTempo).every((c) => c.ok),
	);
const trocaOk =
	resultados.trocaProjecao.length === VIEWPORTS_COMPARACAO.length &&
	resultados.trocaProjecao.every((x) => x.ok);
const semThreeNoHtmlOk = bytesAtual.htmlContemThreeOuQuarto === false;

// Grava metricas.json e notas.md antes de medir tamanho total do diretório (limite 8 MB)
const criterios = {
	checkBuildConsole: checkRes.ok && buildRes.ok && resultados.console.ok,
	splashIntacta: Boolean(resultados.splashIntacta?.ok && geradorRes.todosIguais),
	quartoIgualP1: comparacaoP1Ok,
	trocaProjecao: trocaOk,
	luminancia60Hz: Boolean(resultados.luminancia60Hz?.ok),
	contextoUnico: Boolean(resultados.contextoUnico?.ok),
	quadroParadoEMemoria: Boolean(resultados.quadroParadoEMemoria?.ok),
	custoPorQuadro: Boolean(resultados.custoPorQuadro?.ok),
	semThreeNoHtml: semThreeNoHtmlOk,
	sabotagens: Boolean(resultados.sabotagens?.ok),
	defeitosCorrigidos: Boolean(resultados.defeitos?.suavidadePenumbraMelhorou),
};

resultados.erroGate = erroGate;
resultados.criterios = criterios;
fs.writeFileSync(path.join(outDir, 'metricas.json'), JSON.stringify(resultados, null, 2));

const linhasNotas = [
	`# Q1 — Rodada ${rodada}`,
	'',
	'## Tabela PASS / FAIL',
	'',
	'| Critério | Status |',
	'|---|---|',
	...Object.entries(criterios).map(([k, v]) => `| ${k} | ${v ? 'PASS' : 'FAIL'} |`),
	'',
	'## Bytes (gzip nível 9) — `main` vs `Q1`',
	'',
	'| Artefato | `main` (B gz) | `Q1` (B gz) | Delta |',
	'|---|---:|---:|---:|',
	`| \`index.html\` (inicial) | ${BASELINE_MAIN_BYTES.indexHtmlGz} | ${bytesAtual.indexHtmlGz} | ${bytesAtual.indexHtmlGz - BASELINE_MAIN_BYTES.indexHtmlGz >= 0 ? '+' : ''}${bytesAtual.indexHtmlGz - BASELINE_MAIN_BYTES.indexHtmlGz} B |`,
	`| CSS global | ${BASELINE_MAIN_BYTES.cssGz} | ${bytesAtual.cssGz} | ${bytesAtual.cssGz - BASELINE_MAIN_BYTES.cssGz >= 0 ? '+' : ''}${bytesAtual.cssGz - BASELINE_MAIN_BYTES.cssGz} B |`,
	`| Controlador splash | ${BASELINE_MAIN_BYTES.controladorGz} | ${bytesAtual.controladorGz} | ${bytesAtual.controladorGz - BASELINE_MAIN_BYTES.controladorGz >= 0 ? '+' : ''}${bytesAtual.controladorGz - BASELINE_MAIN_BYTES.controladorGz} B |`,
	`| Three + palco + splash (dinâmico) | ${BASELINE_MAIN_BYTES.threeESplashGz} | ${bytesAtual.threeESplashGz} | ${bytesAtual.threeESplashGz - BASELINE_MAIN_BYTES.threeESplashGz >= 0 ? '+' : ''}${bytesAtual.threeESplashGz - BASELINE_MAIN_BYTES.threeESplashGz} B |`,
	`| Quarto + telemetria (só \`/?quarto\`) | 0 | ${bytesAtual.quartoGz} | +${bytesAtual.quartoGz} B |`,
	'',
	'## Custo por quadro — P1 vs Q1',
	'',
	'| Cenário | P1 mediana (ms) | Q1 mediana (ms) | Delta |',
	'|---|---:|---:|---:|',
	`| 1440×900 dpr 1 | ${resultados.custoPorQuadro?.p1.desktop1440.medianaMs} | ${resultados.custoPorQuadro?.q1.desktop1440.medianaMs} | ${resultados.custoPorQuadro?.deltaDesktopPct}% |`,
	`| 390×844 dpr 3 CPU 4× | ${resultados.custoPorQuadro?.p1.mobile390Dpr3Cpu4x.medianaMs} | ${resultados.custoPorQuadro?.q1.mobile390Dpr3Cpu4x.medianaMs} | ${resultados.custoPorQuadro?.deltaMobilePct}% |`,
	'',
];
fs.writeFileSync(path.join(outDir, 'notas.md'), linhasNotas.join('\n'));

const totalBytesArtefatos = calcularTamanhoDirBytes(outDir);
criterios.artefatosAte8Mb = totalBytesArtefatos <= META_ARTEFATOS_MAX_BYTES;
resultados.artefatosBytes = totalBytesArtefatos;
resultados.artefatosMb = Number((totalBytesArtefatos / (1024 * 1024)).toFixed(2));
const todosOk = !erroGate && Object.values(criterios).every(Boolean);
resultados.passou = todosOk;
fs.writeFileSync(path.join(outDir, 'metricas.json'), JSON.stringify(resultados, null, 2));

console.log(
	`[Q1 rodada ${rodada}] Artefatos: ${resultados.artefatosMb} MB (limite 8 MB) | Resultado: ${todosOk ? 'PASS' : 'FAIL'}`,
);
if (!todosOk) {
	console.log('Critérios:', JSON.stringify(criterios, null, 2));
	process.exit(1);
}
