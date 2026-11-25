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

const PORTA = 4411;
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const SOMENTE_NODE = process.argv.includes('--so-node');
const PULAR_BUILD = process.argv.includes('--sem-build');

const OUT_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'ipe', 'rodada-1');
const A3_REF_DIR = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');
const ESTUDO_DIR = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/arvore';
const ARQ_ARVORE_TS = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'arvore.ts');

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

	const [medidas, paleta, utils, vitrine, arvore] = await Promise.all([
		imp('medidas.ts'),
		imp('paleta.ts'),
		imp('geometria-utils.ts'),
		imp('vitrine.ts'),
		imp('pecas/arvore.ts'),
	]);
	return { medidas, paleta, utils, vitrine, arvore };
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

/** Verifica se um ponto está estritamente dentro de uma malha fechada (raycast determinístico). */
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

	obj.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		const idx = no.geometry.getIndex();
		const total = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const mat = no.matrixWorld;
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
	const mTronco = extrairTriangulosMundo(partes.tronco);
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
	void mTronco;
	return {
		ok: detalhes.every((d) => d.ok),
		detalhes,
	};
}

/** Mede fração de área geométrica de faces pintadas em #FFE100 sobre a árvore inteira. */
function validarFracaoAcento(arvoreObj, acentoHex) {
	const cAlvo = new THREE.Color(acentoHex);
	const labAlvo = linearSrgbParaOklab(cAlvo.r, cAlvo.g, cAlvo.b);
	let areaTotal = 0;
	let areaAcento = 0;
	let trisAcento = 0;
	let trisTotal = 0;

	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const cr = new THREE.Vector3();

	arvoreObj.traverse((no) => {
		if (!no.isMesh) return;
		const pos = no.geometry.attributes.position;
		const col = no.geometry.attributes.color;
		if (!pos || !col) return;
		const total = Math.floor(pos.count / 3);
		for (let t = 0; t < total; t++) {
			const i0 = t * 3;
			v0.fromBufferAttribute(pos, i0);
			v1.fromBufferAttribute(pos, i0 + 1);
			v2.fromBufferAttribute(pos, i0 + 2);
			e1.subVectors(v1, v0);
			e2.subVectors(v2, v0);
			const area = 0.5 * cr.crossVectors(e1, e2).length();
			areaTotal += area;
			trisTotal++;

			const lab = linearSrgbParaOklab(col.getX(i0), col.getY(i0), col.getZ(i0));
			if (deltaEOklab(lab, labAlvo) <= 0.015) {
				areaAcento += area;
				trisAcento++;
			}
		}
	});

	const pctArea = areaTotal > 0 ? (areaAcento / areaTotal) * 100 : 0;
	return {
		ok: pctArea > 0.3 && pctArea <= 8.0,
		pctArea: Number(pctArea.toFixed(2)),
		trisAcento,
		trisTotal,
		limiteMaxPct: 8.0,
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

function validarSemInterpenetracaoArvore(vitRef, partes, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const mArvore = extrairTriangulosMundo(vitRef.arvore);
	const violacoes = [];

	// 1) Árvore vs outras peças sólidas da Vitrine (exceto terreno-solo onde assenta)
	const ignorar = new Set([
		'arvore-ipe', 'terreno-solo', 'vidro-tras', 'vidro-esq', 'vidro-dir',
		'vidro-frente', 'vidro-topo', 'vidro-topo-sombra', 'piso-sombra',
	]);
	vitRef.raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		if (ignorar.has(no.name)) return;
		const mOutra = extrairTriangulosMundo(no);
		if (!boxesSobrepoem(mArvore.box, mOutra.box, -1e-4)) return;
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

	// 2) Entre as 3 copas (evitar atravessamento / z-fighting interno entre massas de copa)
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

	return { ok: violacoes.length === 0, violacoes };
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

/** Projeta a caixa da árvore + sua sombra projetada pelo DIRECAO_SOL no terreno/piso para máscara de regressão. */
function projetarMascaraArvoreESombra(vitRef, camera, W, Hpx, dirSol, H) {
	vitRef.raiz.updateMatrixWorld(true);
	camera.updateMatrixWorld(true);
	const projetar = (p) => {
		const v = p.clone().project(camera);
		return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * Hpx];
	};

	const box = new THREE.Box3().setFromObject(vitRef.arvore);
	// Expande levemente para cobrir tanto a copa antiga (A3) quanto a nova (A4)
	box.expandByScalar(0.035 * H);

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

	// 1) Volume da árvore
	adicionarCaixa(cantos);

	// 2) Sombra projetada da árvore sobre o Patamar 2, Patamar 1 e piso (y = 0)
	const planosSombraY = [vitRef.yTopoBase + 0.26 * H, vitRef.yTopoBase + 0.16 * H, 0];
	for (const yPlano of planosSombraY) {
		const projSombra = cantos.map((c) => {
			const t = Math.max(0, (c.y - yPlano) / dirSol.y);
			return new THREE.Vector3(c.x - dirSol.x * t, yPlano, c.z - dirSol.z * t);
		});
		// Fecho convexo simples em 2D dos pontos projetados da sombra + cantos
		const pts2d = projSombra.map(projetar);
		for (let i = 0; i < pts2d.length; i++) {
			for (let j = i + 1; j < pts2d.length; j++) {
				for (let k = j + 1; k < pts2d.length; k++) {
					tris.push([pts2d[i][0], pts2d[i][1], pts2d[j][0], pts2d[j][1], pts2d[k][0], pts2d[k][1]]);
				}
			}
		}
	}

	return rasterizarTris(W, Hpx, tris, 10);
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
		const inputBuf = c.rgba
			? await sharp(c.rgba, { raw: { width: c.w, height: c.h, channels: 4 } })
					.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
					.png({ compressionLevel: 9 })
					.toBuffer()
			: await sharp(c.arquivo)
					.resize(cellW, cellH, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
					.png({ compressionLevel: 9 })
					.toBuffer();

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

console.log('[A4 ipê] Iniciando gate completo...');

// 1) Check e Build
const checkRes = PULAR_BUILD ? { ok: true, duracaoMs: 0, pulado: true } : rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = PULAR_BUILD
	? { ok: true, duracaoMs: 0, pulado: true }
	: checkRes.ok
		? rodarComandoRaiz('npm', ['run', 'build'])
		: { ok: false, duracaoMs: 0 };
console.log(`  astro check: ${checkRes.ok ? 'PASS' : 'FAIL'} (${checkRes.duracaoMs}ms)`);
console.log(`  astro build: ${buildRes.ok ? 'PASS' : 'FAIL'} (${buildRes.duracaoMs}ms)`);

// 2) Gate low-poly (esbuild + gate.mjs nas 4 partes + fonte .ts)
const gatePartes = await rodarGateLowPolyPartes();
for (const p of gatePartes) {
	const fails = p.regras.filter((r) => r.status === 'FAIL').map((r) => `${r.id}: ${r.medido}`);
	console.log(`  gate [${p.chave}]: ${p.veredito} (${p.resumo.PASS} PASS, ${p.resumo.FAIL} FAIL, ${p.resumo.AVISO} AVISO)${fails.length ? ' -> ' + fails.join(' | ') : ''}`);
}

// 3) Validações geométricas em Node
const { medidas, paleta, utils, vitrine, arvore } = await carregarModulosNode();
const codigoFonteTs = fs.readFileSync(ARQ_ARVORE_TS, 'utf8');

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
const erroLargPct = (Math.abs(largMedida - medidas.ARVORE.larguraCopa) / medidas.ARVORE.larguraCopa) * 100;
const erroBaseFracH = Math.abs(boxArv.min.y) / medidas.H;

const medidasOk = erroAltPct <= 0.5 && erroLargPct <= 0.5 && erroBaseFracH <= 0.001;
const orcamentoOk = geomInteira.triangulos <= 350 && geomInteira.chamadasDesenho >= 1 && geomInteira.chamadasDesenho <= 2;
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
const acentoOk = validarFracaoAcento(arvA, paleta.PALETA_V0.acento);

const vitV0 = vitrine.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const interpenRes = validarSemInterpenetracaoArvore(vitV0, partesReais, medidas.H);
const folgasRes = validarFolgas(vitV0, medidas.VITRINE, medidas.H);

// 4) Duas sabotagens obrigatórias do briefing (docs/gauntlet/a4/ipe.md)
// Sabotagem 1: uma copa erguida 3% H sem galho dentro
const partesSabFlutua = arvore.criarPartesIpe({ modoCor: 'v0', sabotagemCopaFlutuando: true });
const sabFlutuaRes = validarGalhosDentroDasCopas(partesSabFlutua, medidas.H);

// Sabotagem 2: metade das faces altas em #FFE100
const partesSabAcento = arvore.criarPartesIpe({ modoCor: 'v0', sabotagemAcentoMetade: true });
const grupoSabAcento = new THREE.Group();
grupoSabAcento.add(partesSabAcento.tronco, partesSabAcento.copaA, partesSabAcento.copaB, partesSabAcento.copaC);
const sabAcentoRes = validarFracaoAcento(grupoSabAcento, paleta.PALETA_V0.acento);

console.log(`  inteira: ${geomInteira.triangulos} tris, ${geomInteira.chamadasDesenho} call(s), alt=${(altMedida / medidas.H * 100).toFixed(2)}% H (err ${erroAltPct.toFixed(3)}%), larg=${(largMedida / medidas.H * 100).toFixed(2)}% H (err ${erroLargPct.toFixed(3)}%), prof=${(profMedida / medidas.H * 100).toFixed(2)}% H`);
console.log(`  topologia=${topologiaOk ? 'PASS' : 'FAIL'} · galhos=${galhosOk.ok ? 'PASS' : 'FAIL'} (${galhosOk.detalhes.map((d) => `${d.nome}:${d.vertsDentro}v/${(d.penetracaoFracH * 100).toFixed(1)}%H`).join(', ')})`);
console.log(`  acento #FFE100=${acentoOk.ok ? 'PASS' : 'FAIL'} (${acentoOk.pctArea}% área, ${acentoOk.trisAcento}/${acentoOk.trisTotal} tris)`);
console.log(`  folgas=${folgasRes.ok ? 'PASS' : 'FAIL'} (vidro min=${folgasRes.minVidroPctH}% H, casa=${folgasRes.folgaCasaXPctH}% H) · interpen=${interpenRes.ok ? 'PASS' : 'FAIL'}`);
console.log(`  sabotagens: copaFlutuando=${!sabFlutuaRes.ok ? 'PASS (FAIL detectado)' : 'ERRO'} · acentoMetade=${!sabAcentoRes.ok ? `PASS (FAIL detectado: ${sabAcentoRes.pctArea}%)` : 'ERRO'}`);

// 5) Capturas no navegador (porta 4411, 1 servidor, 1 navegador)
let capturasInfo = null;
let regressaoVitrine = null;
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

		// A) Empacota visualizador isolado multi-ângulo com rolldown em memória (zero alteração no repo, 100% mesma luz A3)
		const rolldownPathVis = path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs');
		const { rolldown: rolldownVis } = await import(pathToFileURL(rolldownPathVis).href);
		const tmpVisDir = fs.mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-ipe-vis-'));
		const entryVis = path.join(tmpVisDir, 'entry.ts');
		fs.writeFileSync(
			entryVis,
			`import * as THREE from 'three';
import { criarArvore } from ${JSON.stringify(ARQ_ARVORE_TS)};
import { criarLuzEPalco } from ${JSON.stringify(path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'luz.ts'))};

const params = new URLSearchParams(location.search);
const cor = (params.get('cor') || 'v0') as 'v0' | 'cinza' | 'silhueta' | 'id';
const az = Number(params.get('az') ?? 32);
const el = Number(params.get('el') ?? 20);
const fov = Number(params.get('fov') ?? 34);
const fill = Number(params.get('fill') ?? 0.8);

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);

const cena = new THREE.Scene();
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

		const capturarIsolado = async (nomeArq, query) => {
			await page.setViewportSize({ width: 1536, height: 1536 });
			await page.goto(`${URL_BASE}/__a4-ipe-vis?${query}`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.pronto === '1', { timeout: 20000 });
			const destino = path.join(OUT_DIR, nomeArq);
			await page.screenshot({ path: destino });
			return destino;
		};

		// 1) Três quartos oficial via /prototipo-a3?peca=arvore (garante 100% paridade com entrada-cor.png!)
		const capturarOficialPeca = async (nomeArq, modoCor) => {
			await page.setViewportSize({ width: 1536, height: 1536 });
			await page.goto(`${URL_BASE}/prototipo-a3?peca=arvore&cor=${modoCor}&limpo=1&estatico=1`, { waitUntil: 'networkidle' });
			await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
			await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', { timeout: 20000 });
			await page.evaluate(() => window.__A3?.renderizarFrame());
			const destino = path.join(OUT_DIR, nomeArq);
			await page.screenshot({ path: destino });
			return destino;
		};

		const arq34Cinza = await capturarOficialPeca('isolado-tres-quartos-cinza.png', 'cinza');
		const arq34Cor = await capturarOficialPeca('isolado-tres-quartos-cor.png', 'v0');
		const arqFrenteCinza = await capturarIsolado('isolado-frente-cinza.png', 'cor=cinza&az=0&el=14');
		const arqFrenteCor = await capturarIsolado('isolado-frente-cor.png', 'cor=v0&az=0&el=14');
		const arqPerfilCinza = await capturarIsolado('isolado-perfil-cinza.png', 'cor=cinza&az=90&el=14');
		const arqPerfilCor = await capturarIsolado('isolado-perfil-cor.png', 'cor=v0&az=90&el=14');
		const arqTopoCinza = await capturarIsolado('isolado-topo-cinza.png', 'cor=cinza&az=0&el=82');
		const arqTopoCor = await capturarIsolado('isolado-topo-cor.png', 'cor=v0&az=0&el=82');
		const arqCostasCor = await capturarIsolado('isolado-costas-cor.png', 'cor=v0&az=180&el=16');

		// 2) Silhuetas em preto nos 3 ângulos (frente, 3/4, perfil)
		const tmpSilDir = fs.mkdtempSync(path.join(os.tmpdir(), 'a4-ipe-sil-'));
		const silFrente = path.join(tmpSilDir, 'frente.png');
		const sil34 = path.join(tmpSilDir, '34.png');
		const silPerfil = path.join(tmpSilDir, 'perfil.png');
		for (const [arq, q] of [
			[silFrente, 'cor=silhueta&az=0&el=14'],
			[sil34, 'cor=silhueta&az=32&el=20'],
			[silPerfil, 'cor=silhueta&az=90&el=14'],
		]) {
			await page.setViewportSize({ width: 768, height: 768 });
			await page.goto(`${URL_BASE}/__a4-ipe-vis?${q}`, { waitUntil: 'networkidle' });
			await page.waitForFunction(() => document.documentElement.dataset.pronto === '1', { timeout: 20000 });
			await page.screenshot({ path: arq });
		}
		await montarPrancha(
			path.join(OUT_DIR, 'silhuetas-3-angulos.png'),
			'Ipê-amarelo A4 — Silhuetas em preto (3 ângulos)',
			[
				{ arquivo: silFrente, rotulo: 'Frente (0°, elev 14°)' },
				{ arquivo: sil34, rotulo: 'Três quartos (32°, elev 20°)' },
				{ arquivo: silPerfil, rotulo: 'Perfil (90°, elev 14°)' },
			],
			3,
			460,
			460,
		);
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

		// 4) Prancha antes × depois da Vitrine (A3 rodada 3 vs A4 ipê)
		const refAprox = path.join(A3_REF_DIR, 'aproximacao-cor.png');
		const refPerto = path.join(A3_REF_DIR, 'perto-cor.png');
		if (fs.existsSync(refAprox) && fs.existsSync(refPerto)) {
			await montarPrancha(
				path.join(OUT_DIR, 'vitrine-antes-depois.png'),
				'Vitrine TraceFarm — Antes (A3) × Depois (A4 Ipê)',
				[
					{ arquivo: refAprox, rotulo: 'Aproximação — Antes (A3)' },
					{ arquivo: capAprox.destino, rotulo: 'Aproximação — Depois (A4 Ipê)' },
					{ arquivo: refPerto, rotulo: 'Perto — Antes (A3)' },
					{ arquivo: capPerto.destino, rotulo: 'Perto — Depois (A4 Ipê)' },
				],
				2,
				640,
				400,
			);

			// Regressão de cor fora da máscara do ipê + sombra dele!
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
				'Regressão na Vitrine — Máscara (Ipê + sombra) e ΔE OKLab fora da máscara',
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

		// 5) Comparativo lado a lado FORA do git (protótipo | estudo-b | peça A4)
		const arqProto = path.join(ESTUDO_DIR, 'entrada-cor.png');
		const arqEstudo = path.join(ESTUDO_DIR, 'estudo-b.png');
		if (fs.existsSync(arqProto) && fs.existsSync(arqEstudo)) {
			const destComp = path.join(ESTUDO_DIR, 'comparar-a4.png');
			await montarPrancha(
				destComp,
				'Ipê-amarelo — Protótipo A3 × Estudo B aprovado × Peça final A4',
				[
					{ arquivo: arqProto, rotulo: '1. Protótipo (A3)' },
					{ arquivo: arqEstudo, rotulo: '2. Estudo aprovado (estudo-b)' },
					{ arquivo: arq34Cor, rotulo: '3. Peça final (A4)' },
				],
				3,
				768,
				768,
			);
			console.log(`  comparar-a4.png gravado fora do git: ${destComp}`);
		}

		// Otimiza todos os PNGs em rodada-1 (mantendo 1536×1536 nos isolados e total <= 3 MB)
		for (const f of fs.readdirSync(OUT_DIR)) {
			if (f.endsWith('.png')) {
				await otimizarPng(path.join(OUT_DIR, f));
			}
		}

		// Remove redundantes se ultrapassar 3 MB (mantém sempre tudo pedido no comum.md)
		const totalBytes = tamanhoPastaBytes(OUT_DIR);
		capturasInfo = {
			totalBytes,
			totalMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
			limiteMB: 3.0,
			okTamanho: totalBytes <= 3 * 1024 * 1024,
			arquivos: fs.readdirSync(OUT_DIR).sort(),
			isolados: [arq34Cinza, arq34Cor, arqFrenteCinza, arqFrenteCor, arqPerfilCinza, arqPerfilCor, arqTopoCinza, arqTopoCor, arqCostasCor].map((p) => path.basename(p)),
		};
		console.log(`  capturas: ${capturasInfo.totalMB} MB (limite 3 MB) · console erros=${consoleErros.length}`);
	} finally {
		if (browser) await browser.close();
		encerrarProcesso(servidor);
	}
}

const gatePartesOk = gatePartes.every((p) => p.veredito === 'PASS');
const relatorio = {
	veredito:
		checkRes.ok &&
		buildRes.ok &&
		gatePartesOk &&
		matCodTs.status === 'PASS' &&
		detTs.status === 'PASS' &&
		hashA.hash === hashB.hash &&
		medidasOk &&
		orcamentoOk &&
		topologiaOk &&
		galhosOk.ok &&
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
		larguraFracH: Number((largMedida / medidas.H).toFixed(4)),
		profundidadeFracH: Number((profMedida / medidas.H).toFixed(4)),
		erroAltPct: Number(erroAltPct.toFixed(3)),
		erroLargPct: Number(erroLargPct.toFixed(3)),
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
	galhosDentroCopas: galhosOk,
	acento: acentoOk,
	folgas: folgasRes,
	interpenetracao: interpenRes,
	sabotagens: {
		ok: !sabFlutuaRes.ok && !sabAcentoRes.ok,
		copaFlutuando: { detectouFail: !sabFlutuaRes.ok, detalhes: sabFlutuaRes.detalhes },
		acentoMetade: { detectouFail: !sabAcentoRes.ok, pctArea: sabAcentoRes.pctArea },
	},
	consoleErros,
	regressaoVitrine,
	capturas: capturasInfo,
};

fs.writeFileSync(path.join(OUT_DIR, 'metricas.json'), JSON.stringify(relatorio, null, 2) + '\n', 'utf8');
console.log(`\n[A4 ipê] VEREDITO FINAL: ${relatorio.veredito}`);
process.exit(relatorio.veredito === 'PASS' ? 0 : 1);
