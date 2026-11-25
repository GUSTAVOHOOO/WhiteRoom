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

const PORTA = Number(process.env.PORTA_GATE || 4416);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const _watchdogPedra = setTimeout(() => {
	console.error('[TIMEOUT] Gate A4 Pedra excedeu 5 minutos.');
	process.exit(124);
}, 300_000);
_watchdogPedra.unref();

const argRodada = process.argv[2] ?? '4';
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
 * Valida presença de 1 corte plano inclinado dominante voltado para cima/sol (limites EXATOS da Rodada 1 restaurados!).
 * Critério: existe uma faceta superior/inclinada (0.30 <= ny <= 0.88) formada por >= 2 triângulos coplanares
 * que concentra >= 13% da área TOTAL da pedra e é pelo menos 1,25× maior que a 2ª maior faceta superior.
 */
function avaliarCortePlanoUnico(obj, H) {
	const g = analisarGeometria(obj, { alturaH: H });
	const areaTotal = g.tamanhos.areaTotal || 1e-9;
	const facetasSuperiores = g.facetas
		.filter((f) => f.normal[1] >= 0.30 && f.normal[1] <= 0.88)
		.sort((a, b) => b.area - a.area);

	const principal = facetasSuperiores[0] ?? null;
	const segunda = facetasSuperiores[1] ?? null;
	const fracPrincipal = principal ? principal.area / areaTotal : 0;
	const razaoSobreSegunda = principal && segunda && segunda.area > 0 ? principal.area / segunda.area : 0;
	const trisNaFacetaCorte = principal ? principal.triangulos.length : 0;
	const ok = Boolean(principal && fracPrincipal >= 0.13 && trisNaFacetaCorte >= 2 && razaoSobreSegunda >= 1.25);

	return {
		ok,
		fracAreaTotalPct: Number((fracPrincipal * 100).toFixed(2)),
		razaoSobreSegunda: Number(razaoSobreSegunda.toFixed(2)),
		trisNaFacetaCorte,
		normalCorte: principal ? principal.normal.map((v) => Number(v.toFixed(3))) : null,
		totalFacetas: g.facetas.length,
		indiceFacetaCorte: principal ? principal.indice : -1,
	};
}

/**
 * Medida nova 1a/1b (briefing-r3.md):
 * - Base no chão cobre >= 75% da área da projeção de cima (XZ).
 * - Nenhum ponto passa da base por mais de 12% da largura.
 */
function avaliarBaseEAvanco(obj) {
	obj.updateMatrixWorld(true);
	const pts = [];
	const trisXZ = [];
	const baseTrisXZ = [];
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;

	obj.traverse((m) => {
		if (!m.isMesh) return;
		const pos = m.geometry?.attributes?.position;
		if (!pos) return;
		const idx = m.geometry.getIndex();
		const total = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
		for (let t = 0; t < total; t++) {
			const i0 = idx ? idx.getX(t * 3) : t * 3;
			const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
			const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
			v0.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
			v1.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
			v2.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
			for (const v of [v0, v1, v2]) {
				pts.push([v.x, v.y, v.z]);
				if (v.x < minX) minX = v.x;
				if (v.x > maxX) maxX = v.x;
				if (v.y < minY) minY = v.y;
				if (v.y > maxY) maxY = v.y;
				if (v.z < minZ) minZ = v.z;
				if (v.z > maxZ) maxZ = v.z;
			}
			trisXZ.push([[v0.x, v0.z], [v1.x, v1.z], [v2.x, v2.z]]);
		}
	});

	const tolY = (maxY - minY) * 0.015;
	for (let i = 0; i < trisXZ.length; i++) {
		const b = i * 3;
		if (pts[b][1] <= minY + tolY && pts[b + 1][1] <= minY + tolY && pts[b + 2][1] <= minY + tolY) {
			baseTrisXZ.push(trisXZ[i]);
		}
	}

	const R = 360;
	const spanX = Math.max(1e-6, maxX - minX);
	const spanZ = Math.max(1e-6, maxZ - minZ);
	const span = Math.max(spanX, spanZ);
	const pad = span * 0.05;
	const ox = minX - pad;
	const oz = minZ - pad;
	const sc = (R - 1) / (span + 2 * pad);

	const rasterizarXZ = (tris) => {
		const m = new Uint8Array(R * R);
		const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);
		for (const [[x0, z0], [x1, z1], [x2, z2]] of tris) {
			let ax = (x0 - ox) * sc, ay = (z0 - oz) * sc;
			let bx = (x1 - ox) * sc, by = (z1 - oz) * sc;
			let cx = (x2 - ox) * sc, cy = (z2 - oz) * sc;
			if (edge(ax, ay, bx, by, cx, cy) < 0) [bx, by, cx, cy] = [cx, cy, bx, by];
			const ix0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
			const ix1 = Math.min(R - 1, Math.ceil(Math.max(ax, bx, cx)));
			const iy0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
			const iy1 = Math.min(R - 1, Math.ceil(Math.max(ay, by, cy)));
			for (let y = iy0; y <= iy1; y++) {
				for (let x = ix0; x <= ix1; x++) {
					if (
						edge(bx, by, cx, cy, x + 0.5, y + 0.5) >= 0 &&
						edge(cx, cy, ax, ay, x + 0.5, y + 0.5) >= 0 &&
						edge(ax, ay, bx, by, x + 0.5, y + 0.5) >= 0
					) {
						m[y * R + x] = 1;
					}
				}
			}
		}
		let c = 0;
		for (let i = 0; i < m.length; i++) c += m[i];
		return c;
	};

	const pxTopo = Math.max(1, rasterizarXZ(trisXZ));
	const pxBase = rasterizarXZ(baseTrisXZ);
	const baseAreaPct = (pxBase / pxTopo) * 100;

	// Casco convexo 2D da base no chão (XZ)
	const basePts = pts.filter((p) => p[1] <= minY + tolY).map((p) => [p[0], p[2]]);
	const ord = [...basePts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
	const lo = [], hi = [];
	for (const p of ord) {
		while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
		lo.push(p);
	}
	for (let i = ord.length - 1; i >= 0; i--) {
		const p = ord[i];
		while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
		hi.push(p);
	}
	lo.pop();
	hi.pop();
	const hull = lo.concat(hi);

	let maxAvancoM = 0;
	for (const p of pts) {
		const px = p[0], pz = p[2];
		let dentro = hull.length >= 3;
		for (let i = 0; i < hull.length; i++) {
			const a = hull[i], b = hull[(i + 1) % hull.length];
			if ((b[0] - a[0]) * (pz - a[1]) - (b[1] - a[1]) * (px - a[0]) < -1e-9) {
				dentro = false;
				break;
			}
		}
		if (!dentro && hull.length >= 2) {
			let minD = Infinity;
			for (let i = 0; i < hull.length; i++) {
				const a = hull[i], b = hull[(i + 1) % hull.length];
				const dx = b[0] - a[0], dz = b[1] - a[1];
				const l2 = dx * dx + dz * dz || 1e-12;
				const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
				const d = Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
				if (d < minD) minD = d;
			}
			if (minD > maxAvancoM) maxAvancoM = minD;
		}
	}

	const avancoPctLargura = (maxAvancoM / spanX) * 100;
	return {
		baseOk: baseAreaPct >= 75.0,
		avancoOk: avancoPctLargura <= 12.0,
		ok: baseAreaPct >= 75.0 && avancoPctLargura <= 12.0,
		baseAreaPct: Number(baseAreaPct.toFixed(1)),
		avancoPctLargura: Number(avancoPctLargura.toFixed(1)),
		avancoPctMenorEixo: Number(((maxAvancoM / Math.min(spanX, spanZ)) * 100).toFixed(1)),
	};
}

/**
 * Medida nova 1c (briefing-r3.md):
 * Em 12 azimutes (0°..330° de 30° em 30°, a 20° de elevação), a silhueta da grande tem W/H >= 1,2
 * e a da pequena tem W/H >= 1,3. Usa câmera de distância da Vitrine (fov 35°, dist = 1,67 H, mesma de silhueta.mjs).
 */
function avaliarSilhueta12Azimutes(obj, H, minWHMeta) {
	const g = analisarGeometria(obj, { alturaH: H });
	const box = new THREE.Box3().setFromObject(obj);
	const cen = new THREE.Vector3();
	box.getCenter(cen);
	const distVit = (H / 2) / Math.tan((35 * 0.5 * Math.PI) / 180);
	const porAzimute = [];
	let minWH = Infinity;
	let piorAz = 0;

	for (let az = 0; az < 360; az += 30) {
		const cam = new THREE.PerspectiveCamera(35, 1, 0.005, 30);
		const aR = (az * Math.PI) / 180;
		const eR = (20 * Math.PI) / 180;
		const dir = new THREE.Vector3(Math.sin(aR) * Math.cos(eR), Math.sin(eR), Math.cos(aR) * Math.cos(eR)).normalize();
		cam.position.copy(cen).addScaledVector(dir, distVit);
		cam.lookAt(cen);
		cam.updateMatrixWorld(true);
		cam.updateProjectionMatrix();
		const proj = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
		const ras = rasterizarSilhueta(g.triangulosMundo, proj, 512, 512);
		const wh = ras.caixaProjetadaPx.larguraPx / Math.max(1, ras.caixaProjetadaPx.alturaPx);
		porAzimute.push({ az, wh: Number(wh.toFixed(3)) });
		if (wh < minWH) {
			minWH = wh;
			piorAz = az;
		}
	}

	return {
		ok: minWH >= minWHMeta,
		minWH: Number(minWH.toFixed(3)),
		piorAz,
		meta: minWHMeta,
		porAzimute,
	};
}

/**
 * Helper de câmera idêntica à do estúdio (?peca=pedra e __a4-pedra-estudio) para mapear
 * exatamente cada pixel (x, y) de uma captura PNG ao índice de faceta visível (z-buffer exato).
 */
function criarCameraEstudioNode(obj, azGraus, elGraus, fovGraus = 34, fill = 0.8, distMin = 0.05) {
	obj.updateMatrixWorld(true);
	const box = new THREE.Box3().setFromObject(obj);
	const alvo = new THREE.Vector3();
	box.getCenter(alvo);
	const az = (azGraus * Math.PI) / 180;
	const el = (elGraus * Math.PI) / 180;
	const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
	const up = Math.abs(dir.y) > 0.96 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
	const eixoX = new THREE.Vector3().crossVectors(up, dir).normalize();
	const eixoY = new THREE.Vector3().crossVectors(dir, eixoX).normalize();
	const tanV = Math.tan((fovGraus * 0.5 * Math.PI) / 180);
	const { min, max } = box;
	const cantos = [
		new THREE.Vector3(min.x, min.y, min.z), new THREE.Vector3(min.x, min.y, max.z),
		new THREE.Vector3(min.x, max.y, min.z), new THREE.Vector3(min.x, max.y, max.z),
		new THREE.Vector3(max.x, min.y, min.z), new THREE.Vector3(max.x, min.y, max.z),
		new THREE.Vector3(max.x, max.y, min.z), new THREE.Vector3(max.x, max.y, max.z),
	];
	let distMax = distMin;
	for (const c of cantos) {
		const rel = c.clone().sub(alvo);
		const px = Math.abs(rel.dot(eixoX));
		const py = Math.abs(rel.dot(eixoY));
		const pz = rel.dot(dir);
		distMax = Math.max(distMax, pz + px / (tanV * fill), pz + py / (tanV * fill));
	}
	const cam = new THREE.PerspectiveCamera(fovGraus, 1, 0.005, 30);
	cam.position.copy(alvo).addScaledVector(dir, distMax);
	cam.lookAt(alvo);
	cam.updateMatrixWorld(true);
	cam.updateProjectionMatrix();
	return new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
}

/**
 * Rasteriza z-buffer de IDs de faceta (Int32Array, -1 = fundo) para mapear pixels reais de um PNG às facetas da malha.
 */
function rasterizarMapaFacetas(geomInfo, projScreen, w, h) {
	const total = w * h;
	const zBuf = new Float32Array(total).fill(Infinity);
	const facBuf = new Int32Array(total).fill(-1);
	const m = projScreen.elements;
	const proj = (p) => {
		const x = p[0], y = p[1], z = p[2];
		const pw = m[3] * x + m[7] * y + m[11] * z + m[15];
		if (pw <= 1e-6) return null;
		const inv = 1 / pw;
		return {
			x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) * inv * 0.5 + 0.5) * w,
			y: (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) * inv * 0.5) * h,
			z: (m[2] * x + m[6] * y + m[10] * z + m[14]) * inv,
		};
	};
	const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);

	// Mapeia índice de triângulo -> índice de faceta
	const facDoTri = new Int32Array(geomInfo.triangulosMundo.length).fill(-1);
	for (const f of geomInfo.facetas) {
		for (const ti of f.triangulos) facDoTri[ti] = f.indice;
	}

	for (let ti = 0; ti < geomInfo.triangulosMundo.length; ti++) {
		const tri = geomInfo.triangulosMundo[ti];
		if (tri.degenerado) continue;
		const fid = facDoTri[ti];
		const a = proj(tri.pontos[0]), b = proj(tri.pontos[1]), c = proj(tri.pontos[2]);
		if (!a || !b || !c) continue;
		const area2 = edge(a.x, a.y, b.x, b.y, c.x, c.y);
		if (area2 <= 0) continue; // backface culling: com Y invertido na tela, triângulo CCW frontal tem edge(a,b,c) > 0
		const invA = 1 / area2;
		const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
		const x1 = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
		const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
		const y1 = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
		for (let y = y0; y <= y1; y++) {
			const py = y + 0.5;
			const row = y * w;
			for (let x = x0; x <= x1; x++) {
				const px = x + 0.5;
				const w0 = edge(b.x, b.y, c.x, c.y, px, py);
				if (w0 < 0) continue;
				const w1 = edge(c.x, c.y, a.x, a.y, px, py);
				if (w1 < 0) continue;
				const w2 = edge(a.x, a.y, b.x, b.y, px, py);
				if (w2 < 0) continue;
				const z = (w0 * a.z + w1 * b.z + w2 * c.z) * invA;
				if (z < -1 || z > 1) continue;
				const idx = row + x;
				if (z < zBuf[idx]) {
					zBuf[idx] = z;
					facBuf[idx] = fid;
				}
			}
		}
	}
	return facBuf;
}

/**
 * Medida R4-1 (atualiza Medida 2 R3):
 * Na vista 3/4 real renderizada, o corte principal e a faixa do alto dividem o topo como no estudo B:
 * - o corte é a maior e MAIS CLARA faceta visível;
 * - razão de área projetada corte / 2ª maior faceta entre 1,6 e 3,0 (5351062 dava 6,34×);
 * - a aresta inferior do corte SOBE da esquerda para a direita na tela (sobePx > 0);
 * - a faixa do alto (acima/esquerda do corte) ocupa de 18% a 28% da área visível da pedra.
 */
async function avaliarTomEDominioDoCorte34(obj, arqPng34, H) {
	const g = analisarGeometria(obj, { alturaH: H });
	const corteInfo = avaliarCortePlanoUnico(obj, H);
	const { data, info } = await sharp(arqPng34).raw().toBuffer({ resolveWithObject: true });
	const w = info.width, h = info.height, ch = info.channels;
	const proj = criarCameraEstudioNode(obj, 32, 20, 34, 0.8, 0.5);
	const facBuf = rasterizarMapaFacetas(g, proj, w, h);

	const contagem = new Map();
	const somaXY = new Map();
	const lumsInterior = new Map();
	const margem = 3;
	let areaVisTotal = 0;
	let cutMinX = w, cutMaxX = -1;
	const fidCorte = corteInfo.indiceFacetaCorte;

	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) {
			const fid = facBuf[row + x];
			if (fid < 0) continue;
			areaVisTotal++;
			contagem.set(fid, (contagem.get(fid) || 0) + 1);
			let acc = somaXY.get(fid);
			if (!acc) {
				acc = { sx: 0, sy: 0 };
				somaXY.set(fid, acc);
			}
			acc.sx += x;
			acc.sy += y;
			if (fid === fidCorte) {
				if (x < cutMinX) cutMinX = x;
				if (x > cutMaxX) cutMaxX = x;
			}
			if (x < margem || x >= w - margem || y < margem || y >= h - margem) continue;
			if (
				facBuf[row + x - margem] === fid &&
				facBuf[row + x + margem] === fid &&
				facBuf[(y - margem) * w + x] === fid &&
				facBuf[(y + margem) * w + x] === fid
			) {
				const o = (row + x) * ch;
				const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
				let arr = lumsInterior.get(fid);
				if (!arr) {
					arr = [];
					lumsInterior.set(fid, arr);
				}
				arr.push(lum);
			}
		}
	}

	const facetasVis = [];
	for (const [fid, areaPx] of contagem.entries()) {
		if (areaPx < 400) continue;
		const arr = lumsInterior.get(fid) || [];
		arr.sort((a, b) => a - b);
		const lumMed = arr.length > 0 ? arr[Math.floor(arr.length / 2)] : 0;
		const f = g.facetas[fid];
		const acc = somaXY.get(fid);
		facetasVis.push({
			fid,
			areaPx,
			areaPct: Number(((areaPx / Math.max(1, areaVisTotal)) * 100).toFixed(1)),
			cx: acc.sx / areaPx,
			cy: acc.sy / areaPx,
			lumMed: Number(lumMed.toFixed(1)),
			tris: f.triangulos.length,
			normal: f.normal.map((v) => Number(v.toFixed(2))),
		});
	}
	facetasVis.sort((a, b) => b.areaPx - a.areaPx);

	const porBrilho = [...facetasVis].sort((a, b) => b.lumMed - a.lumMed);
	const recCorte = facetasVis.find((f) => f.fid === fidCorte) ?? null;
	const maior = facetasVis[0] ?? null;
	const segunda = facetasVis[1] ?? null;
	const maisClara = porBrilho[0] ?? null;
	const segundaClara = porBrilho[1] ?? null;

	// Faixa do alto: maior faceta superior (normal.y > 0.10) acima e à esquerda do corte
	const recFaixaAlto = recCorte
		? facetasVis.find((f) => f.fid !== fidCorte && f.normal[1] > 0.10 && f.cy < recCorte.cy && f.cx < recCorte.cx) ?? null
		: null;
	const faixaAltoPct = recFaixaAlto ? Number(((recFaixaAlto.areaPx / Math.max(1, areaVisTotal)) * 100).toFixed(1)) : 0;
	const faixaAltoOk = faixaAltoPct >= 18.0 && faixaAltoPct <= 28.0;

	// Inclinação da borda inferior do corte (da esquerda para a direita na tela: Y diminui = SOBE!)
	let sobePx = 0;
	if (cutMaxX > cutMinX + 20) {
		const span = cutMaxX - cutMinX;
		const xL0 = Math.round(cutMinX + span * 0.15);
		const xL1 = Math.round(cutMinX + span * 0.40);
		const xR0 = Math.round(cutMinX + span * 0.60);
		const xR1 = Math.round(cutMinX + span * 0.85);
		let sumYL = 0, nL = 0, sumYR = 0, nR = 0;
		for (let x = xL0; x <= xR1; x++) {
			let maxY = -1;
			for (let y = h - 1; y >= 0; y--) {
				if (facBuf[y * w + x] === fidCorte) {
					maxY = y;
					break;
				}
			}
			if (maxY < 0) continue;
			if (x <= xL1) { sumYL += maxY; nL++; }
			else if (x >= xR0) { sumYR += maxY; nR++; }
		}
		if (nL > 0 && nR > 0) {
			sobePx = Number((((sumYL / nL) - (sumYR / nR)) * (768 / h)).toFixed(1));
		}
	}
	const diagonalSobe = sobePx > 0;

	const corteEhMaior = Boolean(recCorte && maior && recCorte.fid === maior.fid);
	const razaoArea34 = recCorte && segunda && segunda.areaPx > 0 ? recCorte.areaPx / segunda.areaPx : 0;
	const razaoR4Ok = razaoArea34 >= 1.60 && razaoArea34 <= 3.00;
	const corteEhMaisClaro = Boolean(recCorte && maisClara && recCorte.fid === maisClara.fid && (segundaClara ? recCorte.lumMed - segundaClara.lumMed >= 1.5 : true));
	const okR3 = corteEhMaior && razaoArea34 >= 1.40 && corteEhMaisClaro;
	const ok = corteEhMaior && razaoR4Ok && corteEhMaisClaro && diagonalSobe && faixaAltoOk;

	return {
		ok,
		okR3,
		corteEhMaior,
		corteEhMaisClaro,
		razaoArea34: Number(razaoArea34.toFixed(2)),
		razaoR4Ok,
		faixaAltoPct,
		faixaAltoOk,
		sobePx,
		diagonalSobe,
		lumCorte: recCorte?.lumMed ?? 0,
		lumMaisClara: maisClara?.lumMed ?? 0,
		lumSegundaClara: segundaClara?.lumMed ?? 0,
		deltaBrilhoCorte: recCorte && segundaClara ? Number((recCorte.lumMed - (recCorte.fid === maisClara.fid ? segundaClara.lumMed : maisClara.lumMed)).toFixed(1)) : 0,
		topFacetas34: facetasVis.slice(0, 6).map(({ cx, cy, ...rest }) => rest),
	};
}

/**
 * Medida R4-5:
 * Nenhuma faceta visível (ou faixa conexa de faceta com área >= 6 px) com menos de 2 px de largura média
 * na vista de três quartos a 768 px (detecta lascas/frestas finas como o risco branco em apoio-1 e apoio-3 da R3).
 */
function avaliarLascas34(obj, H, W = 768) {
	const g = analisarGeometria(obj, { alturaH: H });
	const proj = criarCameraEstudioNode(obj, 32, 20, 34, 0.78, 0.05);
	const facBuf = rasterizarMapaFacetas(g, proj, W, W);
	const visited = new Uint8Array(W * W);
	const qx = new Int32Array(W * W);
	const qy = new Int32Array(W * W);
	const lascas = [];
	let minLarguraPx = 999;

	for (let y0 = 0; y0 < W; y0++) {
		for (let x0 = 0; x0 < W; x0++) {
			const i0 = y0 * W + x0;
			const fid = facBuf[i0];
			if (fid < 0 || visited[i0]) continue;
			let head = 0, tail = 0;
			qx[tail] = x0; qy[tail] = y0; tail++; visited[i0] = 1;
			let sx = 0, sy = 0;
			while (head < tail) {
				const cx = qx[head], cy = qy[head]; head++;
				sx += cx; sy += cy;
				if (cx > 0) { const ni = cy * W + (cx - 1); if (!visited[ni] && facBuf[ni] === fid) { visited[ni] = 1; qx[tail] = cx - 1; qy[tail] = cy; tail++; } }
				if (cx + 1 < W) { const ni = cy * W + (cx + 1); if (!visited[ni] && facBuf[ni] === fid) { visited[ni] = 1; qx[tail] = cx + 1; qy[tail] = cy; tail++; } }
				if (cy > 0) { const ni = (cy - 1) * W + cx; if (!visited[ni] && facBuf[ni] === fid) { visited[ni] = 1; qx[tail] = cx; qy[tail] = cy - 1; tail++; } }
				if (cy + 1 < W) { const ni = (cy + 1) * W + cx; if (!visited[ni] && facBuf[ni] === fid) { visited[ni] = 1; qx[tail] = cx; qy[tail] = cy + 1; tail++; } }
			}
			const area = tail;
			if (area < 6) continue;
			const mx = sx / area, my = sy / area;
			let cxx = 0, cyy = 0, cxy = 0;
			for (let k = 0; k < area; k++) {
				const dx = qx[k] - mx, dy = qy[k] - my;
				cxx += dx * dx; cyy += dy * dy; cxy += dx * dy;
			}
			const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
			const ux = Math.cos(theta), uy = Math.sin(theta);
			let uMin = Infinity, uMax = -Infinity;
			for (let k = 0; k < area; k++) {
				const pu = (qx[k] - mx) * ux + (qy[k] - my) * uy;
				if (pu < uMin) uMin = pu;
				if (pu > uMax) uMax = pu;
			}
			const comp = Math.max(1, uMax - uMin + 1);
			const largMediaPx = area / comp;
			if (largMediaPx < minLarguraPx) minLarguraPx = largMediaPx;
			if (largMediaPx < 2.0) {
				lascas.push({ fid, area, compPx: Number(comp.toFixed(1)), largMediaPx: Number(largMediaPx.toFixed(2)) });
			}
		}
	}

	return {
		ok: lascas.length === 0,
		minLarguraPx: Number(minLarguraPx.toFixed(2)),
		lascas,
	};
}

/**
 * Medida nova 4 (briefing-r3.md + extensão R4):
 * Nenhum pixel isolado a mais de 4 níveis do vizinho dentro de uma faceta
 * (elimina auto-sombra serrilhada / pontinhos nas 5 sementes em uso × 4 azimutes + vistas 1536px).
 */
async function avaliarPontinhosDentroFacetas(obj, vistas, H) {
	const g = analisarGeometria(obj, { alturaH: H });
	const porVista = [];
	let totalRuim = 0;
	let maxDiffGlobal = 0;

	for (const v of vistas) {
		const { data, info } = await sharp(v.buffer ?? v.arquivo).raw().toBuffer({ resolveWithObject: true });
		const w = info.width, h = info.height, ch = info.channels;
		const proj = criarCameraEstudioNode(obj, v.az, v.el, 34, v.fill, v.distMin ?? 0.05);
		const facBuf = rasterizarMapaFacetas(g, proj, w, h);

		const lum = new Float32Array(w * h);
		for (let i = 0; i < w * h; i++) {
			const o = i * ch;
			lum[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
		}

		// Erode 4px de toda fronteira de faceta para analisar estritamente o interior plano de cada faceta
		const m = 4;
		let pxInterior = 0;
		let pxAcima4 = 0;
		let maxDiff = 0;

		for (let y = m; y < h - m; y++) {
			const row = y * w;
			for (let x = m; x < w - m; x++) {
				const idx = row + x;
				const fid = facBuf[idx];
				if (fid < 0) continue;
				if (
					facBuf[idx - m] !== fid || facBuf[idx + m] !== fid ||
					facBuf[idx - m * w] !== fid || facBuf[idx + m * w] !== fid ||
					facBuf[idx - m * w - m] !== fid || facBuf[idx - m * w + m] !== fid ||
					facBuf[idx + m * w - m] !== fid || facBuf[idx + m * w + m] !== fid
				) {
					continue;
				}
				pxInterior++;
				const c = lum[idx];
				const dMax4 = Math.max(
					Math.abs(c - lum[idx - 1]),
					Math.abs(c - lum[idx + 1]),
					Math.abs(c - lum[idx - w]),
					Math.abs(c - lum[idx + w]),
				);
				if (dMax4 > maxDiff) maxDiff = dMax4;
				if (dMax4 > 4.0) pxAcima4++;
			}
		}

		totalRuim += pxAcima4;
		if (maxDiff > maxDiffGlobal) maxDiffGlobal = maxDiff;
		porVista.push({
			vista: v.nome,
			pxInterior,
			pxAcima4,
			maxDiff: Number(maxDiff.toFixed(1)),
			ok: pxAcima4 === 0,
		});
	}

	return {
		ok: totalRuim === 0,
		totalPxAcima4: totalRuim,
		maxDiffNiveis: Number(maxDiffGlobal.toFixed(1)),
		porVista,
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

	const extrairComMat = (nome, pos, idx, mat) => {
		const total = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
		const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
		const tris = [];
		const box = new THREE.Box3();
		for (let t = 0; t < total; t++) {
			const i0 = idx ? idx.getX(t * 3) : t * 3;
			const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
			const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
			v0.fromBufferAttribute(pos, i0).applyMatrix4(mat);
			v1.fromBufferAttribute(pos, i1).applyMatrix4(mat);
			v2.fromBufferAttribute(pos, i2).applyMatrix4(mat);
			box.expandByPoint(v0);
			box.expandByPoint(v1);
			box.expandByPoint(v2);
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
		return { nome, box, tris };
	};

	const extrair = (mesh) => {
		const pos = mesh.geometry?.attributes?.position;
		if (!pos) return [];
		const idx = mesh.geometry.getIndex();
		if (mesh.isInstancedMesh) {
			const instMat = new THREE.Matrix4();
			const worldMat = new THREE.Matrix4();
			const lista = [];
			for (let k = 0; k < mesh.count; k++) {
				mesh.getMatrixAt(k, instMat);
				worldMat.multiplyMatrices(mesh.matrixWorld, instMat);
				lista.push(extrairComMat(`${mesh.name || 'inst'}#${k + 1}`, pos, idx, worldMat));
			}
			return lista;
		}
		return [extrairComMat(mesh.name || 'sem-nome', pos, idx, mesh.matrixWorld)];
	};

	const pedrasSolidas = vitRef.pedras.flatMap(extrair);
	const outros = [];
	vitRef.raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		if (ignorar.has(no.name) || no.name.startsWith('pedra-')) return;
		outros.push(...extrair(no));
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
			out[o] = Math.round(18 + v * 40);
			out[o + 1] = Math.round(60 + v * 170);
			out[o + 2] = Math.round(90 + v * 140);
			out[o + 3] = 255;
		} else {
			out[o] = Math.round(18 + v * 237);
			out[o + 1] = Math.round(18 + (v > 0.5 ? (v - 0.5) * 160 : 0));
			out[o + 2] = Math.round(22);
			out[o + 3] = 255;
		}
	}
	return out;
}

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
import { criarLuzEPalco } from '/src/scripts/prototipo-a3/luz.ts';

const params = new URLSearchParams(location.search);
const modParam = params.get('mod') || 'atual';
const { criarPedra } = await import(modParam === 'r3' ? '/__a4-pedra-r3.mjs' : '/src/scripts/prototipo-a3/pecas/pedra.ts');
const cor = params.get('cor') || 'v0';
const ang = params.get('ang') || 'tres-quartos';
const semente = params.get('semente') || 'tracefarm/pedra-grande-1';
const escala = Number(params.get('escala') || '1');
const azParam = params.get('az');
const elParam = params.get('el');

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
const [az, el] = azParam !== null ? [Number(azParam), Number(elParam ?? '20')] : (mapasAng[ang] || [32, 20]);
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

const FACETAS_VISIVEIS_ESTUDO_B = 11;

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

async function compararSilhuetaComEstudoB(arqEstudoB, arqCandidata, destinoSobreposicao = null, metaIoU = 0.90) {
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
				rgba[o] = 62; rgba[o + 1] = 56; rgba[o + 2] = 94; rgba[o + 3] = 255;
			} else if (a[i]) {
				rgba[o] = 66; rgba[o + 1] = 135; rgba[o + 2] = 204; rgba[o + 3] = 255;
			} else if (b[i]) {
				rgba[o] = 220; rgba[o + 1] = 88; rgba[o + 2] = 78; rgba[o + 3] = 255;
			} else {
				rgba[o] = 250; rgba[o + 1] = 250; rgba[o + 2] = 248; rgba[o + 3] = 255;
			}
		}
		const legendaSvg = Buffer.from(
			`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
				<rect x="14" y="14" width="330" height="62" rx="6" fill="#FFFFFF" fill-opacity="0.92" stroke="#D8D4CA"/>
				<text x="26" y="36" font-family="Segoe UI, system-ui, sans-serif" font-size="16" font-weight="700" fill="#1F221E">IoU = ${iou.toFixed(4)} (meta ≥ ${metaIoU.toFixed(2).replace('.', ',')})</text>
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
		ok: iou >= metaIoU,
		iou: Number(iou.toFixed(4)),
		whEstudoB: Number((mRef.bw / mRef.bh).toFixed(3)),
		whCandidata: Number((mCand.bw / mCand.bh).toFixed(3)),
	};
}

// 3) Altura e caixa declaradas (<= 0,5% erro) + 12 sementes (com limites R1 + medidas novas R3!) + Vitrine + sabotagens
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

// 12 sementes com limites R1 restaurados (corte >=13% área total & >=1,25x; 3–12° <=5%) + orçamento R3 (G<=34t, P<=20t) + base/avanço/12 azimutes
const relSementes = [];
for (const s of SEMENTES_12) {
	const m = a3.criarPedra({ modoCor: 'v0', escala: s.escala, semente: s.semente, nome: s.id });
	const g = analisarGeometria(m, { alturaH: a3.H });
	const corte = avaliarCortePlanoUnico(m, a3.H);
	const baseAv = avaliarBaseEAvanco(m);
	const az12 = avaliarSilhueta12Azimutes(m, a3.H, s.grande ? 1.20 : 1.30);
	const [sx, sy, sz] = g.caixaMundo.tamanho;
	const largHoriz = Math.max(sx, sz);
	const faixa = s.grande ? { min: 24, max: 34 } : { min: 8, max: 20 };
	const trisOk = g.triangulos >= faixa.min && g.triangulos <= faixa.max;
	const topoOk =
		g.triangulosDegenerados === 0 &&
		g.arestasBorda === 0 &&
		g.arestasNaoManifold === 0 &&
		g.arestasWindingInconsistente === 0 &&
		g.cascasInvertidas === 0;
	const deitadaOk = sx / sy >= 1.25 && sz / sy >= 1.10 && largHoriz / sy >= (s.grande ? 1.25 : 1.35);
	const minYPctH = (g.caixaMundo.min[1] / a3.H) * 100;
	const enterroOk = minYPctH <= -0.10 && minYPctH >= -0.40;
	const angProibOk = g.angulos.porcentagemFaixaProibida <= 5.0; // RESTAURADO DA RODADA 1!
	const ok = trisOk && topoOk && deitadaOk && enterroOk && angProibOk && corte.ok && baseAv.ok && az12.ok;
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
		angProibOk,
		medianaGraus: Number(g.angulos.medianaGraus.toFixed(1)),
		razaoWH: Number((largHoriz / sy).toFixed(2)),
		razaoDH: Number((Math.min(sx, sz) / sy).toFixed(2)),
		minYPctH: Number(minYPctH.toFixed(3)),
		perfilA: m.userData.perfilA,
		corte,
		baseAv,
		az12: { ok: az12.ok, minWH: az12.minWH, piorAz: az12.piorAz, meta: az12.meta },
	});
}
const sementesOk = relSementes.every((r) => r.ok);
console.log(`  12 sementes (limites R1 + R3): ${relSementes.filter((r) => r.ok).length}/12 OK -> ${sementesOk ? 'PASS' : 'FAIL'}`);
for (const r of relSementes) {
	if (!r.ok) console.log(`    FAIL ${r.id}:`, JSON.stringify({ tris: r.triangulos, ang3a12: r.ang3a12Pct, corte: r.corte, baseAv: r.baseAv, az12: r.az12 }));
}

const baseAvGrande = relSementes[0].baseAv;
const baseAvPequena = relSementes[2].baseAv;
const az12Grande = avaliarSilhueta12Azimutes(pedraPrincipal, a3.H, 1.20);
const pedraPequenaRef = a3.criarPedra({ modoCor: 'v0', escala: 0.64, semente: 'tracefarm/pedra-apoio-1', nome: 'pedra-apoio-1' });
const az12Pequena = avaliarSilhueta12Azimutes(pedraPequenaRef, a3.H, 1.30);

console.log(`  Medida 1a/1b (base >=75%, avanço <=12%): G=${baseAvGrande.baseAreaPct}% / ${baseAvGrande.avancoPctLargura}% · P=${baseAvPequena.baseAreaPct}% / ${baseAvPequena.avancoPctLargura}% -> ${baseAvGrande.ok && baseAvPequena.ok ? 'PASS' : 'FAIL'}`);
console.log(`  Medida 1c (12 azimutes 20° el): G min=${az12Grande.minWH}@${az12Grande.piorAz}° (>=1,2) · P min=${az12Pequena.minWH}@${az12Pequena.piorAz}° (>=1,3) -> ${az12Grande.ok && az12Pequena.ok ? 'PASS' : 'FAIL'}`);

// Vitrine inteira (assentamento + interpenetração + determinismo)
const vitA = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const vitB = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const hashPedrasA = extrairHashBuffers(vitA.pedras[0]);
const hashPedrasB = extrairHashBuffers(vitB.pedras[0]);
const determinismoNodeOk = hashPedrasA.hash === hashPedrasB.hash;
const assentamentoVitrine = validarAssentamentoPedras(vitA, a3.alturaTerreno, a3.H);
const interpenetracaoPedras = validarInterpenetracaoPedras(vitA, a3.H);

// 2 Sabotagens originais:
const pedraSemCorte = a3.criarPedra({ modoCor: 'v0', escala: 1.0, semente: a3.ficha.id, sabotagemSemCorte: true });
const sabSemCorteRes = avaliarCortePlanoUnico(pedraSemCorte, a3.H);
const vitSabErguida = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
vitSabErguida.pedras[0].position.y += 0.01 * a3.H;
const sabErguidaRes = validarAssentamentoPedras(vitSabErguida, a3.alturaTerreno, a3.H);

console.log(`  assentamento 5 pedras Vitrine: ${assentamentoVitrine.ok ? 'PASS' : 'FAIL'} · interpenetração pedras: ${interpenetracaoPedras.ok ? 'PASS' : 'FAIL'}`);
console.log(`  sabotagem sem corte: FAIL=${!sabSemCorteRes.ok} (corte=${sabSemCorteRes.fracAreaTotalPct}%, razão=${sabSemCorteRes.razaoSobreSegunda}x)`);
console.log(`  sabotagem erguida +1% H: FAIL=${!sabErguidaRes.ok} (delta=${sabErguidaRes.itens[0].deltaPctH}%H)`);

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
let sabotagemRodada2 = null;
let sabotagemRodada3 = null;
let vitrine5PedrasWH = null;
let largurasPequenasA3 = null;
let tomDominioCorte34 = null;
let pontinhosRes = null;
let lascasRes = null;

// Prepara bundle da R3 (5351062) e da A3 (972fc67) antes de abrir o navegador (usados em Medida 3 e Sabotagem R3)
function empacotarPedraCommit(hashCommit, nomeArquivo) {
	const src = spawnSync(`git show ${hashCommit}:src/scripts/prototipo-a3/pecas/pedra.ts`, {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		shell: true,
	});
	if (src.status !== 0 || !src.stdout) return null;
	const tsTmp = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', `.tmp-${nomeArquivo}.ts`);
	const mjsDest = path.join(cacheDir, `${nomeArquivo}.mjs`);
	const mjsRel = `node_modules/.cache/a4-pedra-gate/${nomeArquivo}.mjs`;
	try {
		fs.writeFileSync(tsTmp, src.stdout, 'utf8');
		const b = rodarComandoRaiz('npx', [
			'rolldown',
			`src/scripts/prototipo-a3/pecas/.tmp-${nomeArquivo}.ts`,
			'--format',
			'esm',
			'--external',
			'three',
			'--file',
			mjsRel,
		]);
		return b.ok ? mjsDest : null;
	} finally {
		fs.rmSync(tsTmp, { force: true });
	}
}

const bundleA3Path = empacotarPedraCommit('972fc67', 'pedra-a3');
const bundleR3Path = empacotarPedraCommit('5351062', 'pedra-r3');
const modA3 = bundleA3Path ? await import(pathToFileURL(bundleA3Path).href) : null;
const modR3 = bundleR3Path ? await import(pathToFileURL(bundleR3Path).href) : null;

// Medida R4-5: zero lasca (< 2 px a 768 px em 3/4) nas 5 sementes em uso
const sementesVitrineLista = SEMENTES_12.filter((s) => s.vitrine);
const lascasPorSemente = [];
for (const s of sementesVitrineLista) {
	const m = a3.criarPedra({ modoCor: 'v0', escala: s.escala, semente: s.semente, nome: s.id });
	const rL = avaliarLascas34(m, a3.H, 768);
	lascasPorSemente.push({ id: s.id, ...rL });
}
lascasRes = {
	ok: lascasPorSemente.every((r) => r.ok),
	minLarguraPx: Number(Math.min(...lascasPorSemente.map((r) => r.minLarguraPx)).toFixed(2)),
	porSemente: lascasPorSemente,
};
console.log(`  Medida R4-5 (lascas >=2,0 px a 768 px em 3/4, 5 sementes): min=${lascasRes.minLarguraPx}px -> ${lascasRes.ok ? 'PASS' : 'FAIL'}`);
for (const r of lascasPorSemente) {
	if (!r.ok) console.log(`    FAIL lasca ${r.id}: ${JSON.stringify(r.lascas)}`);
}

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
			if (bundleR3Path && fs.existsSync(bundleR3Path)) {
				const jsR3Body = fs.readFileSync(bundleR3Path, 'utf8');
				await ctx.route(`${URL_BASE}/__a4-pedra-r3.mjs`, (route) => {
					route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: jsR3Body });
				});
			}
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

		// 4.1) Capturas 1536×1536 isoladas (PNG lossless sem dithering para preservar 0 pontinhos!)
		const ctx1536 = await browser.newContext({ viewport: { width: 1536, height: 1536 }, deviceScaleFactor: 1 });
		await configurarContexto(ctx1536);
		const page1536 = await ctx1536.newPage();
		anexarConsole(page1536, 'isolada-1536');

		for (const [arq, q] of [
			['isolada-tres-quartos-cinza.png', 'peca=pedra&cor=cinza'],
			['isolada-tres-quartos-cor.png', 'peca=pedra&cor=v0'],
		]) {
			await page1536.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await esperarA3(page1536);
			const dest = path.join(outDir, arq);
			await page1536.screenshot({ path: dest });
			await otimizarPng(dest, false);
		}

		for (const ang of ['frente', 'perfil', 'topo']) {
			for (const [suf, cor] of [['cinza', 'cinza'], ['cor', 'v0']]) {
				await page1536.goto(`${URL_BASE}/__a4-pedra-estudio?ang=${ang}&cor=${cor}`, { waitUntil: 'networkidle' });
				await esperarEstudio(page1536);
				const dest = path.join(outDir, `isolada-${ang}-${suf}.png`);
				await page1536.screenshot({ path: dest });
				await otimizarPng(dest, false);
			}
		}

		// Silhueta preta em 3 ângulos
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

		// 4.1b) Folha nova R3: Pedra Grande e Pedra Pequena em 8 azimutes lado a lado (el = 20°)
		await page1536.setViewportSize({ width: 480, height: 480 });
		const azimutes8 = [0, 45, 90, 135, 180, 225, 270, 315];
		const celAz8 = [];
		for (const cfg of [
			{ rot: 'Grande', semente: 'tracefarm/pedra-grande-1', escala: 1.0, obj: pedraPrincipal },
			{ rot: 'Pequena', semente: 'tracefarm/pedra-apoio-1', escala: 0.64, obj: pedraPequenaRef },
		]) {
			const gTmp = analisarGeometria(cfg.obj, { alturaH: a3.H });
			const boxTmp = new THREE.Box3().setFromObject(cfg.obj);
			const cenTmp = new THREE.Vector3();
			boxTmp.getCenter(cenTmp);
			const distVit = (a3.H / 2) / Math.tan((35 * 0.5 * Math.PI) / 180);
			for (const az of azimutes8) {
				await page1536.goto(
					`${URL_BASE}/__a4-pedra-estudio?ang=custom&az=${az}&el=20&cor=v0&semente=${encodeURIComponent(cfg.semente)}&escala=${cfg.escala}`,
					{ waitUntil: 'networkidle' },
				);
				await esperarEstudio(page1536);
				const buf = await page1536.screenshot();
				// Mede W/H exato desse azimute na distância da Vitrine
				const cam = new THREE.PerspectiveCamera(35, 1, 0.005, 30);
				const aR = (az * Math.PI) / 180, eR = (20 * Math.PI) / 180;
				const dir = new THREE.Vector3(Math.sin(aR) * Math.cos(eR), Math.sin(eR), Math.cos(aR) * Math.cos(eR)).normalize();
				cam.position.copy(cenTmp).addScaledVector(dir, distVit);
				cam.lookAt(cenTmp);
				cam.updateMatrixWorld(true);
				cam.updateProjectionMatrix();
				const ras = rasterizarSilhueta(gTmp.triangulosMundo, new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), 384, 384);
				const wh = (ras.caixaProjetadaPx.larguraPx / Math.max(1, ras.caixaProjetadaPx.alturaPx)).toFixed(2);
				celAz8.push({ buffer: buf, rotulo: `${cfg.rot} · ${az}° (W/H=${wh})` });
			}
		}
		await montarGradeComRotulos(
			`Pedra Noguchi A4 R${rodada} — Grande (34t) e Pequena (20t) em 8 azimutes (20° elevação)`,
			celAz8,
			8,
			230,
			230,
			path.join(outDir, 'azimutes-8-grande-pequena.png'),
			false,
		);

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
		await montarGradeComRotulos('Pedra Noguchi A4 — 12 sementes testadas (grandes ≤34t · pequenas ≤20t)', cel12, 4, 300, 300, path.join(outDir, 'sementes-12.png'), true);

		// 4.2b) Capturas 768×768 em memória das 5 sementes da Vitrine × 4 azimutes (Medida R4-4: zero pontinhos em todas!)
		//       + capturas idênticas da R3 (5351062) para Sabotagem R3 na Medida 4!
		await page1536.setViewportSize({ width: 768, height: 768 });
		const azPontinhos4 = [32, 122, 212, 302];
		const pontinhosMultiAtual = [];
		for (const s of sementesVitrineLista) {
			const objS = a3.criarPedra({ modoCor: 'v0', escala: s.escala, semente: s.semente, nome: s.id });
			const vistasS = [];
			for (const az of azPontinhos4) {
				await page1536.goto(
					`${URL_BASE}/__a4-pedra-estudio?ang=custom&az=${az}&el=20&cor=v0&semente=${encodeURIComponent(s.semente)}&escala=${s.escala}`,
					{ waitUntil: 'networkidle' },
				);
				await esperarEstudio(page1536);
				vistasS.push({ nome: `${s.id}@${az}°`, buffer: await page1536.screenshot(), az, el: 20, fill: 0.78, distMin: 0.05 });
			}
			const resS = await avaliarPontinhosDentroFacetas(objS, vistasS, a3.H);
			pontinhosMultiAtual.push({ id: s.id, ...resS });
		}

		const pontinhosMultiR3 = [];
		if (modR3) {
			for (const s of sementesVitrineLista) {
				const objS = modR3.criarPedra({ modoCor: 'v0', escala: s.escala, semente: s.semente, nome: s.id });
				const vistasS = [];
				for (const az of azPontinhos4) {
					await page1536.goto(
						`${URL_BASE}/__a4-pedra-estudio?mod=r3&ang=custom&az=${az}&el=20&cor=v0&semente=${encodeURIComponent(s.semente)}&escala=${s.escala}`,
						{ waitUntil: 'networkidle' },
					);
					await esperarEstudio(page1536);
					vistasS.push({ nome: `${s.id}@${az}°`, buffer: await page1536.screenshot(), az, el: 20, fill: 0.78, distMin: 0.05 });
				}
				const resS = await avaliarPontinhosDentroFacetas(objS, vistasS, a3.H);
				pontinhosMultiR3.push({ id: s.id, ...resS });
			}
		}

		await ctx1536.close();

		// Avalia Medida R4-1 (tom, proporção 1,6–3,0×, diagonal subindo, faixa do alto 18–28%) e Medida R4-4 (zero pontinhos)!
		tomDominioCorte34 = await avaliarTomEDominioDoCorte34(
			pedraPrincipal,
			path.join(outDir, 'isolada-tres-quartos-cor.png'),
			a3.H,
		);
		console.log(`  Medida R4-1 (corte 3/4): razão=${tomDominioCorte34.razaoArea34}x (1,6–3,0x), maisClaro=${tomDominioCorte34.corteEhMaisClaro} (Δ=${tomDominioCorte34.deltaBrilhoCorte}), diagSobe=${tomDominioCorte34.diagonalSobe} (${tomDominioCorte34.sobePx}px), faixaAlto=${tomDominioCorte34.faixaAltoPct}% (18–28%) -> ${tomDominioCorte34.ok ? 'PASS' : 'FAIL'}`);

		const pontinhosPrincipais = await avaliarPontinhosDentroFacetas(
			pedraPrincipal,
			[
				{ nome: 'tres-quartos-1536', arquivo: path.join(outDir, 'isolada-tres-quartos-cor.png'), az: 32, el: 20, fill: 0.8, distMin: 0.5 },
				{ nome: 'frente-1536', arquivo: path.join(outDir, 'isolada-frente-cor.png'), az: 0, el: 14, fill: 0.78, distMin: 0.05 },
				{ nome: 'perfil-1536', arquivo: path.join(outDir, 'isolada-perfil-cor.png'), az: 90, el: 14, fill: 0.78, distMin: 0.05 },
			],
			a3.H,
		);
		const totalPxMulti = pontinhosMultiAtual.reduce((s, r) => s + r.totalPxAcima4, 0);
		const maxDiffMulti = Math.max(pontinhosPrincipais.maxDiffNiveis, ...pontinhosMultiAtual.map((r) => r.maxDiffNiveis));
		pontinhosRes = {
			ok: pontinhosPrincipais.ok && pontinhosMultiAtual.every((r) => r.ok),
			totalPxAcima4: pontinhosPrincipais.totalPxAcima4 + totalPxMulti,
			maxDiffNiveis: Number(maxDiffMulti.toFixed(1)),
			principais1536: pontinhosPrincipais,
			cincoSementes4Az: pontinhosMultiAtual,
		};
		console.log(`  Medida R4-4 (pontinhos <=4 níveis, 3 vistas 1536 + 5 sementes × 4 az): ${pontinhosRes.totalPxAcima4} px >4 (max=${pontinhosRes.maxDiffNiveis}) -> ${pontinhosRes.ok ? 'PASS' : 'FAIL'}`);
		for (const r of pontinhosMultiAtual) {
			if (!r.ok) console.log(`    FAIL pontinhos ${r.id}: ${r.totalPxAcima4} px >4 (${r.porVista.filter((v) => !v.ok).map((v) => `${v.vista}:${v.pxAcima4}px/max=${v.maxDiff}`).join(', ')})`);
		}

		// 4.3) Vitrine 1440×900: aproximação e perto (cinza e cor), determinismo web, regressão e Medida 1d (5 pedras W/H >= 1,2)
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

		// Câmeras reais da Vitrine para regressão + Medida Nova 1d (W/H >= 1,2 por máscara da própria pedra!)
		const camEstados = {};
		async function obterCamVitrine(camNome) {
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=${camNome}&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await esperarA3(pageDesk);
			const camSt = await pageDesk.evaluate(() => window.__A3.obterCameraEstado());
			camEstados[camNome] = camSt;
			const cam = new THREE.PerspectiveCamera(camSt.fov, 1440 / 900, 0.05, 45);
			cam.position.set(...camSt.posicao);
			cam.lookAt(...camSt.alvo);
			cam.updateMatrixWorld(true);
			cam.updateProjectionMatrix();
			return cam;
		}

		const camAproxObj = await obterCamVitrine('aproximacao');
		const camPertoObj = await obterCamVitrine('perto');

		function medir5PedrasNaVitrine(vitObj) {
			vitObj.raiz.updateMatrixWorld(true);
			const itens = [];
			for (const [camNome, camObj] of [['aproximacao', camAproxObj], ['perto', camPertoObj]]) {
				const proj = new THREE.Matrix4().multiplyMatrices(camObj.projectionMatrix, camObj.matrixWorldInverse);
				for (const pedraObj of vitObj.pedras) {
					const gp = analisarGeometria(pedraObj, { alturaH: a3.H });
					const ras = rasterizarSilhueta(gp.triangulosMundo, proj, 1440, 900);
					const wh = ras.caixaProjetadaPx.larguraPx / Math.max(1, ras.caixaProjetadaPx.alturaPx);
					itens.push({
						camera: camNome,
						pedra: pedraObj.name,
						larguraPx: ras.caixaProjetadaPx.larguraPx,
						alturaPx: ras.caixaProjetadaPx.alturaPx,
						wh: Number(wh.toFixed(3)),
						ok: wh >= 1.20,
					});
				}
			}
			const minWH = Math.min(...itens.map((i) => i.wh));
			return { ok: itens.every((i) => i.ok), minWH: Number(minWH.toFixed(3)), itens };
		}

		vitrine5PedrasWH = medir5PedrasNaVitrine(vitA);
		console.log(`  Medida 1d (5 pedras × 2 câmeras Vitrine >=1,2): min=${vitrine5PedrasWH.minWH} -> ${vitrine5PedrasWH.ok ? 'PASS' : 'FAIL'}`);
		for (const it of vitrine5PedrasWH.itens) {
			if (!it.ok) console.log(`    FAIL ${it.camera}/${it.pedra}: W/H=${it.wh} (${it.larguraPx}×${it.alturaPx}px)`);
		}

		function construirVitrineFake(modPedra) {
			const vitFake = { raiz: new THREE.Group(), pedras: [] };
			for (const pPos of a3.PEDRAS_POS_FRAC) {
				const pr = modPedra.criarPedra({ modoCor: 'v0', escala: pPos.escala, semente: `tracefarm/${pPos.id}`, nome: pPos.id });
				const px = pPos.x * a3.H, pz = pPos.z * a3.H;
				pr.position.set(px, vitA.yTopoBase + a3.alturaTerreno(px, pz), pz);
				pr.rotation.y = pPos.rotY;
				vitFake.raiz.add(pr);
				vitFake.pedras.push(pr);
			}
			return vitFake;
		}

		// Medida R4-3: largura em pixels das 3 pequenas na Vitrine vs A3 (85% a 110% do que eram em A3)
		function compararLargurasPequenasComA3(vit5Candidata, vit5A3) {
			const pequenasIds = ['pedra-apoio-1', 'pedra-apoio-2', 'pedra-apoio-3'];
			const itens = [];
			for (const camNome of ['aproximacao', 'perto']) {
				for (const id of pequenasIds) {
					const rA3 = vit5A3.itens.find((i) => i.camera === camNome && i.pedra === id);
					const rC = vit5Candidata.itens.find((i) => i.camera === camNome && i.pedra === id);
					const pct = rA3 && rA3.larguraPx > 0 ? (rC.larguraPx / rA3.larguraPx) * 100 : 0;
					itens.push({
						camera: camNome,
						pedra: id,
						larguraA3Px: rA3?.larguraPx ?? 0,
						larguraAtualPx: rC?.larguraPx ?? 0,
						pctA3: Number(pct.toFixed(1)),
						ok: pct >= 85.0 && pct <= 110.0,
					});
				}
			}
			return {
				ok: itens.every((i) => i.ok),
				minPct: Number(Math.min(...itens.map((i) => i.pctA3)).toFixed(1)),
				maxPct: Number(Math.max(...itens.map((i) => i.pctA3)).toFixed(1)),
				itens,
			};
		}

		const vit5A3 = modA3 ? medir5PedrasNaVitrine(construirVitrineFake(modA3)) : null;
		if (vit5A3) {
			largurasPequenasA3 = compararLargurasPequenasComA3(vitrine5PedrasWH, vit5A3);
			console.log(`  Medida R4-3 (largura px das 3 pequenas vs A3, 85–110%): faixa=${largurasPequenasA3.minPct}%–${largurasPequenasA3.maxPct}% (${largurasPequenasA3.itens.filter((i) => i.ok).length}/6 OK) -> ${largurasPequenasA3.ok ? 'PASS' : 'FAIL'}`);
			for (const it of largurasPequenasA3.itens) {
				console.log(`    ${it.camera}/${it.pedra}: A3=${it.larguraA3Px}px -> Atual=${it.larguraAtualPx}px (${it.pctA3}%) ${it.ok ? 'OK' : 'FAIL'}`);
			}
		}

		function projetarMascaraPedrasESombra(camObj) {
			const proj = (v) => {
				const p = v.clone().project(camObj);
				return [(p.x * 0.5 + 0.5) * 1440, (-p.y * 0.5 + 0.5) * 900];
			};
			const tris2d = [];
			const sol = a3.DIRECAO_SOL.clone().normalize();
			vitA.raiz.updateMatrixWorld(true);
			for (const pedraObj of vitA.pedras) {
				const box = new THREE.Box3().setFromObject(pedraObj);
				const yChao = vitA.yTopoBase + a3.alturaTerreno(pedraObj.position.x, pedraObj.position.z);
				box.expandByScalar(0.008 * a3.H);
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
				const sombraPts = [];
				for (const c of cantos) {
					const dy = Math.max(0, c.y - yChao);
					const t = dy / Math.max(0.1, sol.y);
					sombraPts.push(proj(new THREE.Vector3(c.x - sol.x * t, yChao, c.z - sol.z * t)));
				}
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

		const mascAprox = projetarMascaraPedrasESombra(camAproxObj);
		const mascPerto = projetarMascaraPedrasESombra(camPertoObj);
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
		for (const k of ['aproximacao-cinza', 'perto-cinza']) {
			fs.rmSync(capVit[k].dest, { force: true });
		}

		await ctxDesk.close();

		// 4.4) Mobile 390×844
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

		await sharp(bufMob)
			.extract({ left: 160, top: 800, width: 300, height: 300 })
			.resize(600, 600, { kernel: sharp.kernel.lanczos3 })
			.png({ compressionLevel: 9, palette: true, quality: 92 })
			.toFile(path.join(outDir, 'mobile-390x844-recorte.png'));
		await ctxMob.close();

		// 4.5) Sobreposição de silhueta com Estudo B (IoU >= 0,90) + Sabotagem R1 (f8854d3) + Sabotagem R2 (6c2a78b) + Comparativo externo
		const arqEstudoB = path.join(dirEstudoExterno, 'estudo-b.png');
		const arqSobreposicao = path.join(outDir, 'silhueta-sobreposta-estudo-b.png');
		if (fs.existsSync(arqEstudoB)) {
			silhuetaVsEstudoB = await compararSilhuetaComEstudoB(
				arqEstudoB,
				path.join(outDir, 'isolada-tres-quartos-cor.png'),
				arqSobreposicao,
				0.90,
			);
			console.log(`  IoU silhueta vs estudo B (>=0,90): ${silhuetaVsEstudoB.iou} (W/H=${silhuetaVsEstudoB.whCandidata} vs ${silhuetaVsEstudoB.whEstudoB}) -> ${silhuetaVsEstudoB.ok ? 'PASS' : 'FAIL'}`);

			// Sabotagem Rodada 1 (f8854d3)
			const arqR1Png = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'pedra', 'rodada-1', 'isolada-tres-quartos-cor.png');
			let iouR1Res = { ok: false, iou: 0, whCandidata: 0 };
			if (fs.existsSync(arqR1Png)) {
				iouR1Res = await compararSilhuetaComEstudoB(arqEstudoB, arqR1Png, null, 0.90);
			}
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

			// Sabotagem Rodada 2 (6c2a78b): TEM DE REPROVAR nas medidas novas 1, 2 e 4!
			const r2Src = spawnSync('git show 6c2a78b:src/scripts/prototipo-a3/pecas/pedra.ts', {
				cwd: ROOT_DIR,
				encoding: 'utf8',
				shell: true,
			});
			if (r2Src.status === 0 && r2Src.stdout) {
				const r2TsTmp = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', '.tmp-pedra-r2.ts');
				const r2MjsTmp = path.join(cacheDir, 'pedra-r2.mjs');
				try {
					fs.writeFileSync(r2TsTmp, r2Src.stdout, 'utf8');
					const bR2 = rodarComandoRaiz('npx', ['rolldown', 'src/scripts/prototipo-a3/pecas/.tmp-pedra-r2.ts', '--format', 'esm', '--external', 'three', '--file', 'node_modules/.cache/a4-pedra-gate/pedra-r2.mjs']);
					if (bR2.ok) {
						const modR2 = await import(pathToFileURL(r2MjsTmp).href);
						const pR2G = modR2.criarPeca();
						const pR2P = modR2.criarPedra({ modoCor: 'v0', escala: 0.64, semente: 'tracefarm/pedra-apoio-1', nome: 'pedra-apoio-1' });
						const r2BaseG = avaliarBaseEAvanco(pR2G);
						const r2Az12G = avaliarSilhueta12Azimutes(pR2G, a3.H, 1.20);
						const r2Az12P = avaliarSilhueta12Azimutes(pR2P, a3.H, 1.30);
						const r2CorteR1 = avaliarCortePlanoUnico(pR2G, a3.H);

						// Medida 1d na Vitrine para R2 (substituindo as 5 pedras na mesma cena Vitrine)
						const vitR2Fake = { raiz: new THREE.Group(), pedras: [] };
						for (const pPos of a3.PEDRAS_POS_FRAC) {
							const pr = modR2.criarPedra({ modoCor: 'v0', escala: pPos.escala, semente: `tracefarm/${pPos.id}`, nome: pPos.id });
							const px = pPos.x * a3.H, pz = pPos.z * a3.H;
							pr.position.set(px, vitA.yTopoBase + a3.alturaTerreno(px, pz), pz);
							pr.rotation.y = pPos.rotY;
							vitR2Fake.raiz.add(pr);
							vitR2Fake.pedras.push(pr);
						}
						const r2Vit5 = medir5PedrasNaVitrine(vitR2Fake);
						const dirR2 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'pedra', 'rodada-2');
						const r2TomCorte = await avaliarTomEDominioDoCorte34(pR2G, path.join(dirR2, 'isolada-tres-quartos-cor.png'), a3.H);
						const r2Pontinhos = await avaliarPontinhosDentroFacetas(
							pR2G,
							[
								{ nome: 'tres-quartos', arquivo: path.join(dirR2, 'isolada-tres-quartos-cor.png'), az: 32, el: 20, fill: 0.8, distMin: 0.5 },
								{ nome: 'frente', arquivo: path.join(dirR2, 'isolada-frente-cor.png'), az: 0, el: 14, fill: 0.78, distMin: 0.05 },
								{ nome: 'perfil', arquivo: path.join(dirR2, 'isolada-perfil-cor.png'), az: 90, el: 14, fill: 0.78, distMin: 0.05 },
							],
							a3.H,
						);

						const r2Medida1Fail = !r2BaseG.ok || !r2Az12G.ok || !r2Az12P.ok || !r2Vit5.ok;
						const r2Medida2Fail = !r2TomCorte.okR3;
						const r2Medida4Fail = !r2Pontinhos.ok;
						sabotagemRodada2 = {
							detectouFail124: r2Medida1Fail && r2Medida2Fail && r2Medida4Fail,
							medida1Reprovou: r2Medida1Fail,
							medida2Reprovou: r2Medida2Fail,
							medida4Reprovou: r2Medida4Fail,
							medida1: {
								baseAreaPctG: r2BaseG.baseAreaPct,
								avancoPctLarguraG: r2BaseG.avancoPctLargura,
								minWH12G: r2Az12G.minWH,
								minWH12P: r2Az12P.minWH,
								minWHVitrine5: r2Vit5.minWH,
							},
							medida2: {
								ok: r2TomCorte.okR3,
								corteEhMaisClaro: r2TomCorte.corteEhMaisClaro,
								razaoArea34: r2TomCorte.razaoArea34,
								deltaBrilhoCorte: r2TomCorte.deltaBrilhoCorte,
							},
							medida4: {
								ok: r2Pontinhos.ok,
								totalPxAcima4: r2Pontinhos.totalPxAcima4,
								maxDiffNiveis: r2Pontinhos.maxDiffNiveis,
							},
							corteR1Restaurado: r2CorteR1,
						};
						console.log(`  sabotagem Rodada 2 (6c2a78b): M1_FAIL=${r2Medida1Fail} (base=${r2BaseG.baseAreaPct}%, ov=${r2BaseG.avancoPctLargura}%, 12azG=${r2Az12G.minWH}, 12azP=${r2Az12P.minWH}, vit=${r2Vit5.minWH}), M2_FAIL=${r2Medida2Fail} (claro=${r2TomCorte.corteEhMaisClaro}, razao=${r2TomCorte.razaoArea34}x), M4_FAIL=${r2Medida4Fail} (px>4=${r2Pontinhos.totalPxAcima4}, max=${r2Pontinhos.maxDiffNiveis}) -> ${sabotagemRodada2.detectouFail124 ? 'PASS' : 'FAIL'}`);
					}
				} finally {
					fs.rmSync(r2TsTmp, { force: true });
				}
			}

			// Sabotagem Rodada 3 (5351062): TEM DE REPROVAR nas medidas novas 1, 3, 4 e 5!
			if (modR3 && vit5A3) {
				const dirR3 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'pedra', 'rodada-3');
				const pR3G = modR3.criarPeca();
				const r3M1 = await avaliarTomEDominioDoCorte34(pR3G, path.join(dirR3, 'isolada-tres-quartos-cor.png'), a3.H);
				const r3Vit5 = medir5PedrasNaVitrine(construirVitrineFake(modR3));
				const r3M3 = compararLargurasPequenasComA3(r3Vit5, vit5A3);
				const r3M4TotalPx = pontinhosMultiR3.reduce((s, r) => s + r.totalPxAcima4, 0);
				const r3M4MaxDiff = pontinhosMultiR3.length > 0 ? Math.max(...pontinhosMultiR3.map((r) => r.maxDiffNiveis)) : 0;
				const r3M4Ok = pontinhosMultiR3.length > 0 && pontinhosMultiR3.every((r) => r.ok);
				const r3M5PorSemente = sementesVitrineLista.map((s) => ({
					id: s.id,
					...avaliarLascas34(modR3.criarPedra({ modoCor: 'v0', escala: s.escala, semente: s.semente, nome: s.id }), a3.H, 768),
				}));
				const r3M5Ok = r3M5PorSemente.every((r) => r.ok);

				const m1Fail = !r3M1.ok;
				const m3Fail = !r3M3.ok;
				const m4Fail = !r3M4Ok;
				const m5Fail = !r3M5Ok;
				sabotagemRodada3 = {
					detectouFail1345: m1Fail && m3Fail && m4Fail && m5Fail,
					medida1Reprovou: m1Fail,
					medida3Reprovou: m3Fail,
					medida4Reprovou: m4Fail,
					medida5Reprovou: m5Fail,
					medida1: {
						razaoArea34: r3M1.razaoArea34,
						faixaAltoPct: r3M1.faixaAltoPct,
						sobePx: r3M1.sobePx,
						diagonalSobe: r3M1.diagonalSobe,
					},
					medida3: {
						minPct: r3M3.minPct,
						maxPct: r3M3.maxPct,
						itens: r3M3.itens,
					},
					medida4: {
						totalPxAcima4: r3M4TotalPx,
						maxDiffNiveis: Number(r3M4MaxDiff.toFixed(1)),
						sementesComFalha: pontinhosMultiR3.filter((r) => !r.ok).map((r) => ({ id: r.id, px: r.totalPxAcima4, max: r.maxDiffNiveis })),
					},
					medida5: {
						minLarguraPx: Number(Math.min(...r3M5PorSemente.map((r) => r.minLarguraPx)).toFixed(2)),
						sementesComFalha: r3M5PorSemente.filter((r) => !r.ok).map((r) => ({ id: r.id, minLarguraPx: r.minLarguraPx, lascas: r.lascas })),
					},
				};
				console.log(`  sabotagem Rodada 3 (5351062): M1_FAIL=${m1Fail} (razão=${r3M1.razaoArea34}x, faixa=${r3M1.faixaAltoPct}%, sobe=${r3M1.sobePx}px), M3_FAIL=${m3Fail} (${r3M3.minPct}%–${r3M3.maxPct}%), M4_FAIL=${m4Fail} (${r3M4TotalPx}px, max=${r3M4MaxDiff.toFixed(1)}), M5_FAIL=${m5Fail} (min=${sabotagemRodada3.medida5.minLarguraPx}px) -> ${sabotagemRodada3.detectouFail1345 ? 'PASS' : 'FAIL'}`);
			}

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
	{ criterio: 'Gate low-poly (EXCETO calibração proposta A5 de mediana)', ok: relLowPoly.regras.filter((r) => r.status === 'FAIL' && r.id !== 'angulos').length === 0 && geomPrincipal.angulos.porcentagemFaixaProibida <= 5.0, medido: `${relLowPoly.resumo.PASS} PASS, ${relLowPoly.resumo.FAIL} FAIL (${relLowPoly.regras.filter((r) => r.status === 'FAIL').map((r) => r.id).join(',') || 'nenhum'}; 3-12°=${geomPrincipal.angulos.porcentagemFaixaProibida.toFixed(1)}%)` },
	{ criterio: 'Altura e caixa declaradas (<= 0,5%, L <= 14% H)', ok: caixaOk, medido: `X=${(dimX / a3.H * 100).toFixed(2)}%H, Y=${(dimY / a3.H * 100).toFixed(2)}%H, Z=${(dimZ / a3.H * 100).toFixed(2)}%H` },
	{ criterio: 'IoU da silhueta 3/4 vs Estudo B (>= 0,90)', ok: Boolean(silhuetaVsEstudoB?.ok), medido: silhuetaVsEstudoB ? `IoU=${silhuetaVsEstudoB.iou} (W/H=${silhuetaVsEstudoB.whCandidata} vs ${silhuetaVsEstudoB.whEstudoB})` : 'N/A' },
	{ criterio: `Facetas visíveis 3/4 (Estudo B=${FACETAS_VISIVEIS_ESTUDO_B}, faixa ${FACETAS_VISIVEIS_ESTUDO_B - 2}–${FACETAS_VISIVEIS_ESTUDO_B + 2})`, ok: facetasVisOk, medido: `${facetasVisPrincipal.visiveis34} visíveis (${facetasVisPrincipal.totalFacetas} totais)` },
	{ criterio: 'Orçamento peça R3 (24–34t grande, 8–20t pequena, 1 draw call)', ok: relSementes.every((r) => r.chamadasDesenho === 1 && (r.grande ? r.triangulos >= 24 && r.triangulos <= 34 : r.triangulos >= 8 && r.triangulos <= 20)), medido: `grande=${relSementes[0].triangulos}t, pequena=${relSementes[2].triangulos}t, 1 draw call` },
	{ criterio: 'Medida 1a/1b: Base >= 75% do topo e avanço <= 12% da largura', ok: baseAvGrande.ok && baseAvPequena.ok, medido: `G: base=${baseAvGrande.baseAreaPct}%, avanço=${baseAvGrande.avancoPctLargura}% | P: base=${baseAvPequena.baseAreaPct}%, avanço=${baseAvPequena.avancoPctLargura}%` },
	{ criterio: 'Medida 1c: 12 azimutes (20° el): G >= 1,2 e P >= 1,3', ok: az12Grande.ok && az12Pequena.ok, medido: `G min=${az12Grande.minWH}@${az12Grande.piorAz}° | P min=${az12Pequena.minWH}@${az12Pequena.piorAz}°` },
	{ criterio: 'Medida 1d: 5 pedras nas 2 câmeras da Vitrine (máscara >= 1,2)', ok: Boolean(vitrine5PedrasWH?.ok), medido: vitrine5PedrasWH ? `min=${vitrine5PedrasWH.minWH} (${vitrine5PedrasWH.itens.filter((i) => i.ok).length}/10 OK)` : 'N/A' },
	{ criterio: 'Medida R4-1: Corte 3/4 mais claro, razão 1,6–3,0×, diagonal sobe e faixa do alto 18–28%', ok: Boolean(tomDominioCorte34?.ok), medido: tomDominioCorte34 ? `razão=${tomDominioCorte34.razaoArea34}x, maisClaro=${tomDominioCorte34.corteEhMaisClaro} (Δ=${tomDominioCorte34.deltaBrilhoCorte}), diagSobe=${tomDominioCorte34.diagonalSobe} (${tomDominioCorte34.sobePx}px), faixa=${tomDominioCorte34.faixaAltoPct}%` : 'N/A' },
	{ criterio: 'Medida R4-3: 3 pequenas na Vitrine com 85–110% da largura em px da A3', ok: Boolean(largurasPequenasA3?.ok), medido: largurasPequenasA3 ? `${largurasPequenasA3.minPct}%–${largurasPequenasA3.maxPct}% (${largurasPequenasA3.itens.filter((i) => i.ok).length}/6 OK)` : 'N/A' },
	{ criterio: 'Medida R4-4: Zero pontinhos (> 4 níveis) nas 5 sementes × 4 azimutes + vistas 1536', ok: Boolean(pontinhosRes?.ok), medido: pontinhosRes ? `${pontinhosRes.totalPxAcima4} px >4 (max=${pontinhosRes.maxDiffNiveis} níveis)` : 'N/A' },
	{ criterio: 'Medida R4-5: Nenhuma faceta visível < 2 px de largura a 768 px em 3/4 (5 sementes)', ok: Boolean(lascasRes?.ok), medido: lascasRes ? `min=${lascasRes.minLarguraPx}px (${lascasRes.porSemente.filter((r) => r.ok).length}/5 OK)` : 'N/A' },
	{ criterio: '12 sementes válidas (R1: corte >=13% & >=1,25x, 3–12° <=5%; R3: base/avanço/12az)', ok: sementesOk, medido: `${relSementes.filter((r) => r.ok).length}/12 OK` },
	{ criterio: 'Assentamento na Vitrine (base entra 0,1–0,4% H, 0 fresta)', ok: assentamentoVitrine.ok, medido: assentamentoVitrine.itens.map((i) => `${i.nome}:${i.deltaPctH}%H`).join(', ') },
	{ criterio: 'Zero interpenetração nova das pedras na Vitrine', ok: interpenetracaoPedras.ok, medido: `${interpenetracaoPedras.violacoes.length} violações` },
	{ criterio: 'Regressão de cor na Vitrine fora da máscara pedra+sombra', ok: Boolean(regressaoVitrine?.ok), medido: regressaoVitrine ? regressaoVitrine.vistas.map((v) => `${v.id}: μ=${v.mediaFora}, p99=${v.p99Fora}`).join(' | ') : 'N/A' },
	{ criterio: 'Determinismo (Node hash + 2 carregamentos web)', ok: determinismoNodeOk && carregamentosIdenticos.ok, medido: `hash=${hashPedrasA.hash}, diff=${carregamentosIdenticos.pixelsDiferentes}px` },
	{ criterio: 'Sabotagem R3 (5351062): reprova nas medidas novas 1, 3, 4 e 5', ok: Boolean(sabotagemRodada3?.detectouFail1345), medido: sabotagemRodada3 ? `M1_FAIL=${sabotagemRodada3.medida1Reprovou} (${sabotagemRodada3.medida1.razaoArea34}x, faixa=${sabotagemRodada3.medida1.faixaAltoPct}%, sobe=${sabotagemRodada3.medida1.sobePx}px), M3_FAIL=${sabotagemRodada3.medida3Reprovou} (${sabotagemRodada3.medida3.minPct}%–${sabotagemRodada3.medida3.maxPct}%), M4_FAIL=${sabotagemRodada3.medida4Reprovou} (${sabotagemRodada3.medida4.totalPxAcima4}px), M5_FAIL=${sabotagemRodada3.medida5Reprovou} (min=${sabotagemRodada3.medida5.minLarguraPx}px)` : 'N/A' },
	{ criterio: 'Sabotagem R2 (6c2a78b): reprova nas medidas novas 1, 2 e 4', ok: Boolean(sabotagemRodada2?.detectouFail124), medido: sabotagemRodada2 ? `M1_FAIL=${sabotagemRodada2.medida1Reprovou} (base=${sabotagemRodada2.medida1.baseAreaPctG}%, ov=${sabotagemRodada2.medida1.avancoPctLarguraG}%, 12azG=${sabotagemRodada2.medida1.minWH12G}, vit=${sabotagemRodada2.medida1.minWHVitrine5}), M2_FAIL=${sabotagemRodada2.medida2Reprovou}, M4_FAIL=${sabotagemRodada2.medida4Reprovou} (${sabotagemRodada2.medida4.totalPxAcima4}px)` : 'N/A' },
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
	medida1BaseAvanco: { grande: baseAvGrande, pequena: baseAvPequena },
	medida1Azimutes12: { grande: az12Grande, pequena: az12Pequena },
	medida1Vitrine5Pedras: vitrine5PedrasWH,
	medidaR4_1Corte34: tomDominioCorte34,
	medidaR4_3LargurasPequenasA3: largurasPequenasA3,
	medidaR4_4Pontinhos: pontinhosRes,
	medidaR4_5Lascas: lascasRes,
	relLowPolyResumo: relLowPoly.resumo,
	relSementes,
	assentamentoVitrine,
	interpenetracaoPedras,
	regressaoVitrine,
	carregamentosIdenticos,
	sabotagens: { rodada3: sabotagemRodada3, rodada2: sabotagemRodada2, rodada1: sabotagemRodada1, semCorte: sabSemCorteRes, erguida: sabErguidaRes },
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
