import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = 4412;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;
const LIMITE_ERRO_PCT = 2.0;
const LIMITE_ARTEFATOS_BYTES = 4 * 1024 * 1024;

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/p4-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'p4', `rodada-${rodada}`);
fs.mkdirSync(outDir, { recursive: true });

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

function anexarConsole(page, contextoNome, bucket) {
	page.on('console', (msg) => {
		const tipo = msg.type();
		if (tipo === 'error') {
			bucket.erros.push({ contexto: contextoNome, texto: msg.text() });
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

async function salvarPngOtimizado(bufOrPath, destinoPath, larguraMax = null) {
	let pipe = sharp(bufOrPath);
	if (larguraMax) {
		const meta = await pipe.metadata();
		if ((meta.width ?? 0) > larguraMax) {
			pipe = pipe.resize({ width: larguraMax, withoutEnlargement: true });
		}
	}
	await pipe.png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(destinoPath);
	return fs.statSync(destinoPath).size;
}

async function diffPngPct(bufA, bufB) {
	const rawA = await sharp(bufA).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const rawB = await sharp(bufB).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	if (rawA.info.width !== rawB.info.width || rawA.info.height !== rawB.info.height) {
		throw new Error('Dimensões divergentes no diff PNG.');
	}
	const diff = pixelmatch(rawA.data, rawB.data, null, rawA.info.width, rawA.info.height, {
		threshold: 0.08,
	});
	const total = rawA.info.width * rawA.info.height;
	return Number(((diff / total) * 100).toFixed(4));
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
// Execução do Gate P4
// ============================================================================
const consoleLog = { erros: [], pageErrors: [] };

console.log(`[P4 rodada ${rodada}] 1/7 Rodando npm run check e npm run build...`);
const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = rodarComandoRaiz('npm', ['run', 'build']);
console.log(
	`  check=${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs} ms) · build=${buildRes.ok ? 'PASS' : 'FAIL'} (${buildRes.duracaoMs} ms)`,
);
if (!checkRes.ok || !buildRes.ok) {
	console.error(checkRes.stderr || buildRes.stderr || checkRes.stdout || buildRes.stdout);
	process.exit(1);
}

console.log(`[P4 rodada ${rodada}] 2/7 Subindo servidor de produção (astro preview) na porta ${PORTA}...`);
const srvProc = spawn('npx', ['astro', 'preview', '--host', HOST, '--port', String(PORTA)], {
	cwd: ROOT_DIR,
	shell: true,
	stdio: 'ignore',
});

const resultados = {
	rodada,
	porta: PORTA,
	avisoFpsComputador:
		'OS FPS MEDIDOS NESTE COMPUTADOR NÃO VALEM COMO RESPOSTA — a resposta real sai apenas no Redmi Note 9S e no iPhone 13.',
	check: { ok: checkRes.ok, duracaoMs: checkRes.duracaoMs },
	build: { ok: buildRes.ok, duracaoMs: buildRes.duracaoMs },
	cenariosRendererInfo: [],
	determinismo: null,
	sombraTrocaReal: null,
	sabotagens: {
		triangulosDeclaradosNaoDesenhados: null,
		sombraNaoTrocada: null,
	},
	segundoPlanoReinicio: null,
	escadaMobileCpu4x: null,
	capturas: {},
	console: null,
	artefatosBytes: 0,
};

let browser = null;

try {
	await aguardarServidor(`${URL_BASE}/prototipo-p4/`);
	browser = await abrirNavegador();

	// === 3. Verificação de renderer.info, determinismo, troca de sombra e prints da cena ===
	console.log(`[P4 rodada ${rodada}] 3/7 Verificando renderer.info (<= 2%), determinismo e troca real de sombra...`);
	{
		const ctx = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			deviceScaleFactor: 1,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'cena-1440x900', consoleLog);

		await page.goto(`${URL_BASE}/prototipo-p4/?sem-ui=1`, { waitUntil: 'networkidle' });
		await page.waitForFunction(() => document.documentElement.dataset.p4CenaPronta === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);

		// Print limpo 1440x900 na base
		const bufCena1440 = await page.screenshot();
		const arqCena1440 = path.join(outDir, 'cena-1440x900.png');
		resultados.capturas.cena1440 = {
			arquivo: 'cena-1440x900.png',
			bytes: await salvarPngOtimizado(bufCena1440, arqCena1440, 1440),
		};

		const cenarios = [
			{ nome: 'so-quarto', cfg: { comMundos: false, vidro: true, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'tris-5k', cfg: { comMundos: true, trisPorMundo: 5000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'tris-10k', cfg: { comMundos: true, trisPorMundo: 10000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'base-20k-25ch', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'tris-40k', cfg: { comMundos: true, trisPorMundo: 40000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'chamadas-10', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 10, vidro: true, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'chamadas-50', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 50, vidro: true, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'sem-vidro', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: false, sombra: '4096-msm', dpr: 1 } },
			{ nome: 'sombra-2048', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: true, sombra: '2048-sem-msm', dpr: 1 } },
			{ nome: 'sem-sombra', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: true, sombra: 'sem-sombra', dpr: 1 } },
			{ nome: 'dpr-15', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 1.5 } },
			{ nome: 'dpr-2', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 2 } },
			{ nome: 'dpr-3', cfg: { comMundos: true, trisPorMundo: 20000, chamadasPorMundo: 25, vidro: true, sombra: '4096-msm', dpr: 3 } },
		];

		let bufSombra4096 = null;
		let bufSombra2048 = null;
		let bufSemSombra = null;
		let estadoSombra4096 = null;
		let estadoSombra2048 = null;
		let estadoSemSombra = null;

		for (const cen of cenarios) {
			const ins = await page.evaluate((c) => window.__wrP4Cena.aplicarConfig(c), cen.cfg);
			await aguardar2Raf(page);
			const okTris = ins.erroTrisPct <= LIMITE_ERRO_PCT;
			const okCham = ins.erroChamadasPct <= LIMITE_ERRO_PCT;
			const dprOk = Math.abs(ins.canvasLarguraPx - Math.round(ins.larguraCss * cen.cfg.dpr)) <= 2;

			resultados.cenariosRendererInfo.push({
				nome: cen.nome,
				trisDeclarados: ins.declarado.trisTotal,
				trisDesenhados: ins.desenhado.tris,
				erroTrisPct: ins.erroTrisPct,
				chamadasDeclaradas: ins.declarado.chamadasTotal,
				chamadasDesenhadas: ins.desenhado.chamadas,
				erroChamadasPct: ins.erroChamadasPct,
				dprEsperado: cen.cfg.dpr,
				canvasPx: `${ins.canvasLarguraPx}×${ins.canvasAlturaPx}`,
				sombraMapPx: ins.sombraReal.mapWidth,
				usarMomentos: ins.sombraReal.usarMomentosUniforme > 0.5,
				ok: okTris && okCham && dprOk,
			});

			if (cen.nome === 'base-20k-25ch') {
				bufSombra4096 = await page.screenshot();
				estadoSombra4096 = ins.sombraReal;
			} else if (cen.nome === 'sombra-2048') {
				bufSombra2048 = await page.screenshot();
				estadoSombra2048 = ins.sombraReal;
			} else if (cen.nome === 'sem-sombra') {
				bufSemSombra = await page.screenshot();
				estadoSemSombra = ins.sombraReal;
			}
		}

		const diff4096VsSem = await diffPngPct(bufSombra4096, bufSemSombra);
		const diff4096Vs2048 = await diffPngPct(bufSombra4096, bufSombra2048);

		resultados.sombraTrocaReal = {
			estado4096: estadoSombra4096,
			estado2048: estadoSombra2048,
			estadoSemSombra,
			diff4096VsSemPct: diff4096VsSem,
			diff4096Vs2048Pct: diff4096Vs2048,
			ok:
				estadoSombra4096.shadowMapEnabled === true &&
				estadoSombra4096.mapWidth === 4096 &&
				estadoSombra2048.shadowMapEnabled === true &&
				estadoSombra2048.mapWidth === 2048 &&
				estadoSombra2048.usarMomentosUniforme === 0 &&
				estadoSemSombra.shadowMapEnabled === false &&
				estadoSemSombra.mapWidth === 0 &&
				diff4096VsSem >= 0.3,
		};

		// Determinismo em 20k/25ch e 40k/50ch
		const det20 = await page.evaluate(() => window.__wrP4Cena.testarDeterminismo(20000, 25));
		const det40 = await page.evaluate(() => window.__wrP4Cena.testarDeterminismo(40000, 50));
		resultados.determinismo = {
			cenario20k: det20,
			cenario40k: det40,
			ok: det20.igual && det40.igual,
		};

		await ctx.close();
		console.log(
			`  renderer.info: ${resultados.cenariosRendererInfo.filter((c) => c.ok).length}/${resultados.cenariosRendererInfo.length} PASS · determinismo=${resultados.determinismo.ok ? 'PASS' : 'FAIL'} · sombraTroca=${resultados.sombraTrocaReal.ok ? 'PASS' : 'FAIL'} (diff 4096 vs sem=${diff4096VsSem}%)`,
		);
	}

	// Print da cena em 390x844 (dpr 2,75)
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2.75,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'cena-390x844', consoleLog);
		await page.goto(`${URL_BASE}/prototipo-p4/?sem-ui=1&dpr=2`, { waitUntil: 'networkidle' });
		await page.waitForFunction(() => document.documentElement.dataset.p4CenaPronta === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);
		const bufCena390 = await page.screenshot();
		resultados.capturas.cena390 = {
			arquivo: 'cena-390x844.png',
			bytes: await salvarPngOtimizado(bufCena390, path.join(outDir, 'cena-390x844.png'), 780),
		};
		await ctx.close();
	}

	// === 4. Sabotagens (provar que o gate acusa FAIL) ===
	console.log(`[P4 rodada ${rodada}] 4/7 Rodando sabotagens (triângulos não desenhados; sombra travada)...`);
	{
		const ctx = await browser.newContext({
			viewport: { width: 1280, height: 800 },
			deviceScaleFactor: 1,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'sabotagens', consoleLog);

		// Sabotagem 1: triângulos declarados e não desenhados
		await page.goto(`${URL_BASE}/prototipo-p4/?sem-ui=1&sabotar=triangulos-ocultos&dpr=1`, {
			waitUntil: 'networkidle',
		});
		await page.waitForFunction(() => document.documentElement.dataset.p4CenaPronta === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);
		const insSabTris = await page.evaluate(() => window.__wrP4Cena.obterInspecao());
		const gatePassariaTris =
			insSabTris.erroTrisPct <= LIMITE_ERRO_PCT && insSabTris.erroChamadasPct <= LIMITE_ERRO_PCT;
		resultados.sabotagens.triangulosDeclaradosNaoDesenhados = {
			trisDeclarados: insSabTris.declarado.trisTotal,
			trisDesenhados: insSabTris.desenhado.tris,
			erroTrisPct: insSabTris.erroTrisPct,
			chamadasDeclaradas: insSabTris.declarado.chamadasTotal,
			chamadasDesenhadas: insSabTris.desenhado.chamadas,
			erroChamadasPct: insSabTris.erroChamadasPct,
			vereditoRegra: gatePassariaTris ? 'PASS' : 'FAIL',
			detectouSabotagem: !gatePassariaTris,
		};

		// Sabotagem 2: sombra não trocada
		await page.goto(`${URL_BASE}/prototipo-p4/?sem-ui=1&sabotar=sombra-travada&dpr=1`, {
			waitUntil: 'networkidle',
		});
		await page.waitForFunction(() => document.documentElement.dataset.p4CenaPronta === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);
		const bufAntes = await page.screenshot();
		const insSabSombra = await page.evaluate(() =>
			window.__wrP4Cena.aplicarConfig({ sombra: 'sem-sombra' }),
		);
		await aguardar2Raf(page);
		const bufDepois = await page.screenshot();
		const diffSabSombra = await diffPngPct(bufAntes, bufDepois);
		const gatePassariaSombra =
			insSabSombra.sombraReal.shadowMapEnabled === false &&
			insSabSombra.sombraReal.mapWidth === 0 &&
			diffSabSombra >= 0.3;

		resultados.sabotagens.sombraNaoTrocada = {
			modoSolicitado: insSabSombra.sombraReal.modoSolicitado,
			shadowMapEnabledReal: insSabSombra.sombraReal.shadowMapEnabled,
			mapWidthReal: insSabSombra.sombraReal.mapWidth,
			diffPixelsPct: diffSabSombra,
			vereditoRegra: gatePassariaSombra ? 'PASS' : 'FAIL',
			detectouSabotagem: !gatePassariaSombra,
		};

		await ctx.close();
		console.log(
			`  sabotagem triângulos: erro=${insSabTris.erroTrisPct}% -> ${resultados.sabotagens.triangulosDeclaradosNaoDesenhados.vereditoRegra} (detectou=${resultados.sabotagens.triangulosDeclaradosNaoDesenhados.detectouSabotagem})`,
		);
		console.log(
			`  sabotagem sombra: map=${insSabSombra.sombraReal.mapWidth}px diff=${diffSabSombra}% -> ${resultados.sabotagens.sombraNaoTrocada.vereditoRegra} (detectou=${resultados.sabotagens.sombraNaoTrocada.detectouSabotagem})`,
		);
	}

	// === 5. Teste de segundo plano (visibilitychange recomeça o degrau) ===
	console.log(`[P4 rodada ${rodada}] 5/7 Testando recuperação ao ir para segundo plano...`);
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2.75,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'segundo-plano', consoleLog);
		await page.goto(`${URL_BASE}/prototipo-p4/teste/?degrau-ms=600`, { waitUntil: 'networkidle' });
		await page.waitForFunction(() => document.documentElement.dataset.p4TestePronto === '1', undefined, {
			timeout: 20000,
		});

		// Simula ocultação no meio do 1º degrau e volta à aba
		await page.evaluate(() => {
			let oculto = false;
			Object.defineProperty(document, 'hidden', {
				configurable: true,
				get: () => oculto,
			});
			window.__simularOculto = (v) => {
				oculto = v;
				document.dispatchEvent(new Event('visibilitychange'));
			};
		});

		await page.click('[data-p4-btn-comecar]');
		await page.waitForTimeout(450);
		await page.evaluate(() => window.__simularOculto(true));
		await page.waitForTimeout(300);
		await page.evaluate(() => window.__simularOculto(false));

		await page.waitForFunction(
			() => document.documentElement.dataset.p4TesteEstado === 'resultado',
			undefined,
			{ timeout: 120000 },
		);
		const relVis = await page.evaluate(() => window.__wrP4Teste.obterUltimoRelatorio());
		resultados.segundoPlanoReinicio = {
			concluiu: Boolean(relVis && relVis.degraus.length === 16),
			reiniciosSegundoPlanoTotal: relVis?.reiniciosSegundoPlanoTotal ?? 0,
			ok: Boolean(relVis && relVis.degraus.length === 16 && relVis.reiniciosSegundoPlanoTotal >= 1),
		};
		await ctx.close();
		console.log(
			`  segundo plano: concluiu=${resultados.segundoPlanoReinicio.concluiu} · reinícios=${resultados.segundoPlanoReinicio.reiniciosSegundoPlanoTotal} (${resultados.segundoPlanoReinicio.ok ? 'PASS' : 'FAIL'})`,
		);
	}

	// === 6. Escada inteira sozinha em Chromium 390x844 dpr 2,75 com CPU 4x ===
	console.log(`[P4 rodada ${rodada}] 6/7 Rodando a escada inteira (16 degraus) em 390×844 dpr 2,75 com CPU 4x...`);
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2.75,
			isMobile: true,
			hasTouch: true,
			permissions: ['clipboard-read', 'clipboard-write'],
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'escada-390x844-cpu4x', consoleLog);

		const cdp = await ctx.newCDPSession(page);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

		await page.goto(`${URL_BASE}/prototipo-p4/teste/`, { waitUntil: 'networkidle' });
		await page.waitForFunction(() => document.documentElement.dataset.p4TestePronto === '1', undefined, {
			timeout: 30000,
		});
		await aguardar2Raf(page);

		// Print inicial 390x844
		const bufIni390 = await page.screenshot();
		resultados.capturas.roteiroInicio390 = {
			arquivo: 'roteiro-inicio-390x844.png',
			bytes: await salvarPngOtimizado(bufIni390, path.join(outDir, 'roteiro-inicio-390x844.png'), 780),
		};

		// Clica em Começar e captura em andamento
		await page.click('[data-p4-btn-comecar]');
		await page.waitForTimeout(1800);
		const bufAnd390 = await page.screenshot();
		resultados.capturas.roteiroAndamento390 = {
			arquivo: 'roteiro-andamento-390x844.png',
			bytes: await salvarPngOtimizado(
				bufAnd390,
				path.join(outDir, 'roteiro-andamento-390x844.png'),
				780,
			),
		};

		// Aguarda terminar todos os 16 degraus sozinho (até 8 min com CPU 4x)
		await page.waitForFunction(
			() => document.documentElement.dataset.p4TesteEstado === 'resultado',
			undefined,
			{ timeout: 480000 },
		);
		await aguardar2Raf(page);

		// Print resultado 390x844 (topo + cartão)
		const bufRes390 = await page.screenshot({ fullPage: true });
		resultados.capturas.roteiroResultado390 = {
			arquivo: 'roteiro-resultado-390x844.png',
			bytes: await salvarPngOtimizado(
				bufRes390,
				path.join(outDir, 'roteiro-resultado-390x844.png'),
				780,
			),
		};

		// Salva também a imagem do cartão-print gerado no canvas 2D
		const cartaoDataUrl = await page.evaluate(() => {
			const c = document.querySelector('[data-p4-canvas-print]');
			return c ? c.toDataURL('image/png') : '';
		});
		if (cartaoDataUrl.startsWith('data:image/png;base64,')) {
			const bufCartao = Buffer.from(cartaoDataUrl.slice('data:image/png;base64,'.length), 'base64');
			resultados.capturas.cartaoPrint = {
				arquivo: 'roteiro-cartao-print.png',
				bytes: await salvarPngOtimizado(bufCartao, path.join(outDir, 'roteiro-cartao-print.png'), 780),
			};
		}

		// Clica em "Copiar resultado" e lê o texto copiado
		await page.click('[data-p4-btn-copiar]');
		await page.waitForTimeout(250);
		let textoClipboard = '';
		try {
			textoClipboard = await page.evaluate(() => navigator.clipboard.readText());
		} catch {
			textoClipboard = await page.evaluate(
				() => document.querySelector('[data-p4-texto-copiavel]')?.textContent ?? '',
			);
		}
		const rel = await page.evaluate(() => window.__wrP4Teste.obterUltimoRelatorio());

		const todosDegrausDentro2Pct =
			rel.degraus.length === 16 &&
			rel.degraus.every((d) => d.erroTrisPct <= LIMITE_ERRO_PCT && d.erroChamadasPct <= LIMITE_ERRO_PCT);

		const deltaGeom = rel.memoriaFim.geometriasThree - rel.memoriaInicio.geometriasThree;
		const deltaTex = rel.memoriaFim.texturasThree - rel.memoriaInicio.texturasThree;
		const deltaHeapMb =
			rel.memoriaInicio.usadaMb !== null && rel.memoriaFim.usadaMb !== null
				? Number((rel.memoriaFim.usadaMb - rel.memoriaInicio.usadaMb).toFixed(2))
				: null;
		// Estável: geometrias/texturas Three iguais (ou queda/estável) e heap sem crescimento descontrolado (< 35 MB)
		const memoriaEstavel =
			deltaGeom <= 4 && deltaTex <= 2 && (deltaHeapMb === null || deltaHeapMb <= 35);

		const textoCopiadoLegivel =
			textoClipboard.includes('WHITEROOM') &&
			textoClipboard.includes('VEREDITO BASE') &&
			textoClipboard.includes('O QUE PESOU MAIS') &&
			textoClipboard.includes('Perda por calor') &&
			rel.degraus.every((d) => textoClipboard.includes(d.fatorRotulo));

		resultados.escadaMobileCpu4x = {
			duracaoTotalS: rel.duracaoTotalS,
			totalDegraus: rel.degraus.length,
			todosDegrausDentro2Pct,
			maxErroTrisPct: Math.max(...rel.degraus.map((d) => d.erroTrisPct)),
			maxErroChamadasPct: Math.max(...rel.degraus.map((d) => d.erroChamadasPct)),
			perdasContexto: rel.perdasContexto,
			gpu: rel.gpu,
			memoriaInicio: rel.memoriaInicio,
			memoriaFim: rel.memoriaFim,
			deltaGeom,
			deltaTex,
			deltaHeapMb,
			memoriaEstavel,
			textoCopiadoLegivel,
			tamanhoTextoCopiado: textoClipboard.length,
			perdaCalorPct: rel.perdaCalorPct,
			oQuePesouMais: rel.oQuePesouMais.slice(0, 5),
			degraus: rel.degraus,
			ok:
				rel.degraus.length === 16 &&
				todosDegrausDentro2Pct &&
				rel.perdasContexto === 0 &&
				memoriaEstavel &&
				textoCopiadoLegivel,
		};

		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
		await ctx.close();
		console.log(
			`  escada 390×844 dpr 2,75 CPU 4x: ${rel.degraus.length}/16 degraus em ${rel.duracaoTotalS} s · maxErroTris=${resultados.escadaMobileCpu4x.maxErroTrisPct}% · perdas=${rel.perdasContexto} · memEstavel=${memoriaEstavel} (Δheap=${deltaHeapMb}MB, Δgeom=${deltaGeom}) · copiado=${textoCopiadoLegivel}`,
		);
	}

	// === 7. Prints do roteiro em 1440x900 ===
	console.log(`[P4 rodada ${rodada}] 7/7 Capturando prints do roteiro em 1440×900...`);
	{
		const ctx = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			deviceScaleFactor: 1,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'roteiro-1440x900', consoleLog);
		await page.goto(`${URL_BASE}/prototipo-p4/teste/?degrau-ms=450`, { waitUntil: 'networkidle' });
		await page.waitForFunction(() => document.documentElement.dataset.p4TestePronto === '1', undefined, {
			timeout: 20000,
		});
		await aguardar2Raf(page);
		const bufIni1440 = await page.screenshot();
		resultados.capturas.roteiroInicio1440 = {
			arquivo: 'roteiro-inicio-1440x900.png',
			bytes: await salvarPngOtimizado(
				bufIni1440,
				path.join(outDir, 'roteiro-inicio-1440x900.png'),
				1280,
			),
		};

		await page.click('[data-p4-btn-comecar]');
		await page.waitForFunction(
			() => document.documentElement.dataset.p4TesteEstado === 'resultado',
			undefined,
			{ timeout: 120000 },
		);
		await aguardar2Raf(page);
		const bufRes1440 = await page.screenshot();
		resultados.capturas.roteiroResultado1440 = {
			arquivo: 'roteiro-resultado-1440x900.png',
			bytes: await salvarPngOtimizado(
				bufRes1440,
				path.join(outDir, 'roteiro-resultado-1440x900.png'),
				1280,
			),
		};
		await ctx.close();
	}
} finally {
	if (browser) {
		await browser.close();
	}
	matarArvore(srvProc);
}

resultados.console = {
	erros: consoleLog.erros,
	pageErrors: consoleLog.pageErrors,
	ok: consoleLog.erros.length === 0 && consoleLog.pageErrors.length === 0,
};

const relatorioPath = path.join(outDir, 'relatorio.json');
fs.writeFileSync(relatorioPath, JSON.stringify(resultados, null, 2), 'utf8');
resultados.artefatosBytes = calcularTamanhoDirBytes(outDir);
fs.writeFileSync(relatorioPath, JSON.stringify(resultados, null, 2), 'utf8');

const criterios = [
	['astro check e build (0 erros)', resultados.check.ok && resultados.build.ok],
	[
		'renderer.info <= 2% em todos os cenários',
		resultados.cenariosRendererInfo.every((c) => c.ok),
	],
	['Determinismo (buffers idênticos em 2 execuções)', Boolean(resultados.determinismo?.ok)],
	['Troca real de sombra (4096 MSM / 2048 / sem)', Boolean(resultados.sombraTrocaReal?.ok)],
	[
		'Escada completa 390×844 dpr 2,75 CPU 4x (16 degraus)',
		Boolean(resultados.escadaMobileCpu4x?.ok),
	],
	['Recuperação ao voltar de segundo plano', Boolean(resultados.segundoPlanoReinicio?.ok)],
	['0 erros de console e de contexto', resultados.console.ok && (resultados.escadaMobileCpu4x?.perdasContexto ?? 1) === 0],
	[
		'Sabotagem triângulos não desenhados -> FAIL',
		Boolean(resultados.sabotagens.triangulosDeclaradosNaoDesenhados?.detectouSabotagem),
	],
	[
		'Sabotagem sombra não trocada -> FAIL',
		Boolean(resultados.sabotagens.sombraNaoTrocada?.detectouSabotagem),
	],
	['Artefatos <= 4 MB', resultados.artefatosBytes <= LIMITE_ARTEFATOS_BYTES],
];

console.log('\n=== RESUMO GATE P4 ===');
console.log(resultados.avisoFpsComputador);
for (const [nome, ok] of criterios) {
	console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${nome}`);
}
console.log(
	`  Artefatos em docs/gauntlet/p4/rodada-${rodada}/: ${(resultados.artefatosBytes / (1024 * 1024)).toFixed(2)} MB`,
);

const tudoOk = criterios.every(([, ok]) => ok);
process.exit(tudoOk ? 0 : 1);
