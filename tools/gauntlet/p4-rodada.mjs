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
const LIMITE_DISPERSAO_PCT = 15.0;
const LIMITE_ARTEFATOS_BYTES = 4 * 1024 * 1024;
const TOTAL_DEGRAUS = 19;

const argRodada = process.argv[2] ?? '2';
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
		if (msg.type() === 'error') {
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

function verificarCoerenciaTetos(rel) {
	const semFraseEstranha = !/até abaixo de 5 mil/i.test(rel.textoTetoResumo + rel.textoCopiavel);
	const teto30Coerente = rel.basePassou30 ? true : rel.tetoTris30fps !== 40000;
	const teto60Coerente = rel.basePassou60 ? true : rel.tetoTris60fps !== 40000;
	const cartaoInstavelCorreto = rel.bases.medidaInstavel
		? rel.veredito === 'instavel'
		: rel.veredito !== 'instavel';
	return {
		semFraseEstranha,
		teto30Coerente,
		teto60Coerente,
		cartaoInstavelCorreto,
		ok: semFraseEstranha && teto30Coerente && teto60Coerente && cartaoInstavelCorreto,
	};
}

// ============================================================================
// Execução do Gate P4 (Rodada 2)
// ============================================================================
const consoleLog = { erros: [], pageErrors: [] };

console.log(`[P4 rodada ${rodada}] 1/8 Rodando npm run check e npm run build...`);
const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = rodarComandoRaiz('npm', ['run', 'build']);
console.log(
	`  check=${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs} ms) · build=${buildRes.ok ? 'PASS' : 'FAIL'} (${buildRes.duracaoMs} ms)`,
);
if (!checkRes.ok || !buildRes.ok) {
	console.error(checkRes.stderr || buildRes.stderr || checkRes.stdout || buildRes.stdout);
	process.exit(1);
}

console.log(`[P4 rodada ${rodada}] 2/8 Subindo servidor de produção (astro preview) na porta ${PORTA}...`);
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
		pularAquecimento: null,
	},
	segundoPlanoReinicio: null,
	tresExecucoesCpu4x: null,
	capturas: {},
	console: null,
	artefatosBytes: 0,
};

let browser = null;

try {
	await aguardarServidor(`${URL_BASE}/prototipo-p4/`);
	browser = await abrirNavegador();

	// === 3. Verificação de renderer.info, determinismo, troca de sombra e prints da cena ===
	console.log(`[P4 rodada ${rodada}] 3/8 Verificando renderer.info (<= 2%), determinismo e troca real de sombra...`);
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

		const bufCena1440 = await page.screenshot();
		resultados.capturas.cena1440 = {
			arquivo: 'cena-1440x900.png',
			bytes: await salvarPngOtimizado(bufCena1440, path.join(outDir, 'cena-1440x900.png'), 1440),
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

		const det20 = await page.evaluate(() => window.__wrP4Cena.testarDeterminismo(20000, 25));
		const det40 = await page.evaluate(() => window.__wrP4Cena.testarDeterminismo(40000, 50));
		resultados.determinismo = {
			cenario20k: det20,
			cenario40k: det40,
			ok: det20.igual && det40.igual,
		};

		await ctx.close();
		console.log(
			`  renderer.info: ${resultados.cenariosRendererInfo.filter((c) => c.ok).length}/${resultados.cenariosRendererInfo.length} PASS · determinismo=${resultados.determinismo.ok ? 'PASS' : 'FAIL'} · sombraTroca=${resultados.sombraTrocaReal.ok ? 'PASS' : 'FAIL'} (diff=${diff4096VsSem}%)`,
		);
	}

	// Print da cena em 390x844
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

	// === 4. Sabotagens (triângulos não desenhados; sombra travada; pular aquecimento) ===
	console.log(`[P4 rodada ${rodada}] 4/8 Rodando 3 sabotagens (triângulos; sombra; pular aquecimento)...`);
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

		// Sabotagem 3: pular aquecimento (1ª base fria contra mediana das bases) em contexto limpo CPU 4x
		const ctxFrio = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2.75,
			isMobile: true,
			hasTouch: true,
		});
		const pageFrio = await ctxFrio.newPage();
		anexarConsole(pageFrio, 'sabotagem-sem-aquecimento', consoleLog);
		const cdpFrio = await ctxFrio.newCDPSession(pageFrio);
		await cdpFrio.send('Emulation.setCPUThrottlingRate', { rate: 4 });

		await pageFrio.goto(`${URL_BASE}/prototipo-p4/teste/?sabotar=sem-aquecimento&degrau-ms=800`, {
			waitUntil: 'networkidle',
		});
		await pageFrio.waitForFunction(
			() => document.documentElement.dataset.p4TestePronto === '1',
			undefined,
			{ timeout: 25000 },
		);
		await pageFrio.click('[data-p4-btn-comecar]');
		await pageFrio.waitForFunction(
			() => document.documentElement.dataset.p4TesteEstado === 'resultado',
			undefined,
			{ timeout: 180000 },
		);
		const relFrio = await pageFrio.evaluate(() => window.__wrP4Teste.obterUltimoRelatorio());
		const b1Fria = relFrio.degraus.find((d) => d.id === 'base-1');
		const gatePassariaAquec =
			relFrio.aquecimento.executado === true &&
			Math.abs(relFrio.bases.desvioPrimeiraBasePct) <= LIMITE_DISPERSAO_PCT;

		resultados.sabotagens.pularAquecimento = {
			aquecimentoExecutado: relFrio.aquecimento.executado,
			base1MsPorCena: b1Fria?.msPorCenaSync ?? null,
			medianaBasesMsPorCena: relFrio.bases.msPorCenaMediana,
			desvioPrimeiraBasePct: relFrio.bases.desvioPrimeiraBasePct,
			dispersaoBasesPct: relFrio.bases.dispersaoBasesPct,
			vereditoFrio: relFrio.veredito,
			vereditoRegra: gatePassariaAquec ? 'PASS' : 'FAIL',
			detectouSabotagem: !gatePassariaAquec && Math.abs(relFrio.bases.desvioPrimeiraBasePct) > LIMITE_DISPERSAO_PCT,
		};

		await cdpFrio.send('Emulation.setCPUThrottlingRate', { rate: 1 });
		await ctxFrio.close();

		console.log(
			`  sabotagem triângulos: erro=${insSabTris.erroTrisPct}% -> ${resultados.sabotagens.triangulosDeclaradosNaoDesenhados.vereditoRegra}`,
		);
		console.log(
			`  sabotagem sombra: map=${insSabSombra.sombraReal.mapWidth}px diff=${diffSabSombra}% -> ${resultados.sabotagens.sombraNaoTrocada.vereditoRegra}`,
		);
		console.log(
			`  sabotagem sem aquecimento: B1=${b1Fria?.msPorCenaSync}ms vs mediana=${relFrio.bases.msPorCenaMediana}ms (desvio ${relFrio.bases.desvioPrimeiraBasePct}%, disp ${relFrio.bases.dispersaoBasesPct}%) -> ${resultados.sabotagens.pularAquecimento.vereditoRegra}`,
		);
	}

	// === 5. Recuperação ao ir para segundo plano ===
	console.log(`[P4 rodada ${rodada}] 5/8 Testando recuperação ao ir para segundo plano...`);
	{
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2.75,
			isMobile: true,
			hasTouch: true,
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'segundo-plano', consoleLog);
		await page.goto(`${URL_BASE}/prototipo-p4/teste/?degrau-ms=450`, { waitUntil: 'networkidle' });
		await page.waitForFunction(() => document.documentElement.dataset.p4TestePronto === '1', undefined, {
			timeout: 20000,
		});

		await page.evaluate(() => {
			let oculto = false;
			Object.defineProperty(document, 'hidden', { configurable: true, get: () => oculto });
			window.__simularOculto = (v) => {
				oculto = v;
				document.dispatchEvent(new Event('visibilitychange'));
			};
		});

		await page.click('[data-p4-btn-comecar]');
		// Espera terminar o aquecimento e entrar no degrau 1
		await page.waitForFunction(
			() => {
				const txt = document.querySelector('[data-p4-progresso-contagem]')?.textContent ?? '';
				return txt.includes('Degrau 1 de');
			},
			undefined,
			{ timeout: 30000 },
		);
		await page.waitForTimeout(250);
		await page.evaluate(() => window.__simularOculto(true));
		await page.waitForTimeout(300);
		await page.evaluate(() => window.__simularOculto(false));

		await page.waitForFunction(
			() => document.documentElement.dataset.p4TesteEstado === 'resultado',
			undefined,
			{ timeout: 150000 },
		);
		const relVis = await page.evaluate(() => window.__wrP4Teste.obterUltimoRelatorio());
		resultados.segundoPlanoReinicio = {
			concluiu: Boolean(relVis && relVis.degraus.length === TOTAL_DEGRAUS),
			reiniciosSegundoPlanoTotal: relVis?.reiniciosSegundoPlanoTotal ?? 0,
			ok: Boolean(relVis && relVis.degraus.length === TOTAL_DEGRAUS && relVis.reiniciosSegundoPlanoTotal >= 1),
		};
		await ctx.close();
		console.log(
			`  segundo plano: concluiu=${resultados.segundoPlanoReinicio.concluiu} · reinícios=${resultados.segundoPlanoReinicio.reiniciosSegundoPlanoTotal} (${resultados.segundoPlanoReinicio.ok ? 'PASS' : 'FAIL'})`,
		);
	}

	// === 6. 3 execuções seguidas em Chromium 390x844 dpr 2,75 com CPU 4x ===
	console.log(`[P4 rodada ${rodada}] 6/8 Rodando 3 execuções seguidas (19 degraus) em 390×844 dpr 2,75 com CPU 4x...`);
	{
		const execucoes = [];
		const ctx = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2.75,
			isMobile: true,
			hasTouch: true,
			permissions: ['clipboard-read', 'clipboard-write'],
		});
		const page = await ctx.newPage();
		anexarConsole(page, 'tres-execucoes-cpu4x', consoleLog);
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

		for (let runIdx = 1; runIdx <= 3; runIdx++) {
			if (runIdx === 1) {
				await page.click('[data-p4-btn-comecar]');
				// Captura tela "Aquecendo"
				await page.waitForTimeout(700);
				const bufAq390 = await page.screenshot();
				resultados.capturas.roteiroAquecendo390 = {
					arquivo: 'roteiro-aquecendo-390x844.png',
					bytes: await salvarPngOtimizado(
						bufAq390,
						path.join(outDir, 'roteiro-aquecendo-390x844.png'),
						780,
					),
				};
				// Espera entrar no Degrau 1 para print em andamento
				await page.waitForFunction(
					() => (document.querySelector('[data-p4-progresso-contagem]')?.textContent ?? '').includes('Degrau 1 de'),
					undefined,
					{ timeout: 40000 },
				);
				await page.waitForTimeout(800);
				const bufAnd390 = await page.screenshot();
				resultados.capturas.roteiroAndamento390 = {
					arquivo: 'roteiro-andamento-390x844.png',
					bytes: await salvarPngOtimizado(
						bufAnd390,
						path.join(outDir, 'roteiro-andamento-390x844.png'),
						780,
					),
				};
			} else {
				await page.click('[data-p4-btn-repetir]');
			}

			await page.waitForFunction(
				() => document.documentElement.dataset.p4TesteEstado === 'resultado',
				undefined,
				{ timeout: 420000 },
			);
			await aguardar2Raf(page);

			const rel = await page.evaluate(() => window.__wrP4Teste.obterUltimoRelatorio());
			const uiInfo = await page.evaluate(() => {
				const box = document.querySelector('[data-p4-veredito-box]');
				return {
					vereditoTitulo: document.querySelector('[data-p4-veredito-titulo]')?.textContent ?? '',
					dispersaoTexto: document.querySelector('[data-p4-dispersao-texto]')?.textContent ?? '',
					boxAmarelo: Boolean(box?.classList.contains('border-amber-600')),
				};
			});

			let textoClipboard = '';
			if (runIdx === 1) {
				const bufRes390 = await page.screenshot({ fullPage: true });
				resultados.capturas.roteiroResultado390 = {
					arquivo: 'roteiro-resultado-390x844.png',
					bytes: await salvarPngOtimizado(
						bufRes390,
						path.join(outDir, 'roteiro-resultado-390x844.png'),
						780,
					),
				};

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

				await page.click('[data-p4-btn-copiar]');
				await page.waitForTimeout(250);
				try {
					textoClipboard = await page.evaluate(() => navigator.clipboard.readText());
				} catch {
					textoClipboard = rel.textoCopiavel;
				}
			} else {
				textoClipboard = rel.textoCopiavel;
			}

			const todosDentro2Pct =
				rel.degraus.length === TOTAL_DEGRAUS &&
				rel.degraus.every((d) => d.erroTrisPct <= LIMITE_ERRO_PCT && d.erroChamadasPct <= LIMITE_ERRO_PCT);
			const deltaGeom = rel.memoriaFim.geometriasThree - rel.memoriaInicio.geometriasThree;
			const deltaTex = rel.memoriaFim.texturasThree - rel.memoriaInicio.texturasThree;
			const deltaHeapMb =
				rel.memoriaInicio.usadaMb !== null && rel.memoriaFim.usadaMb !== null
					? Number((rel.memoriaFim.usadaMb - rel.memoriaInicio.usadaMb).toFixed(2))
					: null;
			const memoriaEstavel = deltaGeom <= 4 && deltaTex <= 2 && (deltaHeapMb === null || deltaHeapMb <= 35);
			const coerencia = verificarCoerenciaTetos(rel);
			const linhasCopiadas = textoClipboard.split('\n');
			const maxLinhaChars = Math.max(...linhasCopiadas.map((l) => l.length));
			const textoCopiadoOk =
				textoClipboard.includes('WHITEROOM P4') &&
				textoClipboard.includes('VEREDITO BASE') &&
				textoClipboard.includes('Dispersao bases') &&
				textoClipboard.includes('BASES (5)') &&
				textoClipboard.includes('DEGRAUS (14)') &&
				rel.degraus.every((d) => textoClipboard.includes(d.fatorRotulo)) &&
				maxLinhaChars <= 96;

			const dispersaoVisivelUi =
				uiInfo.dispersaoTexto.includes('Dispersão das bases:') &&
				(!rel.bases.medidaInstavel || (uiInfo.boxAmarelo && /instável/i.test(uiInfo.vereditoTitulo)));

			const top2 = rel.oQuePesouMais.slice(0, 2).map((x) => x.fatorCurto);

			const resumoExec = {
				execucao: runIdx,
				duracaoTotalS: rel.duracaoTotalS,
				totalDegraus: rel.degraus.length,
				veredito: rel.veredito,
				aquecimento: rel.aquecimento,
				bases: rel.bases,
				perdaCalorPct: rel.perdaCalorPct,
				top2Fatores: top2,
				top5Fatores: rel.oQuePesouMais.slice(0, 5),
				textoTetoResumo: rel.textoTetoResumo,
				todosDentro2Pct,
				maxErroTrisPct: Math.max(...rel.degraus.map((d) => d.erroTrisPct)),
				maxErroChamadasPct: Math.max(...rel.degraus.map((d) => d.erroChamadasPct)),
				perdasContexto: rel.perdasContexto,
				deltaGeom,
				deltaTex,
				deltaHeapMb,
				memoriaEstavel,
				coerencia,
				dispersaoVisivelUi,
				textoCopiadoOk,
				maxLinhaWhatsAppChars: maxLinhaChars,
				degraus: runIdx === 1 ? rel.degraus : undefined,
			};
			execucoes.push(resumoExec);

			console.log(
				`  exec ${runIdx}/3: ${rel.duracaoTotalS}s · veredito=${rel.veredito} · dispBases=${rel.bases.dispersaoBasesPct}% (B1 desv ${rel.bases.desvioPrimeiraBasePct}%) · top2=[${top2.join(', ')}] · erro=${resumoExec.maxErroTrisPct}% · mem=${memoriaEstavel}`,
			);
		}

		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
		await ctx.close();

		const estaveis = execucoes.filter((e) => !e.bases.medidaInstavel);
		const todasInstaveisCorretas = execucoes.every(
			(e) => !e.bases.medidaInstavel || (e.veredito === 'instavel' && e.dispersaoVisivelUi),
		);

		const mesmoVereditoEstaveis =
			estaveis.length <= 1 || estaveis.every((e) => e.veredito === estaveis[0].veredito);
		const mesmaOrdemTop2Estaveis =
			estaveis.length <= 1 ||
			estaveis.every(
				(e) =>
					e.top2Fatores[0] === estaveis[0].top2Fatores[0] &&
					e.top2Fatores[1] === estaveis[0].top2Fatores[1],
			);

		const todasBasicasOk = execucoes.every(
			(e) =>
				e.totalDegraus === TOTAL_DEGRAUS &&
				e.todosDentro2Pct &&
				e.perdasContexto === 0 &&
				e.memoriaEstavel &&
				e.coerencia.ok &&
				e.dispersaoVisivelUi &&
				e.textoCopiadoOk &&
				e.duracaoTotalS <= 200,
		);

		resultados.tresExecucoesCpu4x = {
			execucoes,
			quantidadeEstaveis: estaveis.length,
			quantidadeInstaveis: execucoes.length - estaveis.length,
			dispersoesBasesPct: execucoes.map((e) => e.bases.dispersaoBasesPct),
			vereditos: execucoes.map((e) => e.veredito),
			top2PorExecucao: execucoes.map((e) => e.top2Fatores),
			mesmoVereditoEstaveis,
			mesmaOrdemTop2Estaveis,
			todasInstaveisCorretas,
			todasBasicasOk,
			// Regra do briefing: se a máquina carregada causar instabilidade, o cartão mostrar "instável" conta como certo;
			// nas execuções estáveis, veredito e ordem dos 2 fatores mais pesados devem coincidir.
			ok: todasBasicasOk && todasInstaveisCorretas && mesmoVereditoEstaveis && mesmaOrdemTop2Estaveis,
		};
	}

	// === 7. Prints do roteiro em 1440x900 ===
	console.log(`[P4 rodada ${rodada}] 7/8 Capturando prints do roteiro em 1440×900...`);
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
			{ timeout: 150000 },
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

console.log(`[P4 rodada ${rodada}] 8/8 Gravando relatório e conferindo critérios...`);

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
		'renderer.info <= 2% nos 13 cenários',
		resultados.cenariosRendererInfo.every((c) => c.ok),
	],
	['Determinismo (buffers idênticos em 2 execuções)', Boolean(resultados.determinismo?.ok)],
	['Troca real de sombra (4096 MSM / 2048 / sem)', Boolean(resultados.sombraTrocaReal?.ok)],
	[
		'3 execuções CPU 4x (mesmo veredito + mesma ordem top 2 + dispersão + coerência)',
		Boolean(resultados.tresExecucoesCpu4x?.ok),
	],
	['Recuperação ao voltar de segundo plano', Boolean(resultados.segundoPlanoReinicio?.ok)],
	['0 erros de console e de contexto', resultados.console.ok],
	[
		'Sabotagem triângulos não desenhados -> FAIL',
		Boolean(resultados.sabotagens.triangulosDeclaradosNaoDesenhados?.detectouSabotagem),
	],
	[
		'Sabotagem sombra não trocada -> FAIL',
		Boolean(resultados.sabotagens.sombraNaoTrocada?.detectouSabotagem),
	],
	[
		'Sabotagem pular aquecimento (1ª base vs mediana) -> FAIL',
		Boolean(resultados.sabotagens.pularAquecimento?.detectouSabotagem),
	],
	['Artefatos <= 4 MB', resultados.artefatosBytes <= LIMITE_ARTEFATOS_BYTES],
];

console.log('\n=== RESUMO GATE P4 (RODADA ' + rodada + ') ===');
console.log(resultados.avisoFpsComputador);
for (const [nome, ok] of criterios) {
	console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${nome}`);
}
if (resultados.tresExecucoesCpu4x) {
	console.log(
		`  Dispersões das bases (3 execs): ${resultados.tresExecucoesCpu4x.dispersoesBasesPct.map((d) => `${d}%`).join(' | ')}`,
	);
	console.log(
		`  Vereditos (3 execs): ${resultados.tresExecucoesCpu4x.vereditos.join(' | ')}`,
	);
	console.log(
		`  Top 2 fatores (3 execs): ${resultados.tresExecucoesCpu4x.top2PorExecucao.map((t) => `[${t.join(', ')}]`).join(' | ')}`,
	);
}
console.log(
	`  Artefatos em docs/gauntlet/p4/rodada-${rodada}/: ${(resultados.artefatosBytes / (1024 * 1024)).toFixed(2)} MB`,
);

const tudoOk = criterios.every(([, ok]) => ok);
process.exit(tudoOk ? 0 : 1);
