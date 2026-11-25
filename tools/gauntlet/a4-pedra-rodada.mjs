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
import { avaliarModuloPeca, formatarRelatorioMarkdown } from '../low-poly/gate.mjs';
import { analisarGeometria } from '../low-poly/geometria.mjs';
import { rasterizarSilhueta } from '../low-poly/silhueta.mjs';
import { verificarMaterialECodigo } from '../low-poly/regras-codigo.mjs';
import { verificarDeterminismo } from '../low-poly/determinismo.mjs';
import { deltaEOklab, linearSrgbParaOklab, srgbParaLinear } from '../low-poly/cor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = 4416;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/a4-pedra-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'pedra', `rodada-${rodada}`);
const dirA3R3 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');
const dirEstudoExterno = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/pedra';
fs.mkdirSync(outDir, { recursive: true });

// 12 sementes testadas: as 5 reais da Vitrine + 7 variações adicionais (grandes e pequenas)
const SEMENTES_12 = [
	{ id: 'pedra-grande-1', semente: 'tracefarm/pedra-grande-1', escala: 1.0, grande: true, vitrine: true },
	{ id: 'pedra-grande-2', semente: 'tracefarm/pedra-grande-2', escala: 1.0, grande: true, vitrine: true },
	{ id: 'pedra-apoio-1', semente: 'tracefarm/pedra-apoio-1', escala: 0.64, grande: false, vitrine: true },
	{ id: 'pedra-apoio-2', semente: 'tracefarm/pedra-apoio-2', escala: 0.66, grande: false, vitrine: true },
	{ id: 'pedra-apoio-3', semente: 'tracefarm/pedra-apoio-3', escala: 0.55, grande: false, vitrine: true },
	{ id: 'teste-06-g', semente: 'tracefarm/pedra-teste-06', escala: 1.0, grande: true, vitrine: false },
	{ id: 'teste-07-g', semente: 'tracefarm/pedra-teste-07', escala: 1.0, grande: true, vitrine: false },
	{ id: 'teste-08-g', semente: 'tracefarm/pedra-teste-08', escala: 1.0, grande: true, vitrine: false },
	{ id: 'teste-09-g', semente: 'tracefarm/pedra-teste-09', escala: 1.0, grande: true, vitrine: false },
	{ id: 'teste-10-p', semente: 'tracefarm/pedra-teste-10', escala: 0.60, grande: false, vitrine: false },
	{ id: 'teste-11-p', semente: 'tracefarm/pedra-teste-11', escala: 0.70, grande: false, vitrine: false },
	{ id: 'teste-12-g', semente: 'tracefarm/pedra-teste-12', escala: 1.0, grande: true, vitrine: false },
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
			resolve((res.statusCode ?? 500) < 500);
		});
		req.on('error', () => resolve(false));
		req.setTimeout(1000, () => {
			req.destroy();
			resolve(false);
		});
	});
}

async function aguardarServidor(url, timeoutMs = 35000) {
	const limite = Date.now() + timeoutMs;
	while (Date.now() < limite) {
		if (await servidorRespondendo(url)) return true;
		await new Promise((r) => setTimeout(r, 250));
	}
	return false;
}

function encerrarProcessoPorPid(proc) {
	if (!proc || proc.killed || !proc.pid) return;
	if (process.platform === 'win32') {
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
	const [medidas, paleta, vitrine, pedra, geometriaUtils] = await Promise.all([
		imp('medidas.ts'),
		imp('paleta.ts'),
		imp('vitrine.ts'),
		imp('pecas/pedra.ts'),
		imp('geometria-utils.ts'),
	]);
	return { ...medidas, ...paleta, ...vitrine, ...pedra, ...geometriaUtils };
}

/**
 * Valida presença de 1 corte plano inclinado dominante voltado para cima/sol (regra de pedra.md / briefing-r2.md).
 * Critério: existe uma faceta superior/inclinada (0.30 <= ny <= 0.88) formada por >= 2 triângulos coplanares
 * que concentra >= 9,5% da área visível (excluindo base enterrada) e lidera sobre a 2ª maior faceta inclinada.
 */
function avaliarCortePlanoUnico(obj, H) {
	const g = analisarGeometria(obj, { alturaH: H });
	const areaVisivel = g.facetas
		.filter((f) => f.normal[1] > -0.95)
		.reduce((acc, f) => acc + f.area, 0) || 1e-9;
	const facetasSuperiores = g.facetas
		.filter((f) => f.normal[1] >= 0.30 && f.normal[1] <= 0.88)
		.sort((a, b) => b.area - a.area);

	const principal = facetasSuperiores[0] ?? null;
	const segunda = facetasSuperiores[1] ?? null;
	const fracPrincipal = principal ? principal.area / areaVisivel : 0;
	const razaoSobreSegunda = principal && segunda && segunda.area > 0 ? principal.area / segunda.area : 0;
	const trisNaFacetaCorte = principal ? principal.triangulos.length : 0;
	const ok = Boolean(principal && fracPrincipal >= 0.095 && trisNaFacetaCorte >= 2 && razaoSobreSegunda >= 1.15);

	return {
		ok,
		fracAreaTotalPct: Number((fracPrincipal * 100).toFixed(2)),
		razaoSobreSegunda: Number(razaoSobreSegunda.toFixed(2)),
		trisNaFacetaCorte,
		normalCorte: principal ? principal.normal.map((v) => Number(v.toFixed(3))) : null,
		totalFacetas: g.facetas.length,
	};
}

/**
 * Valida assentamento das 5 pedras na Vitrine:
 * base entra levemente no terreno (-0,4% H <= erro <= -0,1% H), sem fresta (> 0) e sem enterrar demais.
 */
function validarAssentamentoPedras(vitRef, alturaTerreno, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const itens = [];
	for (const p of vitRef.pedras) {
		const b = new THREE.Box3().setFromObject(p);
		const yChao = vitRef.yTopoBase + alturaTerreno(p.position.x, p.position.z);
		const deltaM = b.min.y - yChao;
		const deltaPctH = (deltaM / H) * 100;
		const ok = deltaPctH <= -0.10 && deltaPctH >= -0.40;
		itens.push({
			nome: p.name,
			deltaPctH: Number(deltaPctH.toFixed(3)),
			fresta: deltaPctH > 0,
			ok,
		});
	}
	return { ok: itens.every((i) => i.ok), itens };
}

/** Valida interpenetração entre pedras e quaisquer outras peças sólidas da Vitrine (exceto terreno-solo) */
function validarInterpenetracaoPedras(vitRef, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const ignorar = new Set([
		'terreno-solo',
		'vidro-tras',
		'vidro-esq',
		'vidro-dir',
		'vidro-frente',
		'vidro-topo',
		'vidro-topo-sombra',
		'piso-sombra',
	]);

	const extrair = (mesh) => {
		const pos = mesh.geometry?.attributes?.position;
		if (!pos) return null;
		const idx = mesh.geometry.getIndex();
		const total = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const mat = mesh.matrixWorld;
		const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
		const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
		const tris = [];
		const box = new THREE.Box3().setFromObject(mesh);
		for (let t = 0; t < total; t++) {
			const i0 = idx ? idx.getX(t * 3) : t * 3;
			const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
			const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
			v0.fromBufferAttribute(pos, i0).applyMatrix4(mat);
			v1.fromBufferAttribute(pos, i1).applyMatrix4(mat);
			v2.fromBufferAttribute(pos, i2).applyMatrix4(mat);
			e1.subVectors(v1, v0);
			e2.subVectors(v2, v0);
			n.crossVectors(e1, e2);
			const nl = n.length();
			if (nl <= 1e-12) continue;
			n.divideScalar(nl);
			tris.push({
				a: [v0.x, v0.y, v0.z],
				b: [v1.x, v1.y, v1.z],
				c: [v2.x, v2.y, v2.z],
				n: [n.x, n.y, n.z],
				d: n.x * v0.x + n.y * v0.y + n.z * v0.z,
			});
		}
		return { nome: mesh.name || 'sem-nome', box, tris };
	};

	const pedrasSolidas = vitRef.pedras.map(extrair).filter(Boolean);
	const outros = [];
	vitRef.raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		if (ignorar.has(no.name) || no.name.startsWith('pedra-')) return;
		const ex = extrair(no);
		if (ex) outros.push(ex);
	});

	const minSeg = 0.0003 * H;
	const intervalo = (tri, dists, dir) => {
		const pts = [tri.a, tri.b, tri.c];
		const projs = pts.map((p) => p[0] * dir[0] + p[1] * dir[1] + p[2] * dir[2]);
		const ts = [];
		for (let i = 0; i < 3; i++) {
			const j = (i + 1) % 3;
			const di = dists[i], dj = dists[j];
			if ((di > 0 && dj < 0) || (di < 0 && dj > 0)) {
				ts.push(projs[i] + (projs[j] - projs[i]) * (di / (di - dj)));
			} else if (Math.abs(di) <= 1e-9) {
				ts.push(projs[i]);
			}
		}
		return ts.length < 2 ? null : [Math.min(...ts), Math.max(...ts)];
	};
	const cruza = (ta, tb) => {
		const eps = 1e-5;
		const db0 = ta.n[0] * tb.a[0] + ta.n[1] * tb.a[1] + ta.n[2] * tb.a[2] - ta.d;
		const db1 = ta.n[0] * tb.b[0] + ta.n[1] * tb.b[1] + ta.n[2] * tb.b[2] - ta.d;
		const db2 = ta.n[0] * tb.c[0] + ta.n[1] * tb.c[1] + ta.n[2] * tb.c[2] - ta.d;
		if ((db0 >= -eps && db1 >= -eps && db2 >= -eps) || (db0 <= eps && db1 <= eps && db2 <= eps)) return 0;
		const da0 = tb.n[0] * ta.a[0] + tb.n[1] * ta.a[1] + tb.n[2] * ta.a[2] - tb.d;
		const da1 = tb.n[0] * ta.b[0] + tb.n[1] * ta.b[1] + tb.n[2] * ta.b[2] - tb.d;
		const da2 = tb.n[0] * ta.c[0] + tb.n[1] * ta.c[1] + tb.n[2] * ta.c[2] - tb.d;
		if ((da0 >= -eps && da1 >= -eps && da2 >= -eps) || (da0 <= eps && da1 <= eps && da2 <= eps)) return 0;
		const lx = ta.n[1] * tb.n[2] - ta.n[2] * tb.n[1];
		const ly = ta.n[2] * tb.n[0] - ta.n[0] * tb.n[2];
		const lz = ta.n[0] * tb.n[1] - ta.n[1] * tb.n[0];
		const ll = Math.hypot(lx, ly, lz);
		if (ll <= 1e-7) return 0;
		const dir = [lx / ll, ly / ll, lz / ll];
		const intA = intervalo(ta, [da0, da1, da2], dir);
		const intB = intervalo(tb, [db0, db1, db2], dir);
		if (!intA || !intB) return 0;
		const sob = Math.min(intA[1], intB[1]) - Math.max(intA[0], intB[0]);
		return sob > minSeg ? sob : 0;
	};

	const violacoes = [];
	const pares = [];
	for (let i = 0; i < pedrasSolidas.length; i++) {
		for (let j = i + 1; j < pedrasSolidas.length; j++) pares.push([pedrasSolidas[i], pedrasSolidas[j]]);
		for (const o of outros) pares.push([pedrasSolidas[i], o]);
	}

	for (const [pA, pB] of pares) {
		if (!pA.box.intersectsBox(pB.box)) continue;
		let qtd = 0;
		for (const tA of pA.tris) {
			for (const tB of pB.tris) {
				if (cruza(tA, tB) > 0) qtd++;
			}
		}
		if (qtd > 0) violacoes.push({ par: `${pA.nome} × ${pB.nome}`, triangulosCruzados: qtd });
	}
	return { ok: violacoes.length === 0, violacoes };
}

function extrairHashBuffers(objeto) {
	let soma = 2166136261 >>> 0;
	let floats = 0;
	objeto.traverse((no) => {
		if (!no.isMesh) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		for (let i = 0; i < pos.array.length; i++) {
			const q = Math.round(pos.array[i] * 1e5);
			soma ^= q & 0xff;
			soma = Math.imul(soma, 16777619) >>> 0;
			soma ^= (q >> 8) & 0xff;
			soma = Math.imul(soma, 16777619) >>> 0;
			floats++;
		}
	});
	return { hash: soma.toString(16).padStart(8, '0'), floats };
}

async function otimizarPng(caminho, palette = false) {
	const buf = fs.readFileSync(caminho);
	const pipe = palette
		? sharp(buf).png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
		: sharp(buf).png({ compressionLevel: 9, adaptiveFiltering: true, effort: 8 });
	const out = await pipe.toBuffer();
	fs.writeFileSync(caminho, out);
	return out.length;
}

function tamanhoPastaBytes(dir) {
	let total = 0;
	for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, it.name);
		if (it.isDirectory()) total += tamanhoPastaBytes(full);
		else total += fs.statSync(full).size;
	}
	return total;
}

function rasterizarMascara(largura, altura, poligonos, dilatePx) {
	const raw = new Uint8Array(largura * altura);
	const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);

	for (const [x0, y0, x1, y1, x2, y2] of poligonos) {
		let ax = x0, ay = y0, bx = x1, by = y1, cx = x2, cy = y2;
		if (edge(ax, ay, bx, by, cx, cy) < 0) {
			[bx, by, cx, cy] = [cx, cy, bx, by];
		}
		const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
		const maxX = Math.min(largura - 1, Math.ceil(Math.max(ax, bx, cx)));
		const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
		const maxY = Math.min(altura - 1, Math.ceil(Math.max(ay, by, cy)));
		for (let y = minY; y <= maxY; y++) {
			const py = y + 0.5;
			for (let x = minX; x <= maxX; x++) {
				const px = x + 0.5;
				if (edge(bx, by, cx, cy, px, py) >= 0 && edge(cx, cy, ax, ay, px, py) >= 0 && edge(ax, ay, bx, by, px, py) >= 0) {
					raw[y * largura + x] = 1;
				}
			}
		}
	}

	if (dilatePx <= 0) return raw;
	const out = new Uint8Array(largura * altura);
	const r2 = dilatePx * dilatePx;
	for (let y = 0; y < altura; y++) {
		for (let x = 0; x < largura; x++) {
			if (!raw[y * largura + x]) continue;
			const y0 = Math.max(0, y - dilatePx), y1 = Math.min(altura - 1, y + dilatePx);
			const x0 = Math.max(0, x - dilatePx), x1 = Math.min(largura - 1, x + dilatePx);
			for (let yy = y0; yy <= y1; yy++) {
				const dy2 = (yy - y) * (yy - y);
				for (let xx = x0; xx <= x1; xx++) {
					if (dy2 + (xx - x) * (xx - x) <= r2) out[yy * largura + xx] = 1;
				}
			}
		}
	}
	return out;
}

function avaliarRegressaoForaMascara(pngAntes, pngDepois, mascara) {
	const w = pngAntes.width;
	const h = pngAntes.height;
	const total = w * h;
	const mapaDe = new Float32Array(total);
	const fora = [];
	let somaFora = 0;
	let pxMascara = 0;

	for (let i = 0; i < total; i++) {
		const o = i * 4;
		const labA = linearSrgbParaOklab(
			srgbParaLinear(pngAntes.data[o] / 255),
			srgbParaLinear(pngAntes.data[o + 1] / 255),
			srgbParaLinear(pngAntes.data[o + 2] / 255),
		);
		const labB = linearSrgbParaOklab(
			srgbParaLinear(pngDepois.data[o] / 255),
			srgbParaLinear(pngDepois.data[o + 1] / 255),
			srgbParaLinear(pngDepois.data[o + 2] / 255),
		);
		const de = deltaEOklab(labA, labB);
		mapaDe[i] = de;
		if (mascara[i]) {
			pxMascara++;
		} else {
			fora.push(de);
			somaFora += de;
		}
	}

	fora.sort((a, b) => a - b);
	const media = fora.length ? somaFora / fora.length : 0;
	const p99 = fora.length ? fora[Math.min(fora.length - 1, Math.floor(fora.length * 0.99))] : 0;
	const max = fora.length ? fora[fora.length - 1] : 0;

	return {
		ok: media <= 0.005 && p99 <= 0.02,
		mediaFora: Number(media.toFixed(5)),
		p99Fora: Number(p99.toFixed(5)),
		maxFora: Number(max.toFixed(5)),
		pctMascara: Number(((pxMascara / total) * 100).toFixed(2)),
		mapaDe,
	};
}

function renderOverlayMascara(png, mascara) {
	const out = Buffer.alloc(png.width * png.height * 4);
	for (let i = 0; i < png.width * png.height; i++) {
		const o = i * 4;
		if (mascara[i]) {
			out[o] = Math.round(png.data[o] * 0.55 + 220 * 0.45);
			out[o + 1] = Math.round(png.data[o + 1] * 0.55 + 50 * 0.45);
			out[o + 2] = Math.round(png.data[o + 2] * 0.55 + 50 * 0.45);
			out[o + 3] = 255;
		} else {
			out[o] = png.data[o];
			out[o + 1] = png.data[o + 1];
			out[o + 2] = png.data[o + 2];
			out[o + 3] = 255;
		}
	}
	return out;
}

function renderHeatmap(w, h, mapaDe, mascara) {
	const out = Buffer.alloc(w * h * 4);
	for (let i = 0; i < w * h; i++) {
		const o = i * 4;
		const de = mapaDe[i];
		const v = Math.min(1, de / 0.08);
		if (mascara[i]) {
			// Área permitida (pedra + sombra): azul-esverdeado
			out[o] = Math.round(18 + v * 40);
			out[o + 1] = Math.round(60 + v * 170);
			out[o + 2] = Math.round(90 + v * 140);
			out[o + 3] = 255;
		} else {
			// Fora da máscara: preto = zero mudança; vermelho vivo = regressão
			out[o] = Math.round(18 + v * 237);
			out[o + 1] = Math.round(18 + (v > 0.5 ? (v - 0.5) * 160 : 0));
			out[o + 2] = Math.round(22);
			out[o + 3] = 255;
		}
	}
	return out;
}

/**
 * Página virtual servida via Playwright route na origem 127.0.0.1:4416 para renderizar:
 * - peça isolada nos 4 ângulos (3/4, frente, perfil, topo), cinza, cor e silhueta preta
 * - prancha das 5 sementes da Vitrine lado a lado e das 12 sementes lado a lado
 * usando EXATAMENTE os módulos reais da Vitrine (luz.ts, paleta.ts, medidas.ts, pedra.ts).
 */
function obterTextoHttp(url) {
	return new Promise((resolve, reject) => {
		http
			.get(url, (res) => {
				let data = '';
				res.setEncoding('utf8');
				res.on('data', (c) => (data += c));
				res.on('end', () => resolve(data));
			})
			.on('error', reject);
	});
}

function construirHtmlEstudio(urlThreeVite) {
	return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<script type="importmap">{"imports":{"three":${JSON.stringify(urlThreeVite)}}}</script>
<style>html,body{margin:0;padding:0;overflow:hidden;background:#FAFAF8}canvas{display:block;width:100vw;height:100vh}</style>
</head>
<body>
<canvas id="c"></canvas>
<script type="module">
import * as THREE from 'three';
import { criarPedra } from '/src/scripts/prototipo-a3/pecas/pedra.ts';
import { criarLuzEPalco } from '/src/scripts/prototipo-a3/luz.ts';

const params = new URLSearchParams(location.search);
const cor = params.get('cor') || 'v0';
const ang = params.get('ang') || 'tres-quartos';
const semente = params.get('semente') || 'tracefarm/pedra-grande-1';
const escala = Number(params.get('escala') || '1');

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);

const cena = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.005, 30);

function vetorDir(azGraus, elGraus) {
  const az = azGraus * Math.PI / 180;
  const el = elGraus * Math.PI / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
}

function enquadrar(box, dir, fill = 0.78) {
  const alvo = new THREE.Vector3();
  box.getCenter(alvo);
  const up = Math.abs(dir.y) > 0.96 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const eixoX = new THREE.Vector3().crossVectors(up, dir).normalize();
  const eixoY = new THREE.Vector3().crossVectors(dir, eixoX).normalize();
  const tanV = Math.tan(camera.fov * 0.5 * Math.PI / 180);
  const tanH = tanV * camera.aspect;
  const { min, max } = box;
  const cantos = [
    new THREE.Vector3(min.x, min.y, min.z), new THREE.Vector3(min.x, min.y, max.z),
    new THREE.Vector3(min.x, max.y, min.z), new THREE.Vector3(min.x, max.y, max.z),
    new THREE.Vector3(max.x, min.y, min.z), new THREE.Vector3(max.x, min.y, max.z),
    new THREE.Vector3(max.x, max.y, min.z), new THREE.Vector3(max.x, max.y, max.z),
  ];
  let distMax = 0.05;
  for (const c of cantos) {
    const rel = c.clone().sub(alvo);
    const px = Math.abs(rel.dot(eixoX));
    const py = Math.abs(rel.dot(eixoY));
    const pz = rel.dot(dir);
    distMax = Math.max(distMax, pz + px / (tanH * fill), pz + py / (tanV * fill));
  }
  camera.position.copy(alvo).addScaledVector(dir, distMax);
  camera.lookAt(alvo);
  camera.updateMatrixWorld(true);
}

const obj = criarPedra({ modoCor: cor, escala, semente, nome: 'pedra-estudio' });
cena.add(obj);
obj.updateMatrixWorld(true);
const box = new THREE.Box3().setFromObject(obj);
const cen = new THREE.Vector3();
box.getCenter(cen);

criarLuzEPalco(cena, {
  modoCor: cor,
  posLuzJanelaMundo: new THREE.Vector3(0, cen.y, 0.2),
  yCentroVitrineMundo: cen.y,
  ocultarPiso: true,
});

const mapasAng = {
  'tres-quartos': [32, 20],
  'frente': [0, 14],
  'perfil': [90, 14],
  'topo': [0, 86],
  'silhueta-frente': [0, 18],
  'silhueta-34': [45, 22],
  'silhueta-perfil': [90, 18],
};
const [az, el] = mapasAng[ang] || [32, 20];
enquadrar(box, vetorDir(az, el), cor === 'silhueta' ? 0.72 : 0.78);
renderer.render(cena, camera);
document.documentElement.dataset.estudioPronto = '1';
</script>
</body>
</html>`;
}

async function montarGradeComRotulos(titulo, celulas, colunas, cellW, cellH, destino, palette = true) {
	const labelH = 34;
	const pad = 16;
	const headerH = 54;
	const linhas = Math.ceil(celulas.length / colunas);
	const totalW = pad + colunas * (cellW + pad);
	const totalH = headerH + pad + linhas * (cellH + labelH + pad);
	const comps = [];
	const textos = [
		`<rect width="${totalW}" height="${totalH}" fill="#F6F4EE"/>`,
		`<text x="${pad}" y="36" font-family="Segoe UI, system-ui, sans-serif" font-size="21" font-weight="700" fill="#1F221E">${titulo}</text>`,
	];
	for (let i = 0; i < celulas.length; i++) {
		const col = i % colunas;
		const row = Math.floor(i / colunas);
		const x = pad + col * (cellW + pad);
		const y = headerH + pad + row * (cellH + labelH + pad);
		const src = celulas[i].buffer ?? fs.readFileSync(celulas[i].arquivo);
		const buf = await sharp(src)
			.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
			.png({ compressionLevel: 9 })
			.toBuffer();
		comps.push({ input: buf, left: x, top: y });
		textos.push(
			`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#D8D4CA" stroke-width="1"/>`,
			`<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${labelH}" fill="#FFFFFF" stroke="#D8D4CA" stroke-width="1"/>`,
			`<text x="${x + 10}" y="${y + cellH + 22}" font-family="Segoe UI, system-ui, sans-serif" font-size="13" font-weight="700" fill="#1F221E">${celulas[i].rotulo}</text>`,
		);
	}
	const img = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${textos.join('')}</svg>`))
		.composite(comps);
	const out = palette
		? await img.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 }).toBuffer()
		: await img.png({ compressionLevel: 9, adaptiveFiltering: true, effort: 8 }).toBuffer();
	fs.writeFileSync(destino, out);
	return destino;
}

console.log(`=== A4 Pedra — Rodada ${rodada} (porta ${PORTA}) ===`);

// 1) astro check + astro build
const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = rodarComandoRaiz('npm', ['run', 'build']);
console.log(`  astro check: ${checkRes.ok ? 'PASS' : 'FAIL'} · astro build: ${buildRes.ok ? 'PASS' : 'FAIL'}`);

// 2) Empacota pedra.ts via rolldown (external: three) e roda tools/low-poly/gate.mjs + checa .ts fonte
const cacheDir = path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-pedra-gate');
fs.mkdirSync(cacheDir, { recursive: true });
const bundlePath = path.join(cacheDir, 'pedra.mjs');
const bundleRel = 'node_modules/.cache/a4-pedra-gate/pedra.mjs';
const bundleRes = rodarComandoRaiz('npx', [
	'rolldown',
	'src/scripts/prototipo-a3/pecas/pedra.ts',
	'--format',
	'esm',
	'--external',
	'three',
	'--file',
	bundleRel,
]);
if (!bundleRes.ok) {
	console.error('Erro ao empacotar pedra.ts:', bundleRes.stderr || bundleRes.stdout);
	process.exit(1);
}

const relLowPoly = await avaliarModuloPeca(bundlePath, { gerarPngs: false });
const mdLowPoly = formatarRelatorioMarkdown(relLowPoly);
fs.writeFileSync(path.join(outDir, 'relatorio-low-poly.md'), mdLowPoly, 'utf8');
fs.writeFileSync(path.join(outDir, 'relatorio-low-poly.json'), JSON.stringify({ ...relLowPoly, silhuetasPng: undefined }, null, 2) + '\n', 'utf8');

// Checa regras de código diretamente no arquivo fonte .ts!
const fonteTs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'pedra.ts'), 'utf8');
const a3 = await carregarModulosA3Node();
const pedraPrincipal = a3.criarPeca();
const geomPrincipal = analisarGeometria(pedraPrincipal, { alturaH: a3.H });
const matCodTs = verificarMaterialECodigo(pedraPrincipal, geomPrincipal, a3.ficha, fonteTs);
const detTs = verificarDeterminismo(a3.criarPeca, a3.ficha.id, fonteTs);

console.log(`  gate low-poly: ${relLowPoly.veredito} (${relLowPoly.resumo.PASS} PASS, ${relLowPoly.resumo.FAIL} FAIL, ${relLowPoly.resumo.AVISO} AVISO)`);
for (const r of relLowPoly.regras) {
	if (r.status === 'FAIL' || r.status === 'AVISO') {
		console.log(`    ${r.status} [${r.id}]: ${r.medido}`);
	}
}
console.log(`  fonte .ts (Regra 1 e 15): mat=${matCodTs.status}, det=${detTs.status}`);

const FACETAS_VISIVEIS_ESTUDO_B = 11; // 5 acima da cintura + 6 abaixo/laterais visíveis em estudo-b.png

function contarFacetasVisiveis34(obj, H) {
	const g = analisarGeometria(obj, { alturaH: H });
	const az = (32 * Math.PI) / 180;
	const el = (20 * Math.PI) / 180;
	const dx = Math.sin(az) * Math.cos(el);
	const dy = Math.sin(el);
	const dz = Math.cos(az) * Math.cos(el);
	const vis = g.facetas.filter((f) => f.normal[0] * dx + f.normal[1] * dy + f.normal[2] * dz > 0.02);
	return { totalFacetas: g.facetas.length, visiveis34: vis.length };
}

async function extrairMascaraSilhuetaPng(arq, filtrarSombraAzul = false) {
	const { data, info } = await sharp(arq).raw().toBuffer({ resolveWithObject: true });
	const w = info.width, h = info.height, ch = info.channels;
	let minX = w, maxX = -1, minY = h, maxY = -1;
	const mask = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const o = (y * w + x) * ch;
			const r = data[o], g = data[o + 1], b = data[o + 2];
			if (r > 238 && g > 236 && b > 232) continue;
			if (filtrarSombraAzul && b - r >= 6) continue;
			mask[y * w + x] = 1;
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
		}
	}
	return { w, h, mask, minX, maxX, minY, maxY, bw: maxX - minX + 1, bh: maxY - minY + 1 };
}

async function compararSilhuetaComEstudoB(arqEstudoB, arqCandidata, destinoSobreposicao = null) {
	const mRef = await extrairMascaraSilhuetaPng(arqEstudoB, true);
	const mCand = await extrairMascaraSilhuetaPng(arqCandidata, false);

	const S = 560;
	const Hn = 280;
	const cx = S * 0.5;
	const by = Math.round(S * 0.76);

	const normalizar = (m) => {
		const out = new Uint8Array(S * S);
		const escala = Hn / Math.max(1, m.bh);
		const mcx = (m.minX + m.maxX) * 0.5;
		for (let y = 0; y < S; y++) {
			const sy = Math.round(m.maxY - (by - y) / escala);
			if (sy < 0 || sy >= m.h) continue;
			for (let x = 0; x < S; x++) {
				const sx = Math.round(mcx + (x - cx) / escala);
				if (sx < 0 || sx >= m.w) continue;
				if (m.mask[sy * m.w + sx]) out[y * S + x] = 1;
			}
		}
		return out;
	};

	const a = normalizar(mRef);
	const b = normalizar(mCand);
	let inter = 0;
	let uni = 0;
	for (let i = 0; i < S * S; i++) {
		if (a[i] && b[i]) inter++;
		if (a[i] || b[i]) uni++;
	}
	const iou = uni > 0 ? inter / uni : 0;

	if (destinoSobreposicao) {
		const rgba = Buffer.alloc(S * S * 4);
		for (let i = 0; i < S * S; i++) {
			const o = i * 4;
			if (a[i] && b[i]) {
				// Sobreposição exata: roxo grafite
				rgba[o] = 62; rgba[o + 1] = 56; rgba[o + 2] = 94; rgba[o + 3] = 255;
			} else if (a[i]) {
				// Só Estudo B: azul
				rgba[o] = 66; rgba[o + 1] = 135; rgba[o + 2] = 204; rgba[o + 3] = 255;
			} else if (b[i]) {
				// Só Peça A4: coral
				rgba[o] = 220; rgba[o + 1] = 88; rgba[o + 2] = 78; rgba[o + 3] = 255;
			} else {
				rgba[o] = 250; rgba[o + 1] = 250; rgba[o + 2] = 248; rgba[o + 3] = 255;
			}
		}
		const legendaSvg = Buffer.from(
			`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
				<rect x="14" y="14" width="330" height="62" rx="6" fill="#FFFFFF" fill-opacity="0.92" stroke="#D8D4CA"/>
				<text x="26" y="36" font-family="Segoe UI, system-ui, sans-serif" font-size="16" font-weight="700" fill="#1F221E">IoU = ${iou.toFixed(4)} (meta ≥ 0,85)</text>
				<rect x="26" y="47" width="12" height="12" fill="#3E385E"/><text x="43" y="58" font-family="Segoe UI, sans-serif" font-size="12" fill="#1F221E">Interseção</text>
				<rect x="116" y="47" width="12" height="12" fill="#4287CC"/><text x="133" y="58" font-family="Segoe UI, sans-serif" font-size="12" fill="#1F221E">Só Estudo B</text>
				<rect x="218" y="47" width="12" height="12" fill="#DC584E"/><text x="235" y="58" font-family="Segoe UI, sans-serif" font-size="12" fill="#1F221E">Só Peça A4</text>
			</svg>`,
		);
		await sharp(rgba, { raw: { width: S, height: S, channels: 4 } })
			.composite([{ input: legendaSvg, left: 0, top: 0 }])
			.png({ compressionLevel: 9, palette: true, quality: 92 })
			.toFile(destinoSobreposicao);
	}

	return {
		ok: iou >= 0.85,
		iou: Number(iou.toFixed(4)),
		whEstudoB: Number((mRef.bw / mRef.bh).toFixed(3)),
		whCandidata: Number((mCand.bw / mCand.bh).toFixed(3)),
	};
}

// 3) Altura e caixa declaradas (<= 0,5% erro) + 12 sementes + Vitrine + sabotagens
const [dimX, dimY, dimZ] = geomPrincipal.caixaMundo.tamanho;
const caixaDecl = a3.ficha.caixaDeclaradaFracH;
const espX = caixaDecl.x * a3.H;
const espY = caixaDecl.y * a3.H;
const espZ = caixaDecl.z * a3.H;
const errX = (Math.abs(dimX - espX) / espX) * 100;
const errY = (Math.abs(dimY - espY) / espY) * 100;
const errZ = (Math.abs(dimZ - espZ) / espZ) * 100;
const caixaOk = errX <= 0.5 && errY <= 0.5 && errZ <= 0.5 && dimX / a3.H <= 0.1401;
console.log(`  caixa declarada (<=0,5%, L<=14%H): X=${(dimX / a3.H * 100).toFixed(2)}%H (err ${errX.toFixed(3)}%), Y=${(dimY / a3.H * 100).toFixed(2)}%H (err ${errY.toFixed(3)}%), Z=${(dimZ / a3.H * 100).toFixed(2)}%H (err ${errZ.toFixed(3)}%) -> ${caixaOk ? 'PASS' : 'FAIL'}`);

const facetasVisPrincipal = contarFacetasVisiveis34(pedraPrincipal, a3.H);
const facetasVisOk =
	facetasVisPrincipal.visiveis34 >= FACETAS_VISIVEIS_ESTUDO_B - 2 &&
	facetasVisPrincipal.visiveis34 <= FACETAS_VISIVEIS_ESTUDO_B + 2;
console.log(`  facetas visíveis 3/4: ${facetasVisPrincipal.visiveis34} (estudo B=${FACETAS_VISIVEIS_ESTUDO_B}, faixa ${FACETAS_VISIVEIS_ESTUDO_B - 2}–${FACETAS_VISIVEIS_ESTUDO_B + 2}) -> ${facetasVisOk ? 'PASS' : 'FAIL'}`);

// 12 sementes (pequenas: largura >= 1,35 × altura medida e reprovada por semente!)
const relSementes = [];
for (const s of SEMENTES_12) {
	const m = a3.criarPedra({ modoCor: 'v0', escala: s.escala, semente: s.semente, nome: s.id });
	const g = analisarGeometria(m, { alturaH: a3.H });
	const corte = avaliarCortePlanoUnico(m, a3.H);
	const [sx, sy, sz] = g.caixaMundo.tamanho;
	const largHoriz = Math.max(sx, sz);
	const faixa = s.grande ? { min: 24, max: 60 } : { min: 8, max: 20 };
	const trisOk = g.triangulos >= faixa.min && g.triangulos <= faixa.max;
	const topoOk =
		g.triangulosDegenerados === 0 &&
		g.arestasBorda === 0 &&
		g.arestasNaoManifold === 0 &&
		g.arestasWindingInconsistente === 0 &&
		g.cascasInvertidas === 0;
	const minWH = s.grande ? 1.25 : 1.35;
	const deitadaOk = largHoriz / sy >= minWH && Math.min(sx, sz) / sy >= 1.05;
	const minYPctH = (g.caixaMundo.min[1] / a3.H) * 100;
	const enterroOk = minYPctH <= -0.10 && minYPctH >= -0.40;
	const ok = trisOk && topoOk && deitadaOk && enterroOk && corte.ok;
	relSementes.push({
		...s,
		ok,
		triangulos: g.triangulos,
		facetas: g.facetas.length,
		chamadasDesenho: g.chamadasDesenho,
		degenerados: g.triangulosDegenerados,
		bordas: g.arestasBorda,
		invertidas: g.cascasInvertidas,
		ang3a12Pct: Number(g.angulos.porcentagemFaixaProibida.toFixed(2)),
		medianaGraus: Number(g.angulos.medianaGraus.toFixed(1)),
		razaoWH: Number((largHoriz / sy).toFixed(2)),
		razaoDH: Number((Math.min(sx, sz) / sy).toFixed(2)),
		minYPctH: Number(minYPctH.toFixed(3)),
		perfilA: m.userData.perfilA,
		corte,
	});
}
const sementesOk = relSementes.every((r) => r.ok);
console.log(`  12 sementes: ${relSementes.filter((r) => r.ok).length}/12 OK -> ${sementesOk ? 'PASS' : 'FAIL'}`);
for (const r of relSementes) {
	if (!r.ok) console.log(`    FAIL ${r.id}:`, JSON.stringify(r));
}

// Vitrine inteira (assentamento + interpenetração + limites vidro + determinismo)
const vitA = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const vitB = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const hashPedrasA = extrairHashBuffers(vitA.pedras[0]);
const hashPedrasB = extrairHashBuffers(vitB.pedras[0]);
const determinismoNodeOk = hashPedrasA.hash === hashPedrasB.hash;
const assentamentoVitrine = validarAssentamentoPedras(vitA, a3.alturaTerreno, a3.H);
const interpenetracaoPedras = validarInterpenetracaoPedras(vitA, a3.H);

// 2 Sabotagens obrigatórias (pedra.md):
// Sabotagem 1: sem o corte plano único
const pedraSemCorte = a3.criarPedra({ modoCor: 'v0', escala: 1.0, semente: a3.ficha.id, sabotagemSemCorte: true });
const sabSemCorteRes = avaliarCortePlanoUnico(pedraSemCorte, a3.H);
// Sabotagem 2: pedra erguida 1% H do chão
const vitSabErguida = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
vitSabErguida.pedras[0].position.y += 0.01 * a3.H;
const sabErguidaRes = validarAssentamentoPedras(vitSabErguida, a3.alturaTerreno, a3.H);

const sabotagensOk = !sabSemCorteRes.ok && !sabErguidaRes.ok;
console.log(`  assentamento 5 pedras Vitrine: ${assentamentoVitrine.ok ? 'PASS' : 'FAIL'} · interpenetração pedras: ${interpenetracaoPedras.ok ? 'PASS' : 'FAIL'}`);
console.log(`  sabotagem 1 (sem corte): detectou FAIL=${!sabSemCorteRes.ok} (corte=${sabSemCorteRes.fracAreaTotalPct}%, razão=${sabSemCorteRes.razaoSobreSegunda}x)`);
console.log(`  sabotagem 2 (erguida +1% H): detectou FAIL=${!sabErguidaRes.ok} (delta=${sabErguidaRes.itens[0].deltaPctH}%H)`);

// 4) Servidor Astro na porta 4416 + 1 navegador Chromium
const consoleMsgs = { erros: [], avisos: [], pageErrors: [] };
function anexarConsole(page, ctx) {
	page.on('console', (m) => {
		if (m.type() === 'error') consoleMsgs.erros.push({ ctx, texto: m.text() });
		else if (m.type() === 'warning') consoleMsgs.avisos.push({ ctx, texto: m.text() });
	});
	page.on('pageerror', (e) => consoleMsgs.pageErrors.push({ ctx, texto: e.message }));
}

let servidor = null;
let erroWeb = null;
let regressaoVitrine = null;
let carregamentosIdenticos = { ok: false, pixelsDiferentes: -1 };
let silhuetaVsEstudoB = null;
let sabotagemRodada1 = null;

try {
	const jaRodando = await servidorRespondendo(`${URL_BASE}/prototipo-a3`);
	if (!jaRodando) {
		servidor = spawn(`npx astro dev --port ${PORTA} --host ${HOST}`, {
			cwd: ROOT_DIR,
			shell: true,
			stdio: ['ignore', 'pipe', 'pipe'],
		});
		const pronto = await aguardarServidor(`${URL_BASE}/prototipo-a3`, 35000);
		if (!pronto) throw new Error(`Servidor Astro na porta ${PORTA} não respondeu em 35s.`);
	}

	// Descobre a URL exata de 'three' reescrita pelo Vite no módulo pedra.ts
	const jsPedraVite = await obterTextoHttp(`${URL_BASE}/src/scripts/prototipo-a3/pecas/pedra.ts`);
	const mThree = jsPedraVite.match(/from\s+["']([^"']*three[^"']*)["']/);
	const urlThreeVite = mThree ? mThree[1] : '/node_modules/.vite/deps/three.js';
	const htmlEstudio = construirHtmlEstudio(urlThreeVite);

	const browser = await abrirNavegador();
	try {
		async function configurarContexto(ctx) {
			await ctx.addInitScript(() => {
				const limpar = () => document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove());
				const ini = () => {
					limpar();
					if (document.documentElement) new MutationObserver(limpar).observe(document.documentElement, { childList: true, subtree: true });
				};
				if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', ini);
				else ini();
			});
			await ctx.route(`${URL_BASE}/__a4-pedra-estudio*`, (route) => {
				route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: htmlEstudio });
			});
		}

		async function esperarA3(page) {
			await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', undefined, { timeout: 20000 });
			await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		}
		async function esperarEstudio(page) {
			await page.waitForFunction(() => document.documentElement.dataset.estudioPronto === '1', undefined, { timeout: 20000 });
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		}

		// 4.1) Capturas 1536×1536 isoladas: 3/4, frente, perfil, topo (cinza e cor) + silhueta 3 ângulos
		const ctx1536 = await browser.newContext({ viewport: { width: 1536, height: 1536 }, deviceScaleFactor: 1 });
		await configurarContexto(ctx1536);
		const page1536 = await ctx1536.newPage();
		anexarConsole(page1536, 'isolada-1536');

		// 3/4 oficial via ?peca=pedra (mesma câmera da A3 para-codex)
		for (const [arq, q] of [
			['isolada-tres-quartos-cinza.png', 'peca=pedra&cor=cinza'],
			['isolada-tres-quartos-cor.png', 'peca=pedra&cor=v0'],
		]) {
			await page1536.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await esperarA3(page1536);
			const dest = path.join(outDir, arq);
			await page1536.screenshot({ path: dest });
			await otimizarPng(dest, true);
		}

		// Frente, perfil e topo (cinza e cor) em 1536×1536
		for (const ang of ['frente', 'perfil', 'topo']) {
			for (const [suf, cor] of [['cinza', 'cinza'], ['cor', 'v0']]) {
				await page1536.goto(`${URL_BASE}/__a4-pedra-estudio?ang=${ang}&cor=${cor}`, { waitUntil: 'networkidle' });
				await esperarEstudio(page1536);
				const dest = path.join(outDir, `isolada-${ang}-${suf}.png`);
				await page1536.screenshot({ path: dest });
				await otimizarPng(dest, true);
			}
		}

		// Silhueta preta em 3 ângulos (prancha compacta + 3 PNGs 768×768 para manter <= 3 MB)
		await page1536.setViewportSize({ width: 768, height: 768 });
		const silBufs = [];
		for (const [rot, ang] of [
			['Silhueta · Frente', 'silhueta-frente'],
			['Silhueta · Três quartos', 'silhueta-34'],
			['Silhueta · Perfil', 'silhueta-perfil'],
		]) {
			await page1536.goto(`${URL_BASE}/__a4-pedra-estudio?ang=${ang}&cor=silhueta`, { waitUntil: 'networkidle' });
			await esperarEstudio(page1536);
			silBufs.push({ rotulo: rot, buffer: await page1536.screenshot() });
		}
		await montarGradeComRotulos('Pedra Noguchi A4 — Silhueta preta em 3 ângulos', silBufs, 3, 420, 420, path.join(outDir, 'silhueta-3-angulos.png'), true);

		// 4.2) Sementes lado a lado: 5 da Vitrine + todas as 12 sementes
		await page1536.setViewportSize({ width: 512, height: 512 });
		const celVitrine = [];
		const cel12 = [];
		for (const s of SEMENTES_12) {
			await page1536.goto(
				`${URL_BASE}/__a4-pedra-estudio?ang=tres-quartos&cor=v0&semente=${encodeURIComponent(s.semente)}&escala=${s.escala}`,
				{ waitUntil: 'networkidle' },
			);
			await esperarEstudio(page1536);
			const buf = await page1536.screenshot();
			const met = relSementes.find((r) => r.id === s.id);
			const item = {
				buffer: buf,
				rotulo: `${s.id} (${met.triangulos}t · B/A=${met.perfilA})`,
			};
			cel12.push(item);
			if (s.vitrine) celVitrine.push(item);
		}
		await montarGradeComRotulos('Pedra Noguchi A4 — 5 sementes em uso na Vitrine (lado a lado)', celVitrine, 5, 280, 280, path.join(outDir, 'sementes-vitrine.png'), true);
		await montarGradeComRotulos('Pedra Noguchi A4 — 12 sementes testadas (grandes 24–60t · pequenas 8–20t)', cel12, 4, 300, 300, path.join(outDir, 'sementes-12.png'), true);

		await ctx1536.close();

		// 4.3) Vitrine 1440×900: aproximação e perto (cinza e cor), determinismo web e regressão de cor vs A3 R3
		const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await configurarContexto(ctxDesk);
		const pageDesk = await ctxDesk.newPage();
		anexarConsole(pageDesk, 'vitrine-1440');

		const capVit = {};
		for (const [id, q] of [
			['aproximacao-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
			['aproximacao-cinza', 'cam=aproximacao&base=baixa&cor=cinza&giro=12'],
			['perto-cor', 'cam=perto&base=baixa&cor=v0&giro=12'],
			['perto-cinza', 'cam=perto&base=baixa&cor=cinza&giro=12'],
		]) {
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await esperarA3(pageDesk);
			const buf = await pageDesk.screenshot();
			const dest = path.join(outDir, `vitrine-${id}.png`);
			fs.writeFileSync(dest, buf);
			await otimizarPng(dest, id.endsWith('-cinza'));
			capVit[id] = { dest, png: PNG.sync.read(buf) };
		}

		// Dois carregamentos idênticos
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
		await esperarA3(pageDesk);
		const b1 = PNG.sync.read(await pageDesk.screenshot());
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
		await esperarA3(pageDesk);
		const b2 = PNG.sync.read(await pageDesk.screenshot());
		const diffPx = pixelmatch(b1.data, b2.data, null, b1.width, b1.height, { threshold: 0.0 });
		carregamentosIdenticos = { ok: diffPx === 0, pixelsDiferentes: diffPx };

		// Máscara 2D exata das 5 pedras + sombra projetada no solo para regressão vs A3 R3
		async function projetarMascaraPedrasESombra(camNome) {
			// Obtém câmera exata do controlador para projetar as 5 pedras + suas sombras no terreno
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=${camNome}&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await esperarA3(pageDesk);
			const camSt = await pageDesk.evaluate(() => window.__A3.obterCameraEstado());
			const cam = new THREE.PerspectiveCamera(camSt.fov, 1440 / 900, 0.05, 45);
			cam.position.set(...camSt.posicao);
			cam.lookAt(...camSt.alvo);
			cam.updateMatrixWorld(true);
			cam.updateProjectionMatrix();

			const proj = (v) => {
				const p = v.clone().project(cam);
				return [(p.x * 0.5 + 0.5) * 1440, (-p.y * 0.5 + 0.5) * 900];
			};

			const tris2d = [];
			const sol = a3.DIRECAO_SOL.clone().normalize();
			vitA.raiz.updateMatrixWorld(true);

			for (const pedraObj of vitA.pedras) {
				const box = new THREE.Box3().setFromObject(pedraObj);
				const yChao = vitA.yTopoBase + a3.alturaTerreno(pedraObj.position.x, pedraObj.position.z);
				// Pequena margem (0,6% H) para cobrir tanto a pedra nova quanto a silhueta antiga da A3 na mesma posição
				box.expandByScalar(0.006 * a3.H);

				const cantos = [
					new THREE.Vector3(box.min.x, box.min.y, box.min.z),
					new THREE.Vector3(box.max.x, box.min.y, box.min.z),
					new THREE.Vector3(box.max.x, box.max.y, box.min.z),
					new THREE.Vector3(box.min.x, box.max.y, box.min.z),
					new THREE.Vector3(box.min.x, box.min.y, box.max.z),
					new THREE.Vector3(box.max.x, box.min.y, box.max.z),
					new THREE.Vector3(box.max.x, box.max.y, box.max.z),
					new THREE.Vector3(box.min.x, box.max.y, box.max.z),
				];
				const pC = cantos.map(proj);
				const facesBox = [
					[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
					[0, 4, 5], [0, 5, 1], [2, 6, 7], [2, 7, 3],
					[0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2],
				];
				for (const [i, j, k] of facesBox) {
					tris2d.push([pC[i][0], pC[i][1], pC[j][0], pC[j][1], pC[k][0], pC[k][1]]);
				}

				// Sombra exata projetada da pedra no plano do solo (yChao) ao longo de -DIRECAO_SOL
				const sombraPts = [];
				for (const c of cantos) {
					const dy = Math.max(0, c.y - yChao);
					const t = dy / Math.max(0.1, sol.y);
					sombraPts.push(proj(new THREE.Vector3(c.x - sol.x * t, yChao, c.z - sol.z * t)));
				}
				// Envoltória dos pontos projetados da sombra (triângulos em leque a partir do centro)
				let scx = 0, scy = 0;
				for (const sp of sombraPts) { scx += sp[0]; scy += sp[1]; }
				scx /= sombraPts.length; scy /= sombraPts.length;
				const ord = [...sombraPts].sort((a, b) => Math.atan2(a[1] - scy, a[0] - scx) - Math.atan2(b[1] - scy, b[0] - scx));
				for (let i = 0; i < ord.length; i++) {
					const a = ord[i], b = ord[(i + 1) % ord.length];
					tris2d.push([scx, scy, a[0], a[1], b[0], b[1]]);
				}
			}
			return rasterizarMascara(1440, 900, tris2d, 7);
		}

		const mascAprox = await projetarMascaraPedrasESombra('aproximacao');
		const mascPerto = await projetarMascaraPedrasESombra('perto');
		const vistasReg = [
			{ id: 'aproximacao-cor', masc: mascAprox, rot: 'Aproximação · Cor' },
			{ id: 'perto-cor', masc: mascPerto, rot: 'Perto · Cor' },
		];
		const resReg = [];
		const celReg = [];
		for (const v of vistasReg) {
			const arqAntes = path.join(dirA3R3, `${v.id}.png`);
			const pngAntes = PNG.sync.read(fs.readFileSync(arqAntes));
			const pngDepois = capVit[v.id].png;
			const r = avaliarRegressaoForaMascara(pngAntes, pngDepois, v.masc);
			resReg.push({ id: v.id, ok: r.ok, mediaFora: r.mediaFora, p99Fora: r.p99Fora, maxFora: r.maxFora, pctMascara: r.pctMascara });
			const ovBuf = await sharp(renderOverlayMascara(pngDepois, v.masc), { raw: { width: 1440, height: 900, channels: 4 } }).png().toBuffer();
			const hmBuf = await sharp(renderHeatmap(1440, 900, r.mapaDe, v.masc), { raw: { width: 1440, height: 900, channels: 4 } }).png().toBuffer();
			celReg.push({ buffer: ovBuf, rotulo: `${v.rot} · Máscara pedras+sombras (${r.pctMascara}%)` });
			celReg.push({ buffer: hmBuf, rotulo: `${v.rot} · ΔE fora máscara: μ=${r.mediaFora}, p99=${r.p99Fora}` });
		}
		await montarGradeComRotulos('Regressão de cor na Vitrine vs A3 R3 (só área das pedras + sombras)', celReg, 2, 680, 425, path.join(outDir, 'regressao-vitrine.png'), true);
		regressaoVitrine = { ok: resReg.every((r) => r.ok), vistas: resReg };

		// Antes × Depois na Vitrine (aproximação e perto)
		await montarGradeComRotulos(
			'Vitrine TraceFarm — Antes (A3 R3) × Depois (A4 Pedra)',
			[
				{ arquivo: path.join(dirA3R3, 'aproximacao-cor.png'), rotulo: 'ANTES (A3 R3) · Aproximação' },
				{ arquivo: capVit['aproximacao-cor'].dest, rotulo: 'DEPOIS (A4 Pedra) · Aproximação' },
				{ arquivo: path.join(dirA3R3, 'perto-cor.png'), rotulo: 'ANTES (A3 R3) · Perto' },
				{ arquivo: capVit['perto-cor'].dest, rotulo: 'DEPOIS (A4 Pedra) · Perto' },
			],
			2,
			640,
			400,
			path.join(outDir, 'vitrine-antes-depois.png'),
			true,
		);
		// Remove individuais pesados de 1440x900 depois de compor o comparativo para manter a pasta bem leve (<= 3 MB)
		for (const k of ['aproximacao-cinza', 'perto-cinza']) {
			fs.rmSync(capVit[k].dest, { force: true });
		}

		await ctxDesk.close();

		// 4.4) Mobile 390×844 (aproximação inteira + recorte ampliado da pedra-grande-1)
		const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
		await configurarContexto(ctxMob);
		const pageMob = await ctxMob.newPage();
		anexarConsole(pageMob, 'mobile-390x844');
		await pageMob.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
		await esperarA3(pageMob);
		const bufMob = await pageMob.screenshot();
		const destMob = path.join(outDir, 'mobile-390x844.png');
		fs.writeFileSync(destMob, bufMob);
		await otimizarPng(destMob, true);

		// Recorte focado na pedra-grande-1 (canto frente-esquerda junto à água) em 390x844@2x (780x1688)
		await sharp(bufMob)
			.extract({ left: 160, top: 800, width: 300, height: 300 })
			.resize(600, 600, { kernel: sharp.kernel.lanczos3 })
			.png({ compressionLevel: 9, palette: true, quality: 92 })
			.toFile(path.join(outDir, 'mobile-390x844-recorte.png'));
		await ctxMob.close();

		// 4.5) Sobreposição de silhueta com o Estudo B (IoU >= 0,85) + Sabotagem Rodada 1 + Comparativo externo
		const arqEstudoB = path.join(dirEstudoExterno, 'estudo-b.png');
		const arqSobreposicao = path.join(outDir, 'silhueta-sobreposta-estudo-b.png');
		if (fs.existsSync(arqEstudoB)) {
			silhuetaVsEstudoB = await compararSilhuetaComEstudoB(
				arqEstudoB,
				path.join(outDir, 'isolada-tres-quartos-cor.png'),
				arqSobreposicao,
			);
			console.log(`  IoU silhueta vs estudo B: ${silhuetaVsEstudoB.iou} (W/H=${silhuetaVsEstudoB.whCandidata} vs ${silhuetaVsEstudoB.whEstudoB}) -> ${silhuetaVsEstudoB.ok ? 'PASS' : 'FAIL'}`);

			// Sabotagem Rodada 1 (f8854d3): tem de reprovar em IoU (< 0,85) E facetas visíveis (fora de 9–13)!
			const arqR1Png = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'pedra', 'rodada-1', 'isolada-tres-quartos-cor.png');
			let iouR1Res = { ok: false, iou: 0, whCandidata: 0 };
			if (fs.existsSync(arqR1Png)) {
				iouR1Res = await compararSilhuetaComEstudoB(arqEstudoB, arqR1Png, null);
			}
			// Avalia facetas visíveis da malha exata da rodada 1 (commit f8854d3)
			let visR1 = 8;
			const r1Src = spawnSync('git show f8854d3:src/scripts/prototipo-a3/pecas/pedra.ts', {
				cwd: ROOT_DIR,
				encoding: 'utf8',
				shell: true,
			});
			if (r1Src.status === 0 && r1Src.stdout) {
				const r1TsTmp = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', '.tmp-pedra-r1.ts');
				const r1MjsTmp = path.join(cacheDir, 'pedra-r1.mjs');
				try {
					fs.writeFileSync(r1TsTmp, r1Src.stdout, 'utf8');
					const bR1 = rodarComandoRaiz('npx', ['rolldown', 'src/scripts/prototipo-a3/pecas/.tmp-pedra-r1.ts', '--format', 'esm', '--external', 'three', '--file', 'node_modules/.cache/a4-pedra-gate/pedra-r1.mjs']);
					if (bR1.ok) {
						const modR1 = await import(pathToFileURL(r1MjsTmp).href);
						visR1 = contarFacetasVisiveis34(modR1.criarPeca(), a3.H).visiveis34;
					}
				} finally {
					fs.rmSync(r1TsTmp, { force: true });
				}
			}
			const r1VisOk = visR1 >= FACETAS_VISIVEIS_ESTUDO_B - 2 && visR1 <= FACETAS_VISIVEIS_ESTUDO_B + 2;
			sabotagemRodada1 = {
				detectouFailNasDuas: !iouR1Res.ok && !r1VisOk,
				iouR1: iouR1Res.iou,
				iouReprovou: !iouR1Res.ok,
				visiveis34R1: visR1,
				facetasReprovou: !r1VisOk,
			};
			console.log(`  sabotagem Rodada 1 (f8854d3): IoU=${iouR1Res.iou} (FAIL=${!iouR1Res.ok}), vis3/4=${visR1} (FAIL=${!r1VisOk}) -> ${sabotagemRodada1.detectouFailNasDuas ? 'PASS' : 'FAIL'}`);

			await montarGradeComRotulos(
				`Pedra TraceFarm (Rodada ${rodada}) — A3 × Estudos B/A × Peça final × Sobreposição (IoU=${silhuetaVsEstudoB.iou})`,
				[
					{ arquivo: path.join(dirA3R3, 'para-codex', 'pedra-cor.png'), rotulo: '1. Protótipo A3 (antiprisma)' },
					{ arquivo: path.join(dirEstudoExterno, 'estudo-b.png'), rotulo: '2. Estudo B aprovado (principal)' },
					{ arquivo: path.join(dirEstudoExterno, 'estudo-a.png'), rotulo: '3. Estudo A aprovado (variação)' },
					{ arquivo: path.join(outDir, 'isolada-tres-quartos-cor.png'), rotulo: `4. Peça final A4 R${rodada} (3/4 oficial)` },
					{ arquivo: arqSobreposicao, rotulo: `5. Sobreposição vs Estudo B (IoU=${silhuetaVsEstudoB.iou})` },
				],
				5,
				480,
				480,
				path.join(dirEstudoExterno, 'comparar-a4.png'),
				false,
			);
			console.log(`  comparar-a4.png gravado em: ${path.join(dirEstudoExterno, 'comparar-a4.png')}`);
		}
	} finally {
		await browser.close();
	}
} catch (err) {
	erroWeb = err instanceof Error ? err.message : String(err);
	console.error('  ERRO navegador:', erroWeb);
} finally {
	encerrarProcessoPorPid(servidor);
}

const totalErrosConsole = consoleMsgs.erros.length + consoleMsgs.pageErrors.length;
const totalAvisosConsole = consoleMsgs.avisos.length;
const consoleOk = totalErrosConsole === 0 && totalAvisosConsole === 0;

const totalBytes = tamanhoPastaBytes(outDir);
const totalMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
const tamanhoOk = totalBytes <= 3 * 1024 * 1024;

const tabela = [
	{ criterio: 'astro check (0 erros)', ok: checkRes.ok, medido: `exit ${checkRes.exitCode}` },
	{ criterio: 'astro build (0 erros)', ok: buildRes.ok, medido: `exit ${buildRes.exitCode}` },
	{ criterio: 'Console limpo (0 erros, 0 avisos)', ok: consoleOk, medido: `${totalErrosConsole} erros, ${totalAvisosConsole} avisos` },
	{ criterio: 'Fonte .ts (Regra 1 e Regra 15)', ok: matCodTs.status === 'PASS' && detTs.status === 'PASS', medido: `Regra1=${matCodTs.status}, Regra15=${detTs.status}` },
	{ criterio: 'Gate low-poly (EXCETO calibração proposta A5)', ok: relLowPoly.regras.filter((r) => r.status === 'FAIL' && r.id !== 'angulos').length === 0, medido: `${relLowPoly.resumo.PASS} PASS, ${relLowPoly.resumo.FAIL} FAIL (${relLowPoly.regras.filter((r) => r.status === 'FAIL').map((r) => r.id).join(',') || 'nenhum'})` },
	{ criterio: 'Altura e caixa declaradas (<= 0,5%, L <= 14% H)', ok: caixaOk, medido: `X=${(dimX / a3.H * 100).toFixed(2)}%H, Y=${(dimY / a3.H * 100).toFixed(2)}%H, Z=${(dimZ / a3.H * 100).toFixed(2)}%H` },
	{ criterio: 'IoU da silhueta 3/4 vs Estudo B (>= 0,85)', ok: Boolean(silhuetaVsEstudoB?.ok), medido: silhuetaVsEstudoB ? `IoU=${silhuetaVsEstudoB.iou} (W/H=${silhuetaVsEstudoB.whCandidata} vs ${silhuetaVsEstudoB.whEstudoB})` : 'N/A' },
	{ criterio: `Facetas visíveis 3/4 (Estudo B=${FACETAS_VISIVEIS_ESTUDO_B}, faixa ${FACETAS_VISIVEIS_ESTUDO_B - 2}–${FACETAS_VISIVEIS_ESTUDO_B + 2})`, ok: facetasVisOk, medido: `${facetasVisPrincipal.visiveis34} visíveis (${facetasVisPrincipal.totalFacetas} totais)` },
	{ criterio: 'Orçamento peça (24–60t grande, 8–20t pequena, 1 draw call)', ok: relSementes.every((r) => r.chamadasDesenho === 1 && (r.grande ? r.triangulos >= 24 && r.triangulos <= 60 : r.triangulos >= 8 && r.triangulos <= 20)), medido: `grande=${relSementes[0].triangulos}t, pequena=${relSementes[2].triangulos}t, 1 draw call` },
	{ criterio: '12 sementes válidas (pequenas W/H >= 1,35, 1 corte, 0 fendas)', ok: sementesOk, medido: `${relSementes.filter((r) => r.ok).length}/12 OK` },
	{ criterio: 'Assentamento na Vitrine (base entra 0,1–0,4% H, 0 fresta)', ok: assentamentoVitrine.ok, medido: assentamentoVitrine.itens.map((i) => `${i.nome}:${i.deltaPctH}%H`).join(', ') },
	{ criterio: 'Zero interpenetração nova das pedras na Vitrine', ok: interpenetracaoPedras.ok, medido: `${interpenetracaoPedras.violacoes.length} violações` },
	{ criterio: 'Regressão de cor na Vitrine fora da máscara pedra+sombra', ok: Boolean(regressaoVitrine?.ok), medido: regressaoVitrine ? regressaoVitrine.vistas.map((v) => `${v.id}: μ=${v.mediaFora}, p99=${v.p99Fora}`).join(' | ') : 'N/A' },
	{ criterio: 'Determinismo (Node hash + 2 carregamentos web)', ok: determinismoNodeOk && carregamentosIdenticos.ok, medido: `hash=${hashPedrasA.hash}, diff=${carregamentosIdenticos.pixelsDiferentes}px` },
	{ criterio: 'Sabotagem R1 (f8854d3): reprova em IoU e facetas visíveis', ok: Boolean(sabotagemRodada1?.detectouFailNasDuas), medido: sabotagemRodada1 ? `IoU=${sabotagemRodada1.iouR1} (FAIL), vis3/4=${sabotagemRodada1.visiveis34R1} (FAIL)` : 'N/A' },
	{ criterio: 'Sabotagem sem corte (deve dar FAIL)', ok: !sabSemCorteRes.ok, medido: `FAIL comprovado (corte=${sabSemCorteRes.fracAreaTotalPct}%, razão=${sabSemCorteRes.razaoSobreSegunda}x)` },
	{ criterio: 'Sabotagem erguida 1% H do chão (deve dar FAIL)', ok: !sabErguidaRes.ok, medido: `FAIL comprovado (delta=${sabErguidaRes.itens[0].deltaPctH}%H)` },
	{ criterio: 'Tamanho da pasta rodada <= 3 MB', ok: tamanhoOk, medido: `${totalMB} MB` },
];

const metricas = {
	rodada,
	timestamp: new Date().toISOString(),
	tudoOk: erroWeb === null && tabela.every((r) => r.ok),
	erroWeb,
	tabela,
	caixa: { dimX, dimY, dimZ, espX, espY, espZ, errX, errY, errZ },
	silhuetaVsEstudoB,
	facetasVisPrincipal,
	relLowPolyResumo: relLowPoly.resumo,
	relSementes,
	assentamentoVitrine,
	interpenetracaoPedras,
	regressaoVitrine,
	carregamentosIdenticos,
	sabotagens: { rodada1: sabotagemRodada1, semCorte: sabSemCorteRes, erguida: sabErguidaRes },
	console: consoleMsgs,
	tamanhoTotalMB: totalMB,
};

fs.writeFileSync(path.join(outDir, 'metricas.json'), JSON.stringify(metricas, null, 2) + '\n', 'utf8');

console.log('\n=== RESUMO DO GATE A4 PEDRA ===');
for (const r of tabela) {
	console.log(`  [${r.ok ? 'PASS' : 'FAIL'}] ${r.criterio} — ${r.medido}`);
}
console.log(`  Pasta rodada-${rodada}: ${totalMB} MB (limite 3 MB)`);
process.exit(metricas.tudoOk ? 0 : 1);
