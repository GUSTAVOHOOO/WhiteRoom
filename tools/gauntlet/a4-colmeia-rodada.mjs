import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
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
import { deltaEOklab, linearSrgbParaOklab, srgbParaLinear } from '../low-poly/cor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = Number(process.env.PORTA_GATE || 4415);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const _watchdogColmeia = setTimeout(() => {
	console.error('[TIMEOUT] Gate A4 Colmeia excedeu 5 minutos.');
	process.exit(124);
}, 300_000);
_watchdogColmeia.unref();

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/a4-colmeia-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}
const rodada = Number(argRodada);

const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'colmeia', `rodada-${rodada}`);
const a3RefDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');
const estudoDir = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/colmeia';
fs.mkdirSync(outDir, { recursive: true });

function rodarComando(comando, cwd = ROOT_DIR) {
	const inicio = Date.now();
	const res = spawnSync(comando, {
		cwd,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 10 * 1024 * 1024,
	});
	return {
		comando,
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
	if (!proc || !proc.pid) return;
	if (process.platform === 'win32') {
		spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
	} else {
		try {
			proc.kill('SIGTERM');
		} catch {
			// processo já encerrado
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
		return await chromium.launch({ headless: true, args: argsGpu });
	} catch {
		try {
			return await chromium.launch({ channel: 'chrome', headless: true, args: argsGpu });
		} catch {
			return await chromium.launch({ channel: 'chrome', headless: true, args: argsSw });
		}
	}
}

async function otimizarPng(caminho, { palette = true, colours = 256, effort = 10 } = {}) {
	const buf = fs.readFileSync(caminho);
	const out = await sharp(buf)
		.png({ compressionLevel: 9, palette, colours, effort, dither: palette ? 0.35 : 0 })
		.toBuffer();
	if (out.length < buf.length) {
		fs.writeFileSync(caminho, out);
	}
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
	const [medidas, paletaMod, geomUtils, vitrine, colmeia] = await Promise.all([
		imp('medidas.ts'),
		imp('paleta.ts'),
		imp('geometria-utils.ts'),
		imp('vitrine.ts'),
		imp('pecas/colmeia.ts'),
	]);
	return { medidas, paletaMod, geomUtils, vitrine, colmeia };
}

function verificarRegrasCodigoFonte(caminhoTs) {
	const txt = fs.readFileSync(caminhoTs, 'utf8');
	const semCom = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
	const padroes = [
		{ nome: 'Math.random', re: /\bMath\.random\b/ },
		{ nome: 'seededRandom', re: /\bseededRandom\b/ },
		{ nome: 'THREE.Line*', re: /\b(?:new\s+THREE\.)?Line(?:Segments|Loop)?\s*\(/ },
		{ nome: 'LineBasicMaterial/LineDashedMaterial', re: /\bLine(?:Basic|Dashed)Material\b/ },
		{ nome: 'TextureLoader/CanvasTexture/DataTexture', re: /\b(?:TextureLoader|CanvasTexture|DataTexture)\b/ },
		{ nome: 'transmission', re: /\btransmission\s*:/ },
		{ nome: 'EffectComposer', re: /\bEffectComposer\b/ },
	];
	const violacoes = [];
	for (const p of padroes) {
		if (p.re.test(semCom)) violacoes.push(p.nome);
	}
	return { ok: violacoes.length === 0, violacoes };
}

function hashObjeto(obj) {
	const h = crypto.createHash('sha256');
	obj.updateMatrixWorld(true);
	obj.traverse((no) => {
		if (!no.isMesh) return;
		const geo = no.geometry;
		for (const attr of ['position', 'normal', 'color']) {
			const a = geo.attributes[attr];
			if (a) h.update(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength));
		}
	});
	return h.digest('hex').slice(0, 16);
}

/**
 * Valida se a tampa da colmeia é estritamente plana (sabotagem 1: tampa inclinada deve dar FAIL).
 * Encontra os triângulos da face superior mais alta (próximos de maxY ou pertencentes à tampa em melEscuro)
 * e verifica que a tampa tem topo plano (normal +Y >= 0,999 e desnível Δy <= 0,05% H).
 */
function validarTampaPlana(mesh, H) {
	mesh.updateMatrixWorld(true);
	const pos = mesh.geometry.attributes.position;
	const col = mesh.geometry.attributes.color;
	const cTampa = new THREE.Color('#c1842b'); // melEscuro
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const n = new THREE.Vector3();

	const box = new THREE.Box3().setFromObject(mesh);
	const yMinTampa = box.max.y - 0.03 * H; // região da tampa

	const trisTopoTampa = [];
	const totalTri = Math.floor(pos.count / 3);
	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		const r = col.getX(i0);
		const g = col.getY(i0);
		const b = col.getZ(i0);
		if (Math.hypot(r - cTampa.r, g - cTampa.g, b - cTampa.b) > 0.03) continue;

		v0.fromBufferAttribute(pos, i0);
		v1.fromBufferAttribute(pos, i0 + 1);
		v2.fromBufferAttribute(pos, i0 + 2);
		const cy = (v0.y + v1.y + v2.y) / 3;
		if (cy < yMinTampa) continue;

		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		n.crossVectors(e1, e2);
		const area = 0.5 * n.length();
		if (area <= 1e-10) continue;
		n.normalize();

		// Faces voltadas predominantemente para cima (exclui chanfros laterais de ~45°)
		if (n.y > 0.78) {
			const ys = [v0.y, v1.y, v2.y];
			const angGraus = (Math.acos(Math.min(1, Math.max(-1, n.y))) * 180) / Math.PI;
			trisTopoTampa.push({
				area,
				ny: n.y,
				angGraus,
				deltaY: Math.max(...ys) - Math.min(...ys),
			});
		}
	}

	const maxAng = trisTopoTampa.length ? Math.max(...trisTopoTampa.map((t) => t.angGraus)) : 90;
	const maxDeltaYFracH = trisTopoTampa.length ? Math.max(...trisTopoTampa.map((t) => t.deltaY)) / H : 1;
	const ok = trisTopoTampa.length >= 2 && maxAng <= 0.5 && maxDeltaYFracH <= 0.0005;
	return {
		ok,
		trisTopoTampa: trisTopoTampa.length,
		maxAnguloTopoGraus: Number(maxAng.toFixed(3)),
		maxDeltaYFracH: Number(maxDeltaYFracH.toFixed(5)),
	};
}

/**
 * Valida a proporção real entre Ninho (4,0% H, melMedio) e Melgueira (2,5% H, melClaro) — razão alvo 1,60:1.
 * Sabotagem 2 (ninho e melgueira da mesma altura -> razão 1,00:1) deve dar FAIL!
 */
function validarProporcaoNinhoMelgueira(mesh, H) {
	mesh.updateMatrixWorld(true);
	const pos = mesh.geometry.attributes.position;
	const col = mesh.geometry.attributes.color;
	const cNinho = new THREE.Color('#dca833'); // melMedio
	const cMelg = new THREE.Color('#eecb4e'); // melClaro

	let ninhoMin = Infinity;
	let ninhoMax = -Infinity;
	let melgMin = Infinity;
	let melgMax = -Infinity;

	for (let i = 0; i < pos.count; i++) {
		const y = pos.getY(i);
		const r = col.getX(i);
		const g = col.getY(i);
		const b = col.getZ(i);
		if (Math.hypot(r - cNinho.r, g - cNinho.g, b - cNinho.b) < 0.025) {
			if (y < ninhoMin) ninhoMin = y;
			if (y > ninhoMax) ninhoMax = y;
		} else if (Math.hypot(r - cMelg.r, g - cMelg.g, b - cMelg.b) < 0.025) {
			if (y < melgMin) melgMin = y;
			if (y > melgMax) melgMax = y;
		}
	}

	const hNinhoFrac = (ninhoMax - ninhoMin) / H;
	const hMelgFrac = (melgMax - melgMin) / H;
	const razao = hMelgFrac > 1e-6 ? hNinhoFrac / hMelgFrac : 0;
	// Esperado 1,60:1 (ninho 4,0% H vs melgueira 2,5% H). Aceita [1,45; 1,75].
	const ok = razao >= 1.45 && razao <= 1.75 && hNinhoFrac >= 0.036 && hMelgFrac >= 0.022 && hMelgFrac <= 0.028;
	return {
		ok,
		ninhoPctH: Number((hNinhoFrac * 100).toFixed(2)),
		melgueiraPctH: Number((hMelgFrac * 100).toFixed(2)),
		razaoNinhoMelgueira: Number(razao.toFixed(3)),
	};
}

// === Validação de interpenetração na Vitrine (tri×tri exato nas 5 colmeias vs todos os sólidos) ===
const MALHAS_NAO_SOLIDAS = new Set([
	'vidro-tras',
	'vidro-esq',
	'vidro-dir',
	'vidro-frente',
	'vidro-topo',
	'vidro-topo-sombra',
	'piso-sombra',
]);

function extrairSolidos(raiz) {
	raiz.updateMatrixWorld(true);
	const pecas = [];
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const n = new THREE.Vector3();

	const extrairComMatriz = (nomePeca, pos, idx, mat) => {
		const totalTri = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const inv = mat.determinant() < 0;
		const tris = [];
		let bMinX = Infinity, bMinY = Infinity, bMinZ = Infinity;
		let bMaxX = -Infinity, bMaxY = -Infinity, bMaxZ = -Infinity;

		for (let t = 0; t < totalTri; t++) {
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
			const ax = v0.x, ay = v0.y, az = v0.z;
			const bx = v1.x, by = v1.y, bz = v1.z;
			const cx = v2.x, cy = v2.y, cz = v2.z;
			const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx);
			const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy);
			const minZ = Math.min(az, bz, cz), maxZ = Math.max(az, bz, cz);
			if (minX < bMinX) bMinX = minX;
			if (minY < bMinY) bMinY = minY;
			if (minZ < bMinZ) bMinZ = minZ;
			if (maxX > bMaxX) bMaxX = maxX;
			if (maxY > bMaxY) bMaxY = maxY;
			if (maxZ > bMaxZ) bMaxZ = maxZ;
			tris.push({
				a: [ax, ay, az],
				b: [bx, by, bz],
				c: [cx, cy, cz],
				n: [n.x, n.y, n.z],
				d: n.x * ax + n.y * ay + n.z * az,
				minX, minY, minZ, maxX, maxY, maxZ,
			});
		}
		if (tris.length > 0) {
			pecas.push({ nome: nomePeca, tris, box: [bMinX, bMinY, bMinZ, bMaxX, bMaxY, bMaxZ] });
		}
	};
	const instMat = new THREE.Matrix4();
	const worldMat = new THREE.Matrix4();

	raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		const nome = no.name || 'sem-nome';
		if (MALHAS_NAO_SOLIDAS.has(nome)) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		const idx = no.geometry.getIndex();
		if (no.isInstancedMesh) {
			for (let k = 0; k < no.count; k++) {
				no.getMatrixAt(k, instMat);
				worldMat.multiplyMatrices(no.matrixWorld, instMat);
				extrairComMatriz(`${nome}#${k + 1}`, pos, idx, worldMat);
			}
			return;
		}
		extrairComMatriz(nome, pos, idx, no.matrixWorld);
	});
	return pecas;
}

function boxesSobrepoem(a, b, pad = 0) {
	return (
		a[0] <= b[3] + pad && a[3] >= b[0] - pad &&
		a[1] <= b[4] + pad && a[4] >= b[1] - pad &&
		a[2] <= b[5] + pad && a[5] >= b[2] - pad
	);
}

function intervaloNoEixoTri(tri, dists, dir) {
	const pts = [tri.a, tri.b, tri.c];
	const projs = pts.map((p) => p[0] * dir[0] + p[1] * dir[1] + p[2] * dir[2]);
	const ts = [];
	for (let i = 0; i < 3; i++) {
		const j = (i + 1) % 3;
		const di = dists[i];
		const dj = dists[j];
		if ((di > 0 && dj < 0) || (di < 0 && dj > 0)) {
			const f = di / (di - dj);
			ts.push(projs[i] + (projs[j] - projs[i]) * f);
		} else if (Math.abs(di) <= 1e-9) {
			ts.push(projs[i]);
		}
	}
	if (ts.length < 2) return null;
	return [Math.min(...ts), Math.max(...ts)];
}

function intersecaoTriTriEstrita(ta, tb, epsPlano = 1e-5, minSeg = 2e-4) {
	const db0 = ta.n[0] * tb.a[0] + ta.n[1] * tb.a[1] + ta.n[2] * tb.a[2] - ta.d;
	const db1 = ta.n[0] * tb.b[0] + ta.n[1] * tb.b[1] + ta.n[2] * tb.b[2] - ta.d;
	const db2 = ta.n[0] * tb.c[0] + ta.n[1] * tb.c[1] + ta.n[2] * tb.c[2] - ta.d;
	if ((db0 >= -epsPlano && db1 >= -epsPlano && db2 >= -epsPlano) ||
		(db0 <= epsPlano && db1 <= epsPlano && db2 <= epsPlano)) return 0;

	const da0 = tb.n[0] * ta.a[0] + tb.n[1] * ta.a[1] + tb.n[2] * ta.a[2] - tb.d;
	const da1 = tb.n[0] * ta.b[0] + tb.n[1] * ta.b[1] + tb.n[2] * ta.b[2] - tb.d;
	const da2 = tb.n[0] * ta.c[0] + tb.n[1] * ta.c[1] + tb.n[2] * ta.c[2] - tb.d;
	if ((da0 >= -epsPlano && da1 >= -epsPlano && da2 >= -epsPlano) ||
		(da0 <= epsPlano && da1 <= epsPlano && da2 <= epsPlano)) return 0;

	const lx = ta.n[1] * tb.n[2] - ta.n[2] * tb.n[1];
	const ly = ta.n[2] * tb.n[0] - ta.n[0] * tb.n[2];
	const lz = ta.n[0] * tb.n[1] - ta.n[1] * tb.n[0];
	const ll = Math.hypot(lx, ly, lz);
	if (ll <= 1e-7) return 0;
	const dir = [lx / ll, ly / ll, lz / ll];
	const intA = intervaloNoEixoTri(ta, [da0, da1, da2], dir);
	const intB = intervaloNoEixoTri(tb, [db0, db1, db2], dir);
	if (!intA || !intB) return 0;
	const sobrep = Math.min(intA[1], intB[1]) - Math.max(intA[0], intB[0]);
	return sobrep > minSeg ? sobrep : 0;
}

function validarInterpenetracaoColmeias(vitRef, H) {
	const solidos = extrairSolidos(vitRef.raiz);
	const violacoes = [];
	const minSeg = 0.0003 * H;
	for (let i = 0; i < solidos.length; i++) {
		for (let j = i + 1; j < solidos.length; j++) {
			const a = solidos[i];
			const b = solidos[j];
			const ehColmeia = (nm) => nm.startsWith('colmeia-') || nm.startsWith('colmeias-instanciadas');
			const envolveColmeia = ehColmeia(a.nome) || ehColmeia(b.nome);
			if (!envolveColmeia) continue;
			// Contato permitido: pés da colmeia assentados no terreno-solo
			if (
				(a.nome === 'terreno-solo' && ehColmeia(b.nome)) ||
				(b.nome === 'terreno-solo' && ehColmeia(a.nome))
			) continue;
			if (!boxesSobrepoem(a.box, b.box, -1e-4)) continue;
			let qtd = 0;
			for (const tA of a.tris) {
				for (const tB of b.tris) {
					if (
						tA.minX > tB.maxX || tA.maxX < tB.minX ||
						tA.minY > tB.maxY || tA.maxY < tB.minY ||
						tA.minZ > tB.maxZ || tA.maxZ < tB.minZ
					) continue;
					if (intersecaoTriTriEstrita(tA, tB, 1e-5, minSeg) > 0) qtd++;
				}
			}
			if (qtd > 0) violacoes.push({ par: `${a.nome} × ${b.nome}`, cruzamentos: qtd });
		}
	}
	return { ok: violacoes.length === 0, violacoes };
}

// === Rasterização de máscara 2D (colmeias + sombras projetadas) para regressão de cor vs A3 ===
function rasterizarTriMascara(mask, w, h, x0, y0, x1, y1, x2, y2) {
	let area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
	if (Math.abs(area) < 1e-4) return;
	if (area < 0) {
		[x1, x2] = [x2, x1];
		[y1, y2] = [y2, y1];
		area = -area;
	}
	const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
	const maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
	const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
	const maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
	for (let y = minY; y <= maxY; y++) {
		const py = y + 0.5;
		const row = y * w;
		for (let x = minX; x <= maxX; x++) {
			const px = x + 0.5;
			const w0 = (x1 - x0) * (py - y0) - (y1 - y0) * (px - x0);
			const w1 = (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1);
			const w2 = (x0 - x2) * (py - y2) - (y0 - y2) * (px - x2);
			if (w0 >= -0.5 && w1 >= -0.5 && w2 >= -0.5) mask[row + x] = 1;
		}
	}
}

function dilatarMascara(mask, w, h, raio) {
	const out = new Uint8Array(mask);
	if (raio <= 0) return out;
	const r2 = raio * raio;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (!mask[y * w + x]) continue;
			const y0 = Math.max(0, y - raio);
			const y1 = Math.min(h - 1, y + raio);
			const x0 = Math.max(0, x - raio);
			const x1 = Math.min(w - 1, x + raio);
			for (let yy = y0; yy <= y1; yy++) {
				const dy = yy - y;
				const row = yy * w;
				for (let xx = x0; xx <= x1; xx++) {
					const dx = xx - x;
					if (dx * dx + dy * dy <= r2) out[row + xx] = 1;
				}
			}
		}
	}
	return out;
}

function construirMascaraColmeiasESombras(vitRef, camPose, w, h, DIRECAO_SOL) {
	const camera = new THREE.PerspectiveCamera(camPose.fov, w / h, 0.05, 45);
	camera.position.set(...camPose.posicao);
	camera.lookAt(...camPose.alvo);
	camera.updateMatrixWorld(true);
	camera.updateProjectionMatrix();

	const projetar = (v) => {
		const p = v.clone().project(camera);
		return [(p.x * 0.5 + 0.5) * w, (-p.y * 0.5 + 0.5) * h];
	};

	const maskBase = new Uint8Array(w * h);
	vitRef.raiz.updateMatrixWorld(true);
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();

	for (const col of vitRef.colmeias) {
		const box = new THREE.Box3().setFromObject(col);
		const ySolo = box.min.y;
		// 1) Projeta todos os triângulos da colmeia + sombra projetada no plano do patamar (e patamar abaixo!)
		col.traverse((no) => {
			if (!no.isMesh) return;
			const pos = no.geometry.attributes.position;
			const total = Math.floor(pos.count / 3);
			const m = no.matrixWorld;
			for (let t = 0; t < total; t++) {
				v0.fromBufferAttribute(pos, t * 3).applyMatrix4(m);
				v1.fromBufferAttribute(pos, t * 3 + 1).applyMatrix4(m);
				v2.fromBufferAttribute(pos, t * 3 + 2).applyMatrix4(m);
				const p0 = projetar(v0);
				const p1 = projetar(v1);
				const p2 = projetar(v2);
				rasterizarTriMascara(maskBase, w, h, p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]);

				// Sombra projetada da colmeia sobre o terreno local (raio inverso do sol até ySolo)
				const projSombra = (pt, yAlvo) => {
					const k = Math.max(0, (pt.y - yAlvo) / DIRECAO_SOL.y);
					return new THREE.Vector3(pt.x - k * DIRECAO_SOL.x, yAlvo, pt.z - k * DIRECAO_SOL.z);
				};
				const s0 = projetar(projSombra(v0, ySolo));
				const s1 = projetar(projSombra(v1, ySolo));
				const s2 = projetar(projSombra(v2, ySolo));
				rasterizarTriMascara(maskBase, w, h, s0[0], s0[1], s1[0], s1[1], s2[0], s2[1]);
			}
		});
		// Também inclui a sombra da A3 (caixa ligeiramente mais larga nas barras salientes/pés)
		const boxExp = box.clone().expandByScalar(0.015);
		const pts = [
			new THREE.Vector3(boxExp.min.x, boxExp.min.y, boxExp.min.z),
			new THREE.Vector3(boxExp.max.x, boxExp.min.y, boxExp.min.z),
			new THREE.Vector3(boxExp.max.x, boxExp.max.y, boxExp.min.z),
			new THREE.Vector3(boxExp.min.x, boxExp.max.y, boxExp.min.z),
			new THREE.Vector3(boxExp.min.x, boxExp.min.y, boxExp.max.z),
			new THREE.Vector3(boxExp.max.x, boxExp.min.y, boxExp.max.z),
			new THREE.Vector3(boxExp.max.x, boxExp.max.y, boxExp.max.z),
			new THREE.Vector3(boxExp.min.x, boxExp.max.y, boxExp.max.z),
		];
		const faces = [
			[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
			[0, 4, 5], [0, 5, 1], [2, 6, 7], [2, 7, 3],
			[0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2],
		];
		const prPts = pts.map(projetar);
		for (const [a, b, c] of faces) {
			rasterizarTriMascara(maskBase, w, h, prPts[a][0], prPts[a][1], prPts[b][0], prPts[b][1], prPts[c][0], prPts[c][1]);
		}
	}

	return dilatarMascara(maskBase, w, h, 8);
}

function compararRegressaoForaMascara(caminhoRef, caminhoNovo, mask) {
	const pRef = PNG.sync.read(fs.readFileSync(caminhoRef));
	const pNov = PNG.sync.read(fs.readFileSync(caminhoNovo));
	const w = pRef.width;
	const h = pRef.height;
	const deltas = [];
	const diffPng = new PNG({ width: w, height: h });

	let mascarados = 0;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const idxPx = y * w + x;
			const off = idxPx * 4;
			const r0 = pRef.data[off], g0 = pRef.data[off + 1], b0 = pRef.data[off + 2];
			const r1 = pNov.data[off], g1 = pNov.data[off + 1], b1 = pNov.data[off + 2];
			const lab0 = linearSrgbParaOklab(srgbParaLinear(r0 / 255), srgbParaLinear(g0 / 255), srgbParaLinear(b0 / 255));
			const lab1 = linearSrgbParaOklab(srgbParaLinear(r1 / 255), srgbParaLinear(g1 / 255), srgbParaLinear(b1 / 255));
			const de = deltaEOklab(lab0, lab1);

			if (mask[idxPx]) {
				mascarados++;
				// Pinta área mascarada (colmeias + sombra) em azul translúcido sobre a imagem nova
				diffPng.data[off] = Math.round(r1 * 0.55 + 40 * 0.45);
				diffPng.data[off + 1] = Math.round(g1 * 0.55 + 140 * 0.45);
				diffPng.data[off + 2] = Math.round(b1 * 0.55 + 240 * 0.45);
				diffPng.data[off + 3] = 255;
			} else {
				deltas.push(de);
				// Amplifica qualquer diferença fora da máscara em vermelho
				const amp = Math.min(255, Math.round(de * 1600));
				diffPng.data[off] = Math.min(255, Math.round(r1 * 0.35 + amp));
				diffPng.data[off + 1] = Math.round(g1 * 0.35);
				diffPng.data[off + 2] = Math.round(b1 * 0.35);
				diffPng.data[off + 3] = 255;
			}
		}
	}

	deltas.sort((a, b) => a - b);
	const media = deltas.reduce((s, v) => s + v, 0) / Math.max(1, deltas.length);
	const p99 = deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.99))] ?? 0;
	const maxDe = deltas[deltas.length - 1] ?? 0;
	const ok = media <= 0.01 && p99 <= 0.03;

	return {
		ok,
		mascaraPct: Number(((mascarados / (w * h)) * 100).toFixed(2)),
		mediaDeltaE: Number(media.toFixed(6)),
		p99DeltaE: Number(p99.toFixed(6)),
		maxDeltaE: Number(maxDe.toFixed(6)),
		diffBuffer: PNG.sync.write(diffPng),
	};
}

function criarRotuloSvg(largura, altura, texto) {
	const esc = String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	return Buffer.from(
		`<svg width="${largura}" height="${altura}" xmlns="http://www.w3.org/2000/svg">
			<rect width="100%" height="100%" fill="#1E201D"/>
			<text x="14" y="${Math.round(altura * 0.68)}" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600" fill="#FAFAF8">${esc}</text>
		</svg>`,
	);
}

async function montarPainelHorizontal(itens, alturaImg, caminhoSaida, { palette = true } = {}) {
	const pad = 12;
	const barraH = 34;
	const paineis = [];
	let larguraTotal = pad;
	for (const it of itens) {
		const meta = await sharp(it.src).metadata();
		const w = Math.round((meta.width / meta.height) * alturaImg);
		const resized = await sharp(it.src).resize(w, alturaImg, { fit: 'cover' }).png().toBuffer();
		paineis.push({ w, resized, rotulo: it.rotulo });
		larguraTotal += w + pad;
	}
	const alturaTotal = pad * 2 + barraH + alturaImg;
	const composites = [];
	let x = pad;
	for (const p of paineis) {
		composites.push({ input: criarRotuloSvg(p.w, barraH, p.rotulo), left: x, top: pad });
		composites.push({ input: p.resized, left: x, top: pad + barraH });
		x += p.w + pad;
	}
	await sharp({
		create: { width: larguraTotal, height: alturaTotal, channels: 4, background: { r: 245, g: 243, b: 238, alpha: 1 } },
	})
		.composite(composites)
		.png({ compressionLevel: 9, palette, effort: 10 })
		.toFile(caminhoSaida);
}

async function main() {
	console.log(`[A4 Colmeia · Rodada ${rodada}] Iniciando gate completo...`);

	// 1) astro check + astro build + regras de código na fonte .ts
	console.log('1) Rodando npm run check e npm run build...');
	const checkRes = rodarComando('npm run check');
	const buildRes = rodarComando('npm run build');
	const colmeiaTsPath = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'colmeia.ts');
	const codigoFonteRes = verificarRegrasCodigoFonte(colmeiaTsPath);
	console.log(`   check=${checkRes.ok ? 'PASS' : 'FAIL'} | build=${buildRes.ok ? 'PASS' : 'FAIL'} | fonte=${codigoFonteRes.ok ? 'PASS' : 'FAIL'}`);

	// 2) Empacotar colmeia.ts via rolldown (bundler do Vite) com three externo e rodar tools/low-poly/gate.mjs
	console.log('2) Empacotando colmeia.ts e rodando tools/low-poly/gate.mjs...');
	const cacheBase = path.join(ROOT_DIR, 'node_modules', '.cache');
	fs.mkdirSync(cacheBase, { recursive: true });
	const tmpDir = fs.mkdtempSync(path.join(cacheBase, 'a4-colmeia-'));
	const bundlePath = path.join(tmpDir, 'colmeia-bundle.mjs');
	let lowPolyRel = null;
	try {
		const bundleCmd = rodarComando(
			`npx rolldown "${colmeiaTsPath}" --file "${bundlePath}" --format esm --external three`,
		);
		if (!bundleCmd.ok) throw new Error(`Falha ao empacotar colmeia.ts: ${bundleCmd.stderr || bundleCmd.stdout}`);
		lowPolyRel = await avaliarModuloPeca(bundlePath, { gerarPngs: false });
		fs.writeFileSync(path.join(outDir, 'gate-low-poly.md'), formatarRelatorioMarkdown(lowPolyRel), 'utf8');
		const { silhuetasPng: _ign, ...relLimpo } = lowPolyRel;
		fs.writeFileSync(path.join(outDir, 'gate-low-poly.json'), `${JSON.stringify(relLimpo, null, 2)}\n`, 'utf8');
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
	const regrasLowPoly = lowPolyRel.regras;
	const falhasLowPoly = regrasLowPoly.filter((r) => r.status === 'FAIL');
	const idsFalhaPermitidosV0 = new Set(['triangulos-e-desenho', 'variacao-cor-face']);
	const lowPolyExcecoesMedidas =
		falhasLowPoly.length <= 2 &&
		falhasLowPoly.every((r) => idsFalhaPermitidosV0.has(r.id)) &&
		regrasLowPoly.find((r) => r.id === 'luminosidade')?.status === 'PASS';
	console.log(
		`   low-poly gate: ${lowPolyRel.resumo.PASS} PASS, ${lowPolyRel.resumo.FAIL} FAIL, ${lowPolyRel.resumo.AVISO} AVISO (falhas: ${falhasLowPoly.map((r) => r.id).join(', ') || 'nenhuma'})`,
	);

	// 3) Análise geométrica Node: altura/caixa <= 0,5%, triângulos/calls, determinismo, Vitrine e sabotagens
	console.log('3) Analisando dimensões, determinismo, Vitrine e sabotagens em Node...');
	const { medidas, geomUtils, vitrine, colmeia } = await carregarModulosNode();
	const { H, COLMEIA, alturaTerreno, VITRINE } = medidas;

	const colA = colmeia.criarColmeia({ modoCor: 'v0', nome: 'colmeia' });
	const colB = colmeia.criarColmeia({ modoCor: 'v0', nome: 'colmeia' });
	const geomCol = analisarGeometria(colA, { alturaH: H });
	const boxCol = new THREE.Box3().setFromObject(colA);
	const tamCol = new THREE.Vector3();
	boxCol.getSize(tamCol);

	// Dimensões declaradas (em metros):
	// largura = max(larguraTampa = 10,2% H, larguraFundo = 10,2% H) -> 10,2% H
	// altura = 13,0% H
	// profundidade = fundo (10,6 + 1,4 = 12,0% H)
	const esperadoL = COLMEIA.larguraTampa;
	const esperadoA = COLMEIA.alturaTotal;
	const esperadoP = COLMEIA.profundidadeCaixa + COLMEIA.avancoAlvado;
	const erroLPct = (Math.abs(tamCol.x - esperadoL) / esperadoL) * 100;
	const erroAPct = (Math.abs(tamCol.y - esperadoA) / esperadoA) * 100;
	const erroPPct = (Math.abs(tamCol.z - esperadoP) / esperadoP) * 100;
	const dimensoesOk = erroLPct <= 0.5 && erroAPct <= 0.5 && erroPPct <= 0.5 && Math.abs(boxCol.min.y) <= 0.0005 * H;

	const hashA = hashObjeto(colA);
	const hashB = hashObjeto(colB);
	const determinismoNodeOk = hashA === hashB;

	const tampaPlanaReal = validarTampaPlana(colA, H);
	const propCaixasReal = validarProporcaoNinhoMelgueira(colA, H);

	// Valida o ângulo geométrico da dobra frontal do ninho (alvo 45°–55° da vertical)
	const validarAnguloDobra = (mesh) => {
		const pos = mesh.geometry.attributes.position;
		const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
		const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
		let melhorAng = null;
		const totalTri = Math.floor(pos.count / 3);
		for (let t = 0; t < totalTri; t++) {
			v0.fromBufferAttribute(pos, t * 3);
			v1.fromBufferAttribute(pos, t * 3 + 1);
			v2.fromBufferAttribute(pos, t * 3 + 2);
			const cy = (v0.y + v1.y + v2.y) / 3;
			if (cy < 0.075 * H || cy > 0.095 * H) continue;
			e1.subVectors(v1, v0);
			e2.subVectors(v2, v0);
			n.crossVectors(e1, e2).normalize();
			// Plano central da dobra: nx ≈ 0, ny > 0.5, nz > 0.4
			if (Math.abs(n.x) < 0.05 && n.y > 0.5 && n.z > 0.4) {
				const angVert = (Math.atan2(n.y, n.z) * 180) / Math.PI;
				melhorAng = angVert;
			}
		}
		return {
			ok: melhorAng !== null && melhorAng >= 45 && melhorAng <= 55,
			anguloDaVerticalGraus: melhorAng !== null ? Number(melhorAng.toFixed(2)) : -1,
		};
	};
	const anguloDobraReal = validarAnguloDobra(colA);

	// Sabotagem 1: tampa inclinada
	const colSabTampa = colmeia.criarColmeia({ modoCor: 'v0', sabotagem: 'tampa-inclinada' });
	const sabTampaRes = validarTampaPlana(colSabTampa, H);
	const boxSabTampa = new THREE.Box3().setFromObject(colSabTampa);
	const erroAlturaSabTampa = (Math.abs((boxSabTampa.max.y - boxSabTampa.min.y) - esperadoA) / esperadoA) * 100;
	const sabTampaDetectouFail = !sabTampaRes.ok && erroAlturaSabTampa > 0.5;

	// Sabotagem 2: ninho e melgueira da mesma altura
	const colSabCaixas = colmeia.criarColmeia({ modoCor: 'v0', sabotagem: 'caixas-iguais' });
	const sabCaixasRes = validarProporcaoNinhoMelgueira(colSabCaixas, H);
	const sabCaixasDetectouFail = !sabCaixasRes.ok;

	// Vitrine completa: encaixe, limites do vidro e 0 interpenetrações novas
	const vitRef = vitrine.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	const interpRes = validarInterpenetracaoColmeias(vitRef, H);
	const encaixeColmeias = vitRef.colmeias.map((c) => {
		const b = new THREE.Box3().setFromObject(c);
		const espY = vitRef.yTopoBase + alturaTerreno(c.position.x, c.position.z);
		const erroM = b.min.y - espY;
		const dentroVidro =
			b.min.x >= -VITRINE.meiaLarguraVidro - 0.002 &&
			b.max.x <= VITRINE.meiaLarguraVidro + 0.002 &&
			b.max.y <= vitRef.yTopoVidro + 0.002 &&
			b.min.z >= -VITRINE.meiaProfundidadeVidro - 0.002 &&
			b.max.z <= VITRINE.meiaProfundidadeVidro + 0.002;
		return {
			nome: c.name,
			erroYM: Number(erroM.toFixed(5)),
			dentroVidro,
			ok: Math.abs(erroM) <= 0.004 * H && dentroVidro,
		};
	});
	const encaixeOk = encaixeColmeias.every((e) => e.ok);

	// Economia potencial de InstancedMesh para as 5 colmeias na Vitrine
	const economiaInstanced = {
		qtdColmeias: vitRef.colmeias.length,
		trisPorColmeia: geomCol.triangulos,
		tris5Colmeias: geomCol.triangulos * vitRef.colmeias.length,
		tris5ColmeiasA3: 616 * vitRef.colmeias.length,
		trisEconomizadosVsA3: (616 - geomCol.triangulos) * vitRef.colmeias.length,
		drawCallsAtuais: vitRef.colmeias.length * geomCol.chamadasDesenho,
		drawCallsComInstancedMesh: 1,
		drawCallsPoupadas: vitRef.colmeias.length * geomCol.chamadasDesenho - 1,
	};

	console.log(
		`   caixa=${(tamCol.x / H * 100).toFixed(2)}×${(tamCol.y / H * 100).toFixed(2)}×${(tamCol.z / H * 100).toFixed(2)}% H | erro max=${Math.max(erroLPct, erroAPct, erroPPct).toFixed(3)}% | tris=${geomCol.triangulos} | calls=${geomCol.chamadasDesenho}`,
	);
	console.log(
		`   tampaPlana=${tampaPlanaReal.ok ? 'PASS' : 'FAIL'} | propCaixas=${propCaixasReal.ok ? 'PASS' : 'FAIL'} (${propCaixasReal.razaoNinhoMelgueira}:1) | sabTampa=${sabTampaDetectouFail ? 'FAIL detectado' : 'ERRO'} | sabCaixas=${sabCaixasDetectouFail ? 'FAIL detectado' : 'ERRO'}`,
	);

	// 4) Subir 1 Astro dev server na porta 4415 e abrir 1 Chromium
	console.log(`4) Subindo Astro dev em ${URL_BASE} e capturando imagens...`);
	const servidor = spawn('npx', ['astro', 'dev', '--port', String(PORTA), '--host', HOST], {
		cwd: ROOT_DIR,
		shell: true,
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	const consoleErros = [];
	const consoleAvisos = [];
	let erroNav = null;
	let determinismoWebOk = false;
	let diffPixelsWeb = -1;
	const regressaoVistas = [];
	let medicaoVisualR2 = null;
	let sabAlvadoRes = null;

	try {
		const pronto = await aguardarServidor(`${URL_BASE}/prototipo-a3`);
		if (!pronto) throw new Error(`Servidor Astro na porta ${PORTA} não respondeu em 35s`);

		const browser = await abrirNavegador();
		try {
			const anexarConsole = (page, ctx) => {
				page.on('console', (msg) => {
					const t = msg.type();
					const txt = msg.text();
					if (t === 'error') consoleErros.push(`[${ctx}] ${txt}`);
					if (t === 'warning' && !txt.includes('DevTools')) consoleAvisos.push(`[${ctx}] ${txt}`);
				});
				page.on('pageerror', (err) => consoleErros.push(`[${ctx}] pageerror: ${err.message}`));
			};

			const aguardarA3 = async (page) => {
				await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', { timeout: 25000 });
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			};

			const instalarSilenciadorToolbar = async (context) => {
				await context.addInitScript(() => {
					const esconder = () => {
						const alvo = document.head || document.documentElement;
						if (!alvo || document.getElementById('a4-sem-toolbar')) return;
						const st = document.createElement('style');
						st.id = 'a4-sem-toolbar';
						st.textContent = 'astro-dev-toolbar { display: none !important; visibility: hidden !important; }';
						alvo.appendChild(st);
					};
					if (document.readyState === 'loading') {
						document.addEventListener('DOMContentLoaded', esconder, { once: true });
					} else {
						esconder();
					}
				});
			};

			// --- 4.1) Capturas isoladas 1536×1536 (três quartos via URL oficial + frente/perfil/topo + 3 silhuetas) ---
			const ctxIso = await browser.newContext({ viewport: { width: 1536, height: 1536 }, deviceScaleFactor: 1 });
			await instalarSilenciadorToolbar(ctxIso);
			const pageIso = await ctxIso.newPage();
			anexarConsole(pageIso, 'isolada-1536');

			// Três quartos (oficial /prototipo-a3?peca=colmeia) — cinza e cor + determinismo 2 recargas
			await pageIso.goto(`${URL_BASE}/prototipo-a3?peca=colmeia&cor=cinza&limpo=1&estatico=1`, { waitUntil: 'networkidle' });
			await aguardarA3(pageIso);
			const p34Cinza = path.join(outDir, 'isolada-34-cinza.png');
			await pageIso.screenshot({ path: p34Cinza });

			await pageIso.goto(`${URL_BASE}/prototipo-a3?peca=colmeia&cor=v0&limpo=1&estatico=1`, { waitUntil: 'networkidle' });
			await aguardarA3(pageIso);
			const p34Cor = path.join(outDir, 'isolada-34-cor.png');
			await pageIso.screenshot({ path: p34Cor });
			const bufReload1 = fs.readFileSync(p34Cor);

			await pageIso.reload({ waitUntil: 'networkidle' });
			await aguardarA3(pageIso);
			const bufReload2 = await pageIso.screenshot();
			const png1 = PNG.sync.read(bufReload1);
			const png2 = PNG.sync.read(bufReload2);
			diffPixelsWeb = pixelmatch(png1.data, png2.data, null, png1.width, png1.height, { threshold: 0.0 });
			determinismoWebOk = diffPixelsWeb === 0;

			// Helper de render multi-ângulo usando EXATAMENTE criarColmeia + criarLuzEPalco no Vite dev server
			// Também retorna amostras reais de tela (luminância do alvado vs ninho e L OKLab da dobra vs vizinhas)!
			const renderizarAnguloIsolado = async (azGraus, elGraus, modoCor, nomeArquivo, opcoesExtra = {}) => {
				const resultado = await pageIso.evaluate(
					async ({ az, el, cor, sabotagem, medirAmostras }) => {
						const resThree = performance
							.getEntriesByType('resource')
							.map((e) => e.name)
							.find((u) => u.includes('/three.js') || u.includes('/three.module.js'));
						const THREE = await import(resThree ?? '/node_modules/three/build/three.module.js');
						const { criarColmeia } = await import('/src/scripts/prototipo-a3/pecas/colmeia.ts');
						const { criarLuzEPalco } = await import('/src/scripts/prototipo-a3/luz.ts');
						const { H, COLMEIA } = await import('/src/scripts/prototipo-a3/medidas.ts');

						const canvas = document.createElement('canvas');
						canvas.width = 1536;
						canvas.height = 1536;
						const renderer = new THREE.WebGLRenderer({
							canvas,
							antialias: true,
							alpha: false,
							preserveDrawingBuffer: true,
						});
						renderer.outputColorSpace = THREE.SRGBColorSpace;
						renderer.toneMapping = THREE.NoToneMapping;
						renderer.shadowMap.enabled = true;
						renderer.shadowMap.type = THREE.PCFShadowMap;
						renderer.setSize(1536, 1536, false);

						const cena = new THREE.Scene();
						const peca = criarColmeia({ modoCor: cor, nome: 'colmeia-isolada', sabotagem });
						cena.add(peca);
						peca.updateMatrixWorld(true);
						const box = new THREE.Box3().setFromObject(peca);
						const centro = new THREE.Vector3();
						box.getCenter(centro);

						criarLuzEPalco(cena, {
							modoCor: cor,
							posLuzJanelaMundo: new THREE.Vector3(0, centro.y, 0.2),
							yCentroVitrineMundo: centro.y,
							ocultarPiso: true,
						});

						const fov = 34;
						const deg = Math.PI / 180;
						const azR = az * deg;
						const elR = el * deg;
						const dir = new THREE.Vector3(
							Math.sin(azR) * Math.cos(elR),
							Math.sin(elR),
							Math.cos(azR) * Math.cos(elR),
						).normalize();
						const up = Math.abs(dir.y) > 0.96 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
						const eixoX = new THREE.Vector3().crossVectors(up, dir).normalize();
						const eixoY = new THREE.Vector3().crossVectors(dir, eixoX).normalize();
						const tanV = Math.tan((fov * 0.5) * deg);
						const { min, max } = box;
						const cantos = [
							new THREE.Vector3(min.x, min.y, min.z),
							new THREE.Vector3(min.x, min.y, max.z),
							new THREE.Vector3(min.x, max.y, min.z),
							new THREE.Vector3(min.x, max.y, max.z),
							new THREE.Vector3(max.x, min.y, min.z),
							new THREE.Vector3(max.x, min.y, max.z),
							new THREE.Vector3(max.x, max.y, min.z),
							new THREE.Vector3(max.x, max.y, max.z),
						];
						let dist = 0.2;
						const rel = new THREE.Vector3();
						for (const c of cantos) {
							rel.subVectors(c, centro);
							const px = Math.abs(rel.dot(eixoX));
							const py = Math.abs(rel.dot(eixoY));
							const pz = rel.dot(dir);
							dist = Math.max(dist, pz + px / (tanV * 0.78), pz + py / (tanV * 0.78));
						}
						const camera = new THREE.PerspectiveCamera(fov, 1, 0.01, 20);
						camera.position.copy(centro).addScaledVector(dir, dist);
						camera.lookAt(centro);
						camera.updateMatrixWorld(true);
						camera.updateProjectionMatrix();

						renderer.render(cena, camera);
						const url = canvas.toDataURL('image/png');

						let pontosProj = null;
						if (medirAmostras) {
							const proj = (x, y, z) => {
								const v = new THREE.Vector3(x, y, z).project(camera);
								return [Math.round((v.x * 0.5 + 0.5) * 1536), Math.round((-v.y * 0.5 + 0.5) * 1536)];
							};
							const yN = COLMEIA.cavaleteAltura + COLMEIA.fundoAltura;
							const hN = COLMEIA.ninhoAltura;
							const zF = -0.0024 * H + COLMEIA.profundidadeCaixa * 0.5;
							const zMelgF = -0.0032 * H + (COLMEIA.profundidadeCaixa - 0.0022 * H) * 0.5;
							pontosProj = {
								alvado: [
									proj(-0.012 * H, yN + 0.0038 * H, zF - 0.0024 * H),
									proj(0.0, yN + 0.0038 * H, zF - 0.0024 * H),
									proj(0.012 * H, yN + 0.0038 * H, zF - 0.0024 * H),
								],
								ninhoVolta: [
									proj(-0.016 * H, yN + 0.0115 * H, zF),
									proj(0.0, yN + 0.0115 * H, zF),
									proj(0.016 * H, yN + 0.0115 * H, zF),
									proj(-0.036 * H, yN + 0.018 * H, zF),
									proj(0.036 * H, yN + 0.018 * H, zF),
								],
								dobraCentro: [
									proj(-0.008 * H, yN + hN - 0.0072 * H, zF - 0.0045 * H),
									proj(0.0, yN + hN - 0.0072 * H, zF - 0.0045 * H),
									proj(0.008 * H, yN + hN - 0.0072 * H, zF - 0.0045 * H),
								],
								asaDir: [proj(0.033 * H, yN + hN - 0.005 * H, zF - 0.0036 * H)],
								quinaDir: [proj(0.0445 * H, yN + hN * 0.5, zF - 0.003 * H)],
								juntaMelg: [proj(0.0, yN + hN + 0.0011 * H, zMelgF - 0.0008 * H)],
							};
						}

						renderer.dispose();
						return { url, pontosProj };
					},
					{
						az: azGraus,
						el: elGraus,
						cor: modoCor,
						sabotagem: opcoesExtra.sabotagem ?? undefined,
						medirAmostras: Boolean(opcoesExtra.medirAmostras),
					},
				);
				const base64 = resultado.url.replace(/^data:image\/png;base64,/, '');
				const buf = Buffer.from(base64, 'base64');
				let destino = null;
				if (nomeArquivo) {
					destino = path.join(outDir, nomeArquivo);
					fs.writeFileSync(destino, buf);
				}
				return { destino, buf, pontosProj: resultado.pontosProj };
			};

			const medirPixelsRegiao = (pngBuf, pontos) => {
				const png = PNG.sync.read(pngBuf);
				let sumYLin = 0;
				let sumLuma = 0;
				let sumOklabL = 0;
				let n = 0;
				for (const [cx, cy] of pontos) {
					for (let dy = -1; dy <= 1; dy++) {
						for (let dx = -1; dx <= 1; dx++) {
							const x = Math.max(0, Math.min(png.width - 1, cx + dx));
							const y = Math.max(0, Math.min(png.height - 1, cy + dy));
							const off = (y * png.width + x) * 4;
							const r = png.data[off] / 255;
							const g = png.data[off + 1] / 255;
							const b = png.data[off + 2] / 255;
							const rl = srgbParaLinear(r), gl = srgbParaLinear(g), bl = srgbParaLinear(b);
							sumYLin += 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
							sumLuma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
							sumOklabL += linearSrgbParaOklab(rl, gl, bl).L;
							n++;
						}
					}
				}
				return {
					yLin: sumYLin / Math.max(1, n),
					lumaSrgb: sumLuma / Math.max(1, n),
					oklabL: sumOklabL / Math.max(1, n),
				};
			};

			const analisarVistaR2 = (buf, pontosProj) => {
				const alv = medirPixelsRegiao(buf, pontosProj.alvado);
				const nin = medirPixelsRegiao(buf, pontosProj.ninhoVolta);
				const dob = medirPixelsRegiao(buf, pontosProj.dobraCentro);
				const asaD = medirPixelsRegiao(buf, pontosProj.asaDir);
				const quiD = medirPixelsRegiao(buf, pontosProj.quinaDir);
				const jnt = medirPixelsRegiao(buf, pontosProj.juntaMelg);
				const razaoLumLin = nin.yLin > 1e-6 ? alv.yLin / nin.yLin : 1;
				const razaoLumaSrgb = nin.lumaSrgb > 1e-6 ? alv.lumaSrgb / nin.lumaSrgb : 1;
				const deltaLDobraFrente = Math.abs(dob.oklabL - nin.oklabL);
				const deltaLDobraAsaDir = Math.abs(dob.oklabL - asaD.oklabL);
				const deltaLDobraQuinaDir = Math.abs(dob.oklabL - quiD.oklabL);
				const deltaLDobraJunta = Math.abs(dob.oklabL - jnt.oklabL);
				return {
					alvadoOk: razaoLumLin <= 0.45 && razaoLumaSrgb <= 0.45,
					razaoLumLinPct: Number((razaoLumLin * 100).toFixed(1)),
					razaoLumaSrgbPct: Number((razaoLumaSrgb * 100).toFixed(1)),
					alvadoOklabL: Number(alv.oklabL.toFixed(4)),
					ninhoOklabL: Number(nin.oklabL.toFixed(4)),
					dobraOklabL: Number(dob.oklabL.toFixed(4)),
					asaDirOklabL: Number(asaD.oklabL.toFixed(4)),
					juntaOklabL: Number(jnt.oklabL.toFixed(4)),
					deltaLDobraFrente: Number(deltaLDobraFrente.toFixed(4)),
					deltaLDobraAsaDir: Number(deltaLDobraAsaDir.toFixed(4)),
					deltaLDobraQuinaDir: Number(deltaLDobraQuinaDir.toFixed(4)),
					deltaLDobraJunta: Number(deltaLDobraJunta.toFixed(4)),
					dobraOk: deltaLDobraFrente >= 0.04 && deltaLDobraAsaDir >= 0.04 && deltaLDobraJunta >= 0.04,
				};
			};

			const vistasIso = [
				[0, 12, 'cinza', 'isolada-frente-cinza.png', false],
				[0, 12, 'v0', 'isolada-frente-cor.png', true],
				[90, 12, 'cinza', 'isolada-perfil-cinza.png', false],
				[90, 12, 'v0', 'isolada-perfil-cor.png', false],
				[0, 82, 'cinza', 'isolada-topo-cinza.png', false],
				[0, 82, 'v0', 'isolada-topo-cor.png', false],
				[0, 14, 'silhueta', 'silhueta-frente.png', false],
				[32, 20, 'silhueta', 'silhueta-34.png', false],
				[90, 14, 'silhueta', 'silhueta-perfil.png', false],
			];
			let medFrente = null;
			for (const [az, el, cor, arq, medir] of vistasIso) {
				const r = await renderizarAnguloIsolado(az, el, cor, arq, { medirAmostras: medir });
				if (arq === 'isolada-frente-cor.png') {
					medFrente = analisarVistaR2(r.buf, r.pontosProj);
				}
			}
			// Medição em 3/4 (mesmo ângulo 32°/20° da captura oficial)
			const r34Med = await renderizarAnguloIsolado(32, 20, 'v0', null, { medirAmostras: true });
			const med34 = analisarVistaR2(r34Med.buf, r34Med.pontosProj);
			medicaoVisualR2 = {
				okAlvado: medFrente.alvadoOk && med34.alvadoOk,
				okDobra: medFrente.dobraOk && med34.dobraOk,
				frente: medFrente,
				tresQuartos: med34,
			};

			// Sabotagem 3 (rodada 2): alvado sem o escuro (deve reprovar > 45% em frente e 3/4)
			const rSabFrente = await renderizarAnguloIsolado(0, 12, 'v0', null, {
				sabotagem: 'alvado-claro',
				medirAmostras: true,
			});
			const rSab34 = await renderizarAnguloIsolado(32, 20, 'v0', null, {
				sabotagem: 'alvado-claro',
				medirAmostras: true,
			});
			const sabF = analisarVistaR2(rSabFrente.buf, rSabFrente.pontosProj);
			const sab34 = analisarVistaR2(rSab34.buf, rSab34.pontosProj);
			sabAlvadoRes = {
				detectouFail: !sabF.alvadoOk && !sab34.alvadoOk,
				frenteLumLinPct: sabF.razaoLumLinPct,
				frenteLumaSrgbPct: sabF.razaoLumaSrgbPct,
				tresQuartosLumLinPct: sab34.razaoLumLinPct,
				tresQuartosLumaSrgbPct: sab34.razaoLumaSrgbPct,
			};
			console.log(
				`   alvado tela: frente=${medFrente.razaoLumLinPct}% lin / ${medFrente.razaoLumaSrgbPct}% sRGB | 3/4=${med34.razaoLumLinPct}% lin / ${med34.razaoLumaSrgbPct}% sRGB -> ${medicaoVisualR2.okAlvado ? 'PASS' : 'FAIL'}`,
			);
			console.log(
				`   dobra OKLab ΔL: frente(vs frente=${medFrente.deltaLDobraFrente}, asa=${medFrente.deltaLDobraAsaDir}, junta=${medFrente.deltaLDobraJunta}) | 3/4(vs frente=${med34.deltaLDobraFrente}, asa=${med34.deltaLDobraAsaDir}, junta=${med34.deltaLDobraJunta}) -> ${medicaoVisualR2.okDobra ? 'PASS' : 'FAIL'}`,
			);
			console.log(
				`   sabotagem alvado-claro: frente=${sabAlvadoRes.frenteLumaSrgbPct}% sRGB (${sabAlvadoRes.frenteLumLinPct}% lin), 3/4=${sabAlvadoRes.tresQuartosLumaSrgbPct}% sRGB -> ${sabAlvadoRes.detectouFail ? 'FAIL detectado' : 'ERRO'}`,
			);
			await ctxIso.close();

			// --- 4.2) Vitrine 1440×900 (aproximação e perto, cor e cinza) + regressão de cor vs A3 ---
			const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			await instalarSilenciadorToolbar(ctxDesk);
			const pageDesk = await ctxDesk.newPage();
			anexarConsole(pageDesk, 'vitrine-1440x900');

			const vistasVitrine = [
				['aproximacao-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
				['aproximacao-cinza', 'cam=aproximacao&base=baixa&cor=cinza&giro=12'],
				['perto-cor', 'cam=perto&base=baixa&cor=v0&giro=12'],
				['perto-cinza', 'cam=perto&base=baixa&cor=cinza&giro=12'],
			];

			const capturasVit = {};
			for (const [id, q] of vistasVitrine) {
				await pageDesk.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
				await aguardarA3(pageDesk);
				const dest = path.join(outDir, `vitrine-${id}.png`);
				await pageDesk.screenshot({ path: dest });
				const camPose = await pageDesk.evaluate(() => window.__A3.obterCameraEstado());
				capturasVit[id] = { caminho: dest, camPose };

				const refPath = path.join(a3RefDir, `${id}.png`);
				if (fs.existsSync(refPath)) {
					const mask = construirMascaraColmeiasESombras(vitRef, camPose, 1440, 900, geomUtils.DIRECAO_SOL);
					const reg = compararRegressaoForaMascara(refPath, dest, mask);
					regressaoVistas.push({ id, ...reg });
				}
			}
			await ctxDesk.close();

			// --- 4.3) Mobile 390×844 (inteira + recorte focado nas colmeias) ---
			const ctxMob = await browser.newContext({
				viewport: { width: 390, height: 844 },
				deviceScaleFactor: 1,
				isMobile: true,
				hasTouch: true,
			});
			await instalarSilenciadorToolbar(ctxMob);
			const pageMob = await ctxMob.newPage();
			anexarConsole(pageMob, 'mobile-390x844');
			await pageMob.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, {
				waitUntil: 'networkidle',
			});
			await aguardarA3(pageMob);
			const mobPath = path.join(outDir, 'vitrine-mobile-390x844.png');
			await pageMob.screenshot({ path: mobPath });
			// Recorte 390×420 centrado na área das colmeias no celular
			await sharp(mobPath)
				.extract({ left: 0, top: 240, width: 390, height: 420 })
				.png({ compressionLevel: 9, palette: true })
				.toFile(path.join(outDir, 'vitrine-mobile-recorte-390x844.png'));
			await ctxMob.close();

			// --- 4.4) Pranchas comparativas: antes×depois da Vitrine, máscara/diff de regressão e comparar-a4.png fora do git ---
			const refAprox = path.join(a3RefDir, 'aproximacao-cor.png');
			const refPerto = path.join(a3RefDir, 'perto-cor.png');
			if (fs.existsSync(refAprox) && fs.existsSync(refPerto)) {
				await montarPainelHorizontal(
					[
						{ src: refAprox, rotulo: 'Aproximação · Antes (A3)' },
						{ src: capturasVit['aproximacao-cor'].caminho, rotulo: 'Aproximação · Depois (A4)' },
					],
					420,
					path.join(outDir, 'vitrine-antes-depois-aproximacao.png'),
				);
				await montarPainelHorizontal(
					[
						{ src: refPerto, rotulo: 'Perto · Antes (A3)' },
						{ src: capturasVit['perto-cor'].caminho, rotulo: 'Perto · Depois (A4)' },
					],
					420,
					path.join(outDir, 'vitrine-antes-depois-perto.png'),
				);
			}

			if (regressaoVistas.length > 0) {
				const regAprox = regressaoVistas.find((r) => r.id === 'aproximacao-cor') ?? regressaoVistas[0];
				const regPerto = regressaoVistas.find((r) => r.id === 'perto-cor') ?? regressaoVistas[regressaoVistas.length - 1];
				await montarPainelHorizontal(
					[
						{
							src: regAprox.diffBuffer,
							rotulo: `Máscara+Diff Aproximação (másc ${regAprox.mascaraPct}%, μ=${regAprox.mediaDeltaE.toFixed(4)}, p99=${regAprox.p99DeltaE.toFixed(4)})`,
						},
						{
							src: regPerto.diffBuffer,
							rotulo: `Máscara+Diff Perto (másc ${regPerto.mascaraPct}%, μ=${regPerto.mediaDeltaE.toFixed(4)}, p99=${regPerto.p99DeltaE.toFixed(4)})`,
						},
					],
					420,
					path.join(outDir, 'regressao-mascara-diff.png'),
				);
			}

			// Comparativo fora do repositório: Protótipo A3 | Estudo B (aprovado) | Peça final A4
			const protoColPath = path.join(a3RefDir, 'para-codex', 'colmeia-cor.png');
			const estudoBPath = path.join(estudoDir, 'estudo-b.png');
			if (fs.existsSync(protoColPath) && fs.existsSync(estudoBPath)) {
				await montarPainelHorizontal(
					[
						{ src: protoColPath, rotulo: 'Protótipo A3 (616 tris)' },
						{ src: estudoBPath, rotulo: 'Estudo B (aprovado)' },
						{ src: p34Cor, rotulo: `Peça final A4 (${geomCol.triangulos} tris)` },
					],
					768,
					path.join(estudoDir, 'comparar-a4.png'),
					{ palette: false },
				);
				console.log(`   comparar-a4.png gravado em ${path.join(estudoDir, 'comparar-a4.png')}`);
			}

			// Otimiza PNGs da rodada para caber com folga em <= 3 MB preservando fielmente as gradações das isoladas
			for (const arq of fs.readdirSync(outDir)) {
				if (!arq.endsWith('.png')) continue;
				const full = path.join(outDir, arq);
				const ehSilhueta = arq.startsWith('silhueta-');
				const ehIsolada = arq.startsWith('isolada-');
				await otimizarPng(full, {
					palette: !ehIsolada,
					colours: ehSilhueta ? 16 : 256,
					effort: 10,
				});
			}
		} finally {
			await browser.close();
		}
	} catch (err) {
		erroNav = err instanceof Error ? err.message : String(err);
		console.error(`   ERRO navegador: ${erroNav}`);
	} finally {
		encerrarProcessoPorPid(servidor);
	}

	const totalBytes = tamanhoPastaBytes(outDir);
	const totalMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
	const tamanhoOk = totalBytes <= 3 * 1024 * 1024;
	const consoleOk = consoleErros.length === 0 && consoleAvisos.length === 0;
	const regressaoOk = regressaoVistas.length === 4 && regressaoVistas.every((r) => r.ok);

	const tabelaGate = [
		{ criterio: 'astro check (0 erros)', ok: checkRes.ok, medido: `exit ${checkRes.exitCode}` },
		{ criterio: 'astro build (0 erros)', ok: buildRes.ok, medido: `exit ${buildRes.exitCode}` },
		{ criterio: 'Regras de código na fonte .ts', ok: codigoFonteRes.ok, medido: `${codigoFonteRes.violacoes.length} violações` },
		{
			criterio: 'tools/low-poly/gate.mjs (v0; exceções medidas em tris e Regra 9 fresta)',
			ok: lowPolyExcecoesMedidas && geomCol.triangulos <= 260,
			medido: `${lowPolyRel.resumo.PASS} PASS, ${lowPolyRel.resumo.FAIL} FAIL (${falhasLowPoly.map((r) => r.id).join(', ') || '0'}), ${geomCol.triangulos} <= 260 tris`,
		},
		{
			criterio: 'Altura (13,0% H) e caixa (10,2×13,0×12,0% H) <= 0,5%',
			ok: dimensoesOk,
			medido: `L=${(tamCol.x / H * 100).toFixed(2)}% (err ${erroLPct.toFixed(2)}%), A=${(tamCol.y / H * 100).toFixed(2)}% (err ${erroAPct.toFixed(2)}%), P=${(tamCol.z / H * 100).toFixed(2)}% (err ${erroPPct.toFixed(2)}%)`,
		},
		{
			criterio: 'Tampa estritamente plana (nunca inclinada)',
			ok: tampaPlanaReal.ok,
			medido: `ang max=${tampaPlanaReal.maxAnguloTopoGraus}°, Δy=${(tampaPlanaReal.maxDeltaYFracH * 100).toFixed(3)}% H`,
		},
		{
			criterio: 'Proporção ninho/melgueira (4,0% vs 2,5% H ≈ 1,60:1)',
			ok: propCaixasReal.ok,
			medido: `ninho=${propCaixasReal.ninhoPctH}% H, melg=${propCaixasReal.melgueiraPctH}% H (${propCaixasReal.razaoNinhoMelgueira}:1)`,
		},
		{
			criterio: 'Alvado em fenda escura (luminância tela <= 45% do ninho, frente e 3/4)',
			ok: Boolean(medicaoVisualR2?.okAlvado),
			medido: medicaoVisualR2
				? `frente=${medicaoVisualR2.frente.razaoLumLinPct}% lin/${medicaoVisualR2.frente.razaoLumaSrgbPct}% sRGB; 3/4=${medicaoVisualR2.tresQuartos.razaoLumLinPct}% lin/${medicaoVisualR2.tresQuartos.razaoLumaSrgbPct}% sRGB`
				: 'não medido',
		},
		{
			criterio: 'Dobra do ninho (45°–55° da vertical e ΔL OKLab >= 0,04 das vizinhas)',
			ok: anguloDobraReal.ok && Boolean(medicaoVisualR2?.okDobra),
			medido: medicaoVisualR2
				? `ang=${anguloDobraReal.anguloDaVerticalGraus}°; 3/4 ΔL frente=${medicaoVisualR2.tresQuartos.deltaLDobraFrente}, asa=${medicaoVisualR2.tresQuartos.deltaLDobraAsaDir}, junta=${medicaoVisualR2.tresQuartos.deltaLDobraJunta}`
				: 'não medido',
		},
		{
			criterio: 'Topologia fechada (0 fendas, 0 invertidas, 0 degenerados)',
			ok:
				geomCol.arestasBorda === 0 &&
				geomCol.arestasNaoManifold === 0 &&
				geomCol.arestasWindingInconsistente === 0 &&
				geomCol.cascasInvertidas === 0 &&
				geomCol.triangulosDegenerados === 0,
			medido: `${geomCol.triangulos} tris, ${geomCol.chamadasDesenho} call, 0 bordas/inv/degen`,
		},
		{
			criterio: 'Determinismo (2 execuções Node + 2 recargas Web idênticas)',
			ok: determinismoNodeOk && determinismoWebOk,
			medido: `hash=${hashA}, diffWeb=${diffPixelsWeb}px`,
		},
		{
			criterio: 'Vitrine: 5 colmeias assentadas, dentro do vidro e 0 interpenetrações',
			ok: encaixeOk && interpRes.ok,
			medido: `${encaixeColmeias.filter((e) => e.ok).length}/5 encaixe, ${interpRes.violacoes.length} interpenetrações`,
		},
		{
			criterio: 'Regressão de cor vs A3 fora da máscara das colmeias/sombras',
			ok: regressaoOk,
			medido: regressaoVistas
				.map((r) => `${r.id}: μ=${r.mediaDeltaE.toFixed(4)}/p99=${r.p99DeltaE.toFixed(4)}`)
				.join('; '),
		},
		{
			criterio: 'Sabotagem 1: tampa inclinada reprova no gate',
			ok: sabTampaDetectouFail,
			medido: sabTampaDetectouFail
				? `FAIL detectado (ang=${sabTampaRes.maxAnguloTopoGraus}°, errAltura=${erroAlturaSabTampa.toFixed(1)}%)`
				: 'NÃO DETECTOU',
		},
		{
			criterio: 'Sabotagem 2: ninho e melgueira da mesma altura reprova no gate',
			ok: sabCaixasDetectouFail,
			medido: sabCaixasDetectouFail
				? `FAIL detectado (razão=${sabCaixasRes.razaoNinhoMelgueira}:1)`
				: 'NÃO DETECTOU',
		},
		{
			criterio: 'Sabotagem 3: alvado sem o escuro reprova no gate (> 45% luminância)',
			ok: Boolean(sabAlvadoRes?.detectouFail),
			medido: sabAlvadoRes?.detectouFail
				? `FAIL detectado (frente=${sabAlvadoRes.frenteLumaSrgbPct}% sRGB/${sabAlvadoRes.frenteLumLinPct}% lin, 3/4=${sabAlvadoRes.tresQuartosLumaSrgbPct}% sRGB)`
				: 'NÃO DETECTOU',
		},
		{
			criterio: 'Console limpo (0 erros, 0 avisos)',
			ok: consoleOk,
			medido: `${consoleErros.length} erros, ${consoleAvisos.length} avisos`,
		},
		{
			criterio: 'Tamanho total da rodada <= 3 MB',
			ok: tamanhoOk,
			medido: `${totalMB} MB`,
		},
	];

	const tudoOk = erroNav === null && tabelaGate.every((r) => r.ok);
	const metricas = {
		rodada,
		timestamp: new Date().toISOString(),
		tudoOk,
		erroNav,
		tabelaGate,
		dimensoes: {
			larguraM: Number(tamCol.x.toFixed(5)),
			alturaM: Number(tamCol.y.toFixed(5)),
			profundidadeM: Number(tamCol.z.toFixed(5)),
			larguraPctH: Number(((tamCol.x / H) * 100).toFixed(3)),
			alturaPctH: Number(((tamCol.y / H) * 100).toFixed(3)),
			profundidadePctH: Number(((tamCol.z / H) * 100).toFixed(3)),
			erroLPct: Number(erroLPct.toFixed(3)),
			erroAPct: Number(erroAPct.toFixed(3)),
			erroPPct: Number(erroPPct.toFixed(3)),
		},
		economiaInstanced,
		tampaPlanaReal,
		propCaixasReal,
		anguloDobraReal,
		medicaoVisualR2,
		sabotagens: {
			tampaInclinada: { detectouFail: sabTampaDetectouFail, ...sabTampaRes, erroAlturaPct: Number(erroAlturaSabTampa.toFixed(2)) },
			caixasIguais: { detectouFail: sabCaixasDetectouFail, ...sabCaixasRes },
			alvadoClaro: sabAlvadoRes,
		},
		regressaoVistas: regressaoVistas.map(({ diffBuffer: _b, ...r }) => r),
		encaixeColmeias,
		interpenetracao: interpRes,
		consoleErros,
		consoleAvisos,
		tamanhoTotalMB: totalMB,
	};

	fs.writeFileSync(path.join(outDir, 'metricas.json'), `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

	const resumoMd = [
		`# Resumo do Gate A4 Colmeia — Rodada ${rodada}`,
		'',
		`Veredito: **${tudoOk ? 'PASS' : 'FAIL'}** · Triângulos: **${geomCol.triangulos}** · Draw calls: **${geomCol.chamadasDesenho}** · Tamanho: **${totalMB} MB** (limite 3 MB).`,
		'',
		'| Critério | Status | Medido |',
		'|---|---|---|',
		...tabelaGate.map((r) => `| ${r.criterio} | **${r.ok ? 'PASS' : 'FAIL'}** | ${r.medido} |`),
		'',
	].join('\n');
	fs.writeFileSync(path.join(outDir, 'resumo.md'), resumoMd, 'utf8');
	console.log('\n' + resumoMd);

	if (!tudoOk) process.exit(1);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
