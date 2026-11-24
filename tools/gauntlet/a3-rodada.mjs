import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import { analisarGeometria } from '../low-poly/geometria.mjs';
import { deltaEOklab, hexParaOklab, linearSrgbParaOklab, srgbParaLinear } from '../low-poly/cor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = 4407;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const argRodada = process.argv[2];
if (!argRodada || !/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/a3-rodada.mjs <numero-da-rodada>');
	process.exit(1);
}

const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', `rodada-${rodada}`);
const codexDir = path.join(outDir, 'para-codex');
fs.mkdirSync(codexDir, { recursive: true });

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

async function aguardarServidor(url, timeoutMs = 30000) {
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

/**
 * Carrega src/scripts/prototipo-a3 diretamente no Node 26 via strip-types nativo
 * com hook leve para resolver imports relativos sem extensão (.ts).
 */
async function carregarModulosA3Node() {
	registerHooks({
		resolve(specifier, context, nextResolve) {
			if (
				(specifier.startsWith('./') || specifier.startsWith('../')) &&
				!path.extname(specifier) &&
				context.parentURL?.startsWith('file://')
			) {
				const dirPai = path.dirname(fileURLToPath(context.parentURL));
				const candTs = path.resolve(dirPai, `${specifier}.ts`);
				if (fs.existsSync(candTs)) {
					return { url: pathToFileURL(candTs).href, shortCircuit: true };
				}
			}
			return nextResolve(specifier, context);
		},
	});

	const base = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3');
	const imp = (rel) => import(pathToFileURL(path.join(base, rel)).href);

	const [
		medidas,
		paleta,
		vitrine,
		terreno,
		agua,
		trilha,
		arvore,
		colmeia,
		abrigo,
		pedra,
		vegetacao,
		passaporte,
	] = await Promise.all([
		imp('medidas.ts'),
		imp('paleta.ts'),
		imp('vitrine.ts'),
		imp('pecas/terreno.ts'),
		imp('pecas/agua.ts'),
		imp('pecas/trilha.ts'),
		imp('pecas/arvore.ts'),
		imp('pecas/colmeia.ts'),
		imp('pecas/abrigo.ts'),
		imp('pecas/pedra.ts'),
		imp('pecas/vegetacao.ts'),
		imp('pecas/passaporte.ts'),
	]);

	return {
		mod: {
			...medidas,
			...paleta,
			...vitrine,
			...terreno,
			...agua,
			...trilha,
			...arvore,
			...colmeia,
			...abrigo,
			...pedra,
			...vegetacao,
			...passaporte,
		},
		limpar: () => {},
	};
}

/**
 * Varre arquivos TS de src/scripts/prototipo-a3 contra regras proibidas:
 * sem Math.random, sem seededRandom, sem Line*, sem .map/TextureLoader, sem transmission.
 */
function verificarRegrasCodigo() {
	const baseDir = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3');
	const arquivos = [];
	function walk(dir) {
		for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, item.name);
			if (item.isDirectory()) walk(full);
			else if (item.name.endsWith('.ts')) arquivos.push(full);
		}
	}
	walk(baseDir);

	const padroes = [
		{ nome: 'Math.random', re: /\bMath\.random\b/ },
		{ nome: 'seededRandom', re: /\bseededRandom\b/ },
		{ nome: 'THREE.Line*', re: /\b(?:new\s+THREE\.)?Line(?:Segments|Loop)?\s*\(/ },
		{ nome: 'TextureLoader/CanvasTexture', re: /\b(?:TextureLoader|CanvasTexture|DataTexture)\b/ },
		{ nome: 'transmission', re: /\btransmission\s*:/ },
		{ nome: 'EffectComposer', re: /\bEffectComposer\b/ },
	];

	const violacoes = [];
	for (const arq of arquivos) {
		const txt = fs.readFileSync(arq, 'utf8');
		// Remove comentários de linha e bloco antes de testar padrões
		const semCom = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
		for (const p of padroes) {
			if (p.re.test(semCom)) {
				violacoes.push({
					arquivo: path.relative(ROOT_DIR, arq).replace(/\\/g, '/'),
					regra: p.nome,
				});
			}
		}
	}
	return { ok: violacoes.length === 0, arquivosVerificados: arquivos.length, violacoes };
}

/**
 * Funções puras de validação reutilizadas tanto no cenário real quanto nas 3 provas de sabotagem!
 */
function validarAlturas(medidasAlvo, objetosMedidos, toleranciaPct = 2.0) {
	const itens = [];
	for (const item of objetosMedidos) {
		const box = new THREE.Box3().setFromObject(item.obj);
		const medido = item.eixo === 'x' ? box.max.x - box.min.x : item.eixo === 'z' ? box.max.z - box.min.z : box.max.y - box.min.y;
		const esperado = item.esperado;
		const erroPct = Math.abs(medido - esperado) / esperado * 100;
		itens.push({
			nome: item.nome,
			medidoM: Number(medido.toFixed(5)),
			esperadoM: Number(esperado.toFixed(5)),
			medidoFracH: Number((medido / medidasAlvo.H).toFixed(4)),
			esperadoFracH: Number((esperado / medidasAlvo.H).toFixed(4)),
			erroPct: Number(erroPct.toFixed(3)),
			ok: erroPct <= toleranciaPct,
		});
	}
	return { ok: itens.every((i) => i.ok), toleranciaPct, itens };
}

function validarVaoPassaporte(vitRef, H, vaoEsperado, toleranciaPct = 2.0) {
	vitRef.raiz.updateMatrixWorld(true);
	const boxPass = new THREE.Box3().setFromObject(vitRef.passaportePivo);
	const vaoReal = boxPass.min.y - vitRef.yTopoVidro;
	const erroPct = Math.abs(vaoReal - vaoEsperado) / vaoEsperado * 100;
	return {
		ok: erroPct <= toleranciaPct,
		vaoRealM: Number(vaoReal.toFixed(5)),
		vaoEsperadoM: Number(vaoEsperado.toFixed(5)),
		vaoRealFracH: Number((vaoReal / H).toFixed(4)),
		erroPct: Number(erroPct.toFixed(3)),
	};
}

function validarLimitesVidro(vitRef, VITRINE) {
	vitRef.raiz.updateMatrixWorld(true);
	const eps = 0.0025;
	const minX = -VITRINE.meiaLarguraVidro - eps;
	const maxX = VITRINE.meiaLarguraVidro + eps;
	const minY = vitRef.yTopoBase - eps;
	const maxY = vitRef.yTopoVidro + eps;
	const minZ = -VITRINE.meiaProfundidadeVidro - eps;
	const maxZ = VITRINE.meiaProfundidadeVidro + eps;

	const alvos = [
		{ nome: 'terreno', obj: vitRef.terreno },
		{ nome: 'agua', obj: vitRef.agua },
		{ nome: 'trilha', obj: vitRef.trilha },
		{ nome: 'arvore', obj: vitRef.arvore },
		{ nome: 'arvore-secundaria', obj: vitRef.arvoreSecundaria },
		{ nome: 'abrigo', obj: vitRef.abrigo },
		{ nome: 'vegetacao', obj: vitRef.vegetacao },
		...vitRef.colmeias.map((c) => ({ nome: c.name, obj: c })),
		...vitRef.pedras.map((p) => ({ nome: p.name, obj: p })),
	];

	const problemas = [];
	for (const a of alvos) {
		const b = new THREE.Box3().setFromObject(a.obj);
		if (b.min.x < minX || b.max.x > maxX || b.min.y < minY || b.max.y > maxY || b.min.z < minZ || b.max.z > maxZ) {
			problemas.push({
				nome: a.nome,
				min: [b.min.x, b.min.y, b.min.z].map((v) => Number(v.toFixed(4))),
				max: [b.max.x, b.max.y, b.max.z].map((v) => Number(v.toFixed(4))),
			});
		}
	}
	return { ok: problemas.length === 0, problemas };
}

function validarEncaixeTerreno(vitRef, alturaTerreno, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const tolM = 0.004 * H;
	const itens = [];

	// Terreno assenta na base branca
	const boxTerr = new THREE.Box3().setFromObject(vitRef.terreno);
	const erroTerr = boxTerr.min.y - vitRef.yTopoBase;
	itens.push({
		nome: 'terreno-na-base',
		minY: Number(boxTerr.min.y.toFixed(5)),
		esperadoY: Number(vitRef.yTopoBase.toFixed(5)),
		erroM: Number(erroTerr.toFixed(5)),
		ok: Math.abs(erroTerr) <= tolM,
	});

	const apoiados = [
		{ nome: 'arvore', obj: vitRef.arvore },
		{ nome: 'arvore-secundaria', obj: vitRef.arvoreSecundaria },
		{ nome: 'abrigo', obj: vitRef.abrigo },
		...vitRef.colmeias.map((c) => ({ nome: c.name, obj: c })),
		...vitRef.pedras.map((p) => ({ nome: p.name, obj: p })),
	];

	for (const ap of apoiados) {
		const b = new THREE.Box3().setFromObject(ap.obj);
		const esperado = vitRef.yTopoBase + alturaTerreno(ap.obj.position.x, ap.obj.position.z);
		const erro = b.min.y - esperado;
		itens.push({
			nome: ap.nome,
			minY: Number(b.min.y.toFixed(5)),
			esperadoY: Number(esperado.toFixed(5)),
			erroM: Number(erro.toFixed(5)),
			ok: Math.abs(erro) <= tolM,
		});
	}

	return { ok: itens.every((i) => i.ok), toleranciaM: Number(tolM.toFixed(5)), itens };
}

function validarColisoesColmeias(vitRef, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const colisoes = [];
	const caixasColmeias = vitRef.colmeias.map((c) => ({
		nome: c.name,
		box: new THREE.Box3().setFromObject(c),
	}));

	// Caixa do tronco do ipê (porção inferior onde colmeias poderiam bater)
	const xArv = vitRef.arvore.position.x;
	const zArv = vitRef.arvore.position.z;
	const yArv = vitRef.yTopoBase + vitRef.arvore.position.y;
	const boxTroncoIpe = new THREE.Box3(
		new THREE.Vector3(xArv - 0.05 * H, yArv, zArv - 0.05 * H),
		new THREE.Vector3(xArv + 0.08 * H, yArv + 0.30 * H, zArv + 0.05 * H),
	);

	const outros = [
		{ nome: 'tronco-ipe', box: boxTroncoIpe },
		{ nome: 'abrigo', box: new THREE.Box3().setFromObject(vitRef.abrigo) },
		{ nome: 'agua', box: new THREE.Box3().setFromObject(vitRef.agua) },
		...vitRef.pedras.map((p) => ({ nome: p.name, box: new THREE.Box3().setFromObject(p) })),
	];

	// Colmeia × Colmeia
	for (let i = 0; i < caixasColmeias.length; i++) {
		for (let j = i + 1; j < caixasColmeias.length; j++) {
			if (caixasColmeias[i].box.intersectsBox(caixasColmeias[j].box)) {
				colisoes.push(`${caixasColmeias[i].nome} × ${caixasColmeias[j].nome}`);
			}
		}
		// Colmeia × Outras peças
		for (const o of outros) {
			if (caixasColmeias[i].box.intersectsBox(o.box)) {
				colisoes.push(`${caixasColmeias[i].nome} × ${o.nome}`);
			}
		}
	}

	return { ok: colisoes.length === 0, colisoes };
}

function validarAnaliseGeometriaPeca(nome, obj, H, categoria) {
	const g = analisarGeometria(obj, { alturaH: H });
	const problemas = [];
	if (g.triangulosDegenerados > 0) problemas.push(`${g.triangulosDegenerados} degenerados`);
	if (g.arestasWindingInconsistente > 0) problemas.push(`${g.arestasWindingInconsistente} arestas winding inconsistente`);
	if (g.cascasInvertidas > 0) problemas.push(`${g.cascasInvertidas} cascas invertidas`);
	if (g.arestasBorda > 0) problemas.push(`${g.arestasBorda} arestas de borda (fenda)`);
	if (g.arestasNaoManifold > 0) problemas.push(`${g.arestasNaoManifold} arestas não-manifold`);
	if (g.triangulosComGradiente > 0) problemas.push(`${g.triangulosComGradiente} triângulos com gradiente`);
	if (categoria === 'natureza' && g.triangulosComNormalSuave > 0) {
		problemas.push(`${g.triangulosComNormalSuave} triângulos com normal suave em natureza`);
	}
	return {
		nome,
		categoria,
		ok: problemas.length === 0,
		triangulos: g.triangulos,
		chamadasDesenho: g.chamadasDesenho,
		degenerados: g.triangulosDegenerados,
		windingInconsistente: g.arestasWindingInconsistente,
		cascasInvertidas: g.cascasInvertidas,
		arestasBorda: g.arestasBorda,
		arestasNaoManifold: g.arestasNaoManifold,
		problemas,
	};
}

function extrairHashBuffers(objeto) {
	let soma = 2166136261 >>> 0;
	let totalFloats = 0;
	objeto.traverse((no) => {
		if (!no.isMesh) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		const arr = pos.array;
		for (let i = 0; i < arr.length; i++) {
			const quant = Math.round(arr[i] * 1e5);
			soma ^= quant & 0xff;
			soma = Math.imul(soma, 16777619) >>> 0;
			soma ^= (quant >> 8) & 0xff;
			soma = Math.imul(soma, 16777619) >>> 0;
			totalFloats++;
		}
	});
	return { hash: soma.toString(16).padStart(8, '0'), totalFloats };
}

async function otimizarPng(caminhoPng, opcoes = {}) {
	const buf = fs.readFileSync(caminhoPng);
	let pipeline = sharp(buf);
	if (opcoes.palette) {
		pipeline = pipeline.png({ compressionLevel: 9, palette: true, quality: 92, effort: 8 });
	} else {
		pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true, effort: 8 });
	}
	const out = await pipeline.toBuffer();
	fs.writeFileSync(caminhoPng, out);
	return out.length;
}

function tamanhoPastaBytes(dir) {
	let total = 0;
	for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, item.name);
		if (item.isDirectory()) total += tamanhoPastaBytes(full);
		else total += fs.statSync(full).size;
	}
	return total;
}

/**
 * Gera comparativo antes-depois.png (Rodada 1 × Rodada atual na aproximação, cinza e cor).
 */
async function gerarAntesDepois(dirSaida, rodadaAtual) {
	const dirR1 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-1');
	const pares = [
		{ arquivo: path.join(dirR1, 'aproximacao-cinza.png'), rotulo: 'Rodada 1 · Aproximação (Cinza)' },
		{ arquivo: path.join(dirSaida, 'aproximacao-cinza.png'), rotulo: `Rodada ${rodadaAtual} · Aproximação (Cinza)` },
		{ arquivo: path.join(dirR1, 'aproximacao-cor.png'), rotulo: 'Rodada 1 · Aproximação (Cor v0)' },
		{ arquivo: path.join(dirSaida, 'aproximacao-cor.png'), rotulo: `Rodada ${rodadaAtual} · Aproximação (Cor v0)` },
	];
	if (!pares.every((p) => fs.existsSync(p.arquivo))) return null;

	const cellW = 720;
	const cellH = 450;
	const labelH = 34;
	const pad = 16;
	const headerH = 56;
	const totalW = pad + 2 * (cellW + pad);
	const totalH = headerH + pad + 2 * (cellH + labelH + pad);

	const composites = [];
	const textos = [
		`<rect width="${totalW}" height="${totalH}" fill="#F6F4EE"/>`,
		`<text x="${pad}" y="36" font-family="Segoe UI, system-ui, sans-serif" font-size="22" font-weight="700" fill="#1F221E">TraceFarm A3 — Antes × Depois (Rodada 1 vs Rodada ${rodadaAtual})</text>`,
	];

	for (let i = 0; i < pares.length; i++) {
		const col = i % 2;
		const row = Math.floor(i / 2);
		const x = pad + col * (cellW + pad);
		const y = headerH + pad + row * (cellH + labelH + pad);
		const buf = await sharp(pares[i].arquivo)
			.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
			.png({ compressionLevel: 9 })
			.toBuffer();
		composites.push({ input: buf, left: x, top: y });
		textos.push(
			`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#D8D4CA" stroke-width="1"/>`,
			`<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${labelH}" fill="#FFFFFF" stroke="#D8D4CA" stroke-width="1"/>`,
			`<text x="${x + 12}" y="${y + cellH + 22}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="700" fill="#1F221E">${pares[i].rotulo}</text>`,
		);
	}

	const destino = path.join(dirSaida, 'antes-depois.png');
	await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${textos.join('')}</svg>`))
		.composite(composites)
		.png({ compressionLevel: 9, palette: true, quality: 92, effort: 8 })
		.toFile(destino);
	return destino;
}

function medianaNum(arr) {
	if (!arr.length) return 0;
	const s = [...arr].sort((a, b) => a - b);
	const m = Math.floor(s.length / 2);
	return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) * 0.5;
}

function amostrarOklabEmPontos(png, pontos, raio = 2) {
	const rs = [], gs = [], bs = [];
	for (const pt of pontos) {
		const cx = Math.round(pt.x);
		const cy = Math.round(pt.y);
		for (let dy = -raio; dy <= raio; dy++) {
			for (let dx = -raio; dx <= raio; dx++) {
				const x = cx + dx;
				const y = cy + dy;
				if (x < 0 || x >= png.width || y < 0 || y >= png.height) continue;
				const idx = (y * png.width + x) * 4;
				rs.push(png.data[idx] / 255);
				gs.push(png.data[idx + 1] / 255);
				bs.push(png.data[idx + 2] / 255);
			}
		}
	}
	const rS = medianaNum(rs);
	const gS = medianaNum(gs);
	const bS = medianaNum(bs);
	const lab = linearSrgbParaOklab(srgbParaLinear(rS), srgbParaLinear(gS), srgbParaLinear(bS));
	return {
		srgb: [Math.round(rS * 255), Math.round(gS * 255), Math.round(bS * 255)],
		lab,
	};
}

/**
 * Gera prancha folha.png reunindo as vistas principais com rótulos legíveis para o dono.
 */
async function gerarFolha(dirSaida, entradas) {
	const cols = 4;
	const cellW = 420;
	const cellH = 290;
	const labelH = 30;
	const pad = 14;
	const headerH = 54;
	const rows = Math.ceil(entradas.length / cols);
	const totalW = pad + cols * (cellW + pad);
	const totalH = headerH + pad + rows * (cellH + labelH + pad);

	const composites = [];
	const textosSvg = [
		`<rect width="${totalW}" height="${totalH}" fill="#F6F4EE"/>`,
		`<text x="${pad}" y="34" font-family="Segoe UI, system-ui, sans-serif" font-size="22" font-weight="700" fill="#1F221E">TraceFarm — Protótipo A3 (Rodada ${rodada}) · Prancha de Composição e Silhuetas</text>`,
	];

	for (let i = 0; i < entradas.length; i++) {
		const item = entradas[i];
		if (!fs.existsSync(item.arquivo)) continue;
		const col = i % cols;
		const row = Math.floor(i / cols);
		const x = pad + col * (cellW + pad);
		const y = headerH + pad + row * (cellH + labelH + pad);

		const thumb = await sharp(item.arquivo)
			.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
			.png({ compressionLevel: 9 })
			.toBuffer();

		composites.push({ input: thumb, left: x, top: y });
		textosSvg.push(
			`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#D8D4CA" stroke-width="1"/>`,
			`<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${labelH}" fill="#FFFFFF" stroke="#D8D4CA" stroke-width="1"/>`,
			`<text x="${x + 10}" y="${y + cellH + 20}" font-family="Segoe UI, system-ui, sans-serif" font-size="13" font-weight="600" fill="#1F221E">${item.rotulo.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
		);
	}

	const baseSvg = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${textosSvg.join('')}</svg>`,
	);

	const destino = path.join(dirSaida, 'folha.png');
	await sharp(baseSvg)
		.composite(composites)
		.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
		.toFile(destino);

	return destino;
}

// ======================= EXECUÇÃO PRINCIPAL DO GATE =======================

console.log(`[A3 rodada ${rodada}] Iniciando gate completo...`);

// 1) npm run check e npm run build
const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = checkRes.ok ? rodarComandoRaiz('npm', ['run', 'build']) : { ok: false, exitCode: 1, duracaoMs: 0 };
console.log(`  astro check: ${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs}ms)`);
console.log(`  astro build: ${buildRes.ok ? 'PASS' : 'FAIL'} (${buildRes.duracaoMs}ms)`);

// 2) Regras estáticas de código
const codigoRes = verificarRegrasCodigo();
console.log(`  regras de código (${codigoRes.arquivosVerificados} arquivos): ${codigoRes.ok ? 'PASS' : 'FAIL'}`);

// 3) Validação geométrica, medidas, encaixe, colisões, determinismo e PROVA DE SABOTAGEM em Node
const { mod: a3, limpar: limparBundle } = await carregarModulosA3Node();
let analiseNode;
try {
	const vitV0 = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	const vitV0Copia = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	const hashA = extrairHashBuffers(vitV0.raiz);
	const hashB = extrairHashBuffers(vitV0Copia.raiz);
	const determinismoBuffers = {
		ok: hashA.hash === hashB.hash && hashA.totalFloats === hashB.totalFloats && hashA.totalFloats > 0,
		hashA: hashA.hash,
		hashB: hashB.hash,
		totalFloats: hashA.totalFloats,
	};

	// Peças canônicas isoladas para analisarGeometria + alturas da tabela
	const trilhaObj = a3.criarTrilha({ modoCor: 'v0' });
	const pecasIndividuais = [
		{ nome: 'terreno', categoria: 'natureza', obj: a3.criarTerreno({ modoCor: 'v0' }) },
		{ nome: 'agua', categoria: 'natureza', obj: a3.criarAgua({ modoCor: 'v0' }) },
		{ nome: 'trilha-solo', categoria: 'natureza', obj: trilhaObj.getObjectByName('trilha') },
		{ nome: 'marcos-lote', categoria: 'fabricado', obj: trilhaObj.getObjectByName('marcos-lote') },
		{ nome: 'arvore', categoria: 'natureza', obj: a3.criarArvore({ modoCor: 'v0' }) },
		{ nome: 'arvore-secundaria', categoria: 'natureza', obj: a3.criarArvoreSecundaria({ modoCor: 'v0' }) },
		{ nome: 'colmeia', categoria: 'fabricado', obj: a3.criarColmeia({ modoCor: 'v0' }) },
		{ nome: 'abrigo', categoria: 'fabricado', obj: a3.criarAbrigo({ modoCor: 'v0' }) },
		{ nome: 'pedra-grande', categoria: 'natureza', obj: a3.criarPedra({ modoCor: 'v0', escala: 1.0 }) },
		{ nome: 'vegetacao', categoria: 'natureza', obj: a3.criarVegetacao({ modoCor: 'v0' }) },
		{ nome: 'passaporte', categoria: 'fabricado', obj: a3.criarPassaporte({ modoCor: 'v0' }) },
		{ nome: 'base-compacta', categoria: 'fabricado', obj: vitV0.base },
		{ nome: 'vidro-arestas', categoria: 'fabricado', obj: vitV0.vidro.getObjectByName('vidro-arestas') },
	];

	const meshDegrauTeste = new THREE.Mesh(
		a3.criarGeometriaDegrau(a3.PALETA_V0.pedraAbrigo[0]),
		a3.criarMaterialFabricado({ modoCor: 'v0', vertexColors: true }),
	);
	pecasIndividuais.push({ nome: 'degrau', categoria: 'fabricado', obj: meshDegrauTeste });

	const geometriaPorPeca = pecasIndividuais.map((p) =>
		validarAnaliseGeometriaPeca(p.nome, p.obj, a3.H, p.categoria),
	);
	const geometriaOk = geometriaPorPeca.every((g) => g.ok);

	// Contagem de orçamento do Mini-mundo (+ Passaporte)
	const geomMiniMundo = analisarGeometria(vitV0.miniMundo, { alturaH: a3.H });
	const geomPassaporte = analisarGeometria(vitV0.passaportePivo, { alturaH: a3.H });
	const totalTrisMiniMundo = geomMiniMundo.triangulos + geomPassaporte.triangulos;
	const totalCallsMiniMundo = geomMiniMundo.chamadasDesenho + geomPassaporte.chamadasDesenho;
	const orcamento = {
		ok: totalTrisMiniMundo <= 20000 && totalCallsMiniMundo <= 25,
		triangulosMiniMundo: geomMiniMundo.triangulos,
		chamadasDesenhoMiniMundo: geomMiniMundo.chamadasDesenho,
		triangulosPassaporte: geomPassaporte.triangulos,
		chamadasDesenhoPassaporte: geomPassaporte.chamadasDesenho,
		triangulosTotal: totalTrisMiniMundo,
		chamadasDesenhoTotal: totalCallsMiniMundo,
		limiteTriangulos: 20000,
		limiteChamadas: 25,
	};

	// Alturas oficiais da tabela (erro <= 2%)
	const passCanon = a3.criarPassaporte({ modoCor: 'v0' });
	const objBase = vitV0.base;
	const objVidroArestas = vitV0.vidro.getObjectByName('vidro-arestas');
	const objArvSec = pecasIndividuais.find((p) => p.nome === 'arvore-secundaria').obj;
	const boxArvSec = new THREE.Box3().setFromObject(objArvSec);
	const altArvSec = boxArvSec.max.y - boxArvSec.min.y;
	const espPassFechada = passCanon.userData.espessuraFechada ?? a3.PASSAPORTE.espessura;
	const alturas = validarAlturas(
		{ H: a3.H },
		[
			{ nome: 'colmeia-regua', obj: pecasIndividuais.find((p) => p.nome === 'colmeia').obj, esperado: a3.ALTURAS_TABELA.colmeia },
			{ nome: 'abrigo-casa-do-mel', obj: pecasIndividuais.find((p) => p.nome === 'abrigo').obj, esperado: a3.ALTURAS_TABELA.abrigo },
			{ nome: 'arvore-ipe', obj: pecasIndividuais.find((p) => p.nome === 'arvore').obj, esperado: a3.ALTURAS_TABELA.arvore },
			{ nome: 'pedra-grande', obj: pecasIndividuais.find((p) => p.nome === 'pedra-grande').obj, esperado: a3.ALTURAS_TABELA.pedraGrande },
			{ nome: 'degrau', obj: meshDegrauTeste, esperado: a3.ALTURAS_TABELA.degrau },
			{ nome: 'passaporte-altura', obj: passCanon, esperado: a3.PASSAPORTE.altura, eixo: 'y' },
			{ nome: 'passaporte-largura', obj: passCanon, esperado: a3.PASSAPORTE.largura, eixo: 'x' },
			{ nome: 'base-compacta', obj: objBase, esperado: a3.ALTURAS_TABELA.base },
			{ nome: 'vidro-altura', obj: objVidroArestas, esperado: a3.VITRINE.alturaVidro, eixo: 'y' },
			{ nome: 'vidro-largura', obj: objVidroArestas, esperado: a3.VITRINE.larguraVidro, eixo: 'x' },
			{ nome: 'vidro-profundidade', obj: objVidroArestas, esperado: a3.VITRINE.profundidadeVidro, eixo: 'z' },
			{ nome: 'terreno-patamar3', obj: vitV0.terreno, esperado: a3.ALTURAS_TABELA.patamar3 },
		],
		2.0,
	);
	alturas.itens.push({
		nome: 'passaporte-espessura-lombada',
		medidoM: Number(espPassFechada.toFixed(5)),
		esperadoM: Number(a3.PASSAPORTE.espessura.toFixed(5)),
		medidoFracH: Number((espPassFechada / a3.H).toFixed(4)),
		esperadoFracH: Number((a3.PASSAPORTE.espessura / a3.H).toFixed(4)),
		erroPct: Number((Math.abs(espPassFechada - a3.PASSAPORTE.espessura) / a3.PASSAPORTE.espessura * 100).toFixed(3)),
		ok: Math.abs(espPassFechada - a3.PASSAPORTE.espessura) / a3.PASSAPORTE.espessura * 100 <= 2.0,
	});
	alturas.itens.push({
		nome: 'arvore-secundaria (<=28% H)',
		medidoM: Number(altArvSec.toFixed(5)),
		esperadoM: Number(a3.ALTURAS_TABELA.arvoreSecundariaMax.toFixed(5)),
		medidoFracH: Number((altArvSec / a3.H).toFixed(4)),
		esperadoFracH: 0.28,
		erroPct: 0,
		ok: altArvSec <= a3.ALTURAS_TABELA.arvoreSecundariaMax + 1e-4,
	});
	alturas.ok = alturas.itens.every((i) => i.ok);

	const vaoPassaporte = validarVaoPassaporte(vitV0, a3.H, a3.ALTURAS_TABELA.vaoPassaporte, 2.0);
	const limitesVidro = validarLimitesVidro(vitV0, a3.VITRINE);
	const encaixeTerreno = validarEncaixeTerreno(vitV0, a3.alturaTerreno, a3.H);
	const colisoesColmeias = validarColisoesColmeias(vitV0, a3.H);

	// === PROVA DE QUE O GATE REPROVA (3 sabotagens controladas) ===
	// Sabotagem 1: altura da Casa do Mel aumentada em +8%
	const abrigoSabotado = a3.criarAbrigo({ modoCor: 'v0' });
	abrigoSabotado.scale.y = 1.08;
	abrigoSabotado.updateMatrixWorld(true);
	const sabAlturaRes = validarAlturas(
		{ H: a3.H },
		[{ nome: 'abrigo-sabotado (+8% altura)', obj: abrigoSabotado, esperado: a3.ALTURAS_TABELA.abrigo }],
		2.0,
	);

	// Sabotagem 2: face invertida na pedra (troca v1 <-> v2 do triângulo 0)
	const pedraSabotada = a3.criarPedra({ modoCor: 'v0', escala: 1.0 });
	const posAttr = pedraSabotada.geometry.attributes.position;
	const x1 = posAttr.getX(1), y1 = posAttr.getY(1), z1 = posAttr.getZ(1);
	const x2 = posAttr.getX(2), y2 = posAttr.getY(2), z2 = posAttr.getZ(2);
	posAttr.setXYZ(1, x2, y2, z2);
	posAttr.setXYZ(2, x1, y1, z1);
	posAttr.needsUpdate = true;
	const sabFaceRes = validarAnaliseGeometriaPeca('pedra-sabotada (face invertida)', pedraSabotada, a3.H, 'natureza');

	// Sabotagem 3: colmeia-1 flutuando +4% H acima do terreno
	const vitSab = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	vitSab.colmeias[0].position.y += 0.04 * a3.H;
	vitSab.raiz.updateMatrixWorld(true);
	const sabFlutuaRes = validarEncaixeTerreno(vitSab, a3.alturaTerreno, a3.H);

	const sabotagens = {
		ok: !sabAlturaRes.ok && !sabFaceRes.ok && !sabFlutuaRes.ok,
		altura: {
			detectouFail: !sabAlturaRes.ok,
			detalhe: sabAlturaRes.itens[0],
		},
		faceInvertida: {
			detectouFail: !sabFaceRes.ok,
			windingInconsistente: sabFaceRes.windingInconsistente,
			cascasInvertidas: sabFaceRes.cascasInvertidas,
			problemas: sabFaceRes.problemas,
		},
		colmeiaFlutuando: {
			detectouFail: !sabFlutuaRes.ok,
			detalhe: sabFlutuaRes.itens.find((i) => i.nome === 'colmeia-1'),
		},
	};

	analiseNode = {
		determinismoBuffers,
		geometriaOk,
		geometriaPorPeca,
		orcamento,
		alturas,
		vaoPassaporte,
		limitesVidro,
		encaixeTerreno,
		colisoesColmeias,
		sabotagens,
	};

	console.log(`  geometria (${geometriaPorPeca.length} peças): ${geometriaOk ? 'PASS' : 'FAIL'}`);
	for (const gp of geometriaPorPeca) {
		if (!gp.ok) console.log(`    FAIL ${gp.nome}: ${gp.problemas.join('; ')}`);
	}
	console.log(`  orçamento: ${orcamento.triangulosTotal} tris / ${orcamento.chamadasDesenhoTotal} calls -> ${orcamento.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  alturas tabela: ${alturas.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  vão passaporte: ${(vaoPassaporte.vaoRealFracH * 100).toFixed(2)}% H -> ${vaoPassaporte.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  dentro do vidro: ${limitesVidro.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  encaixe terreno: ${encaixeTerreno.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  colisões colmeias: ${colisoesColmeias.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  sabotagens (3/3 devem dar FAIL): ${sabotagens.ok ? 'PASS' : 'FAIL'}`);
} finally {
	limparBundle();
}

// 4) Servidor Astro dev na porta 4407 + 1 navegador Chromium
const consoleMensagens = { erros: [], avisos: [], pageErrors: [] };
function anexarConsole(page, ctxNome) {
	page.on('console', (msg) => {
		const t = msg.type();
		if (t === 'error') consoleMensagens.erros.push({ contexto: ctxNome, texto: msg.text() });
		else if (t === 'warning') consoleMensagens.avisos.push({ contexto: ctxNome, texto: msg.text() });
	});
	page.on('pageerror', (err) => {
		consoleMensagens.pageErrors.push({ contexto: ctxNome, texto: err.message });
	});
}

let servidor = null;
let erroNavegador = null;
let testesWeb = null;

try {
	const jaRodando = await servidorRespondendo(`${URL_BASE}/prototipo-a3`);
	if (!jaRodando) {
		servidor = spawn(`npx astro dev --port ${PORTA} --host ${HOST}`, {
			cwd: ROOT_DIR,
			shell: true,
			stdio: ['ignore', 'pipe', 'pipe'],
		});
		const pronto = await aguardarServidor(`${URL_BASE}/prototipo-a3`, 35000);
		if (!pronto) {
			throw new Error(`Servidor Astro na porta ${PORTA} não respondeu em 35s.`);
		}
	}

	const browser = await abrirNavegador();
	try {
		async function instalarSilenciadorToolbar(contexto) {
			await contexto.addInitScript(() => {
				const limpar = () => {
					document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove());
				};
				const iniciar = () => {
					limpar();
					if (document.documentElement) {
						new MutationObserver(limpar).observe(document.documentElement, { childList: true, subtree: true });
					}
				};
				if (document.readyState === 'loading') {
					window.addEventListener('DOMContentLoaded', iniciar);
				} else {
					iniciar();
				}
			});
		}

		async function aguardarPronto(page) {
			await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', undefined, { timeout: 20000 });
			await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; visibility: hidden !important; }' });
			await page.evaluate(() => {
				document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove());
				return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			});
		}

		// 4.1) Capturas Desktop 1440×900 (dpr 1)
		const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await instalarSilenciadorToolbar(ctxDesk);
		const pageDesk = await ctxDesk.newPage();
		anexarConsole(pageDesk, 'desktop-1440x900');

		async function capturarDesktop(query, arquivoNome, palette = false) {
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?${query}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await aguardarPronto(pageDesk);
			const caminho = path.join(outDir, arquivoNome);
			await pageDesk.screenshot({ path: caminho });
			await otimizarPng(caminho, { palette });
			const proj = await pageDesk.evaluate(() => window.__A3?.obterCaixaVitrineProjetada?.() ?? null);
			return { caminho, proj };
		}

		const capturasDesk = {};
		const listaDesk = [
			['quarto37-baixa-cinza', 'cam=quarto37&base=baixa&cor=cinza'],
			['quarto37-baixa-cor', 'cam=quarto37&base=baixa&cor=v0'],
			['quarto37-alta-cinza', 'cam=quarto37&base=alta&cor=cinza'],
			['quarto37-alta-cor', 'cam=quarto37&base=alta&cor=v0'],
			['quarto66-baixa-cinza', 'cam=quarto66&base=baixa&cor=cinza'],
			['quarto66-baixa-cor', 'cam=quarto66&base=baixa&cor=v0'],
			['quarto66-alta-cinza', 'cam=quarto66&base=alta&cor=cinza'],
			['quarto66-alta-cor', 'cam=quarto66&base=alta&cor=v0'],
			['aproximacao-cinza', 'cam=aproximacao&base=baixa&cor=cinza&giro=12'],
			['aproximacao-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
			['aproximacao-giro0-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=0'],
			['aproximacao-giro20-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=20'],
			['perto-cinza', 'cam=perto&base=baixa&cor=cinza&giro=12'],
			['perto-cor', 'cam=perto&base=baixa&cor=v0&giro=12'],
			['tres-quartos-esq-cor', 'cam=esq34&base=baixa&cor=v0'],
			['tres-quartos-dir-cor', 'cam=dir34&base=baixa&cor=v0'],
			['topo-cor', 'cam=topo&base=baixa&cor=v0'],
			['silhueta-vitrine', 'cam=aproximacao&base=baixa&cor=silhueta&giro=12'],
			['silhueta-passaporte-frente', 'cam=passaporte-frente&cor=silhueta'],
			['silhueta-passaporte-34', 'cam=passaporte-34&cor=silhueta'],
			['silhueta-passaporte-perfil', 'cam=passaporte-perfil&cor=silhueta'],
		];

		for (const [id, q] of listaDesk) {
			const usaPaleta = id.startsWith('silhueta-') || id.endsWith('-cinza');
			capturasDesk[id] = await capturarDesktop(q, `${id}.png`, usaPaleta);
		}

		// Estatísticas do renderer em aproximação
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, {
			waitUntil: 'networkidle',
		});
		await aguardarPronto(pageDesk);
		const statsWeb = await pageDesk.evaluate(() => window.__A3?.obterEstatisticas?.() ?? null);

		// 4.2) Dois carregamentos idênticos (pixelmatch === 0)
		const bufCarga1 = await pageDesk.screenshot();
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, {
			waitUntil: 'networkidle',
		});
		await aguardarPronto(pageDesk);
		const bufCarga2 = await pageDesk.screenshot();
		const img1 = PNG.sync.read(bufCarga1);
		const img2 = PNG.sync.read(bufCarga2);
		const diffPixels = pixelmatch(img1.data, img2.data, null, img1.width, img1.height, { threshold: 0.0 });
		const carregamentosIdenticos = { ok: diffPixels === 0, pixelsDiferentes: diffPixels };
		console.log(`  dois carregamentos idênticos: diff=${diffPixels}px -> ${carregamentosIdenticos.ok ? 'PASS' : 'FAIL'}`);

		// 4.3) Métricas de cor real em aproximacao-cor (ΔE capa Passaporte <= 0,05 de #27553b; Base frente L >= 0,90 e topo > frente)
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, {
			waitUntil: 'networkidle',
		});
		await aguardarPronto(pageDesk);
		const pontosCor = await pageDesk.evaluate(() => window.__A3?.obterPontosAmostraCor?.() ?? { capaPassaporte: [], baseFrente: [], baseTopo: [] });
		const bufCorReal = await pageDesk.screenshot();
		const pngCorReal = PNG.sync.read(bufCorReal);

		const amostraCapa = amostrarOklabEmPontos(pngCorReal, pontosCor.capaPassaporte, 2);
		const alvoCapaLab = hexParaOklab('#27553b');
		const deltaECapa = deltaEOklab(amostraCapa.lab, alvoCapaLab);
		const corCapaPassaporte = {
			ok: deltaECapa <= 0.05,
			deltaEOklab: Number(deltaECapa.toFixed(4)),
			limiteDeltaE: 0.05,
			amostraSrgb: amostraCapa.srgb,
			amostraL: Number(amostraCapa.lab.L.toFixed(4)),
			alvoHex: '#27553b',
		};

		const amostraBaseFrente = amostrarOklabEmPontos(pngCorReal, pontosCor.baseFrente, 2);
		const amostraBaseTopo = amostrarOklabEmPontos(pngCorReal, pontosCor.baseTopo, 1);
		const corBaseBranca = {
			ok: amostraBaseFrente.lab.L >= 0.90 && amostraBaseTopo.lab.L > amostraBaseFrente.lab.L,
			frenteL: Number(amostraBaseFrente.lab.L.toFixed(4)),
			topoL: Number(amostraBaseTopo.lab.L.toFixed(4)),
			minimoFrenteL: 0.90,
			topoMaisClaroQueFrente: amostraBaseTopo.lab.L > amostraBaseFrente.lab.L,
			frenteSrgb: amostraBaseFrente.srgb,
			topoSrgb: amostraBaseTopo.srgb,
		};
		console.log(`  cor capa passaporte vs #27553b: ΔE=${corCapaPassaporte.deltaEOklab} (rgb=${corCapaPassaporte.amostraSrgb.join(',')}) -> ${corCapaPassaporte.ok ? 'PASS' : 'FAIL'}`);
		console.log(`  branco da base: frente L=${corBaseBranca.frenteL}, topo L=${corBaseBranca.topoL} -> ${corBaseBranca.ok ? 'PASS' : 'FAIL'}`);

		// 4.4) Largura visível da trilha em 48 seções (>= 80% largura em >= 90% das seções, 0 trechos interrompidos) + fração #FFE100 via ?cor=id
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=id&giro=12&estatico=1&limpo=1`, {
			waitUntil: 'networkidle',
		});
		await aguardarPronto(pageDesk);
		const secoesTrilha = await pageDesk.evaluate(() => window.__A3?.obterSecoesTrilhaProjetadas?.(48) ?? []);
		const bufId = await pageDesk.screenshot();
		const pngId = PNG.sync.read(bufId);

		function ehMagentaTrilha(px, py) {
			const cx = Math.round(px);
			const cy = Math.round(py);
			for (let dy = -2; dy <= 2; dy++) {
				for (let dx = -2; dx <= 2; dx++) {
					const x = cx + dx;
					const y = cy + dy;
					if (x < 0 || x >= pngId.width || y < 0 || y >= pngId.height) continue;
					const idx = (y * pngId.width + x) * 4;
					if (pngId.data[idx] > 190 && pngId.data[idx + 1] < 70 && pngId.data[idx + 2] > 190) {
						return true;
					}
				}
			}
			return false;
		}

		const detalhesSecoes = [];
		let secoesCom80Pct = 0;
		let secoesInterrompidas = 0;
		const pontosPorLargura = 11;
		for (const sec of secoesTrilha) {
			let vis = 0;
			for (let k = 0; k < pontosPorLargura; k++) {
				const f = k / (pontosPorLargura - 1);
				const px = sec.esquerda.x + (sec.direita.x - sec.esquerda.x) * f;
				const py = sec.esquerda.y + (sec.direita.y - sec.esquerda.y) * f;
				if (ehMagentaTrilha(px, py)) vis++;
			}
			const frac = vis / pontosPorLargura;
			if (frac >= 0.8) secoesCom80Pct++;
			if (vis === 0) secoesInterrompidas++;
			detalhesSecoes.push(Number((frac * 100).toFixed(1)));
		}
		const pctSecoes80 = secoesTrilha.length > 0 ? (secoesCom80Pct / secoesTrilha.length) * 100 : 0;
		const larguraMediaPct = detalhesSecoes.length > 0 ? detalhesSecoes.reduce((a, b) => a + b, 0) / detalhesSecoes.length : 0;

		// Contagem exata de pixels de #FFE100 (#FFFF00 em ?cor=id) sobre pixels do Mini-mundo + Passaporte
		let pxMiniMundo = 0;
		let pxAcento = 0;
		for (let i = 0; i < pngId.data.length; i += 4) {
			const r = pngId.data[i];
			const g = pngId.data[i + 1];
			const b = pngId.data[i + 2];
			if (r < 20 && g < 20 && b < 20) continue;
			if (Math.abs(r - 64) < 18 && Math.abs(g - 64) < 18 && Math.abs(b - 64) < 18) continue;
			pxMiniMundo++;
			if (r > 200 && g > 200 && b < 60) {
				pxAcento++;
			}
		}
		const fracaoAcentoPct = pxMiniMundo > 0 ? (pxAcento / pxMiniMundo) * 100 : 0;
		const visibilidadeTrilha = {
			ok: pctSecoes80 >= 90.0 && secoesInterrompidas === 0,
			totalSecoes: secoesTrilha.length,
			secoesComPeloMenos80PctLargura: secoesCom80Pct,
			pctSecoesOk: Number(pctSecoes80.toFixed(2)),
			secoesInterrompidas,
			larguraVisivelMediaPct: Number(larguraMediaPct.toFixed(2)),
			meta: '>= 80% largura em >= 90% das 48 seções, 0 interrompidas',
		};
		const acentoAmarelo = {
			ok: fracaoAcentoPct >= 0.8 && fracaoAcentoPct <= 10.0,
			pixelsAcento: pxAcento,
			pixelsMiniMundo: pxMiniMundo,
			fracaoPct: Number(fracaoAcentoPct.toFixed(2)),
			alvoPct: 'até 5–10% máx (nunca > 10%)',
		};
		console.log(`  trilha 48 seções: ${visibilidadeTrilha.secoesComPeloMenos80PctLargura}/${visibilidadeTrilha.totalSecoes} (>=80% larg, ${visibilidadeTrilha.pctSecoesOk}%), média=${visibilidadeTrilha.larguraVisivelMediaPct}%, interrup=${secoesInterrompidas} -> ${visibilidadeTrilha.ok ? 'PASS' : 'FAIL'}`);
		console.log(`  fração #FFE100: ${acentoAmarelo.fracaoPct}% (${pxAcento}/${pxMiniMundo} px) -> ${acentoAmarelo.ok ? 'PASS' : 'FAIL'}`);

		// 4.4) Teste de interrupção de câmera sem salto (Quarto -> clique Vitrine -> Esc no meio)
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=quarto37&base=baixa&cor=v0`, { waitUntil: 'networkidle' });
		await aguardarPronto(pageDesk);
		const poseInicial = await pageDesk.evaluate(() => window.__A3.obterCameraEstado());
		const projQuarto = await pageDesk.evaluate(() => window.__A3.obterCaixaVitrineProjetada());
		const cliqueX = (projQuarto.vitrinePx.minX + projQuarto.vitrinePx.maxX) * 0.5;
		const cliqueY = (projQuarto.vitrinePx.minY + projQuarto.vitrinePx.maxY) * 0.5;

		await pageDesk.mouse.click(cliqueX, cliqueY);
		await pageDesk.waitForTimeout(320);
		const poseMeio = await pageDesk.evaluate(() => window.__A3.obterCameraEstado());
		await pageDesk.keyboard.press('Escape');
		await pageDesk.waitForTimeout(25);
		const poseAposEsc = await pageDesk.evaluate(() => window.__A3.obterCameraEstado());
		await pageDesk.waitForTimeout(1050);
		const poseFinal = await pageDesk.evaluate(() => window.__A3.obterCameraEstado());

		const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
		const saltoPos = dist3(poseMeio.posicao, poseAposEsc.posicao);
		const saltoAlvo = dist3(poseMeio.alvo, poseAposEsc.alvo);
		const distMovidaNoMeio = dist3(poseInicial.posicao, poseMeio.posicao);
		const erroRetorno = dist3(poseInicial.posicao, poseFinal.posicao);
		const interrupcaoCamera = {
			ok: poseMeio.animando && distMovidaNoMeio > 0.15 && saltoPos < 0.25 && saltoAlvo < 0.15 && erroRetorno < 0.05,
			animavaNoMeio: poseMeio.animando,
			distMovidaNoMeioM: Number(distMovidaNoMeio.toFixed(4)),
			saltoPosM: Number(saltoPos.toFixed(4)),
			saltoAlvoM: Number(saltoAlvo.toFixed(4)),
			erroRetornoM: Number(erroRetorno.toFixed(4)),
		};
		console.log(`  interrupção câmera sem salto: salto=${interrupcaoCamera.saltoPosM}m, retorno=${interrupcaoCamera.erroRetornoM}m -> ${interrupcaoCamera.ok ? 'PASS' : 'FAIL'}`);

		await ctxDesk.close();

		// 4.5) Capturas Mobile 390×844 (dpr 1 e dpr 2)
		const capturasMobile = {};
		for (const dpr of [1, 2]) {
			const ctxMob = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: dpr,
				isMobile: true,
				hasTouch: true,
			});
			await instalarSilenciadorToolbar(ctxMob);
			const pageMob = await ctxMob.newPage();
			anexarConsole(pageMob, `mobile-390x844-dpr${dpr}`);

			const listaMob =
				dpr === 1
					? [
							['mobile-dpr1-aproximacao-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
							['mobile-dpr1-aproximacao-cinza', 'cam=aproximacao&base=baixa&cor=cinza&giro=12'],
							['mobile-dpr1-quarto37-baixa-cor', 'cam=quarto37&base=baixa&cor=v0'],
							['mobile-dpr1-perto-cor', 'cam=perto&base=baixa&cor=v0&giro=12'],
						]
					: [
							['mobile-dpr2-aproximacao-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
							['mobile-dpr2-quarto37-baixa-cor', 'cam=quarto37&base=baixa&cor=v0'],
						];

			for (const [id, q] of listaMob) {
				await pageMob.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
				await aguardarPronto(pageMob);
				const caminho = path.join(outDir, `${id}.png`);
				await pageMob.screenshot({ path: caminho });
				await otimizarPng(caminho, { palette: dpr === 2 || id.endsWith('-cinza') });
				const proj = await pageMob.evaluate(() => window.__A3?.obterCaixaVitrineProjetada?.() ?? null);
				capturasMobile[id] = { caminho, proj };
			}
			await ctxMob.close();
		}

		// Verifica enquadramento 390×844 sem corte lateral
		const mobProj = capturasMobile['mobile-dpr1-aproximacao-cor'].proj;
		const mobileSemCorte =
			Boolean(mobProj) &&
			mobProj.tudoPx.minX >= 4 &&
			mobProj.tudoPx.maxX <= 386 &&
			mobProj.passaportePx.minY >= 4 &&
			mobProj.tudoPx.maxY <= 840;

		// 4.6) Capturas para-codex/ (PNG 1536×1536, fundo #FAFAF8 liso, sem painel)
		const ctxCodex = await browser.newContext({ viewport: { width: 1536, height: 1536 }, deviceScaleFactor: 1 });
		await instalarSilenciadorToolbar(ctxCodex);
		const pageCodex = await ctxCodex.newPage();
		anexarConsole(pageCodex, 'para-codex-1536x1536');

		const itensCodex = [
			['composicao-cinza.png', 'cam=codex-composicao&base=baixa&cor=cinza&giro=12'],
			['composicao-cor.png', 'cam=codex-composicao&base=baixa&cor=v0&giro=12'],
			['arvore-cinza.png', 'peca=arvore&cor=cinza'],
			['arvore-cor.png', 'peca=arvore&cor=v0'],
			['colmeia-cinza.png', 'peca=colmeia&cor=cinza'],
			['colmeia-cor.png', 'peca=colmeia&cor=v0'],
			['pedra-cinza.png', 'peca=pedra&cor=cinza'],
			['pedra-cor.png', 'peca=pedra&cor=v0'],
			['abrigo-cinza.png', 'peca=abrigo&cor=cinza'],
			['abrigo-cor.png', 'peca=abrigo&cor=v0'],
			['passaporte-cinza.png', 'peca=passaporte&cor=cinza'],
			['passaporte-cor.png', 'peca=passaporte&cor=v0'],
		];

		for (const [arq, q] of itensCodex) {
			await pageCodex.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await aguardarPronto(pageCodex);
			const caminho = path.join(codexDir, arq);
			await pageCodex.screenshot({ path: caminho });
			await otimizarPng(caminho, { palette: true });
		}
		await ctxCodex.close();

		// 4.7) Gera prancha folha.png com rótulos para o dono
		const folhaPath = await gerarFolha(outDir, [
			{ arquivo: capturasDesk['aproximacao-cinza'].caminho, rotulo: 'Aproximação · Cinza (12°)' },
			{ arquivo: capturasDesk['aproximacao-cor'].caminho, rotulo: 'Aproximação · Cor v0 (12°)' },
			{ arquivo: capturasDesk['aproximacao-giro0-cor'].caminho, rotulo: 'Aproximação · Giro 0°' },
			{ arquivo: capturasDesk['aproximacao-giro20-cor'].caminho, rotulo: 'Aproximação · Giro 20°' },
			{ arquivo: capturasDesk['perto-cinza'].caminho, rotulo: 'Perto (H≈69%) · Cinza' },
			{ arquivo: capturasDesk['perto-cor'].caminho, rotulo: 'Perto (H≈69%) · Cor v0' },
			{ arquivo: capturasDesk['tres-quartos-esq-cor'].caminho, rotulo: 'Três quartos esquerda' },
			{ arquivo: capturasDesk['tres-quartos-dir-cor'].caminho, rotulo: 'Três quartos direita' },
			{ arquivo: capturasDesk['quarto37-baixa-cor'].caminho, rotulo: 'Quarto 3,7m · Base baixa' },
			{ arquivo: capturasDesk['quarto37-alta-cor'].caminho, rotulo: 'Quarto 3,7m · Base alta (+0,70m)' },
			{ arquivo: capturasDesk['quarto66-baixa-cor'].caminho, rotulo: 'Quarto 6,6m · Base baixa' },
			{ arquivo: capturasDesk['quarto66-alta-cor'].caminho, rotulo: 'Quarto 6,6m · Base alta (+0,70m)' },
			{ arquivo: capturasDesk['topo-cor'].caminho, rotulo: 'Topo (planta e curva em S)' },
			{ arquivo: capturasMobile['mobile-dpr1-aproximacao-cor'].caminho, rotulo: 'Mobile 390×844 · Aproximação' },
			{ arquivo: capturasDesk['silhueta-vitrine'].caminho, rotulo: 'Silhueta · Vitrine + Passaporte' },
			{ arquivo: capturasDesk['silhueta-passaporte-34'].caminho, rotulo: 'Silhueta · Passaporte 3/4' },
			{ arquivo: capturasDesk['silhueta-passaporte-frente'].caminho, rotulo: 'Silhueta · Passaporte frente' },
			{ arquivo: capturasDesk['silhueta-passaporte-perfil'].caminho, rotulo: 'Silhueta · Passaporte perfil' },
			{ arquivo: capturasDesk['quarto37-baixa-cinza'].caminho, rotulo: 'Quarto 3,7m · Base baixa (Cinza)' },
			{ arquivo: capturasDesk['quarto66-baixa-cinza'].caminho, rotulo: 'Quarto 6,6m · Base baixa (Cinza)' },
		]);
		console.log(`  prancha salva: ${path.relative(ROOT_DIR, folhaPath).replace(/\\/g, '/')}`);

		let antesDepoisRel = null;
		if (rodada >= 2) {
			const adPath = await gerarAntesDepois(outDir, rodada);
			if (adPath) {
				antesDepoisRel = path.relative(ROOT_DIR, adPath).replace(/\\/g, '/');
				console.log(`  antes-depois salvo: ${antesDepoisRel}`);
			}
		}

		testesWeb = {
			statsWeb,
			carregamentosIdenticos,
			corCapaPassaporte,
			corBaseBranca,
			visibilidadeTrilha,
			acentoAmarelo,
			interrupcaoCamera,
			mobileSemCorte,
			antesDepoisRel,
			projecoes: {
				aproximacao1440: capturasDesk['aproximacao-cor'].proj,
				perto1440: capturasDesk['perto-cor'].proj,
				quarto37Baixa1440: capturasDesk['quarto37-baixa-cor'].proj,
				quarto37Alta1440: capturasDesk['quarto37-alta-cor'].proj,
				quarto66Baixa1440: capturasDesk['quarto66-baixa-cor'].proj,
				quarto66Alta1440: capturasDesk['quarto66-alta-cor'].proj,
				mobile390Aproximacao: mobProj,
			},
		};
	} finally {
		await browser.close();
	}
} catch (err) {
	erroNavegador = err instanceof Error ? err.message : String(err);
	console.error(`  ERRO no navegador: ${erroNavegador}`);
} finally {
	encerrarProcesso(servidor);
}

const totalErrosConsole = consoleMensagens.erros.length + consoleMensagens.pageErrors.length;
const totalAvisosConsole = consoleMensagens.avisos.length;
const consoleOk = totalErrosConsole === 0 && totalAvisosConsole === 0;

// Verifica tamanho total da pasta rodada-N (limite <= 8 MB)
const totalBytes = tamanhoPastaBytes(outDir);
const totalMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
const tamanhoOk = totalBytes <= 8 * 1024 * 1024;
console.log(`  tamanho total rodada-${rodada}: ${totalMB} MB (limite 8 MB) -> ${tamanhoOk ? 'PASS' : 'FAIL'}`);

// Tabela consolidada PASS/FAIL
const tabelaGate = [
	{ criterio: 'astro check (0 erros)', ok: checkRes.ok, medido: `exit ${checkRes.exitCode}` },
	{ criterio: 'astro build (0 erros)', ok: buildRes.ok, medido: `exit ${buildRes.exitCode}` },
	{ criterio: 'Regras de código (sem Math.random, Line*, texturas, transmission)', ok: codigoRes.ok, medido: `${codigoRes.violacoes.length} violações` },
	{ criterio: 'Alturas da tabela (erro <= 2%)', ok: analiseNode.alturas.ok, medido: `${analiseNode.alturas.itens.filter((i) => i.ok).length}/${analiseNode.alturas.itens.length} ok` },
	{ criterio: 'Vão livre do Passaporte (8% H ± 2%)', ok: analiseNode.vaoPassaporte.ok, medido: `${(analiseNode.vaoPassaporte.vaoRealFracH * 100).toFixed(2)}% H (erro ${analiseNode.vaoPassaporte.erroPct}%)` },
	{ criterio: 'Todas as peças dentro do vidro', ok: analiseNode.limitesVidro.ok, medido: `${analiseNode.limitesVidro.problemas.length} fora` },
	{ criterio: 'Peças assentadas no terreno e terreno na base', ok: analiseNode.encaixeTerreno.ok, medido: `${analiseNode.encaixeTerreno.itens.filter((i) => i.ok).length}/${analiseNode.encaixeTerreno.itens.length} ok` },
	{ criterio: 'Colmeias sem colisão com outras peças', ok: analiseNode.colisoesColmeias.ok, medido: `${analiseNode.colisoesColmeias.colisoes.length} colisões` },
	{ criterio: 'Orçamento Mini-mundo (<= 20k tris, <= 25 draw calls)', ok: analiseNode.orcamento.ok, medido: `${analiseNode.orcamento.triangulosTotal} tris / ${analiseNode.orcamento.chamadasDesenhoTotal} calls` },
	{ criterio: 'analisarGeometria em cada peça (0 degen, 0 inv, 0 fendas)', ok: analiseNode.geometriaOk, medido: `${analiseNode.geometriaPorPeca.filter((g) => g.ok).length}/${analiseNode.geometriaPorPeca.length} peças ok` },
	{ criterio: 'Determinismo de buffers e 2 carregamentos idênticos', ok: analiseNode.determinismoBuffers.ok && Boolean(testesWeb?.carregamentosIdenticos.ok), medido: `hash=${analiseNode.determinismoBuffers.hashA}, diff=${testesWeb?.carregamentosIdenticos.pixelsDiferentes ?? -1}px` },
	{ criterio: 'Trilha 48 seções (>=80% larg em >=90%, 0 interrup)', ok: Boolean(testesWeb?.visibilidadeTrilha.ok), medido: `${testesWeb?.visibilidadeTrilha.secoesComPeloMenos80PctLargura ?? 0}/${testesWeb?.visibilidadeTrilha.totalSecoes ?? 48} (${testesWeb?.visibilidadeTrilha.pctSecoesOk ?? 0}%, média ${testesWeb?.visibilidadeTrilha.larguraVisivelMediaPct ?? 0}%, interrup=${testesWeb?.visibilidadeTrilha.secoesInterrompidas ?? -1})` },
	{ criterio: 'Cor capa Passaporte vs #27553b (ΔE OKLab <= 0,05)', ok: Boolean(testesWeb?.corCapaPassaporte.ok), medido: `ΔE=${testesWeb?.corCapaPassaporte.deltaEOklab ?? -1} (rgb ${testesWeb?.corCapaPassaporte.amostraSrgb?.join(',') ?? ''})` },
	{ criterio: 'Base branca (frente L >= 0,90 e topo > frente)', ok: Boolean(testesWeb?.corBaseBranca.ok), medido: `frente L=${testesWeb?.corBaseBranca.frenteL ?? -1}, topo L=${testesWeb?.corBaseBranca.topoL ?? -1}` },
	{ criterio: 'Fração de #FFE100 (<= 10%)', ok: Boolean(testesWeb?.acentoAmarelo.ok), medido: `${testesWeb?.acentoAmarelo.fracaoPct ?? 0}%` },
	{ criterio: 'Interrupção da câmera sem salto', ok: Boolean(testesWeb?.interrupcaoCamera.ok), medido: `salto=${testesWeb?.interrupcaoCamera.saltoPosM ?? -1}m` },
	{ criterio: 'Mobile 390×844 sem corte lateral', ok: Boolean(testesWeb?.mobileSemCorte), medido: testesWeb?.mobileSemCorte ? 'inteira na largura' : 'cortada' },
	{ criterio: 'Console sem erros nem avisos', ok: consoleOk, medido: `${totalErrosConsole} erros, ${totalAvisosConsole} avisos` },
	{ criterio: 'Prova de sabotagem (3/3 reprovam no gate)', ok: analiseNode.sabotagens.ok, medido: 'altura=FAIL, faceInvertida=FAIL, colmeiaFlutuando=FAIL' },
	{ criterio: 'Tamanho total da rodada <= 8 MB', ok: tamanhoOk, medido: `${totalMB} MB` },
];

const tudoOk = erroNavegador === null && tabelaGate.every((r) => r.ok);

const metricas = {
	rodada,
	timestamp: new Date().toISOString(),
	tudoOk,
	erroNavegador,
	tabelaGate,
	checkRes: { ok: checkRes.ok, exitCode: checkRes.exitCode, duracaoMs: checkRes.duracaoMs },
	buildRes: { ok: buildRes.ok, exitCode: buildRes.exitCode, duracaoMs: buildRes.duracaoMs },
	codigoRes,
	analiseNode,
	testesWeb,
	console: {
		totalErros: totalErrosConsole,
		totalAvisos: totalAvisosConsole,
		erros: consoleMensagens.erros,
		avisos: consoleMensagens.avisos,
		pageErrors: consoleMensagens.pageErrors,
	},
	tamanhoTotalBytes: totalBytes,
	tamanhoTotalMB: totalMB,
};

fs.writeFileSync(path.join(outDir, 'metricas.json'), `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

// Escreve resumo.md com tabela PASS/FAIL, peças, projeções e PROVA DE SABOTAGEM
const linhasResumo = [
	`# Resumo do Gate A3 — Rodada ${rodada}`,
	'',
	`Veredito geral: **${tudoOk ? 'PASS' : 'FAIL'}** · Total de arquivos: **${totalMB} MB** (limite 8 MB).`,
	'',
	'## Tabela PASS/FAIL',
	'| Critério | Status | Medido |',
	'|---|---|---|',
	...tabelaGate.map((r) => `| ${r.criterio} | **${r.ok ? 'PASS' : 'FAIL'}** | ${r.medido} |`),
	'',
	'## Geometria por peça (`analisarGeometria`)',
	'| Peça | Categoria | Tris | Calls | Degen | Winding | Cascas inv | Fendas | Não-manifold | Status |',
	'|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
	...analiseNode.geometriaPorPeca.map(
		(g) =>
			`| ${g.nome} | ${g.categoria} | ${g.triangulos} | ${g.chamadasDesenho} | ${g.degenerados} | ${g.windingInconsistente} | ${g.cascasInvertidas} | ${g.arestasBorda} | ${g.arestasNaoManifold} | **${g.ok ? 'PASS' : 'FAIL'}** |`,
	),
	'',
	'## Alturas da tabela (tolerância <= 2%)',
	'| Medida | Esperado (% H) | Medido (% H) | Erro (%) | Status |',
	'|---|---:|---:|---:|---|',
	...analiseNode.alturas.itens.map(
		(i) =>
			`| ${i.nome} | ${(i.esperadoFracH * 100).toFixed(2)}% | ${(i.medidoFracH * 100).toFixed(2)}% | ${i.erroPct.toFixed(3)}% | **${i.ok ? 'PASS' : 'FAIL'}** |`,
	),
	'',
	'## Projeções de câmera (em pixels CSS)',
	...(testesWeb?.projecoes
		? [
				`- **Aproximação 1440×900 (giro 12°):** H = ${testesWeb.projecoes.aproximacao1440?.alturaHPx.toFixed(1)} px · conjunto = ${testesWeb.projecoes.aproximacao1440?.tudoPx.largura.toFixed(1)}×${testesWeb.projecoes.aproximacao1440?.tudoPx.altura.toFixed(1)} px (margem sup ${testesWeb.projecoes.aproximacao1440?.tudoPx.minY.toFixed(1)} px, inf ${(900 - (testesWeb.projecoes.aproximacao1440?.tudoPx.maxY ?? 0)).toFixed(1)} px)`,
				`- **Perto 1440×900:** H = ${testesWeb.projecoes.perto1440?.alturaHPx.toFixed(1)} px (${((testesWeb.projecoes.perto1440?.alturaHPx ?? 0) / 9).toFixed(1)}% da altura da tela)`,
				`- **Quarto 3,7m base baixa:** H = ${testesWeb.projecoes.quarto37Baixa1440?.alturaHPx.toFixed(1)} px · passaporte = ${testesWeb.projecoes.quarto37Baixa1440?.passaportePx.largura.toFixed(1)}×${testesWeb.projecoes.quarto37Baixa1440?.passaportePx.altura.toFixed(1)} px`,
				`- **Quarto 3,7m base alta:** H = ${testesWeb.projecoes.quarto37Alta1440?.alturaHPx.toFixed(1)} px · passaporte = ${testesWeb.projecoes.quarto37Alta1440?.passaportePx.largura.toFixed(1)}×${testesWeb.projecoes.quarto37Alta1440?.passaportePx.altura.toFixed(1)} px`,
				`- **Quarto 6,6m base baixa:** H = ${testesWeb.projecoes.quarto66Baixa1440?.alturaHPx.toFixed(1)} px · passaporte = ${testesWeb.projecoes.quarto66Baixa1440?.passaportePx.largura.toFixed(1)}×${testesWeb.projecoes.quarto66Baixa1440?.passaportePx.altura.toFixed(1)} px`,
				`- **Quarto 6,6m base alta:** H = ${testesWeb.projecoes.quarto66Alta1440?.alturaHPx.toFixed(1)} px · passaporte = ${testesWeb.projecoes.quarto66Alta1440?.passaportePx.largura.toFixed(1)}×${testesWeb.projecoes.quarto66Alta1440?.passaportePx.altura.toFixed(1)} px`,
				`- **Mobile 390×844 aproximação:** H = ${testesWeb.projecoes.mobile390Aproximacao?.alturaHPx.toFixed(1)} px · X ∈ [${testesWeb.projecoes.mobile390Aproximacao?.tudoPx.minX.toFixed(1)}, ${testesWeb.projecoes.mobile390Aproximacao?.tudoPx.maxX.toFixed(1)}]`,
			]
		: ['- (erro ao coletar projeções)']),
	'',
	'## Prova de que o gate reprova (sabotagens controladas)',
	'| Sabotagem | Mutação aplicada | Resultado da função do gate | Gate pegou? |',
	'|---|---|---|---|',
	`| Altura | Casa do Mel escalada em +8% no eixo Y | **${analiseNode.sabotagens.altura.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (erro ${analiseNode.sabotagens.altura.detalhe?.erroPct}% > 2%) | ${analiseNode.sabotagens.altura.detectouFail ? 'SIM' : 'NÃO'} |`,
	`| Face invertida | Winding invertido (v1↔v2) no triângulo 0 da pedra | **${analiseNode.sabotagens.faceInvertida.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (windingInconsistente=${analiseNode.sabotagens.faceInvertida.windingInconsistente}) | ${analiseNode.sabotagens.faceInvertida.detectouFail ? 'SIM' : 'NÃO'} |`,
	`| Colmeia flutuando | Colmeia-1 elevada em +4% H acima do terreno | **${analiseNode.sabotagens.colmeiaFlutuando.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (erro=${analiseNode.sabotagens.colmeiaFlutuando.detalhe?.erroM} m > tol) | ${analiseNode.sabotagens.colmeiaFlutuando.detectouFail ? 'SIM' : 'NÃO'} |`,
	'',
];

fs.writeFileSync(path.join(outDir, 'resumo.md'), `${linhasResumo.join('\n')}\n`, 'utf8');
console.log(`[A3 rodada ${rodada}] Resumo gravado em docs/gauntlet/a3/rodada-${rodada}/resumo.md`);

if (!tudoOk) {
	console.error('[A3] Gate REPROVADO em pelo menos um critério. Consulte resumo.md e metricas.json.');
	process.exit(1);
}
console.log('[A3] Gate concluído com TODOS os critérios PASS!');
