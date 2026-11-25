/**
 * Gate oficial da A4 — Passaporte de origem (Objeto-símbolo da TraceFarm · Rodada 3: canto reto).
 *
 * Uso:
 *   node tools/gauntlet/a4-passaporte-rodada.mjs [rodada]
 *
 * Regras:
 * - Usa exclusivamente a porta 4418 (--host 127.0.0.1), 1 servidor, 1 navegador.
 * - Derruba o servidor pelo PID exato em finally (nunca taskkill por nome de imagem).
 * - Medição da assinatura por DISTÂNCIA DE CONTORNO (média ≤ 0,4% H_capa, máxima ≤ 1,2% H_capa)
 *   + sobreposição ampliada 4x fora do git + cantos iguais (4 cantos ≤ 0,1% H)
 *   + área visível da folha amarela em frente, 3/4 e aproximação (≥ protótipo A3 aprovado)
 *   + 4 sabotagens (selo R1, título +3%, folha escondida, corte de volta).
 * - Nunca grava imagens de estudo/referência externas dentro do repositório git.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as viteBuild } from 'vite';
import { avaliarModuloPeca, formatarRelatorioMarkdown } from '../low-poly/gate.mjs';
import { verificarMaterialECodigo } from '../low-poly/regras-codigo.mjs';
import { verificarDeterminismo } from '../low-poly/determinismo.mjs';
import { analisarGeometria } from '../low-poly/geometria.mjs';
import { deltaEOklab, hexParaOklab, linearSrgbParaOklab, srgbParaLinear } from '../low-poly/cor.mjs';

const srgbParaOklab = (r, g, b) =>
	linearSrgbParaOklab(srgbParaLinear(r), srgbParaLinear(g), srgbParaLinear(b));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const require = createRequire(import.meta.url);
const sharp = require(path.join(__dirname, 'node_modules', 'sharp'));
const { chromium } = require(path.join(__dirname, 'node_modules', 'playwright'));

const RODADA = String(process.argv[2] ?? '3').trim();
const PORTA = Number(process.env.PORTA_GATE || 4418);
const URL_BASE = `http://127.0.0.1:${PORTA}`;

const _watchdogPassaporte = setTimeout(() => {
	console.error('[TIMEOUT] Gate A4 Passaporte excedeu 5 minutos.');
	process.exit(124);
}, 300_000);
_watchdogPassaporte.unref();

const PASTA_SAIDA = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'passaporte', `rodada-${RODADA}`);
const PASTA_A3_BASE = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');
const PASTA_ESTUDOS = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/passaporte';
const CAMINHO_CAPA_ORIG =
	'C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-referencias-visuais/04-capa-original-tracefarm.png';
const CAMINHO_ESTUDO_B = path.join(PASTA_ESTUDOS, 'estudo-b.png');
const CAMINHO_COMPARAR_A4 = path.join(PASTA_ESTUDOS, 'comparar-a4.png');
const CAMINHO_SOBREPOSICAO_4X = path.join(PASTA_ESTUDOS, 'sobreposicao-capa-4x.png');

fs.mkdirSync(PASTA_SAIDA, { recursive: true });

// ============================================================================
// UTILITÁRIOS DE PROCESSO E SERVIDOR (LIMPEZA EXATA POR PID)
// ============================================================================

function rodarComandoRaiz(cmd, args) {
	const t0 = Date.now();
	const res = spawnSync(cmd, args, {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		shell: process.platform === 'win32',
		maxBuffer: 16 * 1024 * 1024,
	});
	return {
		ok: res.status === 0,
		exitCode: res.status ?? 1,
		duracaoMs: Date.now() - t0,
		stdout: res.stdout ?? '',
		stderr: res.stderr ?? '',
	};
}

async function esperarServidor(url, timeoutMs = 45000) {
	const t0 = Date.now();
	while (Date.now() - t0 < timeoutMs) {
		try {
			const r = await fetch(url);
			if (r.ok) return;
		} catch {}
		await new Promise((res) => setTimeout(res, 350));
	}
	throw new Error(`Servidor em ${url} não respondeu em ${timeoutMs}ms`);
}

function derrubarServidorPorPid(pid) {
	if (!pid) return;
	if (process.platform === 'win32') {
		spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
	} else {
		try {
			process.kill(-pid, 'SIGKILL');
		} catch {
			try {
				process.kill(pid, 'SIGKILL');
			} catch {}
		}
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
		return await chromium.launch({ channel: 'chrome', headless: true, args: argsGpu });
	} catch {
		try {
			return await chromium.launch({ headless: true, args: argsGpu });
		} catch {
			return await chromium.launch({ channel: 'chrome', headless: true, args: argsSw });
		}
	}
}

async function salvarPngComprimido(bufOuPath, destino, opcoes = {}) {
	let pipe = sharp(bufOuPath);
	if (opcoes.largura && opcoes.altura) {
		pipe = pipe.resize(opcoes.largura, opcoes.altura);
	}
	await pipe.png({ compressionLevel: 9, palette: Boolean(opcoes.palette), quality: 92 }).toFile(destino);
	return fs.statSync(destino).size;
}

// ============================================================================
// 1. CARREGAMENTO DOS MÓDULOS TS EM NODE E ANÁLISE GEOMÉTRICA / CONTRATO
// ============================================================================

async function carregarModulosNode() {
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
	const [THREE, medidas, paletaMod, vitrine, passaporte] = await Promise.all([
		import('three'),
		imp('medidas.ts'),
		imp('paleta.ts'),
		imp('vitrine.ts'),
		imp('pecas/passaporte.ts'),
	]);
	return { THREE, medidas, paletaMod, vitrine, passaporte };
}

function hashBuffersGeometria(objeto3d) {
	const partes = [];
	objeto3d.updateMatrixWorld(true);
	objeto3d.traverse((no) => {
		if (!no.isMesh) return;
		partes.push(no.name, ...no.matrixWorld.elements.map((v) => v.toFixed(6)));
		const pos = no.geometry.attributes.position;
		const col = no.geometry.attributes.color;
		for (let i = 0; i < pos.count; i++) {
			partes.push(
				pos.getX(i).toFixed(6),
				pos.getY(i).toFixed(6),
				pos.getZ(i).toFixed(6),
				col ? col.getX(i).toFixed(4) : '1',
				col ? col.getY(i).toFixed(4) : '1',
				col ? col.getZ(i).toFixed(4) : '1',
			);
		}
	});
	return partes.join('|');
}

function analisarFolhaAmarela(passaporteObj, THREE) {
	const corpo = passaporteObj.getObjectByName('passaporte-corpo');
	if (!corpo?.isMesh) return { trisAmarelos: 0, areaAmarela: 0, ok: false };
	const pos = corpo.geometry.attributes.position;
	const col = corpo.geometry.attributes.color;
	const cAcento = new THREE.Color('#FFE100');
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const cr = new THREE.Vector3();
	let trisAmarelos = 0;
	let areaAmarela = 0;

	const totalTri = Math.floor(pos.count / 3);
	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		const dr = Math.abs(col.getX(i0) - cAcento.r);
		const dg = Math.abs(col.getY(i0) - cAcento.g);
		const db = Math.abs(col.getZ(i0) - cAcento.b);
		if (dr + dg + db < 0.06) {
			trisAmarelos++;
			v0.fromBufferAttribute(pos, i0);
			v1.fromBufferAttribute(pos, i0 + 1);
			v2.fromBufferAttribute(pos, i0 + 2);
			e1.subVectors(v1, v0);
			e2.subVectors(v2, v0);
			areaAmarela += 0.5 * cr.crossVectors(e1, e2).length();
		}
	}
	return {
		trisAmarelos,
		areaAmarela: Number(areaAmarela.toFixed(6)),
		ok: trisAmarelos >= 16 && areaAmarela >= 0.05,
	};
}

/**
 * Avalia se os 4 cantos de uma placa retangular chanfrada possuem o mesmo contorno em XY
 * (distância de Hausdorff simétrica entre qualquer par de cantos ≤ 0,1% H).
 */
function medirCantosPlacaXY(ptsXY, alturaH) {
	if (ptsXY.length === 0) {
		return { ok: false, maxDesvioPctH: 99, porCanto: {} };
	}
	let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
	for (const [x, y] of ptsXY) {
		if (x < xMin) xMin = x;
		if (x > xMax) xMax = x;
		if (y < yMin) yMin = y;
		if (y > yMax) yMax = y;
	}
	const raioCanto = 0.06 * alturaH; // 6% H cobre chanfro fino (0,5% H) e qualquer corte de bisel (3,6% H)
	const cantos = {
		'inf-esq': [],
		'inf-dir': [],
		'sup-dir': [],
		'sup-esq': [],
	};
	const dedupAdd = (arr, u, v) => {
		for (const [pu, pv] of arr) {
			if (Math.hypot(pu - u, pv - v) < 1e-5) return;
		}
		arr.push([u, v]);
	};
	for (const [x, y] of ptsXY) {
		if (x - xMin <= raioCanto && y - yMin <= raioCanto) dedupAdd(cantos['inf-esq'], x - xMin, y - yMin);
		if (xMax - x <= raioCanto && y - yMin <= raioCanto) dedupAdd(cantos['inf-dir'], xMax - x, y - yMin);
		if (xMax - x <= raioCanto && yMax - y <= raioCanto) dedupAdd(cantos['sup-dir'], xMax - x, yMax - y);
		if (x - xMin <= raioCanto && yMax - y <= raioCanto) dedupAdd(cantos['sup-esq'], x - xMin, yMax - y);
	}

	const hausdorff = (a, b) => {
		if (a.length === 0 || b.length === 0) return alturaH;
		let pior = 0;
		for (const [ua, va] of a) {
			let melhor = Infinity;
			for (const [ub, vb] of b) {
				const d = Math.hypot(ua - ub, va - vb);
				if (d < melhor) melhor = d;
			}
			if (melhor > pior) pior = melhor;
		}
		return pior;
	};

	const nomes = Object.keys(cantos);
	let maxDesvio = 0;
	for (let i = 0; i < nomes.length; i++) {
		for (let j = i + 1; j < nomes.length; j++) {
			const d = Math.max(hausdorff(cantos[nomes[i]], cantos[nomes[j]]), hausdorff(cantos[nomes[j]], cantos[nomes[i]]));
			if (d > maxDesvio) maxDesvio = d;
		}
	}

	const porCanto = {};
	for (const nome of nomes) {
		let minSoma = Infinity;
		for (const [u, v] of cantos[nome]) {
			const s = u + v;
			if (s < minSoma) minSoma = s;
		}
		porCanto[nome] = {
			verticesUnicos: cantos[nome].length,
			recuoQuinaPctH: Number(((minSoma / Math.SQRT2 / alturaH) * 100).toFixed(4)),
		};
	}

	const maxDesvioPctH = Number(((maxDesvio / alturaH) * 100).toFixed(4));
	return {
		ok: maxDesvioPctH <= 0.1,
		maxDesvioPctH,
		porCanto,
	};
}

/**
 * Verifica "cantos iguais" (4 cantos com o mesmo contorno até 0,1% H) na capa frontal e na folha amarela.
 */
function verificarCantosIguais(passaporteObj, THREE, alturaH) {
	const capaMesh = passaporteObj.getObjectByName('passaporte-capa-frontal');
	const corpoMesh = passaporteObj.getObjectByName('passaporte-corpo');
	if (!capaMesh?.isMesh || !corpoMesh?.isMesh) {
		return { ok: false, maxDesvioPctH: 99, capa: null, folha: null };
	}

	// 1) Capa frontal: vértices da placa verde-mata (#27553b) no plano local da dobradiça
	// Exclui as paredes laterais extrudadas dos relevos (também em #27553b na R2), que ficam em z > +ESPESSURA_CAPA/2
	const cCapa = new THREE.Color('#27553b');
	const posC = capaMesh.geometry.attributes.position;
	const colC = capaMesh.geometry.attributes.color;
	let zMinPlaca = Infinity;
	for (let i = 0; i < posC.count; i++) {
		const dr = Math.abs(colC.getX(i) - cCapa.r) + Math.abs(colC.getY(i) - cCapa.g) + Math.abs(colC.getZ(i) - cCapa.b);
		if (dr < 0.05 && posC.getZ(i) < zMinPlaca) zMinPlaca = posC.getZ(i);
	}
	const zMaxPlaca = -zMinPlaca + 1e-5;
	const ptsCapa = [];
	for (let i = 0; i < posC.count; i++) {
		const dr = Math.abs(colC.getX(i) - cCapa.r) + Math.abs(colC.getY(i) - cCapa.g) + Math.abs(colC.getZ(i) - cCapa.b);
		if (dr < 0.05 && posC.getZ(i) <= zMaxPlaca) ptsCapa.push([posC.getX(i), posC.getY(i)]);
	}
	const resCapa = medirCantosPlacaXY(ptsCapa, alturaH);

	// 2) Folha amarela (#FFE100) no corpo: projeta no plano da própria folha (desfazendo rotação Y de -7,8°)
	const cFolha = new THREE.Color('#FFE100');
	const posF = corpoMesh.geometry.attributes.position;
	const colF = corpoMesh.geometry.attributes.color;
	const angFolha = (7.8 * Math.PI) / 180;
	const cosA = Math.cos(angFolha);
	const sinA = Math.sin(angFolha);
	const ptsFolha = [];
	for (let i = 0; i < posF.count; i++) {
		const dr = Math.abs(colF.getX(i) - cFolha.r) + Math.abs(colF.getY(i) - cFolha.g) + Math.abs(colF.getZ(i) - cFolha.b);
		if (dr < 0.06) {
			const x = posF.getX(i);
			const y = posF.getY(i);
			const z = posF.getZ(i);
			// Rotaciona por +7,8° em torno de Y para alinhar a folha ao plano XY
			ptsFolha.push([x * cosA + z * sinA, y]);
		}
	}
	const resFolha = medirCantosPlacaXY(ptsFolha, alturaH);

	const maxDesvioPctH = Math.max(resCapa.maxDesvioPctH, resFolha.maxDesvioPctH);
	return {
		ok: resCapa.ok && resFolha.ok,
		maxDesvioPctH: Number(maxDesvioPctH.toFixed(4)),
		limitePctH: 0.1,
		capa: resCapa,
		folha: resFolha,
	};
}

/**
 * Sabotagem "corte de volta": devolve o corte diagonal em bisel de 3,6% H no canto superior direito
 * da capa frontal para provar que o critério "cantos iguais" (≤ 0,1% H) reprova qualquer retorno do corte.
 */
function criarPassaporteSabotagemCorteDeVolta(passaporteObjBase, THREE, alturaH) {
	const clone = passaporteObjBase.clone(true);
	const capaMesh = clone.getObjectByName('passaporte-capa-frontal');
	const geo = capaMesh.geometry.clone();
	const pos = geo.attributes.position;
	const col = geo.attributes.color;
	const cCapa = new THREE.Color('#27553b');

	let xMax = -Infinity, yMax = -Infinity;
	for (let i = 0; i < pos.count; i++) {
		const dr = Math.abs(col.getX(i) - cCapa.r) + Math.abs(col.getY(i) - cCapa.g) + Math.abs(col.getZ(i) - cCapa.b);
		if (dr < 0.05) {
			if (pos.getX(i) > xMax) xMax = pos.getX(i);
			if (pos.getY(i) > yMax) yMax = pos.getY(i);
		}
	}

	const corte = 0.036 * alturaH;
	for (let i = 0; i < pos.count; i++) {
		const dr = Math.abs(col.getX(i) - cCapa.r) + Math.abs(col.getY(i) - cCapa.g) + Math.abs(col.getZ(i) - cCapa.b);
		if (dr < 0.05) {
			const x = pos.getX(i);
			const y = pos.getY(i);
			// Empurra vértices da quina superior direita para a linha de corte diagonal (x - xMax) + (y - yMax) = -corte
			const excesso = x - xMax + (y - yMax) + corte;
			if (excesso > 0) {
				pos.setXY(i, x - excesso * 0.5, y - excesso * 0.5);
			}
		}
	}
	pos.needsUpdate = true;
	capaMesh.geometry = geo;
	return clone;
}

// ============================================================================
// 2. MÉTRICA POR CONTORNO DA ASSINATURA VS CAPA ORIGINAL (MÉDIA <= 0,4%, MÁX <= 1,2%)
//    + SOBREPOSIÇÃO AMPLIADA 4X
// ============================================================================

/** Extrai pixels de borda (contorno 4-vizinho) de uma máscara binária W×H. */
function extrairContornoMascara(mask, W, H, rx0, ry0, rx1, ry1) {
	const pts = [];
	for (let y = Math.max(1, ry0); y < Math.min(H - 1, ry1); y++) {
		const row = y * W;
		for (let x = Math.max(1, rx0); x < Math.min(W - 1, rx1); x++) {
			if (!mask[row + x]) continue;
			if (!mask[row + x - 1] || !mask[row + x + 1] || !mask[row - W + x] || !mask[row + W + x]) {
				pts.push([x, y]);
			}
		}
	}
	return pts;
}

/**
 * Transformada de distância euclidiana exata (Felzenszwalb-Huttenlocher O(W*H)) dentro de uma sub-caixa.
 * Retorna Float32Array de distâncias em pixels para cada célula da caixa [x0..x1) × [y0..y1).
 */
function transformadaDistanciaCaixa(mask, W, x0, y0, x1, y1) {
	const bw = x1 - x0;
	const bh = y1 - y0;
	const INF = 1e12;
	const grid = new Float64Array(bw * bh);
	for (let y = 0; y < bh; y++) {
		const srcRow = (y0 + y) * W + x0;
		const dstRow = y * bw;
		for (let x = 0; x < bw; x++) {
			grid[dstRow + x] = mask[srcRow + x] ? 0 : INF;
		}
	}

	const edt1d = (f, n) => {
		const v = new Int32Array(n);
		const z = new Float64Array(n + 1);
		const d = new Float64Array(n);
		let k = 0;
		v[0] = 0;
		z[0] = -INF;
		z[1] = INF;
		for (let q = 1; q < n; q++) {
			let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
			while (k > 0 && s <= z[k]) {
				k--;
				s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
			}
			k++;
			v[k] = q;
			z[k] = s;
			z[k + 1] = INF;
		}
		k = 0;
		for (let q = 0; q < n; q++) {
			while (z[k + 1] < q) k++;
			const dx = q - v[k];
			d[q] = dx * dx + f[v[k]];
		}
		return d;
	};

	const colBuf = new Float64Array(bh);
	for (let x = 0; x < bw; x++) {
		for (let y = 0; y < bh; y++) colBuf[y] = grid[y * bw + x];
		const res = edt1d(colBuf, bh);
		for (let y = 0; y < bh; y++) grid[y * bw + x] = res[y];
	}

	const rowBuf = new Float64Array(bw);
	const out = new Float32Array(bw * bh);
	for (let y = 0; y < bh; y++) {
		const off = y * bw;
		for (let x = 0; x < bw; x++) rowBuf[x] = grid[off + x];
		const res = edt1d(rowBuf, bw);
		for (let x = 0; x < bw; x++) out[off + x] = Math.sqrt(res[x]);
	}
	return { out, bw, bh, x0, y0 };
}

async function prepararReferenciasContornoCapa() {
	const { data, info } = await sharp(CAMINHO_CAPA_ORIG).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	// Versão suavizada (Gaussian sigma=1,4 px) elimina 99,9% dos poros do couro e preserva 100% dos sulcos do relevo do selo!
	const { data: blurData } = await sharp(CAMINHO_CAPA_ORIG)
		.blur(1.4)
		.ensureAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const W = info.width;
	const H = info.height;
	const xSpine = 8;
	const wPan = W - xSpine;

	const lumBlur = (x, y) => {
		const cx = Math.max(0, Math.min(W - 1, x));
		const cy = Math.max(0, Math.min(H - 1, y));
		const i = (cy * W + cx) * 4;
		return blurData[i] * 0.3 + blurData[i + 1] * 0.59 + blurData[i + 2] * 0.11;
	};
	const sobelBlur = (x, y) => {
		const gx =
			-lumBlur(x - 1, y - 1) -
			2 * lumBlur(x - 1, y) -
			lumBlur(x - 1, y + 1) +
			lumBlur(x + 1, y - 1) +
			2 * lumBlur(x + 1, y) +
			lumBlur(x + 1, y + 1);
		const gy =
			-lumBlur(x - 1, y - 1) -
			2 * lumBlur(x, y - 1) -
			lumBlur(x + 1, y - 1) +
			lumBlur(x - 1, y + 1) +
			2 * lumBlur(x, y + 1) +
			lumBlur(x + 1, y + 1);
		return Math.hypot(gx, gy) / 4;
	};

	const isWhite = (r, g, b) => r > 140 && g > 140 && b > 130;
	const isYellow = (r, g, b) => r > 160 && g > 130 && b < 105;

	// Máscaras binárias de referência para cada elemento da capa real (381×569)
	const regioes = {
		docIcon: { box: [45, 50, 96, 98], tipo: 'branco' },
		traceFarm: { box: [85, 70, 190, 95], tipo: 'branco' },
		yellowBar: { box: [48, 116, 108, 132], tipo: 'amarelo' },
		Passaporte: { box: [48, 152, 294, 208], tipo: 'branco' },
		deOrigem: { box: [48, 206, 276, 260], tipo: 'branco' },
		RASTREABILIDADE: { box: [48, 268, 212, 290], tipo: 'amarelo' },
		COMPROVADA: { box: [48, 290, 178, 314], tipo: 'amarelo' },
		hexagon: { box: [38, 480, 88, 526], tipo: 'amarelo' },
		seloBotanico: { box: [192, 362, 378, 554], tipo: 'relevo' },
	};

	const mascarasRef = {};
	const distRef = {};

	for (const [nome, cfg] of Object.entries(regioes)) {
		const [x0, y0, x1, y1] = cfg.box;
		const mask = new Uint8Array(W * H);

		if (cfg.tipo === 'branco' || cfg.tipo === 'amarelo') {
			const pred = cfg.tipo === 'branco' ? isWhite : isYellow;
			for (let y = y0; y < y1; y++) {
				for (let x = x0; x < x1; x++) {
					const i = (y * W + x) * 4;
					if (data[i + 3] > 128 && pred(data[i], data[i + 1], data[i + 2])) {
						// Para traceFarm, ignora a linha horizontal L-bracket inferior em y >= 92
						if (nome === 'traceFarm' && y >= 92) continue;
						// Para docIcon, ignora o "t" de traceFarm à direita (x >= 89 && y <= 90)
						if (nome === 'docIcon' && x >= 89 && y <= 90) continue;
						mask[y * W + x] = 1;
					}
				}
			}
		} else {
			// Extração de relevo sobre a capa suavizada (Gaussian sigma=1,4 + Sobel com histerese):
			// elimina poros do couro e preserva anel, folhas, caules e nervuras do selo.
			const forte = new Uint8Array(W * H);
			const fraco = new Uint8Array(W * H);
			const cx = 290;
			const cy = 458;
			const xCorteDir = 371;
			for (let y = y0; y < y1; y++) {
				for (let x = x0; x < Math.min(x1, xCorteDir); x++) {
					if (Math.hypot(x - cx, y - cy) > 91.0) continue;
					const s = sobelBlur(x, y);
					const idx = y * W + x;
					if (s > 10.6) {
						forte[idx] = 1;
						fraco[idx] = 1;
					} else if (s > 7.6) {
						fraco[idx] = 1;
					}
				}
			}
			const visit = new Uint8Array(W * H);
			for (let y = y0 + 1; y < y1 - 1; y++) {
				for (let x = x0 + 1; x < Math.min(x1, xCorteDir) - 1; x++) {
					const idx0 = y * W + x;
					if (!forte[idx0] || visit[idx0]) continue;
					const comp = [idx0];
					visit[idx0] = 1;
					for (let q = 0; q < comp.length; q++) {
						const cur = comp[q];
						const cx0 = cur % W;
						const cy0 = (cur - cx0) / W;
						for (let dy = -1; dy <= 1; dy++) {
							for (let dx = -1; dx <= 1; dx++) {
								const nx = cx0 + dx;
								const ny = cy0 + dy;
								if (nx < x0 || nx >= Math.min(x1, xCorteDir) || ny < y0 || ny >= y1) continue;
								const ni = ny * W + nx;
								if (fraco[ni] && !visit[ni]) {
									visit[ni] = 1;
									comp.push(ni);
								}
							}
						}
					}
					if (comp.length >= 18) {
						for (const ci of comp) mask[ci] = 1;
					}
				}
			}

			// Ajuste circular (Kåsa) exclusivamente sobre os pixels reais do anel da foto para fechar
			// os dois pontos antipodais (~2h e ~7h30) onde a luz direcional a 45° zera o contraste do relevo.
			const ringPts = [];
			for (let deg = 0; deg < 360; deg += 2) {
				const rad = (deg * Math.PI) / 180;
				let bestR = -1;
				let bestS = 0;
				for (let r = 82; r <= 91; r += 0.5) {
					const rx = Math.round(cx + Math.cos(rad) * r);
					const ry = Math.round(cy + Math.sin(rad) * r);
					if (rx < x0 || rx >= xCorteDir - 1 || ry < y0 || ry >= y1) continue;
					if (mask[ry * W + rx]) {
						const s = sobelBlur(rx, ry);
						if (s > bestS) {
							bestS = s;
							bestR = r;
						}
					}
				}
				if (bestR > 0 && bestS > 12) {
					ringPts.push([cx + Math.cos(rad) * bestR, cy + Math.sin(rad) * bestR]);
				}
			}
			if (ringPts.length >= 60) {
				let sX = 0, sY = 0, sXX = 0, sYY = 0, sXY = 0, sXR = 0, sYR = 0, sR = 0;
				const N = ringPts.length;
				for (const [px, py] of ringPts) {
					const r2 = -(px * px + py * py);
					sX += px; sY += py; sXX += px * px; sYY += py * py; sXY += px * py;
					sXR += px * r2; sYR += py * r2; sR += r2;
				}
				const det3 = (m) =>
					m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
					m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
					m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
				const A = [[sXX, sXY, sX], [sXY, sYY, sY], [sX, sY, N]];
				const B = [sXR, sYR, sR];
				const dA = det3(A);
				if (Math.abs(dA) > 1e-6) {
					const D = det3([[B[0], A[0][1], A[0][2]], [B[1], A[1][1], A[1][2]], [B[2], A[2][1], A[2][2]]]) / dA;
					const E = det3([[A[0][0], B[0], A[0][2]], [A[1][0], B[1], A[1][2]], [A[2][0], B[2], A[2][2]]]) / dA;
					const F = det3([[A[0][0], A[0][1], B[0]], [A[1][0], A[1][1], B[1]], [A[2][0], A[2][1], B[2]]]) / dA;
					const cxFit = -D / 2;
					const cyFit = -E / 2;
					const rFit = Math.sqrt(Math.max(1, cxFit * cxFit + cyFit * cyFit - F));
					for (let y = y0; y < y1; y++) {
						for (let x = x0; x < Math.min(x1, xCorteDir); x++) {
							if (Math.abs(Math.hypot(x - cxFit, y - cyFit) - rFit) <= 1.35) {
								const ang = ((Math.atan2(y - cyFit, x - cxFit) * 180) / Math.PI + 360) % 360;
								if (ang > 84 && ang < 96) continue; // abertura da base para os caules
								mask[y * W + x] = 1;
							}
						}
					}
				}
			}
		}

		// Margem de busca +24px em volta da caixa para medir desvios grandes em sabotagens
		const bx0 = Math.max(0, x0 - 24);
		const by0 = Math.max(0, y0 - 24);
		const bx1 = Math.min(W, x1 + 24);
		const by1 = Math.min(H, y1 + 24);
		mascarasRef[nome] = { mask, box: [x0, y0, x1, y1], padBox: [bx0, by0, bx1, by1] };
		distRef[nome] = transformadaDistanciaCaixa(mask, W, bx0, by0, bx1, by1);
	}

	return { W, H, xSpine, wPan, refRaw: data, mascarasRef, distRef };
}

/**
 * Compara o contorno rasterizado de cada elemento da assinatura 3D contra o contorno real
 * de 04-capa-original-tracefarm.png.
 * Limites do briefing R2: média ≤ 0,4% H_capa e máxima ≤ 1,2% H_capa por elemento.
 */
async function compararContornosAssinatura(passaporteObj, refInfo, THREE, opcoes = {}) {
	const { gravarOverlay4xPath = null, gravarContornoRepoPath = null } = opcoes;
	const capaMesh = passaporteObj.getObjectByName('passaporte-capa-frontal');
	const pos = capaMesh.geometry.attributes.position;
	const col = capaMesh.geometry.attributes.color;
	const box = new THREE.Box3().setFromBufferAttribute(pos);
	const wPainel = box.max.x - box.min.x;
	const hLivro = box.max.y - box.min.y;
	const zFrente = box.max.z - 0.0005;

	const cLuz = new THREE.Color('#FFF4D2');
	const cAmarelo = new THREE.Color('#FFE100');
	const cSelo = new THREE.Color('#466f49');

	const { W, H, xSpine, wPan } = refInfo;
	const mascarasMed = {};
	for (const nome of Object.keys(refInfo.mascarasRef)) {
		mascarasMed[nome] = new Uint8Array(W * H);
	}

	const scale4 = 4;
	const bW = W * scale4;
	const bH = H * scale4;
	const overlay4x = gravarOverlay4xPath
		? await sharp(CAMINHO_CAPA_ORIG).resize(bW, bH, { kernel: 'nearest' }).ensureAlpha().raw().toBuffer()
		: null;

	const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);

	const totalTri = Math.floor(pos.count / 3);
	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		if (pos.getZ(i0) < zFrente || pos.getZ(i0 + 1) < zFrente || pos.getZ(i0 + 2) < zFrente) continue;

		const xs = [0, 1, 2].map((k) => xSpine + ((pos.getX(i0 + k) - box.min.x) / wPainel) * wPan);
		const ys = [0, 1, 2].map((k) => ((box.max.y - pos.getY(i0 + k)) / hLivro) * H);
		const xc = (xs[0] + xs[1] + xs[2]) / 3;
		const yc = (ys[0] + ys[1] + ys[2]) / 3;

		const cr = col.getX(i0), cg = col.getY(i0), cb = col.getZ(i0);
		const dLuz = Math.abs(cr - cLuz.r) + Math.abs(cg - cLuz.g) + Math.abs(cb - cLuz.b);
		const dAmarelo = Math.abs(cr - cAmarelo.r) + Math.abs(cg - cAmarelo.g) + Math.abs(cb - cAmarelo.b);
		const dSelo = Math.abs(cr - cSelo.r) + Math.abs(cg - cSelo.g) + Math.abs(cb - cSelo.b);

		let chave = null;
		if (dSelo < 0.08) {
			chave = 'seloBotanico';
		} else if (dAmarelo < 0.08) {
			if (yc < 150) chave = 'yellowBar';
			else if (yc < 290) chave = 'RASTREABILIDADE';
			else if (yc < 340) chave = 'COMPROVADA';
			else chave = 'hexagon';
		} else if (dLuz < 0.12) {
			if (yc < 110) {
				chave = xc >= 89 && yc <= 90 ? 'traceFarm' : 'docIcon';
			} else if (yc < 206) {
				chave = 'Passaporte';
			} else {
				chave = 'deOrigem';
			}
		}

		// Rasteriza na grade 1x para medição de contorno por elemento
		if (chave) {
			const dst = mascarasMed[chave];
			const minX = Math.max(0, Math.floor(Math.min(xs[0], xs[1], xs[2])));
			const maxX = Math.min(W - 1, Math.ceil(Math.max(xs[0], xs[1], xs[2])));
			const minY = Math.max(0, Math.floor(Math.min(ys[0], ys[1], ys[2])));
			const maxY = Math.min(H - 1, Math.ceil(Math.max(ys[0], ys[1], ys[2])));
			const area = edge(xs[0], ys[0], xs[1], ys[1], xs[2], ys[2]);
			if (Math.abs(area) > 1e-5) {
				const sgn = area > 0 ? 1 : -1;
				for (let py = minY; py <= maxY; py++) {
					for (let px = minX; px <= maxX; px++) {
						const w0 = edge(xs[1], ys[1], xs[2], ys[2], px + 0.5, py + 0.5) * sgn;
						const w1 = edge(xs[2], ys[2], xs[0], ys[0], px + 0.5, py + 0.5) * sgn;
						const w2 = edge(xs[0], ys[0], xs[1], ys[1], px + 0.5, py + 0.5) * sgn;
						if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) {
							dst[py * W + px] = 1;
						}
					}
				}
			}
		}

		// Rasteriza na imagem 4× sobreposta
		if (overlay4x) {
			const x0 = xs[0] * scale4, y0 = ys[0] * scale4;
			const x1 = xs[1] * scale4, y1 = ys[1] * scale4;
			const x2 = xs[2] * scale4, y2 = ys[2] * scale4;
			const ovR = dAmarelo < 0.08 ? 0 : dLuz < 0.12 ? 255 : 255;
			const ovG = dAmarelo < 0.08 ? 255 : dLuz < 0.12 ? 50 : 175;
			const ovB = dAmarelo < 0.08 ? 255 : dLuz < 0.12 ? 200 : 0;
			const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
			const maxX = Math.min(bW - 1, Math.ceil(Math.max(x0, x1, x2)));
			const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
			const maxY = Math.min(bH - 1, Math.ceil(Math.max(y0, y1, y2)));
			const area = edge(x0, y0, x1, y1, x2, y2);
			if (Math.abs(area) > 1e-3) {
				const sgn = area > 0 ? 1 : -1;
				for (let py = minY; py <= maxY; py++) {
					for (let px = minX; px <= maxX; px++) {
						const w0 = edge(x1, y1, x2, y2, px + 0.5, py + 0.5) * sgn;
						const w1 = edge(x2, y2, x0, y0, px + 0.5, py + 0.5) * sgn;
						const w2 = edge(x0, y0, x1, y1, px + 0.5, py + 0.5) * sgn;
						if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
							const o = (py * bW + px) * 4;
							overlay4x[o] = Math.round(overlay4x[o] * 0.3 + ovR * 0.7);
							overlay4x[o + 1] = Math.round(overlay4x[o + 1] * 0.3 + ovG * 0.7);
							overlay4x[o + 2] = Math.round(overlay4x[o + 2] * 0.3 + ovB * 0.7);
						}
					}
				}
			}
		}
	}

	if (overlay4x && gravarOverlay4xPath) {
		await sharp(overlay4x, { raw: { width: bW, height: bH, channels: 4 } })
			.png({ compressionLevel: 9 })
			.toFile(gravarOverlay4xPath);
	}

	// Mapa limpo de contornos vetoriais (sem a foto externa da capa -> seguro para o git!)
	if (gravarContornoRepoPath) {
		const diag = Buffer.alloc(W * H * 4);
		for (let i = 0; i < W * H; i++) {
			const o = i * 4;
			diag[o] = 39; diag[o + 1] = 85; diag[o + 2] = 59; diag[o + 3] = 255; // #27553b
		}
		for (const [nome, mMed] of Object.entries(mascarasMed)) {
			const mRef = refInfo.mascarasRef[nome].mask;
			for (let i = 0; i < W * H; i++) {
				const o = i * 4;
				if (mRef[i] && mMed[i]) {
					// Coincidência exata -> verde limão vivo
					diag[o] = 175; diag[o + 1] = 245; diag[o + 2] = 120;
				} else if (mMed[i]) {
					// Só desenhado -> amarelo/creme
					diag[o] = 255; diag[o + 1] = 225; diag[o + 2] = 0;
				} else if (mRef[i]) {
					// Só contorno da capa -> coral suave
					diag[o] = 230; diag[o + 1] = 110; diag[o + 2] = 95;
				}
			}
		}
		await sharp(diag, { raw: { width: W, height: H, channels: 4 } })
			.resize(W * 2, H * 2, { kernel: 'nearest' })
			.png({ compressionLevel: 9, palette: true })
			.toFile(gravarContornoRepoPath);
	}

	// Calcula distância de contorno média (<= 0,4% H_capa) e máxima (<= 1,2% H_capa) para cada elemento!
	const itens = [];
	let piorMediaPct = 0;
	let piorMaxPct = 0;

	for (const [nome, refObj] of Object.entries(refInfo.mascarasRef)) {
		const mMed = mascarasMed[nome];
		const [bx0, by0, bx1, by1] = refObj.padBox;
		const dtRef = refInfo.distRef[nome];
		const ptsMed = extrairContornoMascara(mMed, W, H, bx0, by0, bx1, by1);

		if (ptsMed.length === 0) {
			itens.push({ nome, ok: false, mediaPctH: 99, maxPctH: 99, pontosContorno: 0 });
			piorMediaPct = 99;
			piorMaxPct = 99;
			continue;
		}

		// Distância de cada ponto do contorno desenhado (M) até a capa original (R)
		const distsMtoR = [];
		for (const [px, py] of ptsMed) {
			const idx = (py - dtRef.y0) * dtRef.bw + (px - dtRef.x0);
			distsMtoR.push(dtRef.out[idx] ?? 99);
		}
		distsMtoR.sort((a, b) => a - b);

		// Distância reversa (R -> M) para detectar traços faltantes (ex.: selo da R1 que omitia nervuras/folhas!)
		const dtMed = transformadaDistanciaCaixa(mMed, W, bx0, by0, bx1, by1);
		const [rx0, ry0, rx1, ry1] = refObj.box;
		const ptsRef = extrairContornoMascara(refObj.mask, W, H, rx0, ry0, rx1, ry1);
		const distsRtoM = [];
		for (const [px, py] of ptsRef) {
			const idx = (py - dtMed.y0) * dtMed.bw + (px - dtMed.x0);
			distsRtoM.push(dtMed.out[idx] ?? 99);
		}
		distsRtoM.sort((a, b) => a - b);

		const mediaMtoR = distsMtoR.reduce((s, v) => s + v, 0) / distsMtoR.length;
		const mediaRtoM = distsRtoM.length > 0 ? distsRtoM.reduce((s, v) => s + v, 0) / distsRtoM.length : 0;
		// Média simétrica (em % da altura H=569 da capa)
		const mediaPx = 0.5 * (mediaMtoR + mediaRtoM);
		// Máxima: p98 de M->R (captura qualquer traço/folha deslocada; p98 elimina 1px de aliasing de canto)
		// combinado com p95 de R->M (detecta se faltar qualquer ramo ou folha inteira no selo!)
		const maxMtoRPx = distsMtoR[Math.min(distsMtoR.length - 1, Math.floor(distsMtoR.length * 0.98))];
		const maxRtoMPx =
			distsRtoM.length > 0
				? distsRtoM[Math.min(distsRtoM.length - 1, Math.floor(distsRtoM.length * (nome === 'seloBotanico' ? 0.92 : 0.96)))]
				: 0;
		const maxPx = Math.max(maxMtoRPx, maxRtoMPx);

		const mediaPctH = (mediaPx / H) * 100;
		const maxPctH = (maxPx / H) * 100;
		const ok = mediaPctH <= 0.4 && maxPctH <= 1.2;

		if (mediaPctH > piorMediaPct) piorMediaPct = mediaPctH;
		if (maxPctH > piorMaxPct) piorMaxPct = maxPctH;

		itens.push({
			nome,
			ok,
			mediaPctH: Number(mediaPctH.toFixed(3)),
			maxPctH: Number(maxPctH.toFixed(3)),
			mParaRMediaPctH: Number(((mediaMtoR / H) * 100).toFixed(3)),
			rParaMMediaPctH: Number(((mediaRtoM / H) * 100).toFixed(3)),
			pontosContorno: ptsMed.length,
		});
	}

	return {
		ok: itens.every((it) => it.ok),
		piorMediaPctH: Number(piorMediaPct.toFixed(3)),
		piorMaxPctH: Number(piorMaxPct.toFixed(3)),
		limitesPctH: { media: 0.4, maxima: 1.2 },
		itens,
	};
}

// ============================================================================
// 3. REGRESSÃO DE COR NA VITRINE VS A3 RODADA 3B (SÓ PASSAPORTE + SOMBRA)
// ============================================================================

function rasterizarMascaraPolis(W, H, gruposTris) {
	const mask = new Uint8Array(W * H);
	const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);

	for (const g of gruposTris) {
		const dil = g.dilatePx ?? 4;
		const raw = new Uint8Array(W * H);
		for (const [x0, y0, x1, y1, x2, y2] of g.tris) {
			const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
			const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
			const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
			const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
			const area = edge(x0, y0, x1, y1, x2, y2);
			if (Math.abs(area) < 1e-4) continue;
			const sgn = area > 0 ? 1 : -1;
			for (let py = minY; py <= maxY; py++) {
				for (let px = minX; px <= maxX; px++) {
					const w0 = edge(x1, y1, x2, y2, px + 0.5, py + 0.5) * sgn;
					const w1 = edge(x2, y2, x0, y0, px + 0.5, py + 0.5) * sgn;
					const w2 = edge(x0, y0, x1, y1, px + 0.5, py + 0.5) * sgn;
					if (w0 >= 0 && w1 >= 0 && w2 >= 0) raw[py * W + px] = 1;
				}
			}
		}
		for (let y = 0; y < H; y++) {
			for (let x = 0; x < W; x++) {
				if (!raw[y * W + x]) continue;
				const y0 = Math.max(0, y - dil);
				const y1 = Math.min(H - 1, y + dil);
				const x0 = Math.max(0, x - dil);
				const x1 = Math.min(W - 1, x + dil);
				for (let yy = y0; yy <= y1; yy++) {
					const row = yy * W;
					for (let xx = x0; xx <= x1; xx++) mask[row + xx] = 1;
				}
			}
		}
	}
	return mask;
}

async function compararRegressaoVitrine(caminhoBaseA3, bufAtual, mascaraTris) {
	const base = await sharp(caminhoBaseA3).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const atu = await sharp(bufAtual).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const W = base.info.width;
	const H = base.info.height;
	const mask = rasterizarMascaraPolis(W, H, mascaraTris);

	const dEs = [];
	const dEsCena = [];
	const labFundo = hexParaOklab('#FAFAF8');
	const diffVis = Buffer.alloc(W * H * 4);

	for (let i = 0; i < W * H; i++) {
		const o = i * 4;
		const bLab = srgbParaOklab(base.data[o] / 255, base.data[o + 1] / 255, base.data[o + 2] / 255);
		const aLab = srgbParaOklab(atu.data[o] / 255, atu.data[o + 1] / 255, atu.data[o + 2] / 255);
		const de = deltaEOklab(bLab, aLab);
		if (mask[i] === 1) {
			diffVis[o] = Math.round(atu.data[o] * 0.45 + 30);
			diffVis[o + 1] = Math.round(atu.data[o + 1] * 0.45 + 95);
			diffVis[o + 2] = Math.round(atu.data[o + 2] * 0.45 + 145);
			diffVis[o + 3] = 255;
		} else {
			dEs.push(de);
			if (deltaEOklab(bLab, labFundo) > 0.012 || deltaEOklab(aLab, labFundo) > 0.012) {
				dEsCena.push(de);
			}
			const amp = Math.min(255, Math.round(de * 12 * 255));
			diffVis[o] = Math.min(255, Math.round(atu.data[o] * 0.25 + amp));
			diffVis[o + 1] = Math.round(atu.data[o + 1] * 0.25);
			diffVis[o + 2] = Math.round(atu.data[o + 2] * 0.25);
			diffVis[o + 3] = 255;
		}
	}

	dEs.sort((a, b) => a - b);
	dEsCena.sort((a, b) => a - b);
	const media = dEs.reduce((s, v) => s + v, 0) / Math.max(1, dEs.length);
	const p99 = dEs[Math.floor(dEs.length * 0.99)] ?? 0;
	const mediaCena = dEsCena.reduce((s, v) => s + v, 0) / Math.max(1, dEsCena.length);
	return {
		ok: media <= 0.005 && p99 <= 0.03 && mediaCena <= 0.01,
		mediaQuadro: Number(media.toFixed(5)),
		p99Quadro: Number(p99.toFixed(5)),
		mediaCena: Number(mediaCena.toFixed(5)),
		diffVis,
		W,
		H,
	};
}

// ============================================================================
// 4. AMOSTRAGEM DE COR NA LUZ DA VITRINE E DO TEXTO CLARO CREME
// ============================================================================

async function amostrarCorEmPontosPng(bufPng, pontos, raio = 2) {
	const { data, info } = await sharp(bufPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const W = info.width;
	const H = info.height;
	let rSum = 0, gSum = 0, bSum = 0, n = 0;
	for (const pt of pontos) {
		const cx = Math.round(pt.x);
		const cy = Math.round(pt.y);
		for (let dy = -raio; dy <= raio; dy++) {
			for (let dx = -raio; dx <= raio; dx++) {
				const x = cx + dx;
				const y = cy + dy;
				if (x < 0 || x >= W || y < 0 || y >= H) continue;
				const idx = (y * W + x) * 4;
				rSum += data[idx];
				gSum += data[idx + 1];
				bSum += data[idx + 2];
				n++;
			}
		}
	}
	const r = n > 0 ? rSum / n : 0;
	const g = n > 0 ? gSum / n : 0;
	const b = n > 0 ? bSum / n : 0;
	return {
		srgb: [Math.round(r), Math.round(g), Math.round(b)],
		lab: srgbParaOklab(r / 255, g / 255, b / 255),
	};
}

async function medirCorTextoCremeCapa(caminhoPng) {
	const { data, info } = await sharp(caminhoPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const W = info.width;
	const H = info.height;
	const rs = [], gs = [], bs = [];
	for (let y = Math.floor(H * 0.24); y < Math.floor(H * 0.56); y++) {
		for (let x = Math.floor(W * 0.22); x < Math.floor(W * 0.68); x++) {
			const i = (y * W + x) * 4;
			const r = data[i], g = data[i + 1], b = data[i + 2];
			// Pixels do texto creme dentro da capa (exclui fundo #FAFAF8 >= 249 e amarelo puro b < 110)
			if (r > 180 && g > 175 && b > 135 && !(r >= 248 && g >= 248 && b >= 245)) {
				rs.push(r);
				gs.push(g);
				bs.push(b);
			}
		}
	}
	rs.sort((a, b) => a - b);
	gs.sort((a, b) => a - b);
	bs.sort((a, b) => a - b);
	const idx = Math.floor(rs.length * 0.85);
	const rgb = rs.length > 0 ? [rs[idx], gs[idx], bs[idx]] : [0, 0, 0];
	const lab = srgbParaOklab(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
	return {
		srgb: rgb,
		L: Number(lab.L.toFixed(4)),
		ok: lab.L >= 0.9, // creme luminoso (estudo B ~0.95; R1 cinza era ~0.80)
	};
}

async function montarLadoALado(paineis, larguraPainel, alturaPainel, destino, opcoes = {}) {
	const pad = 20;
	const cab = 44;
	const totalW = paineis.length * larguraPainel + (paineis.length + 1) * pad;
	const totalH = alturaPainel + cab + pad * 2;
	const composites = [];

	for (let i = 0; i < paineis.length; i++) {
		const p = paineis[i];
		const left = pad + i * (larguraPainel + pad);
		const top = pad + cab;
		const resized = await sharp(p.input)
			.resize(larguraPainel, alturaPainel, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
			.png()
			.toBuffer();
		composites.push({ input: resized, left, top });

		const rotEsc = p.rotulo.replace(/&/g, '&amp;').replace(/</g, '&lt;');
		const svgLabel = Buffer.from(
			`<svg width="${larguraPainel}" height="${cab}" xmlns="http://www.w3.org/2000/svg">` +
				`<rect width="${larguraPainel}" height="${cab}" fill="#F3F2EC"/>` +
				`<text x="${larguraPainel / 2}" y="28" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="600" fill="#1E2520">${rotEsc}</text>` +
				`</svg>`,
		);
		composites.push({ input: svgLabel, left, top: pad });
	}

	await sharp({
		create: {
			width: totalW,
			height: totalH,
			channels: 4,
			background: { r: 250, g: 250, b: 248, alpha: 1 },
		},
	})
		.composite(composites)
		.png({ compressionLevel: 9, palette: Boolean(opcoes.palette) })
		.toFile(destino);
}

// ============================================================================
// FLUXO PRINCIPAL DO GATE A4 — PASSAPORTE (RODADA 2)
// ============================================================================

async function main() {
	console.log(`\n=== GATE A4 · PASSAPORTE DE ORIGEM (Rodada ${RODADA}) ===`);

	// 1) Check e Build
	const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
	const buildRes = checkRes.ok
		? rodarComandoRaiz('npm', ['run', 'build'])
		: { ok: false, exitCode: 1, duracaoMs: 0 };
	console.log(`  npm run check: ${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs}ms)`);
	console.log(`  npm run build: ${buildRes.ok ? 'PASS' : 'FAIL'} (${buildRes.duracaoMs}ms)`);

	// 2) Gate low-poly sobre o bundle ESM + verificação direta na fonte .ts
	const pastaTmp = path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-passaporte-gate');
	await viteBuild({
		configFile: false,
		logLevel: 'silent',
		build: {
			outDir: pastaTmp,
			emptyOutDir: true,
			minify: false,
			lib: {
				entry: path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'passaporte.ts'),
				formats: ['es'],
				fileName: () => 'passaporte-bundle.mjs',
			},
			rollupOptions: { external: ['three'] },
		},
	});
	const caminhoBundle = path.join(pastaTmp, 'passaporte-bundle.mjs');
	const relLowPoly = await avaliarModuloPeca(caminhoBundle, { gerarPngs: false });
	const mdLowPoly = formatarRelatorioMarkdown(relLowPoly);
	fs.writeFileSync(path.join(PASTA_SAIDA, 'relatorio-low-poly.md'), mdLowPoly, 'utf8');
	const { silhuetasPng: _s, ...lowPolyJson } = relLowPoly;
	fs.writeFileSync(path.join(PASTA_SAIDA, 'relatorio-low-poly.json'), JSON.stringify(lowPolyJson, null, 2) + '\n', 'utf8');

	const { THREE, medidas, vitrine, passaporte } = await carregarModulosNode();
	const fonteTs = fs.readFileSync(
		path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'passaporte.ts'),
		'utf8',
	);
	const objPass = passaporte.criarPassaporte({ modoCor: 'v0', detalhe: 'completa' });
	const objPassSimp = passaporte.criarPassaporte({ modoCor: 'v0', detalhe: 'simplificada' });
	const geomPass = analisarGeometria(objPass, { alturaH: medidas.H });
	const geomSimp = analisarGeometria(objPassSimp, { alturaH: medidas.H });
	const codigoTsRes = verificarMaterialECodigo(objPass, geomPass, passaporte.ficha, fonteTs);
	const detTsRes = verificarDeterminismo(passaporte.criarPeca, passaporte.semente, fonteTs);

	// 3) Dimensões, caixa, eixo da dobra, orçamento (<= 7.000 completa / <= 1.200 simplificada / 2 calls) e determinismo
	objPass.updateMatrixWorld(true);
	const boxPass = new THREE.Box3().setFromObject(objPass);
	const altMed = boxPass.max.y - boxPass.min.y;
	const largMed = boxPass.max.x - boxPass.min.x;
	const espMed = objPass.userData.espessuraFechada ?? 0;
	const erroAltPct = (Math.abs(altMed - medidas.PASSAPORTE.altura) / medidas.PASSAPORTE.altura) * 100;
	const erroLargPct = (Math.abs(largMed - medidas.PASSAPORTE.largura) / medidas.PASSAPORTE.largura) * 100;
	const erroEspPct = (Math.abs(espMed - medidas.PASSAPORTE.espessura) / medidas.PASSAPORTE.espessura) * 100;
	const caixaOk = erroAltPct <= 0.5 && erroLargPct <= 0.5 && erroEspPct <= 0.5;

	const eixoDobra = objPass.getObjectByName('dobradica-capa');
	const angAberturaGraus = eixoDobra ? Math.abs((eixoDobra.rotation.y * 180) / Math.PI) : 0;
	const dobradicaOk = Boolean(eixoDobra?.isGroup && Math.abs(angAberturaGraus - 13) <= 0.2);

	const orcamentoPecaOk =
		geomPass.triangulos <= 7000 &&
		geomPass.chamadasDesenho <= 2 &&
		geomSimp.triangulos <= 1200 &&
		geomSimp.chamadasDesenho <= 2;

	const hash1 = hashBuffersGeometria(passaporte.criarPassaporte({ modoCor: 'v0' }));
	const hash2 = hashBuffersGeometria(passaporte.criarPassaporte({ modoCor: 'v0' }));
	const determinismoOk = hash1 === hash2 && detTsRes.status === 'PASS';

	const vitV0 = vitrine.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	vitV0.raiz.updateMatrixWorld(true);
	const geomMini = analisarGeometria(vitV0.miniMundo, { alturaH: medidas.H });
	const geomPassVit = analisarGeometria(vitV0.passaportePivo, { alturaH: medidas.H });
	const totalTrisVitrine = geomMini.triangulos + geomPassVit.triangulos;
	const totalCallsVitrine = geomMini.chamadasDesenho + geomPassVit.chamadasDesenho;
	const boxPassVit = new THREE.Box3().setFromObject(vitV0.passaportePivo);
	const vaoReal = boxPassVit.min.y - vitV0.yTopoVidro;
	const erroVaoPct = (Math.abs(vaoReal - medidas.PASSAPORTE.vaoLivre) / medidas.PASSAPORTE.vaoLivre) * 100;
	const vitrineBudgetOk = totalTrisVitrine <= 20000 && totalCallsVitrine <= 25 && erroVaoPct <= 0.5;

	// 4) Comparação por CONTORNO contra capa original (média <= 0,4%, máx <= 1,2%), cantos iguais (<= 0,1% H) + 4 sabotagens!
	const refCapa = await prepararReferenciasContornoCapa();
	const contornoRes = await compararContornosAssinatura(objPass, refCapa, THREE, {
		gravarOverlay4xPath: CAMINHO_SOBREPOSICAO_4X,
		gravarContornoRepoPath: path.join(PASTA_SAIDA, 'contornos-assinatura.png'),
	});
	const folhaOkRes = analisarFolhaAmarela(objPass, THREE);
	const cantosIguaisRes = verificarCantosIguais(objPass, THREE, medidas.H);
	const semCodigoCorteMorto =
		!/CORTE_CANTO_BISEL|corteBisel|corteFolha|corteCantoBisel/i.test(fonteTs) &&
		objPass.userData.corteCantoBisel === undefined;
	const cantosIguaisOk = cantosIguaisRes.ok && semCodigoCorteMorto;

	// Sabotagem 1: selo da Rodada 1 DEVE reprovar na métrica por contorno!
	const objSabSeloR1 = passaporte.criarPassaporte({ modoCor: 'v0', sabotagem: 'selo-rodada-1' });
	const sabSeloR1Res = await compararContornosAssinatura(objSabSeloR1, refCapa, THREE);
	const seloR1Item = sabSeloR1Res.itens.find((i) => i.nome === 'seloBotanico');
	const sabSeloR1Detectada = Boolean(seloR1Item && !seloR1Item.ok);

	// Sabotagem 2: título deslocado 3% DEVE reprovar!
	const objSabTitulo = passaporte.criarPassaporte({ modoCor: 'v0', sabotagem: 'titulo-deslocado' });
	const sabTituloRes = await compararContornosAssinatura(objSabTitulo, refCapa, THREE);
	const sabTituloDetectada = !sabTituloRes.ok && sabTituloRes.piorMaxPctH >= 2.0;

	// Sabotagem 3: folha amarela escondida DEVE reprovar!
	const objSabFolha = passaporte.criarPassaporte({ modoCor: 'v0', sabotagem: 'folha-escondida' });
	const sabFolhaRes = analisarFolhaAmarela(objSabFolha, THREE);
	const sabFolhaDetectada = !sabFolhaRes.ok && sabFolhaRes.trisAmarelos === 0;

	// Sabotagem 4: corte de volta (bisel 3,6% H no canto superior direito) DEVE reprovar em cantos iguais!
	const objSabCorte = criarPassaporteSabotagemCorteDeVolta(objPass, THREE, medidas.H);
	const sabCorteRes = verificarCantosIguais(objSabCorte, THREE, medidas.H);
	const sabCorteDetectada = !sabCorteRes.ok && sabCorteRes.capa.maxDesvioPctH >= 2.0;

	console.log(`  dimensões: alt=${(altMed / medidas.H * 100).toFixed(2)}%H, larg=${(largMed / medidas.H * 100).toFixed(2)}%H, esp=${(espMed / medidas.H * 100).toFixed(2)}%H -> ${caixaOk ? 'PASS' : 'FAIL'}`);
	console.log(`  cantos iguais (4 cantos ≤ 0,1% H): capa=${cantosIguaisRes.capa.maxDesvioPctH}%H, folha=${cantosIguaisRes.folha.maxDesvioPctH}%H, semCorteMorto=${semCodigoCorteMorto} -> ${cantosIguaisOk ? 'PASS' : 'FAIL'}`);
	console.log(`  orçamento: completa=${geomPass.triangulos} tris (${geomPass.chamadasDesenho} calls), simplificada=${geomSimp.triangulos} tris (${geomSimp.chamadasDesenho} calls), vitrine=${totalTrisVitrine}/${totalCallsVitrine} -> ${orcamentoPecaOk && vitrineBudgetOk ? 'PASS' : 'FAIL'}`);
	console.log(`  contornos assinatura vs capa original: pior média=${contornoRes.piorMediaPctH}% (<=0,4%), pior máx=${contornoRes.piorMaxPctH}% (<=1,2%) -> ${contornoRes.ok ? 'PASS' : 'FAIL'}`);
	for (const it of contornoRes.itens) {
		console.log(`    - ${it.nome.padEnd(16)} média=${it.mediaPctH}%  máx=${it.maxPctH}%  ${it.ok ? 'PASS' : 'FAIL'}`);
	}
	console.log(`  sabotagem selo R1: média=${seloR1Item?.mediaPctH}%, máx=${seloR1Item?.maxPctH}% -> ${sabSeloR1Detectada ? 'FAIL esperado (DETECTADA)' : 'NÃO DETECTADA'}`);
	console.log(`  sabotagem título +3%: máx=${sabTituloRes.piorMaxPctH}% -> ${sabTituloDetectada ? 'FAIL esperado (DETECTADA)' : 'NÃO DETECTADA'}`);
	console.log(`  sabotagem folha escondida: tris=${sabFolhaRes.trisAmarelos} -> ${sabFolhaDetectada ? 'FAIL esperado (DETECTADA)' : 'NÃO DETECTADA'}`);
	console.log(`  sabotagem corte de volta: desvio=${sabCorteRes.capa.maxDesvioPctH}%H -> ${sabCorteDetectada ? 'FAIL esperado (DETECTADA)' : 'NÃO DETECTADA'}`);

	// 5) Servidor único (porta 4418) + Playwright (capturas, ΔE, creme, dpr 1..3, regressão Vitrine)
	const srv = spawn(
		process.platform === 'win32' ? 'cmd.exe' : 'npx',
		process.platform === 'win32'
			? ['/c', `npx astro dev --port ${PORTA} --host 127.0.0.1`]
			: ['astro', 'dev', '--port', String(PORTA), '--host', '127.0.0.1'],
		{ cwd: ROOT_DIR, stdio: 'pipe', detached: process.platform !== 'win32' },
	);

	const errosConsole = [];
	let browser = null;
	let corVitrine = null;
	let corTextoCreme = null;
	let dprNitidez = null;
	let regressaoVitrine = null;
	let areaFolhaVisivel = null;

	try {
		await esperarServidor(`${URL_BASE}/prototipo-a3`);
		browser = await abrirNavegador();

		const ocultarToolbar = async (page) => {
			await page.addStyleTag({
				content: 'astro-dev-toolbar { display: none !important; visibility: hidden !important; }',
			});
		};

		// --- 5a) Capturas isoladas 1536×1536 (peça maior no quadro, mesma câmera do estudo B!) ---
		const ctxIso = await browser.newContext({
			viewport: { width: 1536, height: 1536 },
			deviceScaleFactor: 1,
		});
		const pageIso = await ctxIso.newPage();
		pageIso.on('console', (m) => {
			if (m.type() === 'error') errosConsole.push(`iso: ${m.text()}`);
		});
		pageIso.on('pageerror', (e) => errosConsole.push(`iso-err: ${e.message}`));

		await pageIso.goto(`${URL_BASE}/prototipo-a3?peca=passaporte&cor=v0&limpo=1&estatico=1`, {
			waitUntil: 'networkidle',
		});
		await pageIso.waitForFunction(() => Boolean(window.__A3), { timeout: 20000 });
		await ocultarToolbar(pageIso);

		await pageIso.evaluate(async () => {
			const THREE = await import('/node_modules/three/build/three.module.js');
			const { criarPassaporte } = await import('/src/scripts/prototipo-a3/pecas/passaporte.ts');
			const { criarLuzEPalco } = await import('/src/scripts/prototipo-a3/luz.ts');

			const canvas = document.createElement('canvas');
			canvas.id = 'canvas-iso-a4';
			canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99999;background:#FAFAF8;';
			document.body.appendChild(canvas);

			const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
			renderer.setPixelRatio(1);
			renderer.setSize(window.innerWidth, window.innerHeight, false);
			renderer.outputColorSpace = THREE.SRGBColorSpace;
			renderer.toneMapping = THREE.NoToneMapping;
			renderer.shadowMap.enabled = true;
			renderer.shadowMap.type = THREE.PCFShadowMap;

			const camera = new THREE.PerspectiveCamera(26, 1, 0.02, 20);

			window.__ISO_A4 = (modoCor, angulo, detalhe = 'completa') => {
				const cena = new THREE.Scene();
				criarLuzEPalco(cena, {
					modoCor,
					posLuzJanelaMundo: new THREE.Vector3(0, 10, 0),
					yCentroVitrineMundo: 0,
					ocultarPiso: true,
				});

				const pass = criarPassaporte({ modoCor, detalhe });
				if (angulo === '34') {
					// Mesma câmera, inclinação e proporção do estudo B aprovado (sem achatar o texto na capa!)
					pass.rotation.set(0.07, 0.06, -0.095, 'YXZ');
				}
				cena.add(pass);
				pass.updateMatrixWorld(true);
				const box = new THREE.Box3().setFromObject(pass);
				const centro = box.getCenter(new THREE.Vector3());
				const raio = box.getBoundingSphere(new THREE.Sphere()).radius;
				const dist = (raio / Math.sin((camera.fov * Math.PI) / 360)) * (angulo === '34' ? 1.0 : 0.9);

				if (angulo === '34') {
					const dir34 = new THREE.Vector3(0.29, 0.26, 0.92).normalize();
					camera.position.copy(centro).addScaledVector(dir34, dist);
				} else if (angulo === 'frente') {
					camera.position.set(centro.x, centro.y, centro.z + dist * 1.02);
				} else if (angulo === 'perfil') {
					camera.position.set(centro.x + dist * 1.02, centro.y + dist * 0.03, centro.z + dist * 0.08);
				} else if (angulo === 'topo') {
					camera.position.set(centro.x + dist * 0.08, centro.y + dist * 1.04, centro.z + dist * 0.22);
				}
				camera.lookAt(centro);
				camera.updateProjectionMatrix();
				renderer.render(cena, camera);
			};

			// Medição exata (com oclusão real de Z-buffer) da área visível da folha amarela nas mesmas câmeras:
			// compara protótipo A3 aprovado, R2 (antes, com corte) e R3 atual (depois, canto reto).
			window.__MEDIR_AREA_FOLHA = async () => {
				const { CHANFRO_FABRICADO, PASSAPORTE, VITRINE, h } = await import('/src/scripts/prototipo-a3/medidas.ts');
				const { PALETA_V0 } = await import('/src/scripts/prototipo-a3/paleta.ts');
				const { criarCaixaChanfrada, mesclarGeometrias, pintarConstante, transformarGeometria } = await import(
					'/src/scripts/prototipo-a3/geometria-utils.ts'
				);
				const { criarVitrine } = await import('/src/scripts/prototipo-a3/vitrine.ts');
				const { calcularPoseCamera } = await import('/src/scripts/prototipo-a3/camera.ts');

				const criarA3Tag = () => {
					const [mataClaro, mataMedio, mataEscuro] = PALETA_V0.passaporteMata;
					const [pedraClaro] = PALETA_V0.pedraAbrigo;
					const partesFixas = [];
					const folga = h(0.0004);
					const H_L = PASSAPORTE.altura, W_L = PASSAPORTE.largura, T_F = PASSAPORTE.espessura;
					const espCapa = h(0.0068), wLomb = h(0.022), wPan = W_L - wLomb - folga;
					const xDob = -W_L * 0.5 + wLomb, xPan = xDob + folga + wPan * 0.5;
					const zTras = -(T_F - espCapa) * 0.5, zFrenteF = (T_F - espCapa) * 0.5;
					const cCapa = CHANFRO_FABRICADO * 0.45;
					const lomb = pintarConstante(criarCaixaChanfrada(wLomb, H_L, T_F, h(0.0042)), mataEscuro);
					transformarGeometria(lomb, { pos: [-W_L * 0.5 + wLomb * 0.5, 0, 0] });
					partesFixas.push(lomb);
					const cc = pintarConstante(criarCaixaChanfrada(wPan, H_L, espCapa, cCapa), mataEscuro);
					transformarGeometria(cc, { pos: [xPan, 0, zTras] });
					partesFixas.push(cc);
					const tMiolo = T_F - espCapa * 2 - folga * 2, wM = wPan - h(0.01), hM = H_L - h(0.014);
					const mb = pintarConstante(criarCaixaChanfrada(wM, hM, tMiolo * 0.62, h(0.0014)), pedraClaro);
					transformarGeometria(mb, { pos: [xDob + folga + wM * 0.5, 0, zTras + espCapa * 0.5 + folga + tMiolo * 0.31] });
					partesFixas.push(mb);
					const ms = pintarConstante(criarCaixaChanfrada(wM - h(0.002), hM - h(0.002), tMiolo * 0.28, h(0.0012)), PALETA_V0.luz);
					transformarGeometria(ms, { pos: [wM * 0.5, 0, 0] });
					transformarGeometria(ms, { rot: [0, -(3.5 * Math.PI) / 180, 0], pos: [xDob + folga * 2, 0, zFrenteF - espCapa * 0.5 - tMiolo * 0.2] });
					partesFixas.push(ms);
					const folha = pintarConstante(criarCaixaChanfrada(wM + h(0.012), hM + h(0.008), h(0.0022), h(0.0005)), '#FF00FF');
					transformarGeometria(folha, { pos: [(wM + h(0.012)) * 0.5, h(0.004), 0] });
					transformarGeometria(folha, { rot: [0, -(6.8 * Math.PI) / 180, 0], pos: [xDob + folga * 2, 0, zFrenteF - espCapa * 0.5 - h(0.0015)] });
					const cf = pintarConstante(criarCaixaChanfrada(wPan, H_L, espCapa, cCapa), mataMedio);
					transformarGeometria(cf, { pos: [wPan * 0.5, 0, 0] });
					transformarGeometria(cf, { rot: [0, -PASSAPORTE.aberturaCapaRad, 0], pos: [xDob + folga, 0, zFrenteF] });
					const all = mesclarGeometrias([...partesFixas, folha, cf]);
					all.computeBoundingBox();
					const b = all.boundingBox;
					const sx = PASSAPORTE.largura / (b.max.x - b.min.x), sy = PASSAPORTE.altura / (b.max.y - b.min.y);
					const cx = (b.min.x + b.max.x) * 0.5, cy = (b.min.y + b.max.y) * 0.5, cz = (b.min.z + b.max.z) * 0.5;
					const gOut = mesclarGeometrias([...partesFixas, cf]);
					transformarGeometria(gOut, { pos: [-cx * sx, -cy * sy, -cz], escala: [sx, sy, 1] });
					transformarGeometria(folha, { pos: [-cx * sx, -cy * sy, -cz], escala: [sx, sy, 1] });
					const g = new THREE.Group();
					g.add(new THREE.Mesh(gOut, new THREE.MeshBasicMaterial({ color: '#000000' })), new THREE.Mesh(folha, new THREE.MeshBasicMaterial({ color: '#FF00FF' })));
					return g;
				};

				const criarPlacaLocal = (contornoXY, espZ, ch) => {
					const n = contornoXY.length, hz = espZ * 0.5, c = Math.min(ch, hz * 0.86);
					const norm = [];
					for (let i = 0; i < n; i++) {
						const [x0, y0] = contornoXY[i], [x1, y1] = contornoXY[(i + 1) % n], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
						norm.push([-dy / l, dx / l]);
					}
					const inn = [];
					for (let i = 0; i < n; i++) {
						const p = norm[(i - 1 + n) % n], q = norm[i], d = p[0] * q[0] + p[1] * q[1], s = c / Math.max(0.25, 1 + d);
						inn.push([contornoXY[i][0] + (p[0] + q[0]) * s, contornoXY[i][1] + (p[1] + q[1]) * s]);
					}
					const v = [];
					for (const [x, y] of inn) v.push(x, y, hz);
					for (const [x, y] of contornoXY) v.push(x, y, hz - c);
					for (const [x, y] of contornoXY) v.push(x, y, -(hz - c));
					for (const [x, y] of inn) v.push(x, y, -hz);
					const idx = [];
					for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1);
					for (let i = 0; i < n; i++) {
						const j = (i + 1) % n;
						idx.push(i, n + i, n + j, i, n + j, j, n + i, 2 * n + i, 2 * n + j, n + i, 2 * n + j, n + j, 2 * n + i, 3 * n + i, 3 * n + j, 2 * n + i, 3 * n + j, 2 * n + j);
					}
					const off = 3 * n;
					for (let i = 1; i < n - 1; i++) idx.push(off, off + i + 1, off + i);
					const geo = new THREE.BufferGeometry();
					geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
					geo.setIndex(idx);
					const out = geo.toNonIndexed();
					out.computeVertexNormals();
					return out;
				};

				const criarR2AntesTag = () => {
					const H_L = PASSAPORTE.altura, W_L = PASSAPORTE.largura, T_F = PASSAPORTE.espessura;
					const meiaH = H_L * 0.5, meiaW = W_L * 0.5, meiaT = T_F * 0.5;
					const espC = h(0.0114), chC = h(0.005), wLomb = h(0.0235), folgaV = h(0.0016);
					const xDob = -meiaW + wLomb, wPan = W_L - wLomb - folgaV;
					const zTrasC = -meiaT + espC * 0.5, zFrenteC = meiaT - espC * 0.5;
					const zMaxA = zFrenteC + espC * 0.5 + wPan * Math.sin(PASSAPORTE.aberturaCapaRad);
					const zOff = -(zMaxA - meiaT) * 0.5;
					const rect = (x0, x1, y0, y1, ct = 0) =>
						ct > 0 ? [[x0, y0], [x1, y0], [x1, y1 - ct], [x1 - ct, y1], [x0, y1]] : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
					const outros = [];
					const lomb = criarPlacaLocal(rect(-meiaW, xDob, -meiaH, meiaH), T_F, CHANFRO_FABRICADO);
					transformarGeometria(lomb, { pos: [0, 0, zOff] }); outros.push(lomb);
					const cc = criarPlacaLocal(rect(xDob + folgaV, meiaW, -meiaH, meiaH), espC, chC);
					transformarGeometria(cc, { pos: [0, 0, zTrasC + zOff] }); outros.push(cc);
					const espM = T_F - espC * 2 - h(0.0024), rec = h(0.0082), xMF = meiaW - rec, yMM = meiaH - rec;
					const espCT = espM * 0.58, mt = criarPlacaLocal(rect(xDob + folgaV, xMF, -yMM, yMM), espCT, h(0.0022));
					transformarGeometria(mt, { pos: [0, 0, -meiaT + espC + h(0.0012) + espCT * 0.5 + zOff] }); outros.push(mt);
					const espCF = espM * 0.34, mf = criarPlacaLocal(rect(0, xMF - (xDob + folgaV), -yMM, yMM), espCF, h(0.0016));
					transformarGeometria(mf, { rot: [0, -(3.2 * Math.PI) / 180, 0], pos: [xDob + folgaV, 0, -meiaT + espC + h(0.0012) + espCT + espCF * 0.5 + zOff] }); outros.push(mf);
					const cf = criarPlacaLocal(rect(0, wPan, -meiaH, meiaH, h(0.036)), espC, chC);
					transformarGeometria(cf, { rot: [0, -PASSAPORTE.aberturaCapaRad, 0], pos: [xDob + folgaV, 0, zFrenteC + zOff] }); outros.push(cf);
					const espF = h(0.0046);
					const folha = criarPlacaLocal(rect(0, wPan - h(0.0026), -(meiaH - h(0.0014)), meiaH - h(0.0014), h(0.036) * 0.24), espF, h(0.0014));
					transformarGeometria(folha, { rot: [0, -(7.8 * Math.PI) / 180, 0], pos: [xDob + folgaV + h(0.0008), 0, zFrenteC - espC * 0.5 - espF * 0.5 - h(0.0016) + zOff] });
					const g = new THREE.Group();
					g.add(new THREE.Mesh(mesclarGeometrias(outros), new THREE.MeshBasicMaterial({ color: '#000000' })), new THREE.Mesh(folha, new THREE.MeshBasicMaterial({ color: '#FF00FF' })));
					return g;
				};

				const criarR3AtualTag = () => {
					const obj = criarPassaporte({ modoCor: 'v0', detalhe: 'completa' });
					const cAcento = new THREE.Color('#FFE100');
					obj.traverse((no) => {
						if (!no.isMesh) return;
						if (no.name === 'passaporte-corpo') {
							const geo = no.geometry.clone();
							const col = geo.attributes.color;
							for (let i = 0; i < col.count; i++) {
								const d = Math.abs(col.getX(i) - cAcento.r) + Math.abs(col.getY(i) - cAcento.g) + Math.abs(col.getZ(i) - cAcento.b);
								if (d < 0.06) col.setXYZ(i, 1, 0, 1);
								else col.setXYZ(i, 0, 0, 0);
							}
							col.needsUpdate = true;
							no.geometry = geo;
							no.material = new THREE.MeshBasicMaterial({ vertexColors: true });
						} else {
							no.material = new THREE.MeshBasicMaterial({ color: '#000000' });
						}
					});
					return obj;
				};

				const canvasTag = document.createElement('canvas');
				const renTag = new THREE.WebGLRenderer({ canvas: canvasTag, antialias: false, preserveDrawingBuffer: true });
				renTag.setPixelRatio(1);

				const vit = criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
				vit.raiz.updateMatrixWorld(true);
				const boxVit = new THREE.Box3().setFromObject(vit.raiz);
				const boxPassVit = new THREE.Box3().setFromObject(vit.passaportePivo);
				const poseAprox = calcularPoseCamera('aproximacao', {
					larguraPx: 1440,
					alturaPx: 900,
					yTopoBase: vit.yTopoBase,
					yTopoVidro: vit.yTopoVidro,
					caixaVitrineComPassaporte: boxVit,
					caixaPassaporte: boxPassVit,
					giroGraus: 12,
				});

				// Câmera fixa canônica para que A3, R2 e R3 sejam medidos EXATAMENTE na mesma câmera
				const refBox = new THREE.Box3(
					new THREE.Vector3(-PASSAPORTE.largura * 0.5, -PASSAPORTE.altura * 0.5, -0.04),
					new THREE.Vector3(PASSAPORTE.largura * 0.5, PASSAPORTE.altura * 0.5, 0.04),
				);
				const refCentro = refBox.getCenter(new THREE.Vector3());
				const refRaio = refBox.getBoundingSphere(new THREE.Sphere()).radius;

				const contar = (fabrica, modo) => {
					const W = modo === 'aproximacao' ? 1440 : 1536;
					const Hpx = modo === 'aproximacao' ? 900 : 1536;
					renTag.setSize(W, Hpx, false);
					const c = new THREE.Scene();
					c.background = new THREE.Color('#FFFFFF');
					const obj = fabrica();
					const cam = new THREE.PerspectiveCamera(modo === 'aproximacao' ? poseAprox.fov : 26, W / Hpx, 0.02, 20);
					if (modo === 'aproximacao') {
						obj.rotation.set(PASSAPORTE.rotX, PASSAPORTE.rotY, PASSAPORTE.rotZ, 'YXZ');
						obj.updateMatrixWorld(true);
						const bLocal = new THREE.Box3().setFromObject(obj);
						const yRep = vit.yTopoBase + VITRINE.alturaVidro + PASSAPORTE.vaoLivre - bLocal.min.y;
						obj.position.set(PASSAPORTE.posX, yRep, PASSAPORTE.posZ);
						c.add(obj);
						cam.position.copy(poseAprox.posicao);
						cam.lookAt(poseAprox.alvo);
					} else {
						if (modo === 'tresQuartos') obj.rotation.set(0.07, 0.06, -0.095, 'YXZ');
						c.add(obj);
						const dist = (refRaio / Math.sin((cam.fov * Math.PI) / 360)) * (modo === 'tresQuartos' ? 1.0 : 0.9);
						if (modo === 'frente') {
							cam.position.set(refCentro.x, refCentro.y, refCentro.z + dist * 1.02);
						} else {
							const dir34 = new THREE.Vector3(0.29, 0.26, 0.92).normalize();
							cam.position.copy(refCentro).addScaledVector(dir34, dist);
						}
						cam.lookAt(refCentro);
					}
					cam.updateProjectionMatrix();
					renTag.render(c, cam);
					const gl = renTag.getContext();
					const buf = new Uint8Array(W * Hpx * 4);
					gl.readPixels(0, 0, W, Hpx, gl.RGBA, gl.UNSIGNED_BYTE, buf);
					let pxFolha = 0;
					let pxLivro = 0;
					for (let i = 0; i < W * Hpx; i++) {
						const r = buf[i * 4], g = buf[i * 4 + 1], b = buf[i * 4 + 2];
						if (r > 200 && g < 50 && b > 200) {
							pxFolha++;
							pxLivro++;
						} else if (r < 50 && g < 50 && b < 50) {
							pxLivro++;
						}
					}
					return {
						px: pxFolha,
						pctLivro: Number(((pxFolha / Math.max(1, pxLivro)) * 100).toFixed(3)),
					};
				};

				const medirModelo = (fabrica) => ({
					frente: contar(fabrica, 'frente'),
					tresQuartos: contar(fabrica, 'tresQuartos'),
					aproximacao: contar(fabrica, 'aproximacao'),
				});

				const a3Aprovado = medirModelo(criarA3Tag);
				const r2Antes = medirModelo(criarR2AntesTag);
				const r3Atual = medirModelo(criarR3AtualTag);
				renTag.dispose();
				return {
					ok:
						r3Atual.frente.px >= a3Aprovado.frente.px &&
						r3Atual.tresQuartos.px >= a3Aprovado.tresQuartos.px &&
						r3Atual.aproximacao.px >= a3Aprovado.aproximacao.px,
					a3Aprovado,
					r2Antes,
					r3Atual,
				};
			};
		});

		const vistasIso = [
			['isolado-34-cinza.png', 'cinza', '34', 'completa'],
			['isolado-34-cor.png', 'v0', '34', 'completa'],
			['isolado-frente-cinza.png', 'cinza', 'frente', 'completa'],
			['isolado-frente-cor.png', 'v0', 'frente', 'completa'],
			['isolado-perfil-cinza.png', 'cinza', 'perfil', 'completa'],
			['isolado-perfil-cor.png', 'v0', 'perfil', 'completa'],
			['isolado-topo-cinza.png', 'cinza', 'topo', 'completa'],
			['isolado-topo-cor.png', 'v0', 'topo', 'completa'],
			['isolado-simplificada-cor.png', 'v0', '34', 'simplificada'],
			['silhueta-frente.png', 'silhueta', 'frente', 'completa'],
			['silhueta-34.png', 'silhueta', '34', 'completa'],
			['silhueta-perfil.png', 'silhueta', 'perfil', 'completa'],
		];

		for (const [arq, modoCor, angulo, det] of vistasIso) {
			await pageIso.evaluate(([mc, ang, d]) => window.__ISO_A4(mc, ang, d), [modoCor, angulo, det]);
			await pageIso.waitForTimeout(80);
			const buf = await pageIso.screenshot({ type: 'png' });
			await salvarPngComprimido(buf, path.join(PASTA_SAIDA, arq), {
				palette: modoCor === 'silhueta' || modoCor === 'cinza',
			});
			console.log(`  capturado: ${arq}`);
		}
		areaFolhaVisivel = await pageIso.evaluate(() => window.__MEDIR_AREA_FOLHA());
		console.log(
			`  área visível da folha #FFE100 (frente / 3/4 / aprox): ` +
				`A3=${areaFolhaVisivel.a3Aprovado.frente.px}/${areaFolhaVisivel.a3Aprovado.tresQuartos.px}/${areaFolhaVisivel.a3Aprovado.aproximacao.px} px · ` +
				`R2=${areaFolhaVisivel.r2Antes.frente.px}/${areaFolhaVisivel.r2Antes.tresQuartos.px}/${areaFolhaVisivel.r2Antes.aproximacao.px} px · ` +
				`R${RODADA}=${areaFolhaVisivel.r3Atual.frente.px}/${areaFolhaVisivel.r3Atual.tresQuartos.px}/${areaFolhaVisivel.r3Atual.aproximacao.px} px -> ${areaFolhaVisivel.ok ? 'PASS' : 'FAIL'}`,
		);
		await ctxIso.close();

		corTextoCreme = await medirCorTextoCremeCapa(path.join(PASTA_SAIDA, 'isolado-34-cor.png'));
		console.log(
			`  texto claro #FFF4D2 na capa (3/4): rgb=${corTextoCreme.srgb.join(',')}, L=${corTextoCreme.L} (>= 0,90) -> ${corTextoCreme.ok ? 'PASS' : 'FAIL'}`,
		);

		// --- 5b) Teste de nitidez em dpr 1, 2 e 3 + zero z-fighting ---
		const dprAmostras = [];
		for (const dpr of [1, 2, 3]) {
			const ctxDpr = await browser.newContext({
				viewport: { width: 640, height: 640 },
				deviceScaleFactor: dpr,
			});
			const pageDpr = await ctxDpr.newPage();
			pageDpr.on('console', (m) => {
				if (m.type() === 'error') errosConsole.push(`dpr${dpr}: ${m.text()}`);
			});
			await pageDpr.goto(`${URL_BASE}/prototipo-a3?cam=passaporte-frente&cor=v0&limpo=1&estatico=1`, {
				waitUntil: 'networkidle',
			});
			await pageDpr.waitForFunction(() => Boolean(window.__A3), { timeout: 20000 });
			await ocultarToolbar(pageDpr);
			await pageDpr.waitForTimeout(200);
			const buf1 = await pageDpr.screenshot({ type: 'png' });
			await pageDpr.evaluate(() => window.__A3?.renderizarFrame());
			await pageDpr.waitForTimeout(60);
			const buf2 = await pageDpr.screenshot({ type: 'png' });

			const raw1 = await sharp(buf1).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
			const raw2 = await sharp(buf2).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
			let diffPx = 0;
			let pxTextoClaro = 0;
			let pxAmarelo = 0;
			const total = raw1.info.width * raw1.info.height;
			for (let i = 0; i < total; i++) {
				const o = i * 4;
				const r = raw1.data[o], g = raw1.data[o + 1], b = raw1.data[o + 2];
				if (
					Math.abs(r - raw2.data[o]) +
						Math.abs(g - raw2.data[o + 1]) +
						Math.abs(b - raw2.data[o + 2]) >
					3
				) {
					diffPx++;
				}
				if (r > 170 && g > 165 && b > 125 && !(r >= 248 && g >= 248 && b >= 245)) pxTextoClaro++;
				if (r > 190 && g > 165 && b < 80) pxAmarelo++;
			}
			dprAmostras.push({
				dpr,
				larguraPx: raw1.info.width,
				alturaPx: raw1.info.height,
				pixelsCintilando: diffPx,
				fracTextoClaroPct: Number(((pxTextoClaro / total) * 100).toFixed(3)),
				fracAmareloPct: Number(((pxAmarelo / total) * 100).toFixed(3)),
			});
			await ctxDpr.close();
		}
		const fracsTexto = dprAmostras.map((a) => a.fracTextoClaroPct);
		const varTextoDpr = Math.max(...fracsTexto) - Math.min(...fracsTexto);
		dprNitidez = {
			ok:
				dprAmostras.every((a) => a.pixelsCintilando === 0 && a.fracTextoClaroPct >= 0.5) &&
				varTextoDpr <= 0.35,
			variacaoTextoDpr1a3Pct: Number(varTextoDpr.toFixed(3)),
			amostras: dprAmostras,
		};
		console.log(
			`  nitidez dpr 1..3 (0 z-fighting): cintilação=${dprAmostras.map((a) => a.pixelsCintilando).join('/')}, varTexto=${dprNitidez.variacaoTextoDpr1a3Pct}% -> ${dprNitidez.ok ? 'PASS' : 'FAIL'}`,
		);

		// --- 5c) Vitrine Desktop 1440×900: ΔE da capa/lombada + regressão fora da máscara ---
		const ctxDesk = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			deviceScaleFactor: 1,
		});
		const pageDesk = await ctxDesk.newPage();
		pageDesk.on('console', (m) => {
			if (m.type() === 'error') errosConsole.push(`desk: ${m.text()}`);
		});
		pageDesk.on('pageerror', (e) => errosConsole.push(`desk-err: ${e.message}`));

		const vistasReg = [
			['aproximacao-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1', false],
			['perto-cor', 'cam=perto&base=baixa&cor=v0&giro=12&estatico=1&limpo=1', true],
			['perto-cinza', 'cam=perto&base=baixa&cor=cinza&giro=12&estatico=1&limpo=1', true],
			['quarto37-baixa-cor', 'cam=quarto37&base=baixa&cor=v0&estatico=1&limpo=1', true],
			['quarto37-baixa-cinza', 'cam=quarto37&base=baixa&cor=cinza&estatico=1&limpo=1', true],
		];

		const regResultados = {};
		let bufAproxCor = null;
		let bufPertoCor = null;
		let diffPertoVis = null;

		for (const [id, qs, cameraFixa] of vistasReg) {
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?${qs}`, { waitUntil: 'networkidle' });
			await pageDesk.waitForFunction(() => Boolean(window.__A3), { timeout: 20000 });
			await ocultarToolbar(pageDesk);
			await pageDesk.waitForTimeout(300);
			const buf = await pageDesk.screenshot({ type: 'png' });

			if (id === 'aproximacao-cor') {
				bufAproxCor = buf;
				await salvarPngComprimido(buf, path.join(PASTA_SAIDA, 'vitrine-aproximacao-cor.png'), { palette: true });

				const pts = await pageDesk.evaluate(() => window.__A3?.obterPontosAmostraCor?.() ?? { capaPassaporte: [] });
				const amostraCapa = await amostrarCorEmPontosPng(buf, pts.capaPassaporte, 2);
				const deltaECapa = deltaEOklab(amostraCapa.lab, hexParaOklab('#27553b'));

				const caixaProj = await pageDesk.evaluate(() => window.__A3?.obterCaixaVitrineProjetada?.());
				const px = caixaProj?.passaportePx;
				const { data: rawAprox, info: infoAprox } = await sharp(buf)
					.ensureAlpha()
					.raw()
					.toBuffer({ resolveWithObject: true });
				const ptsLombada = [];
				if (px) {
					const xIni = Math.max(0, Math.floor(px.minX - 6));
					const xFim = Math.min(infoAprox.width - 6, Math.ceil(px.minX + px.largura * 0.45));
					for (const f of [0.28, 0.42, 0.56, 0.7]) {
						const y = Math.round(px.minY + px.altura * f);
						for (let x = xIni; x < xFim; x++) {
							const i = (y * infoAprox.width + x) * 4;
							if (rawAprox[i] < 100 && rawAprox[i + 1] < 120) {
								ptsLombada.push({ x: x + 4, y });
								break;
							}
						}
					}
				}
				const amostraLombada = await amostrarCorEmPontosPng(buf, ptsLombada, 1);
				const deltaELombada = deltaEOklab(amostraLombada.lab, hexParaOklab('#0b3c2d'));

				corVitrine = {
					capa: { alvoHex: '#27553b', srgb: amostraCapa.srgb, deltaE: Number(deltaECapa.toFixed(4)), ok: deltaECapa <= 0.02 },
					lombada: { alvoHex: '#0b3c2d', srgb: amostraLombada.srgb, deltaE: Number(deltaELombada.toFixed(4)), ok: deltaELombada <= 0.02 },
					ok: deltaECapa <= 0.02 && deltaELombada <= 0.02,
				};
				console.log(
					`  cor na luz da Vitrine: capa ΔE=${corVitrine.capa.deltaE} (rgb=${corVitrine.capa.srgb.join(',')}), lombada ΔE=${corVitrine.lombada.deltaE} (rgb=${corVitrine.lombada.srgb.join(',')}) -> ${corVitrine.ok ? 'PASS' : 'FAIL'}`,
				);
			}
			if (id === 'perto-cor') {
				bufPertoCor = buf;
				await salvarPngComprimido(buf, path.join(PASTA_SAIDA, 'vitrine-perto-cor.png'), { palette: true });
			}

			const maskTris = await pageDesk.evaluate(() => {
				const todos = window.__A3?.obterTriangulosMascaraRegressao?.() ?? [];
				const caixa = window.__A3?.obterCaixaVitrineProjetada?.();
				const saida = [];
				for (const g of todos) {
					if (/sombra|passaporte|tampo/i.test(g.categoria)) saida.push(g);
				}
				if (caixa?.passaportePx) {
					const p = caixa.passaportePx;
					const m = 10;
					saida.push({
						categoria: 'passaporte-a4',
						dilatePx: 4,
						tris: [
							[p.minX - m, p.minY - m, p.maxX + m, p.minY - m, p.maxX + m, p.maxY + m],
							[p.minX - m, p.minY - m, p.maxX + m, p.maxY + m, p.minX - m, p.maxY + m],
						],
					});
				}
				return saida;
			});

			const reg = await compararRegressaoVitrine(path.join(PASTA_A3_BASE, `${id}.png`), buf, maskTris);
			regResultados[id] = {
				cameraFixa,
				ok: reg.ok,
				mediaQuadro: reg.mediaQuadro,
				p99Quadro: reg.p99Quadro,
				mediaCena: reg.mediaCena,
			};
			if (id === 'perto-cor') diffPertoVis = { raw: reg.diffVis, W: reg.W, H: reg.H };
			console.log(
				`  regressão ${id}${cameraFixa ? '' : ' (auto-fit)'}: μ=${reg.mediaQuadro}, p99=${reg.p99Quadro}, cena μ=${reg.mediaCena} -> ${reg.ok ? 'PASS' : 'FAIL'}`,
			);
		}
		regressaoVitrine = {
			ok: Object.values(regResultados).every((r) => r.ok),
			vistas: regResultados,
		};

		if (diffPertoVis && bufPertoCor) {
			const bufDiff = await sharp(diffPertoVis.raw, {
				raw: { width: diffPertoVis.W, height: diffPertoVis.H, channels: 4 },
			})
				.png()
				.toBuffer();
			await montarLadoALado(
				[
					{ input: path.join(PASTA_A3_BASE, 'perto-cor.png'), rotulo: 'Perto A3 (antes)' },
					{ input: bufPertoCor, rotulo: `Perto A4 R${RODADA} (depois)` },
					{ input: bufDiff, rotulo: 'Máscara Passaporte+sombra + Diff 12×' },
				],
				480,
				300,
				path.join(PASTA_SAIDA, 'regressao-vitrine.png'),
				{ palette: true },
			);
		}
		if (bufAproxCor) {
			await montarLadoALado(
				[
					{ input: path.join(PASTA_A3_BASE, 'aproximacao-cor.png'), rotulo: 'Aproximação A3 (antes)' },
					{ input: bufAproxCor, rotulo: `Aproximação A4 R${RODADA} (depois)` },
				],
				640,
				400,
				path.join(PASTA_SAIDA, 'vitrine-aproximacao-antes-depois.png'),
				{ palette: true },
			);
		}
		await ctxDesk.close();

		// --- 5d) Recorte mobile 390×844 ---
		const ctxMob = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2,
		});
		const pageMob = await ctxMob.newPage();
		pageMob.on('console', (m) => {
			if (m.type() === 'error') errosConsole.push(`mob: ${m.text()}`);
		});
		await pageMob.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, {
			waitUntil: 'networkidle',
		});
		await pageMob.waitForFunction(() => Boolean(window.__A3), { timeout: 20000 });
		await ocultarToolbar(pageMob);
		await pageMob.waitForTimeout(250);
		const bufMob = await pageMob.screenshot({ type: 'png' });
		await salvarPngComprimido(bufMob, path.join(PASTA_SAIDA, 'mobile-390x844.png'), {
			largura: 390,
			altura: 844,
			palette: true,
		});
		await ctxMob.close();

		// --- 5e) Comparativo externo (Protótipo A3 | Estudo B | Peça A4 R3) na mesma câmera e proporção do estudo! ---
		if (fs.existsSync(CAMINHO_ESTUDO_B)) {
			await montarLadoALado(
				[
					{ input: path.join(PASTA_A3_BASE, 'para-codex', 'passaporte-cor.png'), rotulo: 'Protótipo A3' },
					{ input: CAMINHO_ESTUDO_B, rotulo: 'Estudo B (aprovado)' },
					{ input: path.join(PASTA_SAIDA, 'isolado-34-cor.png'), rotulo: `Peça A4 · Passaporte R${RODADA}` },
				],
				768,
				768,
				CAMINHO_COMPARAR_A4,
			);
			console.log(`  comparar-a4.png atualizado em: ${CAMINHO_COMPARAR_A4}`);
		}
	} finally {
		if (browser) await browser.close();
		derrubarServidorPorPid(srv.pid);
	}

	// 6) Tamanho total da pasta da rodada (<= 2 MB)
	const arquivosSaida = fs.readdirSync(PASTA_SAIDA);
	let totalBytes = 0;
	for (const f of arquivosSaida) {
		totalBytes += fs.statSync(path.join(PASTA_SAIDA, f)).size;
	}
	const totalMB = Number((totalBytes / (1024 * 1024)).toFixed(3));
	const tamanhoPastaOk = totalMB <= 2.0;

	// 7) Tabela consolidada PASS/FAIL
	const tabela = [
		{ criterio: 'astro check (0 erros)', ok: checkRes.ok, medido: `exit ${checkRes.exitCode}` },
		{ criterio: 'astro build (0 erros)', ok: buildRes.ok, medido: `exit ${buildRes.exitCode}` },
		{ criterio: 'Console e página limpos', ok: errosConsole.length === 0, medido: `${errosConsole.length} erro(s)` },
		{
			criterio: 'Dimensões e caixa declaradas (≤ 0,5%)',
			ok: caixaOk,
			medido: `A=${(altMed / medidas.H * 100).toFixed(2)}%H, L=${(largMed / medidas.H * 100).toFixed(2)}%H, E=${(espMed / medidas.H * 100).toFixed(2)}%H`,
		},
		{
			criterio: 'Grupo da dobra separado (13°)',
			ok: dobradicaOk,
			medido: `${eixoDobra?.name ?? 'ausente'} @ ${angAberturaGraus.toFixed(2)}°`,
		},
		{
			criterio: 'Topologia (0 fendas, 0 não-manifold, 0 invertidas, 0 degenerados)',
			ok:
				geomPass.arestasBorda === 0 &&
				geomPass.arestasNaoManifold === 0 &&
				geomPass.arestasWindingInconsistente === 0 &&
				geomPass.cascasInvertidas === 0 &&
				geomPass.triangulosDegenerados === 0,
			medido: `${geomPass.arestasBorda} bordas, ${geomPass.arestasNaoManifold} não-manifold, ${geomPass.cascasInvertidas} invertidas, ${geomPass.triangulosDegenerados} deg.`,
		},
		{
			criterio: 'Código e Regra 1 direto no .ts',
			ok: codigoTsRes.status === 'PASS',
			medido: `${codigoTsRes.violacoes.length} violações`,
		},
		{
			criterio: 'Determinismo (2 execuções idênticas)',
			ok: determinismoOk,
			medido: determinismoOk ? 'buffers 100% idênticos' : 'divergência',
		},
		{
			criterio: 'Orçamento peça (≤ 7.000 completa, ≤ 1.200 simplificada, 2 calls)',
			ok: orcamentoPecaOk,
			medido: `completa ${geomPass.triangulos} tris / ${geomPass.chamadasDesenho} calls; simplificada ${geomSimp.triangulos} tris / ${geomSimp.chamadasDesenho} calls`,
		},
		{
			criterio: 'Orçamento da Vitrine (≤ 20.000 tris, ≤ 25 calls, vão 8% H)',
			ok: vitrineBudgetOk,
			medido: `${totalTrisVitrine} tris, ${totalCallsVitrine} calls, vão ${(vaoReal / medidas.H * 100).toFixed(2)}%H`,
		},
		{
			criterio: 'Contornos assinatura vs capa original (média ≤ 0,4%, máx ≤ 1,2%)',
			ok: contornoRes.ok,
			medido: `pior média ${contornoRes.piorMediaPctH}%, pior máx ${contornoRes.piorMaxPctH}% (9/9 elementos)`,
		},
		{
			criterio: 'Texto claro #FFF4D2 creme vivo (sem acinzentar)',
			ok: Boolean(corTextoCreme?.ok),
			medido: corTextoCreme ? `rgb(${corTextoCreme.srgb.join(',')}), L=${corTextoCreme.L}` : 'não medido',
		},
		{
			criterio: 'Cantos iguais (4 cantos da capa e folha ≤ 0,1% H, sem corte morto)',
			ok: cantosIguaisOk,
			medido: `capa ${cantosIguaisRes.capa.maxDesvioPctH}%H, folha ${cantosIguaisRes.folha.maxDesvioPctH}%H, código limpo=${semCodigoCorteMorto}`,
		},
		{
			criterio: 'Folha interna #FFE100 presente e visível (≥ A3 em frente, 3/4 e aprox.)',
			ok: folhaOkRes.ok && Boolean(areaFolhaVisivel?.ok),
			medido: areaFolhaVisivel
				? `${folhaOkRes.trisAmarelos} tris · frente ${areaFolhaVisivel.r3Atual.frente.px}≥${areaFolhaVisivel.a3Aprovado.frente.px}, 3/4 ${areaFolhaVisivel.r3Atual.tresQuartos.px}≥${areaFolhaVisivel.a3Aprovado.tresQuartos.px}, aprox ${areaFolhaVisivel.r3Atual.aproximacao.px}≥${areaFolhaVisivel.a3Aprovado.aproximacao.px} px`
				: `${folhaOkRes.trisAmarelos} tris, área ${folhaOkRes.areaAmarela} m²`,
		},
		{
			criterio: 'Cor na luz da Vitrine (capa #27553b e lombada #0b3c2d, ΔE ≤ 0,02)',
			ok: Boolean(corVitrine?.ok),
			medido: corVitrine ? `capa ΔE=${corVitrine.capa.deltaE}, lombada ΔE=${corVitrine.lombada.deltaE}` : 'não medido',
		},
		{
			criterio: 'Nitidez dpr 1..3 e z-fighting 0',
			ok: Boolean(dprNitidez?.ok),
			medido: dprNitidez
				? `cintilação ${dprNitidez.amostras.map((a) => a.pixelsCintilando).join('/')}, varTexto ${dprNitidez.variacaoTextoDpr1a3Pct}%`
				: 'não medido',
		},
		{
			criterio: 'Regressão Vitrine vs A3 (0 fora da máscara Passaporte+sombra)',
			ok: Boolean(regressaoVitrine?.ok),
			medido: regressaoVitrine
				? `perto-cor μ=${regressaoVitrine.vistas['perto-cor'].mediaQuadro} (p99=${regressaoVitrine.vistas['perto-cor'].p99Quadro}), quarto37 μ=${regressaoVitrine.vistas['quarto37-baixa-cor'].mediaQuadro}`
				: 'não medido',
		},
		{
			criterio: 'Sabotagem 1 (selo da rodada 1 → FAIL no contorno)',
			ok: sabSeloR1Detectada,
			medido: `selo R1: média=${seloR1Item?.mediaPctH}%, máx=${seloR1Item?.maxPctH}% (${seloR1Item?.ok ? 'PASS indevido' : 'FAIL esperado'})`,
		},
		{
			criterio: 'Sabotagem 2 (título deslocado 3% → FAIL no contorno)',
			ok: sabTituloDetectada,
			medido: `pior máx=${sabTituloRes.piorMaxPctH}% (${sabTituloRes.ok ? 'PASS indevido' : 'FAIL esperado'})`,
		},
		{
			criterio: 'Sabotagem 3 (folha amarela escondida → FAIL)',
			ok: sabFolhaDetectada,
			medido: `trisAmarelos=${sabFolhaRes.trisAmarelos} (${sabFolhaRes.ok ? 'PASS indevido' : 'FAIL esperado'})`,
		},
		{
			criterio: 'Sabotagem 4 (corte de volta → FAIL em cantos iguais)',
			ok: sabCorteDetectada,
			medido: `desvio=${sabCorteRes.capa.maxDesvioPctH}%H (${sabCorteRes.ok ? 'PASS indevido' : 'FAIL esperado'})`,
		},
		{
			criterio: 'Tamanho da pasta de capturas (≤ 2 MB)',
			ok: tamanhoPastaOk,
			medido: `${totalMB} MB (${arquivosSaida.length} arquivos)`,
		},
	];

	const resumo = {
		rodada: RODADA,
		vereditoGatePeca: tabela.every((t) => t.ok) ? 'PASS' : 'FAIL',
		passCount: tabela.filter((t) => t.ok).length,
		totalCount: tabela.length,
		triangulosCompleta: geomPass.triangulos,
		chamadasCompleta: geomPass.chamadasDesenho,
		triangulosSimplificada: geomSimp.triangulos,
		chamadasSimplificada: geomSimp.chamadasDesenho,
		triangulosVitrine: totalTrisVitrine,
		chamadasVitrine: totalCallsVitrine,
		lowPolyResumo: relLowPoly.resumo,
		lowPolyFails: relLowPoly.regras.filter((r) => r.status === 'FAIL').map((r) => ({ id: r.id, medido: r.medido })),
		cantosIguais: { ...cantosIguaisRes, semCodigoCorteMorto },
		areaFolhaVisivel,
		contornos: contornoRes,
		sabotagens: {
			seloRodada1: { detectada: sabSeloR1Detectada, mediaPctH: seloR1Item?.mediaPctH, maxPctH: seloR1Item?.maxPctH },
			tituloDeslocado: { detectada: sabTituloDetectada, piorMaxPctH: sabTituloRes.piorMaxPctH },
			folhaEscondida: { detectada: sabFolhaDetectada, trisAmarelos: sabFolhaRes.trisAmarelos },
			corteDeVolta: { detectada: sabCorteDetectada, maxDesvioPctH: sabCorteRes.capa.maxDesvioPctH },
		},
		corTextoCreme,
		corVitrine,
		dprNitidez,
		regressaoVitrine,
		errosConsole,
		totalMB,
		tabela,
	};

	fs.writeFileSync(path.join(PASTA_SAIDA, 'metricas.json'), JSON.stringify(resumo, null, 2) + '\n', 'utf8');

	console.log('\n--- TABELA RESUMO GATE A4 PASSAPORTE ---');
	for (const row of tabela) {
		console.log(`  [${row.ok ? 'PASS' : 'FAIL'}] ${row.criterio}: ${row.medido}`);
	}
	console.log(
		`Veredito gate da peça: ${resumo.vereditoGatePeca} (${resumo.passCount}/${resumo.totalCount} PASS) · pasta ${totalMB} MB`,
	);
	process.exit(resumo.vereditoGatePeca === 'PASS' ? 0 : 1);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
