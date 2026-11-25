import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import { avaliarModuloPeca } from '../low-poly/gate.mjs';
import { analisarGeometria } from '../low-poly/geometria.mjs';
import { verificarMaterialECodigo } from '../low-poly/regras-codigo.mjs';
import { verificarDeterminismo } from '../low-poly/determinismo.mjs';
import { deltaEOklab, linearSrgbParaOklab, srgbParaLinear } from '../low-poly/cor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = Number(process.env.PORTA_GATE || 4411);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const _watchdogIpe = setTimeout(() => {
	console.error('[TIMEOUT] Gate A4 Ipê excedeu 5 minutos.');
	process.exit(124);
}, 300_000);
_watchdogIpe.unref();

const SOMENTE_NODE = process.argv.includes('--so-node');
const PULAR_BUILD = process.argv.includes('--sem-build');

const OUT_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'ipe', 'rodada-3');
const A3_REF_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');
const ESTUDO_DIR = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/arvore';
const ARQ_ARVORE_TS = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'arvore.ts');
const COMMIT_R2 = '8e7157f';

fs.mkdirSync(OUT_DIR, { recursive: true });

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

	const [medidas, paleta, utils, vitrine, cameraMod, arvore] = await Promise.all([
		imp('medidas.ts'),
		imp('paleta.ts'),
		imp('geometria-utils.ts'),
		imp('vitrine.ts'),
		imp('camera.ts'),
		imp('pecas/arvore.ts'),
	]);
	return { medidas, paleta, utils, vitrine, cameraMod, arvore };
}

/** Empacota arvore.ts com o bundler do Vite (rolldown, three externo) e roda tools/low-poly/gate.mjs nas 4 partes. */
async function rodarGateLowPolyPartes() {
	const rolldownPath = path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs');
	const { rolldown } = await import(pathToFileURL(rolldownPath).href);
	const cacheBase = path.join(ROOT_DIR, 'node_modules', '.cache');
	fs.mkdirSync(cacheBase, { recursive: true });
	const tmpDir = fs.mkdtempSync(path.join(cacheBase, 'a4-ipe-gate-'));

	try {
		const bundlePath = path.join(tmpDir, 'arvore.bundle.mjs');
		const build = await rolldown({
			input: ARQ_ARVORE_TS,
			external: ['three'],
		});
		await build.write({
			file: bundlePath,
			format: 'esm',
		});
		await build.close();

		const partesDef = [
			{ chave: 'tronco', fichaExp: 'fichaTronco', criarExp: 'criarPecaTronco' },
			{ chave: 'copa-g', fichaExp: 'fichaCopaG', criarExp: 'criarPecaCopaG' },
			{ chave: 'copa-p-b', fichaExp: 'fichaCopaPB', criarExp: 'criarPecaCopaPB' },
			{ chave: 'copa-p-c', fichaExp: 'fichaCopaPC', criarExp: 'criarPecaCopaPC' },
		];

		const resultados = [];
		for (const p of partesDef) {
			const wrapPath = path.join(tmpDir, `${p.chave}.mjs`);
			fs.writeFileSync(
				wrapPath,
				[
					`import { paleta, ${p.fichaExp} as ficha, ${p.criarExp} as criarPeca } from './arvore.bundle.mjs';`,
					`export const semente = ficha.id;`,
					`export { ficha, paleta, criarPeca };`,
				].join('\n'),
				'utf8',
			);
			const rel = await avaliarModuloPeca(wrapPath, { gerarPngs: false });
			const { silhuetasPng: _sil, ...limpo } = rel;
			resultados.push({ chave: p.chave, ...limpo });
		}
		return resultados;
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
}

/** Carrega a peça de um commit anterior (ex.: R2 8e7157f) para provar que ela reprova nas conferências novas. */
async function carregarModuloCommit(commitHash) {
	const gitRes = spawnSync('git', ['show', `${commitHash}:src/scripts/prototipo-a3/pecas/arvore.ts`], {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		maxBuffer: 5 * 1024 * 1024,
	});
	if (gitRes.status !== 0 || !gitRes.stdout) {
		return null;
	}
	const rolldownPath = path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs');
	const { rolldown } = await import(pathToFileURL(rolldownPath).href);
	const cacheBase = path.join(ROOT_DIR, 'node_modules', '.cache');
	fs.mkdirSync(cacheBase, { recursive: true });
	const tmpDir = fs.mkdtempSync(path.join(cacheBase, `a4-ipe-${commitHash}-`));

	try {
		const pecasDir = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3');
		const srcAjustado = gitRes.stdout
			.replace(/from '\.\.\/medidas'/g, `from ${JSON.stringify(path.join(pecasDir, 'medidas.ts'))}`)
			.replace(/from '\.\.\/paleta'/g, `from ${JSON.stringify(path.join(pecasDir, 'paleta.ts'))}`)
			.replace(/from '\.\.\/geometria-utils'/g, `from ${JSON.stringify(path.join(pecasDir, 'geometria-utils.ts'))}`);
		const inPath = path.join(tmpDir, 'arvore-hist.ts');
		const outPath = path.join(tmpDir, 'arvore-hist.mjs');
		fs.writeFileSync(inPath, srcAjustado, 'utf8');

		const build = await rolldown({ input: inPath, external: ['three'] });
		await build.write({ file: outPath, format: 'esm' });
		await build.close();

		const mod = await import(pathToFileURL(outPath).href);
		return { mod, cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }) };
	} catch (err) {
		fs.rmSync(tmpDir, { recursive: true, force: true });
		throw err;
	}
}

function extrairTriangulosMundo(obj) {
	obj.updateMatrixWorld(true);
	const tris = [];
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const n = new THREE.Vector3();
	let minX = Infinity, minY = Infinity, minZ = Infinity;
	let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

	const instMat = new THREE.Matrix4();
	const worldMat = new THREE.Matrix4();
	const extrairComMat = (pos, idx, mat) => {
		const total = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const inv = mat.determinant() < 0;

		for (let t = 0; t < total; t++) {
			const i0 = idx ? idx.getX(t * 3) : t * 3;
			const i1 = idx ? idx.getX(t * 3 + (inv ? 2 : 1)) : t * 3 + (inv ? 2 : 1);
			const i2 = idx ? idx.getX(t * 3 + (inv ? 1 : 2)) : t * 3 + (inv ? 1 : 2);
			v0.fromBufferAttribute(pos, i0).applyMatrix4(mat);
			v1.fromBufferAttribute(pos, i1).applyMatrix4(mat);
			v2.fromBufferAttribute(pos, i2).applyMatrix4(mat);
			e1.subVectors(v1, v0);
			e2.subVectors(v2, v0);
			n.crossVectors(e1, e2);
			const nl = n.length();
			if (nl <= 1e-12) continue;
			n.divideScalar(nl);
			const tMinX = Math.min(v0.x, v1.x, v2.x), tMaxX = Math.max(v0.x, v1.x, v2.x);
			const tMinY = Math.min(v0.y, v1.y, v2.y), tMaxY = Math.max(v0.y, v1.y, v2.y);
			const tMinZ = Math.min(v0.z, v1.z, v2.z), tMaxZ = Math.max(v0.z, v1.z, v2.z);
			if (tMinX < minX) minX = tMinX;
			if (tMinY < minY) minY = tMinY;
			if (tMinZ < minZ) minZ = tMinZ;
			if (tMaxX > maxX) maxX = tMaxX;
			if (tMaxY > maxY) maxY = tMaxY;
			if (tMaxZ > maxZ) maxZ = tMaxZ;
			tris.push({
				a: [v0.x, v0.y, v0.z],
				b: [v1.x, v1.y, v1.z],
				c: [v2.x, v2.y, v2.z],
				n: [n.x, n.y, n.z],
				d: n.x * v0.x + n.y * v0.y + n.z * v0.z,
				minX: tMinX, minY: tMinY, minZ: tMinZ,
				maxX: tMaxX, maxY: tMaxY, maxZ: tMaxZ,
			});
		}
	};

	obj.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		const idx = no.geometry.getIndex();
		if (no.isInstancedMesh) {
			for (let k = 0; k < no.count; k++) {
				no.getMatrixAt(k, instMat);
				worldMat.multiplyMatrices(no.matrixWorld, instMat);
				extrairComMat(pos, idx, worldMat);
			}
			return;
		}
		extrairComMat(pos, idx, no.matrixWorld);
	});
	return { tris, box: [minX, minY, minZ, maxX, maxY, maxZ] };
}

function pontoDentroMalha(pt, malha) {
	const [px, py, pz] = pt;
	if (
		px < malha.box[0] || px > malha.box[3] ||
		py < malha.box[1] || py > malha.box[4] ||
		pz < malha.box[2] || pz > malha.box[5]
	) {
		return false;
	}
	const dx = 0.9961947, dy = 0.052336, dz = 0.0697565;
	let hits = 0;
	for (const tri of malha.tris) {
		if (tri.maxX < px) continue;
		const e1x = tri.b[0] - tri.a[0], e1y = tri.b[1] - tri.a[1], e1z = tri.b[2] - tri.a[2];
		const e2x = tri.c[0] - tri.a[0], e2y = tri.c[1] - tri.a[1], e2z = tri.c[2] - tri.a[2];
		const hx = dy * e2z - dz * e2y;
		const hy = dz * e2x - dx * e2z;
		const hz = dx * e2y - dy * e2x;
		const det = e1x * hx + e1y * hy + e1z * hz;
		if (Math.abs(det) < 1e-11) continue;
		const invDet = 1 / det;
		const sx = px - tri.a[0], sy = py - tri.a[1], sz = pz - tri.a[2];
		const u = invDet * (sx * hx + sy * hy + sz * hz);
		if (u < 0 || u > 1) continue;
		const qx = sy * e1z - sz * e1y;
		const qy = sz * e1x - sx * e1z;
		const qz = sx * e1y - sy * e1x;
		const v = invDet * (dx * qx + dy * qy + dz * qz);
		if (v < 0 || u + v > 1) continue;
		const t = invDet * (e2x * qx + e2y * qy + e2z * qz);
		if (t > 1e-5) hits++;
	}
	return (hits & 1) === 1;
}

/** Verifica se cada uma das 3 copas possui vértices do tronco/galho afundados em seu interior. */
function validarGalhosDentroDasCopas(partes, H) {
	const vertsTronco = [];
	const posAttr = partes.tronco.geometry.attributes.position;
	const vTmp = new THREE.Vector3();
	partes.tronco.updateMatrixWorld(true);
	for (let i = 0; i < posAttr.count; i++) {
		vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(partes.tronco.matrixWorld);
		vertsTronco.push([vTmp.x, vTmp.y, vTmp.z]);
	}

	const copas = [
		{ nome: 'copa-a', mesh: partes.copaA },
		{ nome: 'copa-b', mesh: partes.copaB },
		{ nome: 'copa-c', mesh: partes.copaC },
	];

	const detalhes = [];
	for (const c of copas) {
		const mCopa = extrairTriangulosMundo(c.mesh);
		let vertsDentro = 0;
		let yMaxDentro = -Infinity;
		for (const p of vertsTronco) {
			if (pontoDentroMalha(p, mCopa)) {
				vertsDentro++;
				if (p[1] > yMaxDentro) yMaxDentro = p[1];
			}
		}
		const penetracaoFracH = vertsDentro > 0 ? (yMaxDentro - mCopa.box[1]) / H : 0;
		detalhes.push({
			nome: c.nome,
			vertsDentro,
			penetracaoFracH: Number(penetracaoFracH.toFixed(4)),
			ok: vertsDentro >= 3 && penetracaoFracH >= 0.02,
		});
	}
	return {
		ok: detalhes.every((d) => d.ok),
		detalhes,
	};
}

/** Mede fração de #FFE100 sobre a área visível da copa (<= 14%) e 3D da copa (<= 14%). */
function validarFracaoAcentoCopa(partes, acentoHex, renderEstudo = null) {
	const cAlvo = new THREE.Color(acentoHex);
	const labAlvo = linearSrgbParaOklab(cAlvo.r, cAlvo.g, cAlvo.b);
	let areaCopa = 0;
	let areaAcento = 0;
	let trisAcento = 0;
	let trisCopa = 0;

	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const cr = new THREE.Vector3();

	for (const mesh of [partes.copaA, partes.copaB, partes.copaC]) {
		const pos = mesh.geometry.attributes.position;
		const col = mesh.geometry.attributes.color;
		const total = Math.floor(pos.count / 3);
		for (let t = 0; t < total; t++) {
			const i0 = t * 3;
			v0.fromBufferAttribute(pos, i0);
			v1.fromBufferAttribute(pos, i0 + 1);
			v2.fromBufferAttribute(pos, i0 + 2);
			e1.subVectors(v1, v0);
			e2.subVectors(v2, v0);
			const area = 0.5 * cr.crossVectors(e1, e2).length();
			areaCopa += area;
			trisCopa++;

			const lab = linearSrgbParaOklab(col.getX(i0), col.getY(i0), col.getZ(i0));
			if (deltaEOklab(lab, labAlvo) <= 0.015) {
				areaAcento += area;
				trisAcento++;
			}
		}
	}

	const pctAreaCopa3D = areaCopa > 0 ? (areaAcento / areaCopa) * 100 : 0;
	let pctVisivelCopa = pctAreaCopa3D;
	if (renderEstudo) {
		pctVisivelCopa = renderEstudo.pxCopa > 0 ? (renderEstudo.pxAcento / renderEstudo.pxCopa) * 100 : 0;
	}
	return {
		ok: pctVisivelCopa > 1.0 && pctVisivelCopa <= 14.0 && pctAreaCopa3D <= 14.0,
		pctVisivelCopa: Number(pctVisivelCopa.toFixed(2)),
		pctAreaCopa3D: Number(pctAreaCopa3D.toFixed(2)),
		trisAcento,
		trisCopa,
		limiteMaxPct: 14.0,
	};
}

// ==================== REFERÊNCIA DO ESTUDO + RASTERIZADOR UNIVERSAL ====================

function pontoNoPoligono2D(u, v, poly) {
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [xi, yi] = poly[i];
		const [xj, yj] = poly[j];
		if ((yi > v) !== (yj > v) && u < ((xj - xi) * (v - yi)) / (yj - yi + 1e-12) + xi) {
			inside = !inside;
		}
	}
	return inside;
}

/** Extrai as máscaras e luminância da barriga de referência de estudo-b.png numa grade canônica. */
function carregarReferenciaEstudo(estudoPath, gridH = 512) {
	const p = PNG.sync.read(fs.readFileSync(estudoPath));
	const W = p.width, Hpx = p.height;
	let minX = W, maxX = 0, minY = Hpx, maxY = 0;
	const rawTree = new Uint8Array(W * Hpx);
	const lumsBarriga = [];
	for (let y = 0; y < Hpx; y++) {
		for (let x = 0; x < W; x++) {
			const i = (y * W + x) * 4;
			const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2];
			const sat = Math.max(r, g, b) - Math.min(r, g, b);
			const lum = (r + g + b) / 3;
			if ((lum < 238 && sat > 18) || lum < 185) {
				rawTree[y * W + x] = 1;
				if (x < minX) minX = x; if (x > maxX) maxX = x;
				if (y < minY) minY = y; if (y > maxY) maxY = y;
				// Verde-mata da barriga no estudo (g dominante escuro, longe do oliva)
				if (g > r + 10 && g > b + 5 && g < 110 && r < 80 && b < 75) {
					lumsBarriga.push(0.2126 * (r / 255) + 0.7152 * (g / 255) + 0.0722 * (b / 255));
				}
			}
		}
	}
	lumsBarriga.sort((a, b) => a - b);
	const lumBarrigaEstudo = lumsBarriga.length > 0 ? lumsBarriga[Math.floor(lumsBarriga.length * 0.5)] : 0.271;

	const tw = maxX - minX;
	const th = maxY - minY;

	const polyCopaA = [
		[0.262, 0.788], [0.335, 0.920], [0.548, 0.992], [0.804, 1.005],
		[0.986, 0.892], [0.964, 0.822], [1.005, 0.734], [0.834, 0.684],
		[0.788, 0.648], [0.692, 0.638], [0.608, 0.638], [0.494, 0.656],
		[0.440, 0.690], [0.355, 0.735],
	];
	const polyCopaB = [
		[-0.005, 0.655], [0.050, 0.772], [0.192, 0.836], [0.295, 0.828],
		[0.345, 0.740], [0.450, 0.685], [0.488, 0.635], [0.320, 0.560],
		[0.145, 0.573], [0.098, 0.618],
	];

	const S = gridH;
	const alvoH = Math.round(S * 0.86);
	const scale = alvoH / th;
	const baseY = Math.round(S * 0.93);
	const centroX = S * 0.5;
	const origCentroX = (minX + maxX) * 0.5;

	const maskTree = new Uint8Array(S * S);
	const maskA = new Uint8Array(S * S);
	const maskB = new Uint8Array(S * S);
	const maskT = new Uint8Array(S * S);

	for (let gy = 0; gy < S; gy++) {
		const sy = Math.round(maxY - (baseY - gy) / scale);
		if (sy < minY || sy > maxY) continue;
		const v = (maxY - sy) / th;
		for (let gx = 0; gx < S; gx++) {
			const sx = Math.round(origCentroX + (gx - centroX) / scale);
			if (sx < minX || sx > maxX) continue;
			const idxOrig = sy * W + sx;
			if (!rawTree[idxOrig]) continue;
			const u = (sx - minX) / tw;
			const i = idxOrig * 4;
			const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2];
			const isBrown = v < 0.68 && u > 0.06 && (r - g > 14) && (r - b > 26) && g < 165;
			const idxG = gy * S + gx;
			maskTree[idxG] = 1;
			if (isBrown) maskT[idxG] = 1;
			else if (pontoNoPoligono2D(u, v, polyCopaA)) maskA[idxG] = 1;
			else if (pontoNoPoligono2D(u, v, polyCopaB)) maskB[idxG] = 1;
		}
	}

	return { S, alvoH, baseY, centroX, ratioWH: tw / th, lumBarrigaEstudo, maskTree, maskA, maskB, maskT };
}

/**
 * Software-rasteriza com z-buffer as 4 partes da árvore em QUALQUER câmera (estudo isolado ou aproximação/perto da Vitrine),
 * alinhando escala vertical e base com a grade canônica de estudo-b.png (sem vizinhos)!
 */
function rasterizarArvoreNaCamera(partes, cam, ref, paletaV0) {
	const S = ref.S;
	const asp = cam.aspect;

	const cAcento = new THREE.Color(paletaV0.acento);
	const labAc = linearSrgbParaOklab(cAcento.r, cAcento.g, cAcento.b);
	const labsMata = paletaV0.passaporteMata.map((hx) => {
		const c = new THREE.Color(hx);
		return linearSrgbParaOklab(c.r, c.g, c.b);
	});
	const labsAmarelo = [paletaV0.acento, paletaV0.melMadeira[0], paletaV0.melMadeira[1]].map((hx) => {
		const c = new THREE.Color(hx);
		return linearSrgbParaOklab(c.r, c.g, c.b);
	});

	const entradas = [
		{ id: 1, mesh: partes.tronco },
		{ id: 2, mesh: partes.copaA },
		{ id: 3, mesh: partes.copaB },
		{ id: 4, mesh: partes.copaC },
	];

	const trisProj = [];
	let minIsoX = Infinity, maxIsoX = -Infinity, minIsoY = Infinity, maxIsoY = -Infinity;
	const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
	const w0v = new THREE.Vector3(), w1v = new THREE.Vector3(), w2v = new THREE.Vector3();
	const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nW = new THREE.Vector3();

	for (const ent of entradas) {
		ent.mesh.updateMatrixWorld(true);
		const pos = ent.mesh.geometry.attributes.position;
		const col = ent.mesh.geometry.attributes.color;
		const mat = ent.mesh.matrixWorld;
		const total = Math.floor(pos.count / 3);
		for (let t = 0; t < total; t++) {
			const i0 = t * 3;
			w0v.fromBufferAttribute(pos, i0).applyMatrix4(mat);
			w1v.fromBufferAttribute(pos, i0 + 1).applyMatrix4(mat);
			w2v.fromBufferAttribute(pos, i0 + 2).applyMatrix4(mat);
			e1.subVectors(w1v, w0v);
			e2.subVectors(w2v, w0v);
			nW.crossVectors(e1, e2).normalize();

			v0.copy(w0v).project(cam);
			v1.copy(w1v).project(cam);
			v2.copy(w2v).project(cam);

			const p0 = [v0.x * asp, v0.y, v0.z];
			const p1 = [v1.x * asp, v1.y, v1.z];
			const p2 = [v2.x * asp, v2.y, v2.z];
			for (const p of [p0, p1, p2]) {
				if (p[0] < minIsoX) minIsoX = p[0];
				if (p[0] > maxIsoX) maxIsoX = p[0];
				if (p[1] < minIsoY) minIsoY = p[1];
				if (p[1] > maxIsoY) maxIsoY = p[1];
			}

			let ehAcento = 0;
			let ehMata = 0;
			let ehAmarelo = 0;
			let corLin = [0.5, 0.5, 0.5];
			if (col) {
				corLin = [col.getX(i0), col.getY(i0), col.getZ(i0)];
				const lab = linearSrgbParaOklab(corLin[0], corLin[1], corLin[2]);
				if (deltaEOklab(lab, labAc) <= 0.02) ehAcento = 1;
				for (const lm of labsMata) {
					if (deltaEOklab(lab, lm) <= 0.03) { ehMata = 1; break; }
				}
				for (const la of labsAmarelo) {
					if (deltaEOklab(lab, la) <= 0.025) { ehAmarelo = 1; break; }
				}
			}
			trisProj.push({
				id: ent.id,
				ehAcento,
				ehMata,
				ehAmarelo,
				corLin,
				normalW: [nW.x, nW.y, nW.z],
				w0: [w0v.x, w0v.y, w0v.z],
				w1: [w1v.x, w1v.y, w1v.z],
				w2: [w2v.x, w2v.y, w2v.z],
				p0, p1, p2,
			});
		}
	}

	const isoH = maxIsoY - minIsoY;
	const isoMidX = (minIsoX + maxIsoX) * 0.5;
	const sc = ref.alvoH / isoH;
	const toGrid = (p) => [
		ref.centroX + (p[0] - isoMidX) * sc,
		ref.baseY - (p[1] - minIsoY) * sc,
		p[2],
	];

	const zBuf = new Float32Array(S * S).fill(Infinity);
	const idBuf = new Uint8Array(S * S);
	const triIdxBuf = new Int32Array(S * S).fill(-1);
	const acBuf = new Uint8Array(S * S);
	const mataBuf = new Uint8Array(S * S);
	const amBuf = new Uint8Array(S * S);
	const worldPosBuf = new Float32Array(S * S * 3);

	for (let ti = 0; ti < trisProj.length; ti++) {
		const tr = trisProj[ti];
		const a = toGrid(tr.p0), b = toGrid(tr.p1), c = toGrid(tr.p2);
		const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
		if (Math.abs(area) < 1e-4) continue;
		const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
		const maxX = Math.min(S - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
		const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
		const maxY = Math.min(S - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
		const inv = 1 / area;
		for (let y = minY; y <= maxY; y++) {
			const py = y + 0.5;
			const row = y * S;
			for (let x = minX; x <= maxX; x++) {
				const px = x + 0.5;
				const bw0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) * inv;
				const bw1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) * inv;
				const bw2 = 1 - bw0 - bw1;
				if (bw0 >= -1e-4 && bw1 >= -1e-4 && bw2 >= -1e-4) {
					const z = bw0 * a[2] + bw1 * b[2] + bw2 * c[2];
					const idx = row + x;
					if (z < zBuf[idx]) {
						zBuf[idx] = z;
						idBuf[idx] = tr.id;
						triIdxBuf[idx] = ti;
						acBuf[idx] = tr.ehAcento;
						mataBuf[idx] = tr.ehMata;
						amBuf[idx] = tr.ehAmarelo;
						const off = idx * 3;
						worldPosBuf[off] = bw0 * tr.w0[0] + bw1 * tr.w1[0] + bw2 * tr.w2[0];
						worldPosBuf[off + 1] = bw0 * tr.w0[1] + bw1 * tr.w1[1] + bw2 * tr.w2[1];
						worldPosBuf[off + 2] = bw0 * tr.w0[2] + bw1 * tr.w1[2] + bw2 * tr.w2[2];
					}
				}
			}
		}
	}

	const maskTree = new Uint8Array(S * S);
	const maskA = new Uint8Array(S * S);
	const maskB = new Uint8Array(S * S);
	const maskT = new Uint8Array(S * S);
	let pxCopa = 0, pxAcento = 0;

	for (let i = 0; i < S * S; i++) {
		const id = idBuf[i];
		if (!id) continue;
		maskTree[i] = 1;
		if (id === 1) maskT[i] = 1;
		else {
			pxCopa++;
			if (acBuf[i]) pxAcento++;
			if (id === 2) maskA[i] = 1;
			else if (id === 3) maskB[i] = 1;
		}
	}

	return {
		S, maskTree, maskA, maskB, maskT, idBuf, triIdxBuf, mataBuf, amBuf, worldPosBuf, trisProj,
		pxCopa, pxAcento, ratioWH: (maxIsoX - minIsoX) / isoH,
	};
}

function criarCameraIsolada(partes, azGraus, elGraus = 20, fov = 34) {
	const DEG = Math.PI / 180;
	const az = azGraus * DEG, el = elGraus * DEG;
	const dir = new THREE.Vector3(
		Math.sin(az) * Math.cos(el),
		Math.sin(el),
		Math.cos(az) * Math.cos(el),
	).normalize();

	const caixa = new THREE.Box3();
	for (const m of [partes.tronco, partes.copaA, partes.copaB, partes.copaC]) {
		m.updateMatrixWorld(true);
		caixa.expandByObject(m);
	}
	const centro = caixa.getCenter(new THREE.Vector3());

	const up = new THREE.Vector3(0, 1, 0);
	const eixoX = new THREE.Vector3().crossVectors(up, dir).normalize();
	const eixoY = new THREE.Vector3().crossVectors(dir, eixoX).normalize();
	const tanV = Math.tan(fov * 0.5 * DEG);
	let dist = 0.5;
	const rel = new THREE.Vector3();
	for (const x of [caixa.min.x, caixa.max.x]) {
		for (const y of [caixa.min.y, caixa.max.y]) {
			for (const z of [caixa.min.z, caixa.max.z]) {
				rel.set(x - centro.x, y - centro.y, z - centro.z);
				const px = Math.abs(rel.dot(eixoX));
				const py = Math.abs(rel.dot(eixoY));
				const pz = rel.dot(dir);
				dist = Math.max(dist, pz + px / (tanV * 0.8), pz + py / (tanV * 0.8));
			}
		}
	}

	const cam = new THREE.PerspectiveCamera(fov, 1, 0.02, 20);
	cam.position.copy(centro).addScaledVector(dir, dist);
	cam.lookAt(centro);
	cam.updateMatrixWorld(true);
	cam.updateProjectionMatrix();
	return cam;
}

function criarCameraVitrine(vitRef, cameraMod, nomeCam, w = 1440, hPx = 900) {
	vitRef.raiz.updateMatrixWorld(true);
	const boxVitPass = new THREE.Box3().setFromObject(vitRef.raiz);
	const boxPass = new THREE.Box3().setFromObject(vitRef.passaportePivo);
	const pose = cameraMod.calcularPoseCamera(nomeCam, {
		larguraPx: w,
		alturaPx: hPx,
		yTopoBase: vitRef.yTopoBase,
		yTopoVidro: vitRef.yTopoVidro,
		caixaVitrineComPassaporte: boxVitPass,
		caixaPassaporte: boxPass,
		giroGraus: 12,
	});
	const cam = new THREE.PerspectiveCamera(pose.fov, w / hPx, 0.05, 45);
	cam.position.copy(pose.posicao);
	cam.lookAt(pose.alvo);
	cam.updateMatrixWorld(true);
	cam.updateProjectionMatrix();
	return cam;
}

function calcularIoU(mA, mB) {
	let inter = 0, uni = 0;
	for (let i = 0; i < mA.length; i++) {
		const a = mA[i] ? 1 : 0;
		const b = mB[i] ? 1 : 0;
		if (a && b) inter++;
		if (a || b) uni++;
	}
	return uni > 0 ? inter / uni : 0;
}

function renderSobreposicaoRGBA(S, mRef, mPeca) {
	const out = Buffer.alloc(S * S * 4);
	for (let i = 0; i < S * S; i++) {
		const o = i * 4;
		const r = mRef[i] ? 1 : 0;
		const p = mPeca[i] ? 1 : 0;
		if (r && p) {
			out[o] = 46; out[o + 1] = 158; out[o + 2] = 88;
		} else if (r) {
			out[o] = 56; out[o + 1] = 124; out[o + 2] = 212;
		} else if (p) {
			out[o] = 224; out[o + 1] = 74; out[o + 2] = 68;
		} else {
			out[o] = 250; out[o + 1] = 250; out[o + 2] = 248;
		}
		out[o + 3] = 255;
	}
	return out;
}

/** Mede se Copas A e B se encostam na projeção 2D (pixels de fronteira direta entre maskA e maskB). */
function medirContatoAB(S, maskA, maskB) {
	let contatoPx = 0;
	for (let y = 1; y < S - 1; y++) {
		const row = y * S;
		for (let x = 1; x < S - 1; x++) {
			if (!maskA[row + x]) continue;
			if (
				maskB[row + x - 1] || maskB[row + x + 1] ||
				maskB[row - S + x] || maskB[row + S + x] ||
				maskB[row - S + x - 1] || maskB[row - S + x + 1] ||
				maskB[row + S + x - 1] || maskB[row + S + x + 1]
			) {
				contatoPx++;
			}
		}
	}
	return contatoPx;
}

/** Mede razão W/H 3D da Copa A perpendicular à direção de visualização da câmera. */
function medirRazaoCopaA3D(copaA, cam) {
	copaA.updateMatrixWorld(true);
	const box = new THREE.Box3().setFromObject(copaA);
	const cen = box.getCenter(new THREE.Vector3());
	const dir = cam.position.clone().sub(cen);
	dir.y = 0;
	dir.normalize();
	const rx = dir.z, rz = -dir.x; // vetor horizontal à direita da câmera
	const pos = copaA.geometry.attributes.position;
	const vTmp = new THREE.Vector3();
	let minR = Infinity, maxR = -Infinity, minY = Infinity, maxY = -Infinity;
	for (let i = 0; i < pos.count; i++) {
		vTmp.fromBufferAttribute(pos, i).applyMatrix4(copaA.matrixWorld);
		const pr = vTmp.x * rx + vTmp.z * rz;
		if (pr < minR) minR = pr; if (pr > maxR) maxR = pr;
		if (vTmp.y < minY) minY = vTmp.y; if (vTmp.y > maxY) maxY = vTmp.y;
	}
	return Number(((maxR - minR) / (maxY - minY)).toFixed(3));
}

/**
 * Avalia vista do estudo (R3 exige não perder R2 + subir tronco):
 * - IoU inteira >= 0,90; Copa A >= 0,90; Copa B >= 0,90; Tronco >= 0,82
 * - Copa A W/H em [2,1..2,7]; vão de céu; variação da barriga >= 3,0×
 */
function avaliarConferenciaEstudo(partes, ref, paletaV0, azEstudo) {
	const cam = criarCameraIsolada(partes, azEstudo, 20, 34);
	const rend = rasterizarArvoreNaCamera(partes, cam, ref, paletaV0);

	const iouInteira = Number(calcularIoU(ref.maskTree, rend.maskTree).toFixed(4));
	const iouCopaA = Number(calcularIoU(ref.maskA, rend.maskA).toFixed(4));
	const iouCopaB = Number(calcularIoU(ref.maskB, rend.maskB).toFixed(4));
	const iouTronco = Number(calcularIoU(ref.maskT, rend.maskT).toFixed(4));
	const iouOk = iouInteira >= 0.90 && iouCopaA >= 0.90 && iouCopaB >= 0.90 && iouTronco >= 0.82;

	const razaoCopaA = medirRazaoCopaA3D(partes.copaA, cam);
	const razaoCopaAOk = razaoCopaA >= 2.1 && razaoCopaA <= 2.7;

	// Vão de céu entre os galhos
	const S = rend.S;
	let linhasComVao = 0, maxLargVaoPx = 0;
	for (let v = 0.42; v <= 0.55; v += 0.005) {
		const y = Math.round(ref.baseY - v * ref.alvoH);
		if (y < 0 || y >= S) continue;
		let minTx = S, maxTx = -1;
		for (let x = 0; x < S; x++) {
			if (rend.maskT[y * S + x]) {
				if (x < minTx) minTx = x;
				if (x > maxTx) maxTx = x;
			}
		}
		if (maxTx - minTx < 15) continue;
		let curGap = 0, bestGap = 0;
		for (let x = minTx + 1; x < maxTx; x++) {
			if (!rend.maskTree[y * S + x]) {
				curGap++;
				if (curGap > bestGap) bestGap = curGap;
			} else {
				curGap = 0;
			}
		}
		if (bestGap >= 10) linhasComVao++;
		if (bestGap > maxLargVaoPx) maxLargVaoPx = bestGap;
	}
	const vaoCeuOk = linhasComVao >= 8 && maxLargVaoPx >= 18;

	// Variação da barriga verde-mata no miolo (10–90%)
	let minAx = S, maxAx = -1;
	for (let y = 0; y < S; y++) {
		for (let x = 0; x < S; x++) {
			if (rend.maskA[y * S + x]) {
				if (x < minAx) minAx = x;
				if (x > maxAx) maxAx = x;
			}
		}
	}
	const largAx = Math.max(1, maxAx - minAx);
	const alturasBarriga = [];
	const xIni = Math.round(minAx + largAx * 0.10);
	const xFim = Math.round(maxAx - largAx * 0.10);
	for (let x = xIni; x <= xFim; x += 2) {
		let hMata = 0, temA = false;
		for (let y = 0; y < S; y++) {
			const idx = y * S + x;
			if (rend.idBuf[idx] === 2) {
				temA = true;
				if (rend.mataBuf[idx]) hMata++;
			}
		}
		if (temA) alturasBarriga.push(hMata);
	}
	const ord = [...alturasBarriga].sort((a, b) => a - b);
	const pFino = ord.length > 0 ? Math.max(1, ord[Math.floor(ord.length * 0.08)]) : 1;
	const pGrosso = ord.length > 0 ? ord[Math.floor(ord.length * 0.95)] : 0;
	const razaoBarriga = Number((pGrosso / pFino).toFixed(2));
	const barrigaOk = razaoBarriga >= 3.0 && pGrosso >= 12;

	return {
		ok: iouOk && razaoCopaAOk && vaoCeuOk && barrigaOk,
		azEstudo,
		iou: { ok: iouOk, inteira: iouInteira, copaA: iouCopaA, copaB: iouCopaB, tronco: iouTronco },
		copaAProporcao: { ok: razaoCopaAOk, largSobreAlt3D: razaoCopaA, faixa: [2.1, 2.7] },
		vaoCeu: { ok: vaoCeuOk, linhasComVao, maxLargVaoPx },
		barriga: { ok: barrigaOk, finoPx: pFino, grossoPx: pGrosso, razao: razaoBarriga, minRazao: 3.0 },
		rend,
	};
}

/**
 * CONFERÊNCIA 1 (R3): na aproximação e no perto da Vitrine (máscara só da árvore, sem vizinhos):
 * - IoU inteira >= 0,85 contra estudo-b.png
 * - Copa principal W/H entre 2,0 e 2,7
 * - Copas A e B encostando como no estudo
 */
function avaliarConferenciaVitrine(partesOriginais, vitRef, cameraMod, ref, paletaV0) {
	// Clona partes e posiciona EXATAMENTE como a Vitrine posiciona a árvore (ARVORE_POS_FRAC)
	vitRef.raiz.updateMatrixWorld(true);
	const posMundo = vitRef.arvore.getWorldPosition(new THREE.Vector3());
	const rotY = vitRef.arvore.rotation.y;

	const clonarEmVitrine = () => {
		const grp = new THREE.Group();
		grp.position.copy(posMundo);
		grp.rotation.y = rotY;
		const p = {
			tronco: partesOriginais.tronco.clone(),
			copaA: partesOriginais.copaA.clone(),
			copaB: partesOriginais.copaB.clone(),
			copaC: partesOriginais.copaC.clone(),
		};
		grp.add(p.tronco, p.copaA, p.copaB, p.copaC);
		grp.updateMatrixWorld(true);
		return p;
	};

	const partesVit = clonarEmVitrine();
	const contatoRef = medirContatoAB(ref.S, ref.maskA, ref.maskB);
	const minContatoExigido = Math.max(20, Math.round(contatoRef * 0.45));

	const avaliarUma = (nomeCam) => {
		const cam = criarCameraVitrine(vitRef, cameraMod, nomeCam, 1440, 900);
		const rend = rasterizarArvoreNaCamera(partesVit, cam, ref, paletaV0);
		const iouInteira = Number(calcularIoU(ref.maskTree, rend.maskTree).toFixed(4));
		const iouCopaA = Number(calcularIoU(ref.maskA, rend.maskA).toFixed(4));
		const iouCopaB = Number(calcularIoU(ref.maskB, rend.maskB).toFixed(4));
		const iouTronco = Number(calcularIoU(ref.maskT, rend.maskT).toFixed(4));
		const whCopaA = medirRazaoCopaA3D(partesVit.copaA, cam);
		const contatoABPx = medirContatoAB(rend.S, rend.maskA, rend.maskB);
		const ok = iouInteira >= 0.85 && whCopaA >= 2.0 && whCopaA <= 2.7 && contatoABPx >= minContatoExigido;
		return {
			ok,
			iouInteira,
			iouCopaA,
			iouCopaB,
			iouTronco,
			whCopaA,
			contatoABPx,
			minContatoExigido,
			rend,
		};
	};

	const aproximacao = avaliarUma('aproximacao');
	const perto = avaliarUma('perto');
	return {
		ok: aproximacao.ok && perto.ok,
		contatoRefPx: contatoRef,
		aproximacao,
		perto,
		partesVit,
	};
}

/**
 * CONFERÊNCIA 2 (R3): fração da área amarela visível da copa que recebe sombra do Passaporte.
 * Meta: <= 10%.
 */
function avaliarSombraPassaporteGeometrica(rendVitrine, vitRef, dirSol) {
	vitRef.raiz.updateMatrixWorld(true);
	const raycaster = new THREE.Raycaster();
	const S = rendVitrine.S;
	let pxAmarelo = 0;
	let pxSombraPass = 0;
	const orig = new THREE.Vector3();
	const dirN = dirSol.clone().normalize();

	// Amostra passo 2×2 na grade 512×512 (precisão < 0,2%)
	for (let y = 0; y < S; y += 2) {
		for (let x = 0; x < S; x += 2) {
			const idx = y * S + x;
			if (rendVitrine.idBuf[idx] < 2) continue;
			if (!rendVitrine.amBuf[idx]) continue;
			pxAmarelo++;
			const off = idx * 3;
			orig.set(
				rendVitrine.worldPosBuf[off] + dirN.x * 0.001,
				rendVitrine.worldPosBuf[off + 1] + dirN.y * 0.001,
				rendVitrine.worldPosBuf[off + 2] + dirN.z * 0.001,
			);
			raycaster.set(orig, dirN);
			if (raycaster.intersectObject(vitRef.passaportePivo, true).length > 0) {
				pxSombraPass++;
			}
		}
	}
	const pctSombra = pxAmarelo > 0 ? (pxSombraPass / pxAmarelo) * 100 : 0;
	return {
		ok: pctSombra <= 10.0,
		pctAmareloSombraPassaporte: Number(pctSombra.toFixed(2)),
		amostrasAmarelo: pxAmarelo,
		amostrasSombra: pxSombraPass,
		limiteMaxPct: 10.0,
	};
}

/**
 * CONFERÊNCIA 3 (R3): luminância do verde da barriga sob a luz oficial da Vitrine
 * comparada à do estudo-b.png (meta: diferença relativa <= 15%).
 */
function avaliarLuminanciaBarrigaFisica(rend, ref, dirSol) {
	const sky = new THREE.Color('#ffffff');
	const gnd = new THREE.Color('#afc4dc');
	const sun = new THREE.Color('#fffaf2');
	const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.4) - 0.055);

	const S = rend.S;
	const lums = [];
	const rs = [], gs = [], bs = [];
	for (let i = 0; i < S * S; i += 2) {
		if (rend.idBuf[i] < 2 || !rend.mataBuf[i]) continue;
		const ti = rend.triIdxBuf[i];
		if (ti < 0) continue;
		const tr = rend.trisProj[ti];
		const [nx, ny, nz] = tr.normalW;
		const ndl = Math.max(0, nx * dirSol.x + ny * dirSol.y + nz * dirSol.z);
		const hMix = 0.5 * ny + 0.5;
		const irrR = (2.15 * ndl * sun.r + 1.85 * (gnd.r + (sky.r - gnd.r) * hMix)) / Math.PI;
		const irrG = (2.15 * ndl * sun.g + 1.85 * (gnd.g + (sky.g - gnd.g) * hMix)) / Math.PI;
		const irrB = (2.15 * ndl * sun.b + 1.85 * (gnd.b + (sky.b - gnd.b) * hMix)) / Math.PI;
		const r = linToSrgb(tr.corLin[0] * irrR);
		const g = linToSrgb(tr.corLin[1] * irrG);
		const b = linToSrgb(tr.corLin[2] * irrB);
		lums.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
		rs.push(Math.round(r * 255));
		gs.push(Math.round(g * 255));
		bs.push(Math.round(b * 255));
	}
	lums.sort((a, b) => a - b);
	rs.sort((a, b) => a - b);
	gs.sort((a, b) => a - b);
	bs.sort((a, b) => a - b);
	const med = (a) => (a.length ? a[Math.floor(a.length * 0.5)] : 0);
	const lumPeca = med(lums);
	const errPct = Math.abs(lumPeca - ref.lumBarrigaEstudo) / ref.lumBarrigaEstudo * 100;
	const hexMed = `#${med(rs).toString(16).padStart(2, '0')}${med(gs).toString(16).padStart(2, '0')}${med(bs).toString(16).padStart(2, '0')}`;
	return {
		ok: errPct <= 15.0,
		lumPeca: Number(lumPeca.toFixed(4)),
		lumEstudo: Number(ref.lumBarrigaEstudo.toFixed(4)),
		diferencaPct: Number(errPct.toFixed(2)),
		hexMediano: hexMed,
		limiteMaxPct: 15.0,
	};
}

/**
 * CONFERÊNCIA 4 (R3):
 * - Forquilha modelada em malha única (mesma componente conexa liga a base y=0 às pontas dentro de Copa A e Copa B!)
 * - 3º galho entra por baixo da Copa C sem ponta visível na frente nem vazando do outro lado de -30° a +50°!
 */
function avaliarTroncoForquilhaETerceiroGalho(partes, H) {
	// 1) Componentes conexas do tronco (por vértices soldados a 1e-4)
	partes.tronco.updateMatrixWorld(true);
	const pos = partes.tronco.geometry.attributes.position;
	const totalTris = Math.floor(pos.count / 3);
	const mapaV = new Map();
	let nextV = 0;
	const vCoords = [];
	const getV = (x, y, z) => {
		const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
		let id = mapaV.get(k);
		if (id === undefined) {
			id = nextV++;
			mapaV.set(k, id);
			vCoords.push([x, y, z]);
		}
		return id;
	};
	const adj = new Map();
	const addAdj = (a, b) => {
		if (!adj.has(a)) adj.set(a, []);
		adj.get(a).push(b);
	};
	const vTmp = new THREE.Vector3();
	const triVertIds = [];
	for (let t = 0; t < totalTris; t++) {
		const ids = [];
		for (let k = 0; k < 3; k++) {
			vTmp.fromBufferAttribute(pos, t * 3 + k).applyMatrix4(partes.tronco.matrixWorld);
			ids.push(getV(vTmp.x, vTmp.y, vTmp.z));
		}
		triVertIds.push(ids);
		addAdj(ids[0], ids[1]); addAdj(ids[1], ids[0]);
		addAdj(ids[1], ids[2]); addAdj(ids[2], ids[1]);
		addAdj(ids[2], ids[0]); addAdj(ids[0], ids[2]);
	}

	const compDeV = new Int32Array(nextV).fill(-1);
	const comps = [];
	for (let i = 0; i < nextV; i++) {
		if (compDeV[i] !== -1) continue;
		const cid = comps.length;
		const lista = [];
		const fila = [i];
		compDeV[i] = cid;
		while (fila.length) {
			const cur = fila.shift();
			lista.push(cur);
			for (const nb of adj.get(cur) ?? []) {
				if (compDeV[nb] === -1) {
					compDeV[nb] = cid;
					fila.push(nb);
				}
			}
		}
		comps.push(lista);
	}

	const mA = extrairTriangulosMundo(partes.copaA);
	const mB = extrairTriangulosMundo(partes.copaB);
	const mC = extrairTriangulosMundo(partes.copaC);

	let forquilhaMalhaUnica = false;
	let compGalhoC = -1;
	for (let c = 0; c < comps.length; c++) {
		let temBase = false, temA = false, temB = false, temC = false;
		for (const vid of comps[c]) {
			const pt = vCoords[vid];
			if (pt[1] <= 0.01 * H) temBase = true;
			if (pontoDentroMalha(pt, mA)) temA = true;
			if (pontoDentroMalha(pt, mB)) temB = true;
			if (pontoDentroMalha(pt, mC)) temC = true;
		}
		if (temBase && temA && temB) forquilhaMalhaUnica = true;
		if (!temBase && temC) compGalhoC = c;
	}

	// 2) Verifica 3º galho em todos os azimutes de -30° a +50° (passo 5°, el = 18°):
	// O topo do 3º galho (acima da base da Copa C) NÃO pode aparecer na frente nem sair da Copa C!
	const yMinC = mC.box[1];
	const yMaxC = mC.box[4];
	const yEntradaMax = yMinC + (yMaxC - yMinC) * 0.42; // acima disso o galho já tem de estar coberto pela Copa C!
	const trisGalhoC = [];
	const boxC = new THREE.Box3(
		new THREE.Vector3(mC.box[0], mC.box[1], mC.box[2]),
		new THREE.Vector3(mC.box[3], mC.box[4], mC.box[5]),
	);

	for (let t = 0; t < totalTris; t++) {
		const [a, b, c] = triVertIds[t];
		const pa = vCoords[a], pb = vCoords[b], pc = vCoords[c];
		const pertence = compGalhoC >= 0 ? compDeV[a] === compGalhoC : true;
		if (!pertence) continue;
		const cy = (pa[1] + pb[1] + pc[1]) / 3;
		if (cy < yEntradaMax) continue;
		// Para malhas sem separação, filtra pela proximidade XZ da Copa C
		const cx = (pa[0] + pb[0] + pc[0]) / 3;
		const cz = (pa[2] + pb[2] + pc[2]) / 3;
		if (
			cx >= boxC.min.x - 0.04 * H && cx <= boxC.max.x + 0.04 * H &&
			cz >= boxC.min.z - 0.04 * H && cz <= boxC.max.z + 0.04 * H
		) {
			trisGalhoC.push([pa, pb, pc]);
		}
	}

	// Checa tanto 3D (nenhum vértice do topo do 3º galho fora da Copa C acima da linha de entrada)
	// quanto projeção z-buffer de -30° a +50° (nenhum pixel do topo do 3º galho na frente da Copa C!)
	let pontaVisivelNaFrente = 0;
	const angulosViolados = [];
	const raycaster = new THREE.Raycaster();
	for (let az = -30; az <= 50; az += 5) {
		const cam = criarCameraIsolada(partes, az, 18, 34);
		let violAz = 0;
		for (const [pa, pb, pc] of trisGalhoC) {
			const samples = [
				[(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3],
				pa, pb, pc,
			];
			for (const s of samples) {
				if (s[1] <= yEntradaMax) continue;
				const ptV = new THREE.Vector3(s[0], s[1], s[2]);
				const dirToPt = ptV.clone().sub(cam.position);
				const distPt = dirToPt.length();
				dirToPt.divideScalar(distPt);
				raycaster.set(cam.position, dirToPt);
				const hitsC = raycaster.intersectObject(partes.copaC, false);
				// Se o raio da câmera até o ponto do galho NÃO bate na Copa C antes de chegar ao galho,
				// o galho está aparecendo na frente ou vazando fora da Copa C!
				const cobertoPorC = hitsC.length > 0 && hitsC[0].distance < distPt - 0.001;
				if (!cobertoPorC) {
					// Verifica se ao menos está coberto pela Copa A ou Copa B
					const hitsAB = raycaster.intersectObjects([partes.copaA, partes.copaB], false);
					const cobertoPorAB = hitsAB.length > 0 && hitsAB[0].distance < distPt - 0.001;
					if (!cobertoPorAB) {
						violAz++;
					}
				}
			}
		}
		if (violAz > 0) {
			pontaVisivelNaFrente += violAz;
			angulosViolados.push({ az, pontosExpostos: violAz });
		}
	}

	return {
		ok: forquilhaMalhaUnica && pontaVisivelNaFrente === 0,
		forquilhaMalhaUnica,
		numComponentesTronco: comps.length,
		terceiroGalhoLimpo: pontaVisivelNaFrente === 0,
		pontosExpostosTerceiroGalho: pontaVisivelNaFrente,
		angulosViolados: angulosViolados.slice(0, 6),
	};
}

/**
 * CONFERÊNCIA 5 (R3): costas da Copa A quebradas em >= 3 planos desencontrados (não uma tampa reta).
 */
function avaliarCostasCopaA(copaA, azEstudo) {
	copaA.updateMatrixWorld(true);
	const DEG = Math.PI / 180;
	const az = azEstudo * DEG;
	const dirTras = new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az));
	const pos = copaA.geometry.attributes.position;
	const total = Math.floor(pos.count / 3);
	const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();

	const grupos = [];
	const cosLim = Math.cos(7.5 * DEG);
	for (let t = 0; t < total; t++) {
		v0.fromBufferAttribute(pos, t * 3).applyMatrix4(copaA.matrixWorld);
		v1.fromBufferAttribute(pos, t * 3 + 1).applyMatrix4(copaA.matrixWorld);
		v2.fromBufferAttribute(pos, t * 3 + 2).applyMatrix4(copaA.matrixWorld);
		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		n.crossVectors(e1, e2);
		const area = 0.5 * n.length();
		if (area <= 1e-9) continue;
		n.normalize();
		if (n.dot(dirTras) < 0.25) continue;
		let achou = false;
		for (const g of grupos) {
			if (g.n.dot(n) >= cosLim) {
				g.area += area;
				achou = true;
				break;
			}
		}
		if (!achou) grupos.push({ n: n.clone(), area });
	}
	const significativos = grupos.filter((g) => g.area >= 0.0005);
	return {
		ok: significativos.length >= 3,
		planosTraseirosDistintos: significativos.length,
		minExigido: 3,
	};
}

/** Verifica interseção estrita triângulo×triângulo entre 2 malhas. */
function intervaloNoEixoTri(tri, dists, dir) {
	const pts = [tri.a, tri.b, tri.c];
	const projs = pts.map((p) => p[0] * dir[0] + p[1] * dir[1] + p[2] * dir[2]);
	const ts = [];
	for (let i = 0; i < 3; i++) {
		const j = (i + 1) % 3;
		const di = dists[i], dj = dists[j];
		if ((di > 0 && dj < 0) || (di < 0 && dj > 0)) {
			ts.push(projs[i] + ((projs[j] - projs[i]) * di) / (di - dj));
		} else if (Math.abs(di) <= 1e-9) {
			ts.push(projs[i]);
		}
	}
	if (ts.length < 2) return null;
	return [Math.min(...ts), Math.max(...ts)];
}

function intersecaoTriTri(ta, tb, minSeg = 3e-4) {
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

	const intA = intervaloNoEixoTri(ta, [da0, da1, da2], dir);
	const intB = intervaloNoEixoTri(tb, [db0, db1, db2], dir);
	if (!intA || !intB) return 0;
	const sob = Math.min(intA[1], intB[1]) - Math.max(intA[0], intB[0]);
	return sob > minSeg ? sob : 0;
}

function boxesSobrepoem(a, b, pad = 0) {
	return (
		a[0] <= b[3] + pad && a[3] >= b[0] - pad &&
		a[1] <= b[4] + pad && a[4] >= b[1] - pad &&
		a[2] <= b[5] + pad && a[5] >= b[2] - pad
	);
}

/**
 * Valida colisões da árvore na Vitrine:
 * - ZERO interpenetração com pedras, colmeias, abrigo, trilha, marcos, água e entre copas A/B/C!
 * - Interpenetração das raízes sob vegetacao-apoio (arbusto) liberada até 3,0% H (briefing-r3 item 4).
 */
function validarSemInterpenetracaoArvore(vitRef, partes, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const mArvore = extrairTriangulosMundo(vitRef.arvore);
	const violacoes = [];
	let maxPenArbustoPctH = 0;

	const ignorar = new Set([
		'arvore-ipe', 'terreno-solo', 'vidro-tras', 'vidro-esq', 'vidro-dir',
		'vidro-frente', 'vidro-topo', 'vidro-topo-sombra', 'piso-sombra',
	]);
	vitRef.raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		if (ignorar.has(no.name)) return;
		const mOutra = extrairTriangulosMundo(no);
		if (!boxesSobrepoem(mArvore.box, mOutra.box, -1e-4)) return;

		if (no.name === 'vegetacao-apoio') {
			// Mede profundidade máxima de entrada dos vértices da árvore dentro dos arbustos (liberado até 3% H)
			// Usa distância exata até as faces triangulares (DoubleSide — raycast FrontSide falha de dentro da malha!)
			const pos = vitRef.arvore.geometry.attributes.position;
			const vTmp = new THREE.Vector3();
			const dirs = [
				[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0],
			];
			const rayDistTri = (orig, dir, tri) => {
				const e1x = tri.b[0] - tri.a[0], e1y = tri.b[1] - tri.a[1], e1z = tri.b[2] - tri.a[2];
				const e2x = tri.c[0] - tri.a[0], e2y = tri.c[1] - tri.a[1], e2z = tri.c[2] - tri.a[2];
				const hx = dir[1] * e2z - dir[2] * e2y;
				const hy = dir[2] * e2x - dir[0] * e2z;
				const hz = dir[0] * e2y - dir[1] * e2x;
				const det = e1x * hx + e1y * hy + e1z * hz;
				if (Math.abs(det) < 1e-11) return Infinity;
				const inv = 1 / det;
				const sx = orig[0] - tri.a[0], sy = orig[1] - tri.a[1], sz = orig[2] - tri.a[2];
				const u = inv * (sx * hx + sy * hy + sz * hz);
				if (u < -1e-6 || u > 1 + 1e-6) return Infinity;
				const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
				const v = inv * (dir[0] * qx + dir[1] * qy + dir[2] * qz);
				if (v < -1e-6 || u + v > 1 + 1e-6) return Infinity;
				const t = inv * (e2x * qx + e2y * qy + e2z * qz);
				return t > 1e-6 ? t : Infinity;
			};
			const vistos = new Set();
			for (let i = 0; i < pos.count; i++) {
				vTmp.fromBufferAttribute(pos, i).applyMatrix4(vitRef.arvore.matrixWorld);
				const k = `${Math.round(vTmp.x * 1e4)},${Math.round(vTmp.y * 1e4)},${Math.round(vTmp.z * 1e4)}`;
				if (vistos.has(k)) continue;
				vistos.add(k);
				const pt = [vTmp.x, vTmp.y, vTmp.z];
				if (pontoDentroMalha(pt, mOutra)) {
					let minSaida = Infinity;
					for (const d of dirs) {
						for (const tri of mOutra.tris) {
							const t = rayDistTri(pt, d, tri);
							if (t < minSaida) minSaida = t;
						}
					}
					if (Number.isFinite(minSaida)) {
						const pct = (minSaida / H) * 100;
						if (pct > maxPenArbustoPctH) maxPenArbustoPctH = pct;
					}
				}
			}
			if (maxPenArbustoPctH > 3.0) {
				violacoes.push({
					par: `arvore-ipe × vegetacao-apoio`,
					penetracaoMaxPctH: Number(maxPenArbustoPctH.toFixed(2)),
					limitePctH: 3.0,
				});
			}
			return;
		}

		let cruz = 0;
		for (const ta of mArvore.tris) {
			if (ta.minX > mOutra.box[3] || ta.maxX < mOutra.box[0] || ta.minY > mOutra.box[4] || ta.maxY < mOutra.box[1] || ta.minZ > mOutra.box[5] || ta.maxZ < mOutra.box[2]) continue;
			for (const tb of mOutra.tris) {
				if (ta.minX > tb.maxX || ta.maxX < tb.minX || ta.minY > tb.maxY || ta.maxY < tb.minY || ta.minZ > tb.maxZ || ta.maxZ < tb.minZ) continue;
				if (intersecaoTriTri(ta, tb, 0.0003 * H) > 0) cruz++;
			}
		}
		if (cruz > 0) {
			violacoes.push({ par: `arvore-ipe × ${no.name}`, triangulosCruzados: cruz });
		}
	});

	const listaCopas = [
		{ nome: 'copa-a', m: extrairTriangulosMundo(partes.copaA) },
		{ nome: 'copa-b', m: extrairTriangulosMundo(partes.copaB) },
		{ nome: 'copa-c', m: extrairTriangulosMundo(partes.copaC) },
	];
	for (let i = 0; i < listaCopas.length; i++) {
		for (let j = i + 1; j < listaCopas.length; j++) {
			const A = listaCopas[i], B = listaCopas[j];
			if (!boxesSobrepoem(A.m.box, B.m.box, -1e-4)) continue;
			let cruz = 0;
			for (const ta of A.m.tris) {
				for (const tb of B.m.tris) {
					if (ta.minX > tb.maxX || ta.maxX < tb.minX || ta.minY > tb.maxY || ta.maxY < tb.minY || ta.minZ > tb.maxZ || ta.maxZ < tb.minZ) continue;
					if (intersecaoTriTri(ta, tb, 0.0003 * H) > 0) cruz++;
				}
			}
			if (cruz > 0) {
				violacoes.push({ par: `${A.nome} × ${B.nome}`, triangulosCruzados: cruz });
			}
		}
	}

	return {
		ok: violacoes.length === 0,
		maxPenArbustoPctH: Number(maxPenArbustoPctH.toFixed(2)),
		limiteArbustoPctH: 3.0,
		violacoes,
	};
}

/** Verifica folgas mínimas de 2% H entre a árvore e o vidro + Casa do Mel. */
function validarFolgas(vitRef, VITRINE, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const boxArv = new THREE.Box3().setFromObject(vitRef.arvore);
	const boxAbr = new THREE.Box3().setFromObject(vitRef.abrigo);

	const folgaVidroEsq = (boxArv.min.x - -VITRINE.meiaLarguraVidro) / H;
	const folgaVidroDir = (VITRINE.meiaLarguraVidro - boxArv.max.x) / H;
	const folgaVidroFundo = (boxArv.min.z - -VITRINE.meiaProfundidadeVidro) / H;
	const folgaVidroFrente = (VITRINE.meiaProfundidadeVidro - boxArv.max.z) / H;
	const folgaVidroTopo = (vitRef.yTopoVidro - boxArv.max.y) / H;
	const folgaCasaX = (boxAbr.min.x - boxArv.max.x) / H;

	const minVidro = Math.min(folgaVidroEsq, folgaVidroDir, folgaVidroFundo, folgaVidroFrente, folgaVidroTopo);
	const ok = minVidro >= 0.02 && folgaCasaX >= 0.02;

	return {
		ok,
		minVidroPctH: Number((minVidro * 100).toFixed(2)),
		folgaVidroEsqPctH: Number((folgaVidroEsq * 100).toFixed(2)),
		folgaVidroFundoPctH: Number((folgaVidroFundo * 100).toFixed(2)),
		folgaVidroFrentePctH: Number((folgaVidroFrente * 100).toFixed(2)),
		folgaVidroTopoPctH: Number((folgaVidroTopo * 100).toFixed(2)),
		folgaCasaXPctH: Number((folgaCasaX * 100).toFixed(2)),
		limiteMinPctH: 2.0,
	};
}

function extrairHashBuffers(objeto) {
	let soma = 2166136261 >>> 0;
	let totalFloats = 0;
	objeto.traverse((no) => {
		if (!no.isMesh) return;
		const pos = no.geometry?.attributes?.position;
		const col = no.geometry?.attributes?.color;
		for (const attr of [pos, col]) {
			if (!attr) continue;
			const arr = attr.array;
			for (let i = 0; i < arr.length; i++) {
				const q = Math.round(arr[i] * 1e5);
				soma ^= q & 0xff;
				soma = Math.imul(soma, 16777619) >>> 0;
				soma ^= (q >> 8) & 0xff;
				soma = Math.imul(soma, 16777619) >>> 0;
				totalFloats++;
			}
		}
	});
	return { hash: soma.toString(16).padStart(8, '0'), totalFloats };
}

const SRGB_LIN_LUT = Float64Array.from({ length: 256 }, (_, i) => srgbParaLinear(i / 255));

function pixelDeltaE(r1, g1, b1, r2, g2, b2) {
	if (r1 === r2 && g1 === g2 && b1 === b2) return 0;
	const l1 = linearSrgbParaOklab(SRGB_LIN_LUT[r1], SRGB_LIN_LUT[g1], SRGB_LIN_LUT[b1]);
	const l2 = linearSrgbParaOklab(SRGB_LIN_LUT[r2], SRGB_LIN_LUT[g2], SRGB_LIN_LUT[b2]);
	return deltaEOklab(l1, l2);
}

function dilatarMascara(src, W, Hpx, raio) {
	if (raio <= 0) return src;
	const tmp = new Uint8Array(W * Hpx);
	const dst = new Uint8Array(W * Hpx);
	for (let y = 0; y < Hpx; y++) {
		const row = y * W;
		let soma = 0;
		for (let x = 0; x <= Math.min(W - 1, raio); x++) soma += src[row + x];
		for (let x = 0; x < W; x++) {
			if (soma > 0) tmp[row + x] = 1;
			if (x - raio >= 0) soma -= src[row + x - raio];
			if (x + raio + 1 < W) soma += src[row + x + raio + 1];
		}
	}
	for (let x = 0; x < W; x++) {
		let soma = 0;
		for (let y = 0; y <= Math.min(Hpx - 1, raio); y++) soma += tmp[y * W + x];
		for (let y = 0; y < Hpx; y++) {
			if (soma > 0) dst[y * W + x] = 1;
			if (y - raio >= 0) soma -= tmp[(y - raio) * W + x];
			if (y + raio + 1 < Hpx) soma += tmp[(y + raio + 1) * W + x];
		}
	}
	return dst;
}

function rasterizarTris(W, Hpx, tris, raioDilate) {
	const buf = new Uint8Array(W * Hpx);
	for (const [x0, y0, x1, y1, x2, y2] of tris) {
		const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
		const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
		const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
		const maxY = Math.min(Hpx - 1, Math.ceil(Math.max(y0, y1, y2)));
		if (minX > maxX || minY > maxY) continue;
		const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
		if (Math.abs(area) < 1e-4) continue;
		const inv = 1 / area;
		for (let y = minY; y <= maxY; y++) {
			const py = y + 0.5;
			const row = y * W;
			for (let x = minX; x <= maxX; x++) {
				const px = x + 0.5;
				const w0 = ((x1 - px) * (y2 - py) - (y1 - py) * (x2 - px)) * inv;
				const w1 = ((x2 - px) * (y0 - py) - (y2 - py) * (x0 - px)) * inv;
				const w2 = 1 - w0 - w1;
				if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) {
					buf[row + x] = 1;
				}
			}
		}
	}
	return dilatarMascara(buf, W, Hpx, raioDilate);
}

function projetarMascaraArvoreESombra(vitRef, camera, W, Hpx, dirSol, H) {
	vitRef.raiz.updateMatrixWorld(true);
	camera.updateMatrixWorld(true);
	const projetar = (p) => {
		const v = p.clone().project(camera);
		return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * Hpx];
	};

	const box = new THREE.Box3().setFromObject(vitRef.arvore);
	box.expandByScalar(0.055 * H);

	const cantos = [];
	for (const x of [box.min.x, box.max.x]) {
		for (const y of [box.min.y, box.max.y]) {
			for (const z of [box.min.z, box.max.z]) {
				cantos.push(new THREE.Vector3(x, y, z));
			}
		}
	}

	const tris = [];
	const adicionarCaixa = (pts) => {
		const p2 = pts.map(projetar);
		const faces = [
			[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5],
			[0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6],
			[0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3],
		];
		for (const [a, b, c] of faces) {
			tris.push([p2[a][0], p2[a][1], p2[b][0], p2[b][1], p2[c][0], p2[c][1]]);
		}
	};

	adicionarCaixa(cantos);

	const planosSombraY = [vitRef.yTopoBase + 0.26 * H, vitRef.yTopoBase + 0.16 * H, 0];
	for (const yPlano of planosSombraY) {
		const projSombra = cantos.map((c) => {
			const t = Math.max(0, (c.y - yPlano) / dirSol.y);
			return new THREE.Vector3(c.x - dirSol.x * t, yPlano, c.z - dirSol.z * t);
		});
		const pts2d = projSombra.map(projetar);
		for (let i = 0; i < pts2d.length; i++) {
			for (let j = i + 1; j < pts2d.length; j++) {
				for (let k = j + 1; k < pts2d.length; k++) {
					tris.push([pts2d[i][0], pts2d[i][1], pts2d[j][0], pts2d[j][1], pts2d[k][0], pts2d[k][1]]);
				}
			}
		}
	}

	return rasterizarTris(W, Hpx, tris, 12);
}

function avaliarRegressaoForaMascara(pngAntes, pngDepois, mascara) {
	const W = pngAntes.width;
	const Hpx = pngAntes.height;
	const N = W * Hpx;
	const mapaDe = new Float32Array(N);
	const BINS = 10000;
	const hist = new Uint32Array(BINS + 1);
	let soma = 0, qtd = 0, masc = 0;

	for (let p = 0; p < N; p++) {
		if (mascara[p]) {
			masc++;
			mapaDe[p] = -1;
			continue;
		}
		const i = p * 4;
		const de = pixelDeltaE(
			pngAntes.data[i], pngAntes.data[i + 1], pngAntes.data[i + 2],
			pngDepois.data[i], pngDepois.data[i + 1], pngDepois.data[i + 2],
		);
		mapaDe[p] = de;
		soma += de;
		qtd++;
		hist[Math.min(BINS, Math.round(de * BINS))]++;
	}

	const media = qtd > 0 ? soma / qtd : 0;
	let acum = 0, p99 = 0;
	const alvo = Math.ceil(qtd * 0.99);
	for (let b = 0; b <= BINS; b++) {
		acum += hist[b];
		if (acum >= alvo) {
			p99 = b / BINS;
			break;
		}
	}
	return {
		ok: media <= 0.01 && p99 <= 0.03,
		media: Number(media.toFixed(5)),
		p99: Number(p99.toFixed(5)),
		fracaoMascaradaPct: Number(((masc / N) * 100).toFixed(2)),
		mapaDe,
	};
}

function renderOverlayMascara(pngBase, mascara) {
	const out = Buffer.alloc(pngBase.width * pngBase.height * 4);
	for (let p = 0; p < pngBase.width * pngBase.height; p++) {
		const i = p * 4;
		if (mascara[p]) {
			out[i] = Math.round(pngBase.data[i] * 0.45 + 44 * 0.55);
			out[i + 1] = Math.round(pngBase.data[i + 1] * 0.45 + 176 * 0.55);
			out[i + 2] = Math.round(pngBase.data[i + 2] * 0.45 + 84 * 0.55);
		} else {
			out[i] = pngBase.data[i];
			out[i + 1] = pngBase.data[i + 1];
			out[i + 2] = pngBase.data[i + 2];
		}
		out[i + 3] = 255;
	}
	return out;
}

function renderHeatmap(W, Hpx, mapaDe) {
	const out = Buffer.alloc(W * Hpx * 4);
	const stops = [
		[0.0, 20, 28, 52],
		[0.01, 32, 168, 205],
		[0.03, 248, 218, 58],
		[0.08, 232, 36, 44],
	];
	for (let p = 0; p < W * Hpx; p++) {
		const i = p * 4;
		const de = mapaDe[p];
		if (de < 0) {
			out[i] = 222; out[i + 1] = 220; out[i + 2] = 214; out[i + 3] = 255;
			continue;
		}
		let r = 232, g = 36, b = 44;
		for (let s = 0; s < stops.length - 1; s++) {
			const a = stops[s], c = stops[s + 1];
			if (de <= c[0]) {
				const t = Math.max(0, Math.min(1, (de - a[0]) / (c[0] - a[0])));
				r = Math.round(a[1] + (c[1] - a[1]) * t);
				g = Math.round(a[2] + (c[2] - a[2]) * t);
				b = Math.round(a[3] + (c[3] - a[3]) * t);
				break;
			}
		}
		out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = 255;
	}
	return out;
}

async function enquadrarMesmoTamanho(arquivoPng, lado = 768, fillH = 0.82, baseFrac = 0.91) {
	const p = PNG.sync.read(fs.readFileSync(arquivoPng));
	const W = p.width, Hpx = p.height;
	let minX = W, maxX = 0, minY = Hpx, maxY = 0;
	for (let y = 0; y < Hpx; y++) {
		for (let x = 0; x < W; x++) {
			const i = (y * W + x) * 4;
			const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2];
			const sat = Math.max(r, g, b) - Math.min(r, g, b);
			const lum = (r + g + b) / 3;
			if ((lum < 238 && sat > 18) || lum < 185) {
				if (x < minX) minX = x; if (x > maxX) maxX = x;
				if (y < minY) minY = y; if (y > maxY) maxY = y;
			}
		}
	}
	const pad = 4;
	const left = Math.max(0, minX - pad);
	const top = Math.max(0, minY - pad);
	const cropW = Math.min(W - left, maxX - minX + 1 + pad * 2);
	const cropH = Math.min(Hpx - top, maxY - minY + 1 + pad * 2);

	const alvoH = Math.round(lado * fillH);
	const alvoW = Math.min(lado - 24, Math.round(cropW * (alvoH / cropH)));
	const resized = await sharp(arquivoPng)
		.extract({ left, top, width: cropW, height: cropH })
		.resize(alvoW, alvoH, { fit: 'inside' })
		.toBuffer({ resolveWithObject: true });

	const posX = Math.round((lado - resized.info.width) * 0.5);
	const posY = Math.max(8, Math.round(lado * baseFrac - resized.info.height));

	return sharp({
		create: { width: lado, height: lado, channels: 4, background: { r: 250, g: 250, b: 248, alpha: 1 } },
	})
		.composite([{ input: resized.data, left: posX, top: posY }])
		.png({ compressionLevel: 9 })
		.toBuffer();
}

/** Recorta a árvore na imagem da Vitrine usando a projeção exata dos vértices da árvore para enquadrar no mesmo tamanho! */
async function enquadrarArvoreDaVitrine(arquivoPng, vitRef, cam, lado = 768, fillH = 0.82, baseFrac = 0.91) {
	const p = PNG.sync.read(fs.readFileSync(arquivoPng));
	const W = p.width, Hpx = p.height;
	vitRef.raiz.updateMatrixWorld(true);
	cam.updateMatrixWorld(true);
	const pos = vitRef.arvore.geometry.attributes.position;
	const v = new THREE.Vector3();
	let minX = W, maxX = 0, minY = Hpx, maxY = 0;
	for (let i = 0; i < pos.count; i++) {
		v.fromBufferAttribute(pos, i).applyMatrix4(vitRef.arvore.matrixWorld).project(cam);
		const sx = (v.x * 0.5 + 0.5) * W;
		const sy = (-v.y * 0.5 + 0.5) * Hpx;
		if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
		if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
	}
	const padX = Math.round((maxX - minX) * 0.08);
	const padY = Math.round((maxY - minY) * 0.04);
	const left = Math.max(0, Math.floor(minX) - padX);
	const top = Math.max(0, Math.floor(minY) - padY);
	const cropW = Math.min(W - left, Math.ceil(maxX - minX) + padX * 2);
	const cropH = Math.min(Hpx - top, Math.ceil(maxY - minY) + padY * 2);

	const treeH = maxY - minY;
	const alvoTreeH = lado * fillH;
	const scale = alvoTreeH / treeH;
	const dstW = Math.min(lado - 12, Math.round(cropW * scale));
	const dstH = Math.min(lado - 12, Math.round(cropH * scale));
	const resized = await sharp(arquivoPng)
		.extract({ left, top, width: cropW, height: cropH })
		.resize(dstW, dstH, { fit: 'inside' })
		.toBuffer({ resolveWithObject: true });

	const posX = Math.round((lado - resized.info.width) * 0.5);
	const baseOffsetPx = Math.round(((top + cropH) - maxY) * (resized.info.height / cropH));
	const posY = Math.max(4, Math.min(lado - resized.info.height, Math.round(lado * baseFrac - resized.info.height + baseOffsetPx)));

	return sharp({
		create: { width: lado, height: lado, channels: 4, background: { r: 250, g: 250, b: 248, alpha: 1 } },
	})
		.composite([{ input: resized.data, left: posX, top: posY }])
		.png({ compressionLevel: 9 })
		.toBuffer();
}

async function otimizarPng(caminho, maxWidth = null) {
	const buf = fs.readFileSync(caminho);
	let pipe = sharp(buf);
	if (maxWidth) {
		pipe = pipe.resize(maxWidth, maxWidth, { fit: 'inside', withoutEnlargement: true });
	}
	const out = await pipe.png({ compressionLevel: 9, palette: true, quality: 92, effort: 8 }).toBuffer();
	fs.writeFileSync(caminho, out);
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

async function montarPrancha(destino, titulo, celulas, cols, cellW, cellH) {
	const pad = 16;
	const headerH = 54;
	const labelH = 34;
	const rows = Math.ceil(celulas.length / cols);
	const totalW = pad + cols * (cellW + pad);
	const totalH = headerH + pad + rows * (cellH + labelH + pad);
	const composites = [];
	const textos = [
		`<rect width="${totalW}" height="${totalH}" fill="#F6F4EE"/>`,
		`<text x="${pad}" y="34" font-family="Segoe UI, system-ui, sans-serif" font-size="21" font-weight="700" fill="#1F221E">${titulo.replace(/&/g, '&amp;')}</text>`,
	];

	for (let i = 0; i < celulas.length; i++) {
		const c = celulas[i];
		const col = i % cols;
		const row = Math.floor(i / cols);
		const x = pad + col * (cellW + pad);
		const y = headerH + pad + row * (cellH + labelH + pad);
		let inputBuf;
		if (c.buffer) {
			inputBuf = await sharp(c.buffer)
				.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
				.png({ compressionLevel: 9 })
				.toBuffer();
		} else if (c.rgba) {
			inputBuf = await sharp(c.rgba, { raw: { width: c.w, height: c.h, channels: 4 } })
				.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
				.png({ compressionLevel: 9 })
				.toBuffer();
		} else {
			inputBuf = await sharp(c.arquivo)
				.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
				.png({ compressionLevel: 9 })
				.toBuffer();
		}

		composites.push({ input: inputBuf, left: x, top: y });
		textos.push(
			`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#D8D4CA" stroke-width="1"/>`,
			`<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${labelH}" fill="#FFFFFF" stroke="#D8D4CA" stroke-width="1"/>`,
			`<text x="${x + 12}" y="${y + cellH + 22}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="700" fill="${c.corTexto ?? '#1F221E'}">${c.rotulo.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
		);
	}

	await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${textos.join('')}</svg>`))
		.composite(composites)
		.png({ compressionLevel: 9, palette: true, quality: 92, effort: 8 })
		.toFile(destino);
	return destino;
}

// ==================== EXECUÇÃO PRINCIPAL ====================

console.log('[A4 ipê R3] Iniciando gate completo...');

// 1) Check e Build
const checkRes = PULAR_BUILD ? { ok: true, duracaoMs: 0, pulado: true } : rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = PULAR_BUILD
	? { ok: true, duracaoMs: 0, pulado: true }
	: checkRes.ok
		? rodarComandoRaiz('npm', ['run', 'build'])
		: { ok: false, duracaoMs: 0 };
console.log(`  astro check: ${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs}ms)`);
console.log(`  astro build: ${buildRes.ok ? 'PASS' : 'FAIL'} (${buildRes.duracaoMs}ms)`);

// 2) Gate low-poly (rolldown + gate.mjs nas 4 partes)
const gatePartes = await rodarGateLowPolyPartes();
const REGRAS_A5_PERMITIDAS = new Set(['angulos', 'tamanhos-facetas', 'triangulos-e-desenho']);
let gateDuroOk = true;
for (const p of gatePartes) {
	const fails = p.regras.filter((r) => r.status === 'FAIL');
	const failsDuros = fails.filter((r) => !REGRAS_A5_PERMITIDAS.has(r.id));
	if (failsDuros.length > 0) gateDuroOk = false;
	console.log(`  gate [${p.chave}]: ${p.veredito} (${p.resumo.PASS} PASS, ${p.resumo.FAIL} FAIL, ${p.resumo.AVISO} AVISO)${fails.length ? ' -> ' + fails.map((r) => `${r.id}: ${r.medido}`).join(' | ') : ''}`);
}

// 3) Validações geométricas em Node
const { medidas, paleta, utils, vitrine, cameraMod, arvore } = await carregarModulosNode();
const codigoFonteTs = fs.readFileSync(ARQ_ARVORE_TS, 'utf8');
const azEstudoPeca = arvore.AZIMUTE_ESTUDO_GRAUS ?? 32;

const arvA = arvore.criarArvore({ modoCor: 'v0' });
const arvB = arvore.criarArvore({ modoCor: 'v0' });
const geomInteira = analisarGeometria(arvA, { alturaH: medidas.H });
const matCodTs = verificarMaterialECodigo(arvA, geomInteira, arvore.ficha, codigoFonteTs);
const detTs = verificarDeterminismo(arvore.criarPeca, arvore.semente, codigoFonteTs);
const hashA = extrairHashBuffers(arvA);
const hashB = extrairHashBuffers(arvB);

const boxArv = new THREE.Box3().setFromObject(arvA);
const altMedida = boxArv.max.y - boxArv.min.y;
const largMedida = boxArv.max.x - boxArv.min.x;
const profMedida = boxArv.max.z - boxArv.min.z;
const erroAltPct = (Math.abs(altMedida - medidas.ARVORE.alturaTotal) / medidas.ARVORE.alturaTotal) * 100;
const largFracH = largMedida / medidas.H;
const erroBaseFracH = Math.abs(boxArv.min.y) / medidas.H;

const medidasOk = erroAltPct <= 0.5 && largFracH >= 0.40 && largFracH <= 0.485 && erroBaseFracH <= 0.001;
const orcamentoOk = geomInteira.triangulos <= 420 && geomInteira.chamadasDesenho >= 1 && geomInteira.chamadasDesenho <= 2;
const topologiaOk =
	geomInteira.triangulosDegenerados === 0 &&
	geomInteira.arestasBorda === 0 &&
	geomInteira.arestasNaoManifold === 0 &&
	geomInteira.arestasWindingInconsistente === 0 &&
	geomInteira.cascasInvertidas === 0 &&
	geomInteira.triangulosComGradiente === 0 &&
	geomInteira.triangulosComNormalSuave === 0;

const partesReais = arvore.criarPartesIpe({ modoCor: 'v0' });
const galhosOk = validarGalhosDentroDasCopas(partesReais, medidas.H);

// 4) Conferências R3 (estudo + Vitrine aproximação/perto + sombra Passaporte + luminância barriga + tronco/3º galho + costas)
const arqEstudo = path.join(ESTUDO_DIR, 'estudo-b.png');
const refEstudo = carregarReferenciaEstudo(arqEstudo, 512);
const vitV0 = vitrine.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });

const confEstudo = avaliarConferenciaEstudo(partesReais, refEstudo, paleta.PALETA_V0, azEstudoPeca);
const confVitrine = avaliarConferenciaVitrine(partesReais, vitV0, cameraMod, refEstudo, paleta.PALETA_V0);
const sombraPassAprox = avaliarSombraPassaporteGeometrica(confVitrine.aproximacao.rend, vitV0, utils.DIRECAO_SOL);
const sombraPassPerto = avaliarSombraPassaporteGeometrica(confVitrine.perto.rend, vitV0, utils.DIRECAO_SOL);
const sombraPassaporte = {
	ok: sombraPassAprox.ok && sombraPassPerto.ok,
	aproximacao: sombraPassAprox,
	perto: sombraPassPerto,
};
const barrigaLum = avaliarLuminanciaBarrigaFisica(confVitrine.perto.rend, refEstudo, utils.DIRECAO_SOL);
const troncoR3 = avaliarTroncoForquilhaETerceiroGalho(partesReais, medidas.H);
const costasCopaA = avaliarCostasCopaA(partesReais.copaA, azEstudoPeca);
const acentoOk = validarFracaoAcentoCopa(partesReais, paleta.PALETA_V0.acento, confEstudo.rend);

// Pranchas visuais de sobreposição (estudo + aproximação/perto da Vitrine)
await montarPrancha(
	path.join(OUT_DIR, 'sobreposicao-silhuetas.png'),
	`A4 Ipê R3 — Sobreposição vista do estudo (${azEstudoPeca}°, 20°) vs estudo-b`,
	[
		{
			rgba: renderSobreposicaoRGBA(refEstudo.S, refEstudo.maskTree, confEstudo.rend.maskTree),
			w: refEstudo.S, h: refEstudo.S,
			rotulo: `Inteira · IoU=${confEstudo.iou.inteira.toFixed(3)} (meta ≥0,90) [${confEstudo.iou.inteira >= 0.90 ? 'PASS' : 'FAIL'}]`,
			corTexto: confEstudo.iou.inteira >= 0.90 ? '#185A37' : '#A61B1B',
		},
		{
			rgba: renderSobreposicaoRGBA(refEstudo.S, refEstudo.maskA, confEstudo.rend.maskA),
			w: refEstudo.S, h: refEstudo.S,
			rotulo: `Copa principal · IoU=${confEstudo.iou.copaA.toFixed(3)} (meta ≥0,90) [${confEstudo.iou.copaA >= 0.90 ? 'PASS' : 'FAIL'}]`,
			corTexto: confEstudo.iou.copaA >= 0.90 ? '#185A37' : '#A61B1B',
		},
		{
			rgba: renderSobreposicaoRGBA(refEstudo.S, refEstudo.maskB, confEstudo.rend.maskB),
			w: refEstudo.S, h: refEstudo.S,
			rotulo: `Copa esquerda · IoU=${confEstudo.iou.copaB.toFixed(3)} (meta ≥0,90) [${confEstudo.iou.copaB >= 0.90 ? 'PASS' : 'FAIL'}]`,
			corTexto: confEstudo.iou.copaB >= 0.90 ? '#185A37' : '#A61B1B',
		},
		{
			rgba: renderSobreposicaoRGBA(refEstudo.S, refEstudo.maskT, confEstudo.rend.maskT),
			w: refEstudo.S, h: refEstudo.S,
			rotulo: `Tronco+galhos · IoU=${confEstudo.iou.tronco.toFixed(3)} (meta ≥0,82) [${confEstudo.iou.tronco >= 0.82 ? 'PASS' : 'FAIL'}]`,
			corTexto: confEstudo.iou.tronco >= 0.82 ? '#185A37' : '#A61B1B',
		},
	],
	2,
	460,
	460,
);

await montarPrancha(
	path.join(OUT_DIR, 'sobreposicao-vitrine.png'),
	'A4 Ipê R3 — Sobreposição na Vitrine (aproximação e perto, só o ipê vs estudo-b)',
	[
		{
			rgba: renderSobreposicaoRGBA(refEstudo.S, refEstudo.maskTree, confVitrine.aproximacao.rend.maskTree),
			w: refEstudo.S, h: refEstudo.S,
			rotulo: `Aproximação · IoU=${confVitrine.aproximacao.iouInteira.toFixed(3)} (≥0,85) · W/H=${confVitrine.aproximacao.whCopaA.toFixed(2)} [${confVitrine.aproximacao.ok ? 'PASS' : 'FAIL'}]`,
			corTexto: confVitrine.aproximacao.ok ? '#185A37' : '#A61B1B',
		},
		{
			rgba: renderSobreposicaoRGBA(refEstudo.S, refEstudo.maskTree, confVitrine.perto.rend.maskTree),
			w: refEstudo.S, h: refEstudo.S,
			rotulo: `Perto · IoU=${confVitrine.perto.iouInteira.toFixed(3)} (≥0,85) · W/H=${confVitrine.perto.whCopaA.toFixed(2)} [${confVitrine.perto.ok ? 'PASS' : 'FAIL'}]`,
			corTexto: confVitrine.perto.ok ? '#185A37' : '#A61B1B',
		},
	],
	2,
	460,
	460,
);

// 5) Prova na Rodada 2 (8e7157f): tem de REPROVAR nas conferências 1, 3 e 4!
let provaR2 = { ok: false, motivo: 'commit R2 indisponível' };
const r2Handle = await carregarModuloCommit(COMMIT_R2);
if (r2Handle) {
	try {
		const partesR2 = r2Handle.mod.criarPartesIpe({ modoCor: 'v0' });
		const r2Estudo = avaliarConferenciaEstudo(partesR2, refEstudo, paleta.PALETA_V0, 32);
		const r2Vitrine = avaliarConferenciaVitrine(partesR2, vitV0, cameraMod, refEstudo, paleta.PALETA_V0);
		const r2Lum = avaliarLuminanciaBarrigaFisica(r2Vitrine.perto.rend, refEstudo, utils.DIRECAO_SOL);
		const r2Tronco = avaliarTroncoForquilhaETerceiroGalho(partesR2, medidas.H);
		const conf1Reprovou = !r2Vitrine.ok;
		const conf3Reprovou = !r2Lum.ok;
		const conf4Reprovou = r2Estudo.iou.tronco < 0.82 || !r2Tronco.ok;
		provaR2 = {
			ok: conf1Reprovou && conf3Reprovou && conf4Reprovou,
			commit: COMMIT_R2,
			conf1Reprovou,
			conf3Reprovou,
			conf4Reprovou,
			aproximacaoIoU: r2Vitrine.aproximacao.iouInteira,
			pertoIoU: r2Vitrine.perto.iouInteira,
			barrigaLumDiffPct: r2Lum.diferencaPct,
			barrigaHex: r2Lum.hexMediano,
			troncoIoU: r2Estudo.iou.tronco,
			forquilhaMalhaUnica: r2Tronco.forquilhaMalhaUnica,
			terceiroGalhoPontosExpostos: r2Tronco.pontosExpostosTerceiroGalho,
		};
	} finally {
		r2Handle.cleanup();
	}
}

const interpenRes = validarSemInterpenetracaoArvore(vitV0, partesReais, medidas.H);
const folgasRes = validarFolgas(vitV0, medidas.VITRINE, medidas.H);

// 6) Duas sabotagens obrigatórias
const partesSabFlutua = arvore.criarPartesIpe({ modoCor: 'v0', sabotagemCopaFlutuando: true });
const sabFlutuaRes = validarGalhosDentroDasCopas(partesSabFlutua, medidas.H);

const partesSabAcento = arvore.criarPartesIpe({ modoCor: 'v0', sabotagemAcentoMetade: true });
const sabAcentoRes = validarFracaoAcentoCopa(partesSabAcento, paleta.PALETA_V0.acento);

console.log(`  inteira: ${geomInteira.triangulos} tris (<=420), ${geomInteira.chamadasDesenho} call(s), alt=${(altMedida / medidas.H * 100).toFixed(2)}% H (err ${erroAltPct.toFixed(3)}%), larg=${(largFracH * 100).toFixed(2)}% H, prof=${(profMedida / medidas.H * 100).toFixed(2)}% H`);
console.log(`  topologia=${topologiaOk ? 'PASS' : 'FAIL'} (degen=${geomInteira.triangulosDegenerados}, borda=${geomInteira.arestasBorda}, nonMan=${geomInteira.arestasNaoManifold}, wind=${geomInteira.arestasWindingInconsistente}, inv=${geomInteira.cascasInvertidas}) · galhos=${galhosOk.ok ? 'PASS' : 'FAIL'} (${galhosOk.detalhes.map((d) => `${d.nome}:${d.vertsDentro}v/${(d.penetracaoFracH * 100).toFixed(1)}%H`).join(', ')})`);
console.log(`  estudo (${azEstudoPeca}°): IoU=${confEstudo.iou.ok ? 'PASS' : 'FAIL'} (inteira=${confEstudo.iou.inteira}, copaA=${confEstudo.iou.copaA}, copaB=${confEstudo.iou.copaB}, tronco=${confEstudo.iou.tronco}) · W/H=${confEstudo.copaAProporcao.largSobreAlt3D} · vao=${confEstudo.vaoCeu.linhasComVao}L/${confEstudo.vaoCeu.maxLargVaoPx}px · barriga=${confEstudo.barriga.razao}x`);
console.log(`  conf1 Vitrine=${confVitrine.ok ? 'PASS' : 'FAIL'} · aprox IoU=${confVitrine.aproximacao.iouInteira} W/H=${confVitrine.aproximacao.whCopaA} contAB=${confVitrine.aproximacao.contatoABPx}px · perto IoU=${confVitrine.perto.iouInteira} W/H=${confVitrine.perto.whCopaA} contAB=${confVitrine.perto.contatoABPx}px (min ${confVitrine.perto.minContatoExigido}px)`);
console.log(`  conf2 sombra Passaporte=${sombraPassaporte.ok ? 'PASS' : 'FAIL'} (aprox=${sombraPassAprox.pctAmareloSombraPassaporte}%, perto=${sombraPassPerto.pctAmareloSombraPassaporte}%, meta <=10%)`);
console.log(`  conf3 barriga luminancia=${barrigaLum.ok ? 'PASS' : 'FAIL'} (${barrigaLum.hexMediano} Y=${barrigaLum.lumPeca} vs estudo Y=${barrigaLum.lumEstudo}, diff=${barrigaLum.diferencaPct}%, meta <=15%)`);
console.log(`  conf4 tronco=${troncoR3.ok ? 'PASS' : 'FAIL'} (forquilhaUnica=${troncoR3.forquilhaMalhaUnica}, comps=${troncoR3.numComponentesTronco}, 3oGalhoExposto=${troncoR3.pontosExpostosTerceiroGalho})`);
console.log(`  conf5 costas Copa A=${costasCopaA.ok ? 'PASS' : 'FAIL'} (${costasCopaA.planosTraseirosDistintos} planos distintos, min 3)`);
console.log(`  prova R2 (${COMMIT_R2})=${provaR2.ok ? 'PASS (R2 reprova em 1, 3 e 4!)' : 'FAIL'} (aprox=${provaR2.aproximacaoIoU}, perto=${provaR2.pertoIoU}, lumDiff=${provaR2.barrigaLumDiffPct}%, troncoIoU=${provaR2.troncoIoU}, forqUnica=${provaR2.forquilhaMalhaUnica}, 3oExp=${provaR2.terceiroGalhoPontosExpostos})`);
console.log(`  acento #FFE100=${acentoOk.ok ? 'PASS' : 'FAIL'} (visivel copa=${acentoOk.pctVisivelCopa}%, 3D copa=${acentoOk.pctAreaCopa3D}%, limite <=14%)`);
console.log(`  folgas=${folgasRes.ok ? 'PASS' : 'FAIL'} (vidro min=${folgasRes.minVidroPctH}% H [esq=${folgasRes.folgaVidroEsqPctH}, fundo=${folgasRes.folgaVidroFundoPctH}, frente=${folgasRes.folgaVidroFrentePctH}, topo=${folgasRes.folgaVidroTopoPctH}], casa=${folgasRes.folgaCasaXPctH}% H)`);
console.log(`  interpen=${interpenRes.ok ? 'PASS' : 'FAIL'} (arbusto max=${interpenRes.maxPenArbustoPctH}% H <= 3%)${interpenRes.violacoes.length ? ' -> ' + interpenRes.violacoes.map((v) => `${v.par}(${v.triangulosCruzados ?? v.penetracaoMaxPctH + '%H'})`).join(', ') : ''}`);
console.log(`  sabotagens: copaFlutuando=${!sabFlutuaRes.ok ? 'PASS' : 'ERRO'} · acentoMetade=${!sabAcentoRes.ok ? `PASS (${sabAcentoRes.pctAreaCopa3D}%)` : 'ERRO'}`);

// 7) Capturas no navegador (porta 4411, 1 servidor, 1 navegador)
let capturasInfo = null;
let regressaoVitrine = null;
let sombraPassaporteRender = null;
let barrigaLumRender = null;
let consoleErros = [];

if (!SOMENTE_NODE) {
	let servidor = null;
	let browser = null;
	try {
		const jaAtivo = await servidorRespondendo(`${URL_BASE}/prototipo-a3`);
		if (!jaAtivo) {
			servidor = spawn(
				process.platform === 'win32' ? 'npx.cmd' : 'npx',
				['astro', 'dev', '--port', String(PORTA), '--host', HOST],
				{ cwd: ROOT_DIR, stdio: 'pipe', shell: true },
			);
			const pronto = await aguardarServidor(`${URL_BASE}/prototipo-a3`, 40000);
			if (!pronto) throw new Error(`Servidor Astro na porta ${PORTA} não respondeu.`);
		}

		browser = await abrirNavegador();
		const ctx = await browser.newContext({ viewport: { width: 1536, height: 1536 }, deviceScaleFactor: 1 });
		const page = await ctx.newPage();
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErros.push(`console.error: ${msg.text()}`);
		});
		page.on('pageerror', (err) => {
			consoleErros.push(`pageerror: ${err.message}`);
		});

		// Empacota visualizador isolado multi-ângulo + teste com/sem Passaporte na Vitrine real
		const rolldownPathVis = path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs');
		const { rolldown: rolldownVis } = await import(pathToFileURL(rolldownPathVis).href);
		const tmpVisDir = fs.mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-ipe-vis-'));
		const entryVis = path.join(tmpVisDir, 'entry.ts');
		fs.writeFileSync(
			entryVis,
			`import * as THREE from 'three';
import { criarArvore } from ${JSON.stringify(ARQ_ARVORE_TS)};
import { criarVitrine } from ${JSON.stringify(path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'vitrine.ts'))};
import { calcularPoseCamera } from ${JSON.stringify(path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'camera.ts'))};
import { criarLuzEPalco } from ${JSON.stringify(path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'luz.ts'))};

const params = new URLSearchParams(location.search);
const modo = params.get('modo') || 'isolado';
const cor = (params.get('cor') || 'v0') as 'v0' | 'cinza' | 'silhueta' | 'id';
const az = Number(params.get('az') ?? 12.2);
const el = Number(params.get('el') ?? 20);
const fov = Number(params.get('fov') ?? 34);
const fill = Number(params.get('fill') ?? 0.8);
const semPass = params.get('semPassaporte') === '1';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);

const cena = new THREE.Scene();

if (modo === 'vitrine') {
  const camNome = (params.get('cam') || 'perto') as 'aproximacao' | 'perto';
  const vit = criarVitrine({ modoCor: cor, modoBase: 'baixa' });
  cena.add(vit.raiz);
  vit.raiz.updateMatrixWorld(true);
  const boxVitPass = new THREE.Box3().setFromObject(vit.raiz);
  const boxPass = new THREE.Box3().setFromObject(vit.passaportePivo);
  if (semPass) {
    vit.passaportePivo.visible = false;
  }
  criarLuzEPalco(cena, {
    modoCor: cor,
    posLuzJanelaMundo: vit.posLuzJanelaMundo,
    yCentroVitrineMundo: vit.yTopoBase + 0.525,
    ocultarPiso: false,
  });
  const pose = calcularPoseCamera(camNome, {
    larguraPx: window.innerWidth,
    alturaPx: window.innerHeight,
    yTopoBase: vit.yTopoBase,
    yTopoVidro: vit.yTopoVidro,
    caixaVitrineComPassaporte: boxVitPass,
    caixaPassaporte: boxPass,
    giroGraus: 12,
  });
  const camera = new THREE.PerspectiveCamera(pose.fov, window.innerWidth / window.innerHeight, 0.05, 45);
  camera.position.copy(pose.posicao);
  camera.lookAt(pose.alvo);
  camera.updateProjectionMatrix();
  renderer.render(cena, camera);
} else {
  const arv = criarArvore({ modoCor: cor });
  cena.add(arv);
  arv.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(arv);
  const centro = new THREE.Vector3();
  caixa.getCenter(centro);

  criarLuzEPalco(cena, {
    modoCor: cor,
    posLuzJanelaMundo: new THREE.Vector3(0, centro.y, 0.2),
    yCentroVitrineMundo: centro.y,
    ocultarPiso: true,
  });

  const DEG = Math.PI / 180;
  const dir = new THREE.Vector3(
    Math.sin(az * DEG) * Math.cos(el * DEG),
    Math.sin(el * DEG),
    Math.cos(az * DEG) * Math.cos(el * DEG),
  ).normalize();

  const up = Math.abs(dir.y) > 0.96 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const eixoX = new THREE.Vector3().crossVectors(up, dir).normalize();
  const eixoY = new THREE.Vector3().crossVectors(dir, eixoX).normalize();
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const tanV = Math.tan(fov * 0.5 * DEG);
  const tanH = tanV * aspect;

  const cantos: THREE.Vector3[] = [];
  for (const x of [caixa.min.x, caixa.max.x])
    for (const y of [caixa.min.y, caixa.max.y])
      for (const z of [caixa.min.z, caixa.max.z])
        cantos.push(new THREE.Vector3(x, y, z));

  let dist = 0.5;
  const rel = new THREE.Vector3();
  for (const c of cantos) {
    rel.subVectors(c, centro);
    const px = Math.abs(rel.dot(eixoX));
    const py = Math.abs(rel.dot(eixoY));
    const pz = rel.dot(dir);
    dist = Math.max(dist, pz + px / (tanH * fill), pz + py / (tanV * fill));
  }

  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.02, 20);
  camera.position.copy(centro).addScaledVector(dir, dist);
  camera.lookAt(centro);
  camera.updateProjectionMatrix();
  renderer.render(cena, camera);
}
document.documentElement.dataset.pronto = '1';
`,
			'utf8',
		);
		const visOut = path.join(tmpVisDir, 'vis.js');
		const bVis = await rolldownVis({ input: entryVis });
		await bVis.write({ file: visOut, format: 'esm' });
		await bVis.close();
		const jsVis = fs.readFileSync(visOut, 'utf8');
		fs.rmSync(tmpVisDir, { recursive: true, force: true });

		const htmlIsolado = `<!doctype html><html><head><meta charset="utf-8"/><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#FAFAF8}canvas{display:block;width:100%;height:100%}</style></head><body><canvas id="c"></canvas><script type="module" src="/__a4-ipe-vis.js"></script></body></html>`;

		await page.route(`${URL_BASE}/__a4-ipe-vis.js`, async (route) => {
			await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: jsVis });
		});
		await page.route(`${URL_BASE}/__a4-ipe-vis*`, async (route) => {
			if (route.request().url().includes('__a4-ipe-vis.js')) return route.fallback();
			await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: htmlIsolado });
		});

		const capturarIsolado = async (nomeArq, query, w = 1536, hPx = 1536, destinoDir = OUT_DIR) => {
			await page.setViewportSize({ width: w, height: hPx });
			await page.goto(`${URL_BASE}/__a4-ipe-vis?${query}`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.pronto === '1', { timeout: 20000 });
			const destino = path.join(destinoDir, nomeArq);
			await page.screenshot({ path: destino });
			return destino;
		};

		// 1) Vista do estudo (azimute girado da peça: ~12,2°, elev 20°, fov 34°) + frente, perfil, topo, costas
		const arqEstudoCinza = await capturarIsolado('isolado-tres-quartos-cinza.png', `cor=cinza&az=${azEstudoPeca}&el=20&fov=34`);
		const arqEstudoCor = await capturarIsolado('isolado-tres-quartos-cor.png', `cor=v0&az=${azEstudoPeca}&el=20&fov=34`);
		const arqFrenteCinza = await capturarIsolado('isolado-frente-cinza.png', 'cor=cinza&az=0&el=14');
		const arqFrenteCor = await capturarIsolado('isolado-frente-cor.png', 'cor=v0&az=0&el=14');
		const arqPerfilCinza = await capturarIsolado('isolado-perfil-cinza.png', 'cor=cinza&az=90&el=14');
		const arqPerfilCor = await capturarIsolado('isolado-perfil-cor.png', 'cor=v0&az=90&el=14');
		const arqTopoCinza = await capturarIsolado('isolado-topo-cinza.png', 'cor=cinza&az=0&el=82');
		const arqTopoCor = await capturarIsolado('isolado-topo-cor.png', 'cor=v0&az=0&el=82');
		const arqCostasCor = await capturarIsolado('isolado-costas-cor.png', 'cor=v0&az=180&el=16');

		// Mede luminância real do verde da barriga no render WebGL isolado!
		{
			const pIso = PNG.sync.read(fs.readFileSync(arqEstudoCor));
			const lums = [], rs = [], gs = [], bs = [];
			for (let i = 0; i < pIso.width * pIso.height; i++) {
				const r = pIso.data[i * 4], g = pIso.data[i * 4 + 1], b = pIso.data[i * 4 + 2];
				if (g > r + 10 && g > b + 5 && g < 115 && r < 85 && b < 80) {
					lums.push(0.2126 * (r / 255) + 0.7152 * (g / 255) + 0.0722 * (b / 255));
					rs.push(r); gs.push(g); bs.push(b);
				}
			}
			lums.sort((a, b) => a - b); rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
			const med = (a) => (a.length ? a[Math.floor(a.length * 0.5)] : 0);
			const lumReal = med(lums);
			const errReal = Math.abs(lumReal - refEstudo.lumBarrigaEstudo) / refEstudo.lumBarrigaEstudo * 100;
			barrigaLumRender = {
				ok: errReal <= 15.0,
				lumWebGL: Number(lumReal.toFixed(4)),
				lumEstudo: Number(refEstudo.lumBarrigaEstudo.toFixed(4)),
				diferencaPct: Number(errReal.toFixed(2)),
				hexMediano: `#${med(rs).toString(16).padStart(2, '0')}${med(gs).toString(16).padStart(2, '0')}${med(bs).toString(16).padStart(2, '0')}`,
				pixelsAmostrados: lums.length,
			};
			console.log(`  conf3 WebGL real=${barrigaLumRender.ok ? 'PASS' : 'FAIL'} (${barrigaLumRender.hexMediano} Y=${barrigaLumRender.lumWebGL} vs estudo Y=${barrigaLumRender.lumEstudo}, diff=${barrigaLumRender.diferencaPct}%)`);
		}

		// 2) Silhuetas em preto nos 3 ângulos (frente, estudo, perfil)
		const tmpSilDir = fs.mkdtempSync(path.join(os.tmpdir(), 'a4-ipe-sil-'));
		const silFrente = await capturarIsolado('frente.png', 'cor=silhueta&az=0&el=14', 768, 768, tmpSilDir);
		const sil34 = await capturarIsolado('34.png', `cor=silhueta&az=${azEstudoPeca}&el=20`, 768, 768, tmpSilDir);
		const silPerfil = await capturarIsolado('perfil.png', 'cor=silhueta&az=90&el=14', 768, 768, tmpSilDir);
		await montarPrancha(
			path.join(OUT_DIR, 'silhuetas-3-angulos.png'),
			'Ipê-amarelo A4 R3 — Silhuetas em preto (3 ângulos)',
			[
				{ arquivo: silFrente, rotulo: 'Frente (0°, elev 14°)' },
				{ arquivo: sil34, rotulo: `Vista estudo (${azEstudoPeca}°, elev 20°)` },
				{ arquivo: silPerfil, rotulo: 'Perfil (90°, elev 14°)' },
			],
			3,
			460,
			460,
		);

		// 2b) Conferência 2 em WebGL real: compara Vitrine perto COM vs SEM Passaporte!
		const tmpComPass = await capturarIsolado('vit-com-pass.png', 'modo=vitrine&cam=perto&cor=v0&semPassaporte=0', 1440, 900, tmpSilDir);
		const tmpSemPass = await capturarIsolado('vit-sem-pass.png', 'modo=vitrine&cam=perto&cor=v0&semPassaporte=1', 1440, 900, tmpSilDir);
		{
			const pCom = PNG.sync.read(fs.readFileSync(tmpComPass));
			const pSem = PNG.sync.read(fs.readFileSync(tmpSemPass));
			const camPerto = criarCameraVitrine(vitV0, cameraMod, 'perto', 1440, 900);
			// Projeta bbox das copas na tela para contar só pixels amarelos da copa do ipê!
			const boxCopas = new THREE.Box3().setFromObject(confVitrine.partesVit.copaA).expandByObject(confVitrine.partesVit.copaB);
			let pxMinX = 1440, pxMaxX = 0, pxMinY = 900, pxMaxY = 0;
			const v = new THREE.Vector3();
			for (const x of [boxCopas.min.x, boxCopas.max.x])
				for (const y of [boxCopas.min.y, boxCopas.max.y])
					for (const z of [boxCopas.min.z, boxCopas.max.z]) {
						v.set(x, y, z).project(camPerto);
						const sx = (v.x * 0.5 + 0.5) * 1440, sy = (-v.y * 0.5 + 0.5) * 900;
						if (sx < pxMinX) pxMinX = sx; if (sx > pxMaxX) pxMaxX = sx;
						if (sy < pxMinY) pxMinY = sy; if (sy > pxMaxY) pxMaxY = sy;
					}
			const x0 = Math.max(0, Math.floor(pxMinX)), x1 = Math.min(1439, Math.ceil(pxMaxX));
			const y0 = Math.max(0, Math.floor(pxMinY)), y1 = Math.min(899, Math.ceil(pxMaxY));
			let totalAmarelo = 0, escurecidoPorPass = 0;
			for (let y = y0; y <= y1; y++) {
				for (let x = x0; x <= x1; x++) {
					const i = (y * 1440 + x) * 4;
					const rS = pSem.data[i], gS = pSem.data[i + 1], bS = pSem.data[i + 2];
					// Amarelo/mel sunlit na copa sem passaporte (r > 170, g > 130, r - b > 70)
					if (rS > 170 && gS > 130 && rS - bS > 70) {
						totalAmarelo++;
						const lumS = 0.2126 * rS + 0.7152 * gS + 0.0722 * bS;
						const lumC = 0.2126 * pCom.data[i] + 0.7152 * pCom.data[i + 1] + 0.0722 * pCom.data[i + 2];
						if (lumS - lumC > 14) escurecidoPorPass++;
					}
				}
			}
			const pctWebGL = totalAmarelo > 0 ? (escurecidoPorPass / totalAmarelo) * 100 : 0;
			sombraPassaporteRender = {
				ok: pctWebGL <= 10.0,
				pctAmareloEscurecidoPeloPassaporte: Number(pctWebGL.toFixed(2)),
				pxAmareloCopa: totalAmarelo,
				pxSombraPassaporte: escurecidoPorPass,
				limiteMaxPct: 10.0,
			};
			console.log(`  conf2 WebGL real (com vs sem Passaporte)=${sombraPassaporteRender.ok ? 'PASS' : 'FAIL'} (${sombraPassaporteRender.pctAmareloEscurecidoPeloPassaporte}% da área amarela, ${escurecidoPorPass}/${totalAmarelo} px, meta <=10%)`);
		}
		fs.rmSync(tmpSilDir, { recursive: true, force: true });

		// 3) Vitrine na aproximação, perto, quarto 3,7 m e mobile 390×844
		const capturarVitrine = async (nomeArq, cam, w, hPx) => {
			await page.setViewportSize({ width: w, height: hPx });
			await page.goto(`${URL_BASE}/prototipo-a3?cam=${cam}&cor=v0&base=baixa&giro=12&limpo=1&estatico=1`, {
				waitUntil: 'networkidle',
			});
			await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
			await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', { timeout: 20000 });
			await page.evaluate(() => window.__A3?.renderizarFrame());
			const destino = path.join(OUT_DIR, nomeArq);
			await page.screenshot({ path: destino });
			const camSt = await page.evaluate(() => window.__A3?.obterCameraEstado());
			return { destino, camSt };
		};

		const capAprox = await capturarVitrine('vitrine-aproximacao-cor.png', 'aproximacao', 1440, 900);
		const capPerto = await capturarVitrine('vitrine-perto-cor.png', 'perto', 1440, 900);
		await capturarVitrine('vitrine-quarto37-cor.png', 'quarto37', 1440, 900);
		await capturarVitrine('vitrine-mobile-390x844.png', 'aproximacao', 390, 844);

		// 4) Prancha antes × depois da Vitrine + regressão fora da máscara
		const refAprox = path.join(A3_REF_DIR, 'aproximacao-cor.png');
		const refPerto = path.join(A3_REF_DIR, 'perto-cor.png');
		if (fs.existsSync(refAprox) && fs.existsSync(refPerto)) {
			await montarPrancha(
				path.join(OUT_DIR, 'vitrine-antes-depois.png'),
				'Vitrine TraceFarm — Antes (A3) × Depois (A4 Ipê R3)',
				[
					{ arquivo: refAprox, rotulo: 'Aproximação — Antes (A3)' },
					{ arquivo: capAprox.destino, rotulo: 'Aproximação — Depois (A4 Ipê R3)' },
					{ arquivo: refPerto, rotulo: 'Perto — Antes (A3)' },
					{ arquivo: capPerto.destino, rotulo: 'Perto — Depois (A4 Ipê R3)' },
				],
				2,
				640,
				400,
			);

			const avaliarVistaReg = (refPath, novoPath, camSt, rotulo) => {
				const pngA = PNG.sync.read(fs.readFileSync(refPath));
				const pngB = PNG.sync.read(fs.readFileSync(novoPath));
				const cam3 = new THREE.PerspectiveCamera(camSt.fov, pngA.width / pngA.height, 0.05, 45);
				cam3.position.set(...camSt.posicao);
				cam3.lookAt(...camSt.alvo);
				cam3.updateMatrixWorld(true);
				cam3.updateProjectionMatrix();
				const masc = projetarMascaraArvoreESombra(vitV0, cam3, pngA.width, pngA.height, utils.DIRECAO_SOL, medidas.H);
				const res = avaliarRegressaoForaMascara(pngA, pngB, masc);
				return {
					rotulo,
					res,
					w: pngA.width,
					h: pngA.height,
					overlay: renderOverlayMascara(pngB, masc),
					heat: renderHeatmap(pngA.width, pngA.height, res.mapaDe),
				};
			};

			const regAprox = avaliarVistaReg(refAprox, capAprox.destino, capAprox.camSt, 'Aproximação');
			const regPerto = avaliarVistaReg(refPerto, capPerto.destino, capPerto.camSt, 'Perto');
			regressaoVitrine = {
				ok: regAprox.res.ok && regPerto.res.ok,
				aproximacao: { ...regAprox.res, mapaDe: undefined },
				perto: { ...regPerto.res, mapaDe: undefined },
			};

			await montarPrancha(
				path.join(OUT_DIR, 'regressao-vitrine.png'),
				'Regressão na Vitrine (R3) — Máscara (Ipê + sombra) e ΔE OKLab fora da máscara',
				[
					{
						rgba: regAprox.overlay, w: regAprox.w, h: regAprox.h,
						rotulo: `Aproximação · Máscara (${regAprox.res.fracaoMascaradaPct}% quadro)`,
					},
					{
						rgba: regAprox.heat, w: regAprox.w, h: regAprox.h,
						rotulo: `Aproximação [${regAprox.res.ok ? 'PASS' : 'FAIL'}] μ=${regAprox.res.media.toFixed(4)} p99=${regAprox.res.p99.toFixed(4)}`,
						corTexto: regAprox.res.ok ? '#185A37' : '#A61B1B',
					},
					{
						rgba: regPerto.overlay, w: regPerto.w, h: regPerto.h,
						rotulo: `Perto · Máscara (${regPerto.res.fracaoMascaradaPct}% quadro)`,
					},
					{
						rgba: regPerto.heat, w: regPerto.w, h: regPerto.h,
						rotulo: `Perto [${regPerto.res.ok ? 'PASS' : 'FAIL'}] μ=${regPerto.res.media.toFixed(4)} p99=${regPerto.res.p99.toFixed(4)}`,
						corTexto: regPerto.res.ok ? '#185A37' : '#A61B1B',
					},
				],
				2,
				560,
				350,
			);
			console.log(`  regressão fora máscara: aproximacao=${regAprox.res.ok ? 'PASS' : 'FAIL'} (μ=${regAprox.res.media}, p99=${regAprox.res.p99}) · perto=${regPerto.res.ok ? 'PASS' : 'FAIL'} (μ=${regPerto.res.media}, p99=${regPerto.res.p99})`);
		}

		// 5) Comparativo lado a lado FORA do git com QUATRO QUADROS no mesmo tamanho!
		const arqProto = path.join(ESTUDO_DIR, 'entrada-cor.png');
		if (fs.existsSync(arqProto) && fs.existsSync(arqEstudo)) {
			const destComp = path.join(ESTUDO_DIR, 'comparar-a4.png');
			const camAproxReal = new THREE.PerspectiveCamera(capAprox.camSt.fov, 1440 / 900, 0.05, 45);
			camAproxReal.position.set(...capAprox.camSt.posicao);
			camAproxReal.lookAt(...capAprox.camSt.alvo);
			camAproxReal.updateMatrixWorld(true);
			camAproxReal.updateProjectionMatrix();

			const [bufProto, bufEstudo, bufPeca, bufVitrineAprox] = await Promise.all([
				enquadrarMesmoTamanho(arqProto, 768, 0.82, 0.91),
				enquadrarMesmoTamanho(arqEstudo, 768, 0.82, 0.91),
				enquadrarMesmoTamanho(arqEstudoCor, 768, 0.82, 0.91),
				enquadrarArvoreDaVitrine(capAprox.destino, vitV0, camAproxReal, 768, 0.82, 0.91),
			]);
			await montarPrancha(
				destComp,
				`Ipê-amarelo R3 — Estudo IoU=${confEstudo.iou.inteira.toFixed(3)} · Aprox IoU=${confVitrine.aproximacao.iouInteira.toFixed(3)} · Perto IoU=${confVitrine.perto.iouInteira.toFixed(3)} · ${geomInteira.triangulos} tris`,
				[
					{ buffer: bufProto, rotulo: '1. Protótipo (A3)' },
					{ buffer: bufEstudo, rotulo: '2. Estudo aprovado (estudo-b)' },
					{ buffer: bufPeca, rotulo: `3. Peça vista do estudo (${azEstudoPeca}°, 20°)` },
					{ buffer: bufVitrineAprox, rotulo: '4. Peça na aproximação da Vitrine (12°)' },
				],
				4,
				768,
				768,
			);
			console.log(`  comparar-a4.png (4 quadros mesmo tamanho) gravado: ${destComp}`);
		}

		for (const f of fs.readdirSync(OUT_DIR)) {
			if (f.endsWith('.png')) {
				await otimizarPng(path.join(OUT_DIR, f));
			}
		}

		const totalBytes = tamanhoPastaBytes(OUT_DIR);
		capturasInfo = {
			totalBytes,
			totalMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
			limiteMB: 3.0,
			okTamanho: totalBytes <= 3 * 1024 * 1024,
			arquivos: fs.readdirSync(OUT_DIR).sort(),
			isolados: [arqEstudoCinza, arqEstudoCor, arqFrenteCinza, arqFrenteCor, arqPerfilCinza, arqPerfilCor, arqTopoCinza, arqTopoCor, arqCostasCor].map((p) => path.basename(p)),
		};
		console.log(`  capturas: ${capturasInfo.totalMB} MB (limite 3 MB) · console erros=${consoleErros.length}`);
	} finally {
		if (browser) await browser.close();
		encerrarProcesso(servidor);
	}
}

const sombraPassOkFinal = sombraPassaporteRender ? sombraPassaporte.ok && sombraPassaporteRender.ok : sombraPassaporte.ok;
const barrigaLumOkFinal = barrigaLumRender ? barrigaLum.ok && barrigaLumRender.ok : barrigaLum.ok;

const relatorio = {
	veredito:
		checkRes.ok &&
		buildRes.ok &&
		gateDuroOk &&
		matCodTs.status === 'PASS' &&
		detTs.status === 'PASS' &&
		hashA.hash === hashB.hash &&
		medidasOk &&
		orcamentoOk &&
		topologiaOk &&
		galhosOk.ok &&
		confEstudo.ok &&
		confVitrine.ok &&
		sombraPassOkFinal &&
		barrigaLumOkFinal &&
		troncoR3.ok &&
		costasCopaA.ok &&
		provaR2.ok &&
		acentoOk.ok &&
		interpenRes.ok &&
		folgasRes.ok &&
		!sabFlutuaRes.ok &&
		!sabAcentoRes.ok &&
		consoleErros.length === 0 &&
		(regressaoVitrine ? regressaoVitrine.ok : true) &&
		(capturasInfo ? capturasInfo.okTamanho : true)
			? 'PASS'
			: 'FAIL',
	check: { ok: checkRes.ok, duracaoMs: checkRes.duracaoMs },
	build: { ok: buildRes.ok, duracaoMs: buildRes.duracaoMs },
	gateDuroOk,
	gatePartes: gatePartes.map((p) => ({
		chave: p.chave,
		veredito: p.veredito,
		resumo: p.resumo,
		regras: p.regras.map((r) => ({ id: r.id, status: r.status, medido: r.medido })),
	})),
	fonteTs: {
		materialECodigo: matCodTs,
		determinismo: detTs,
		hashA: hashA.hash,
		hashB: hashB.hash,
		identico: hashA.hash === hashB.hash,
	},
	arvoreInteira: {
		triangulos: geomInteira.triangulos,
		chamadasDesenho: geomInteira.chamadasDesenho,
		facetas: geomInteira.facetas.length,
		alturaFracH: Number((altMedida / medidas.H).toFixed(4)),
		larguraFracH: Number(largFracH.toFixed(4)),
		profundidadeFracH: Number((profMedida / medidas.H).toFixed(4)),
		erroAltPct: Number(erroAltPct.toFixed(3)),
		minYFracH: Number((boxArv.min.y / medidas.H).toFixed(5)),
		medidasOk,
		orcamentoOk,
		topologiaOk,
		angulos: {
			medianaGraus: Number(geomInteira.angulos.medianaGraus.toFixed(2)),
			pctFaixaProibida: Number(geomInteira.angulos.porcentagemFaixaProibida.toFixed(2)),
		},
		tamanhos: {
			G: Number(geomInteira.tamanhos.porcentagemArea.G.toFixed(1)),
			M: Number(geomInteira.tamanhos.porcentagemArea.M.toFixed(1)),
			P: Number(geomInteira.tamanhos.porcentagemArea.P.toFixed(1)),
			razaoMaiorMenor: Number(geomInteira.tamanhos.razaoMaiorMenor.toFixed(2)),
		},
	},
	conferenciaEstudo: {
		ok: confEstudo.ok,
		azEstudo: confEstudo.azEstudo,
		iou: confEstudo.iou,
		copaAProporcao: confEstudo.copaAProporcao,
		vaoCeu: confEstudo.vaoCeu,
		barriga: confEstudo.barriga,
	},
	conferencia1Vitrine: {
		ok: confVitrine.ok,
		contatoRefPx: confVitrine.contatoRefPx,
		aproximacao: { ...confVitrine.aproximacao, rend: undefined },
		perto: { ...confVitrine.perto, rend: undefined },
	},
	conferencia2SombraPassaporte: {
		ok: sombraPassOkFinal,
		geometrico: sombraPassaporte,
		renderWebGL: sombraPassaporteRender,
	},
	conferencia3BarrigaLuminancia: {
		ok: barrigaLumOkFinal,
		fisico: barrigaLum,
		renderWebGL: barrigaLumRender,
	},
	conferencia4TroncoEGalhos: troncoR3,
	conferencia5CostasCopaA: costasCopaA,
	provaR2,
	galhosDentroCopas: galhosOk,
	acento: acentoOk,
	folgas: folgasRes,
	interpenetracao: interpenRes,
	sabotagens: {
		ok: !sabFlutuaRes.ok && !sabAcentoRes.ok,
		copaFlutuando: { detectouFail: !sabFlutuaRes.ok, detalhes: sabFlutuaRes.detalhes },
		acentoMetade: { detectouFail: !sabAcentoRes.ok, pctAreaCopa3D: sabAcentoRes.pctAreaCopa3D },
	},
	consoleErros,
	regressaoVitrine,
	capturas: capturasInfo,
};

fs.writeFileSync(path.join(OUT_DIR, 'metricas.json'), JSON.stringify(relatorio, null, 2) + '\n', 'utf8');
console.log(`\n[A4 ipê R3] VEREDITO FINAL: ${relatorio.veredito}`);
process.exit(relatorio.veredito === 'PASS' ? 0 : 1);
