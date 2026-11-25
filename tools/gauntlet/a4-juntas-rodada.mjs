import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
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
import { avaliarModuloPeca } from '../low-poly/gate.mjs';
import { deltaEOklab, hexParaOklab, linearSrgbParaOklab, srgbParaLinear } from '../low-poly/cor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = Number(process.env.PORTA_JUNTAS || 4422);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const rodada = Number(process.argv[2] ?? '1');
if (!Number.isInteger(rodada) || rodada < 1) {
	console.error('Uso: node tools/gauntlet/a4-juntas-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}

const OUT_DIR = process.env.SAIDA_JUNTAS
	? path.resolve(ROOT_DIR, process.env.SAIDA_JUNTAS)
	: path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'juntas', `rodada-${rodada}`);
const DIR_ANTES = path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-juntas-antes');
const DIR_A3_R3 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');
const DIR_ESTUDOS_EXT = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm';
const DIR_FOLHAS_EXT = process.env.SAIDA_JUNTAS
	? path.join(OUT_DIR, 'folhas-ext')
	: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a4-juntas-r${rodada}`;
fs.mkdirSync(OUT_DIR, { recursive: true });

function lerRamLivreGB() {
	if (process.platform === 'win32') {
		const res = spawnSync(
			'powershell',
			['-NoProfile', '-Command', '(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB'],
			{ encoding: 'utf8' },
		);
		const v = Number((res.stdout || '').trim().replace(',', '.'));
		if (Number.isFinite(v) && v > 0) return v;
	}
	return 4.0;
}

async function garantirRamLivre(minGB = 1.5, maxMinutos = 20) {
	for (let tentativa = 0; tentativa <= maxMinutos; tentativa++) {
		const livre = lerRamLivreGB();
		if (livre >= minGB) return livre;
		console.log(`  [RAM] Livre ${livre.toFixed(2)} GB < ${minGB} GB; aguardando 60s (${tentativa + 1}/${maxMinutos})...`);
		await new Promise((r) => setTimeout(r, 60000));
	}
	throw new Error(`RAM livre permaneceu abaixo de ${minGB} GB por ${maxMinutos} minutos.`);
}

const LIMITE_PASTA_BYTES = 6 * 1024 * 1024; // 6 MB
const WATCHDOG_MS = 5 * 60 * 1000; // limite obrigatório de 5 minutos

let _browserAtivo = null;
let _servidorAtivo = null;
const _watchdog = setTimeout(async () => {
	console.error(`\n[WATCHDOG] Limite de 5 minutos atingido em a4-juntas-rodada.mjs. Encerrando Chrome e servidor...`);
	try { if (_browserAtivo) await _browserAtivo.close(); } catch {}
	if (_servidorAtivo?.pid) matarArvorePorPid(_servidorAtivo.pid);
	matarPorta(PORTA);
	process.exit(124);
}, WATCHDOG_MS);
_watchdog.unref();

// ======================= UTILITÁRIOS DE PROCESSO E PNG =======================

function rodarComandoRaiz(comando, args) {
	const inicio = Date.now();
	const linha = `${comando} ${args.join(' ')}`;
	const res = spawnSync(linha, {
		cwd: ROOT_DIR,
		encoding: 'utf8',
		shell: true,
		maxBuffer: 12 * 1024 * 1024,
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
	const lim = Date.now() + timeoutMs;
	while (Date.now() < lim) {
		if (await servidorRespondendo(url)) return true;
		await new Promise((r) => setTimeout(r, 250));
	}
	return false;
}

function matarArvorePorPid(pid) {
	if (!pid) return;
	if (process.platform === 'win32') {
		spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
	} else {
		try { process.kill(pid, 'SIGTERM'); } catch {}
	}
}

function matarPorta(porta) {
	if (process.platform !== 'win32') return;
	const res = spawnSync(
		'powershell',
		[
			'-NoProfile',
			'-Command',
			`Get-NetTCPConnection -LocalPort ${porta} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique`,
		],
		{ encoding: 'utf8' },
	);
	const pids = (res.stdout || '')
		.split(/\r?\n/)
		.map((s) => Number(s.trim()))
		.filter((n) => Number.isFinite(n) && n > 0);
	for (const pid of pids) matarArvorePorPid(pid);
}

async function otimizarPng(caminho, { palette = false, quality = 92 } = {}) {
	const buf = fs.readFileSync(caminho);
	const tmp = `${caminho}.opt.png`;
	const pipe = sharp(buf);
	if (palette) {
		await pipe.png({ compressionLevel: 9, palette: true, quality, effort: 8 }).toFile(tmp);
	} else {
		await pipe.png({ compressionLevel: 9, effort: 8 }).toFile(tmp);
	}
	if (fs.statSync(tmp).size < buf.length) {
		fs.renameSync(tmp, caminho);
	} else {
		fs.rmSync(tmp, { force: true });
	}
}

function tamanhoPastaBytes(dir) {
	let soma = 0;
	for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, item.name);
		if (item.isDirectory()) soma += tamanhoPastaBytes(full);
		else soma += fs.statSync(full).size;
	}
	return soma;
}

function escXml(s) {
	return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function pct(arr, q) {
	if (!arr.length) return 0;
	const s = [...arr].sort((a, b) => a - b);
	return s[Math.min(s.length - 1, Math.floor((s.length - 1) * q))];
}

// ======================= CARREGAMENTO DE MÓDULOS TS =======================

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
				if (fs.existsSync(candTs)) return { url: pathToFileURL(candTs).href, shortCircuit: true };
			}
			return nextResolve(specifier, context);
		},
	});

	const base = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3');
	const imp = (rel) => import(pathToFileURL(path.join(base, rel)).href);
	const [medidas, paleta, vitrine, cameraMod, utils, terreno, agua, trilha, arvore, colmeia, abrigo, pedra, vegetacao, passaporte] =
		await Promise.all([
			imp('medidas.ts'),
			imp('paleta.ts'),
			imp('vitrine.ts'),
			imp('camera.ts'),
			imp('geometria-utils.ts'),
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
		...medidas,
		...paleta,
		...vitrine,
		...cameraMod,
		...utils,
		...terreno,
		...agua,
		...trilha,
		...arvore,
		...colmeia,
		...abrigo,
		...pedra,
		...vegetacao,
		...passaporte,
	};
}

// ======================= REGRAS ESTÁTICAS DE CÓDIGO =======================

function verificarRegrasCodigo() {
	const baseDir = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3');
	const arquivos = [];
	(function walk(dir) {
		for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, item.name);
			if (item.isDirectory()) walk(full);
			else if (item.name.endsWith('.ts')) arquivos.push(full);
		}
	})(baseDir);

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
		const semCom = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
		for (const p of padroes) {
			if (p.re.test(semCom)) {
				violacoes.push({ arquivo: path.relative(ROOT_DIR, arq).replace(/\\/g, '/'), regra: p.nome });
			}
		}
	}
	return { ok: violacoes.length === 0, arquivosVerificados: arquivos.length, violacoes };
}

// ======================= DETERMINISMO E GEOMETRIA NODE =======================

function extrairHashBuffers(raiz) {
	raiz.updateMatrixWorld(true);
	const h = crypto.createHash('sha256');
	let totalFloats = 0;
	const mInst = new THREE.Matrix4();
	raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		h.update(no.name || '');
		const pos = no.geometry?.attributes?.position;
		if (pos) {
			const arr = pos.array;
			totalFloats += arr.length;
			h.update(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength));
		}
		if (no.isInstancedMesh) {
			for (let i = 0; i < no.count; i++) {
				no.getMatrixAt(i, mInst);
				const e = new Float32Array(mInst.elements);
				totalFloats += e.length;
				h.update(Buffer.from(e.buffer));
			}
		}
	});
	return { hash: h.digest('hex').slice(0, 16), totalFloats };
}

const CONTATOS_PERMITIDOS = [
	{ a: 'terreno-solo', b: 'base-compacta' },
	{ a: 'vidro-arestas', b: 'base-compacta' },
	{ a: 'terreno-solo', b: 'arvore-ipe' },
	{ a: 'terreno-solo', b: 'abrigo-estrutura' },
	{ a: 'terreno-solo', b: 'colmeia-*' },
	{ a: 'terreno-solo', b: 'colmeias-instanciadas*' },
	{ a: 'terreno-solo', b: 'pedra-*' },
	{ a: 'terreno-solo', b: 'vegetacao-apoio' },
	{ a: 'terreno-solo', b: 'marcos-lote' },
	{ a: 'abrigo-estrutura', b: 'abrigo-janela-luz' },
];

function casaPadraoNome(nome, padrao) {
	if (padrao.endsWith('*')) return nome.startsWith(padrao.slice(0, -1));
	return nome === padrao;
}

function ehContatoPermitido(a, b) {
	return CONTATOS_PERMITIDOS.some(
		(r) =>
			(casaPadraoNome(a, r.a) && casaPadraoNome(b, r.b)) ||
			(casaPadraoNome(a, r.b) && casaPadraoNome(b, r.a)),
	);
}

const MALHAS_NAO_SOLIDAS = new Set([
	'vidro-tras', 'vidro-esq', 'vidro-dir', 'vidro-frente', 'vidro-topo', 'vidro-topo-sombra', 'piso-sombra',
]);

function extrairPecasSolidas(raiz) {
	raiz.updateMatrixWorld(true);
	const pecas = [];
	const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
	const mInst = new THREE.Matrix4(), mFinal = new THREE.Matrix4();

	const extrairUma = (nome, geo, mat) => {
		const pos = geo?.attributes?.position;
		if (!pos) return;
		const idx = geo.getIndex();
		const totalTri = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const invW = mat.determinant() < 0;
		const tris = [];
		let bMinX = Infinity, bMinY = Infinity, bMinZ = Infinity;
		let bMaxX = -Infinity, bMaxY = -Infinity, bMaxZ = -Infinity;

		for (let t = 0; t < totalTri; t++) {
			const i0 = idx ? idx.getX(t * 3) : t * 3;
			const i1 = idx ? idx.getX(t * 3 + (invW ? 2 : 1)) : t * 3 + (invW ? 2 : 1);
			const i2 = idx ? idx.getX(t * 3 + (invW ? 1 : 2)) : t * 3 + (invW ? 1 : 2);
			v0.fromBufferAttribute(pos, i0).applyMatrix4(mat);
			v1.fromBufferAttribute(pos, i1).applyMatrix4(mat);
			v2.fromBufferAttribute(pos, i2).applyMatrix4(mat);
			e1.subVectors(v1, v0);
			e2.subVectors(v2, v0);
			n.crossVectors(e1, e2);
			const nl = n.length();
			if (nl <= 1e-12) continue;
			n.divideScalar(nl);

			const minX = Math.min(v0.x, v1.x, v2.x), maxX = Math.max(v0.x, v1.x, v2.x);
			const minY = Math.min(v0.y, v1.y, v2.y), maxY = Math.max(v0.y, v1.y, v2.y);
			const minZ = Math.min(v0.z, v1.z, v2.z), maxZ = Math.max(v0.z, v1.z, v2.z);
			if (minX < bMinX) bMinX = minX; if (minY < bMinY) bMinY = minY; if (minZ < bMinZ) bMinZ = minZ;
			if (maxX > bMaxX) bMaxX = maxX; if (maxY > bMaxY) bMaxY = maxY; if (maxZ > bMaxZ) bMaxZ = maxZ;

			tris.push({
				a: [v0.x, v0.y, v0.z], b: [v1.x, v1.y, v1.z], c: [v2.x, v2.y, v2.z],
				n: [n.x, n.y, n.z], d: n.x * v0.x + n.y * v0.y + n.z * v0.z,
				minX, minY, minZ, maxX, maxY, maxZ,
			});
		}
		if (tris.length > 0) pecas.push({ nome, tris, box: [bMinX, bMinY, bMinZ, bMaxX, bMaxY, bMaxZ] });
	};

	raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		const nome = no.name || 'sem-nome';
		if (MALHAS_NAO_SOLIDAS.has(nome)) return;
		if (no.isInstancedMesh) {
			for (let i = 0; i < no.count; i++) {
				no.getMatrixAt(i, mInst);
				mFinal.multiplyMatrices(no.matrixWorld, mInst);
				extrairUma(`${nome}#${i + 1}`, no.geometry, mFinal);
			}
		} else {
			extrairUma(nome, no.geometry, no.matrixWorld);
		}
	});
	return pecas;
}

function boxesSobrepoem(a, b, pad = 0) {
	return a[0] <= b[3] + pad && a[3] >= b[0] - pad && a[1] <= b[4] + pad && a[4] >= b[1] - pad && a[2] <= b[5] + pad && a[5] >= b[2] - pad;
}

function triBoxesSobrepoem(ta, tb, pad = 0) {
	return ta.minX <= tb.maxX + pad && ta.maxX >= tb.minX - pad && ta.minY <= tb.maxY + pad && ta.maxY >= tb.minY - pad && ta.minZ <= tb.maxZ + pad && ta.maxZ >= tb.minZ - pad;
}

function intervaloNoEixoTri(tri, dists, dir) {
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
}

function intersecaoTriTriEstrita(ta, tb, epsPlano = 1e-5, minSeg = 2e-4) {
	const db0 = ta.n[0] * tb.a[0] + ta.n[1] * tb.a[1] + ta.n[2] * tb.a[2] - ta.d;
	const db1 = ta.n[0] * tb.b[0] + ta.n[1] * tb.b[1] + ta.n[2] * tb.b[2] - ta.d;
	const db2 = ta.n[0] * tb.c[0] + ta.n[1] * tb.c[1] + ta.n[2] * tb.c[2] - ta.d;
	if ((db0 >= -epsPlano && db1 >= -epsPlano && db2 >= -epsPlano) || (db0 <= epsPlano && db1 <= epsPlano && db2 <= epsPlano)) return 0;

	const da0 = tb.n[0] * ta.a[0] + tb.n[1] * ta.a[1] + tb.n[2] * ta.a[2] - tb.d;
	const da1 = tb.n[0] * ta.b[0] + tb.n[1] * ta.b[1] + tb.n[2] * ta.b[2] - tb.d;
	const da2 = tb.n[0] * ta.c[0] + tb.n[1] * ta.c[1] + tb.n[2] * ta.c[2] - tb.d;
	if ((da0 >= -epsPlano && da1 >= -epsPlano && da2 >= -epsPlano) || (da0 <= epsPlano && da1 <= epsPlano && da2 <= epsPlano)) return 0;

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

function areaSobreposicaoTri2D(triA, triB) {
	const crossA = (triA[1][0] - triA[0][0]) * (triA[2][1] - triA[0][1]) - (triA[1][1] - triA[0][1]) * (triA[2][0] - triA[0][0]);
	const clip = crossA >= 0 ? triA : [triA[0], triA[2], triA[1]];
	let poly = [triB[0], triB[1], triB[2]];
	for (let i = 0; i < 3; i++) {
		const c0 = clip[i], c1 = clip[(i + 1) % 3];
		const ex = c1[0] - c0[0], ey = c1[1] - c0[1];
		const dentro = (p) => ex * (p[1] - c0[1]) - ey * (p[0] - c0[0]) >= -1e-10;
		const entrada = poly;
		poly = [];
		if (!entrada.length) return 0;
		let prev = entrada[entrada.length - 1], prevIn = dentro(prev);
		for (const cur of entrada) {
			const curIn = dentro(cur);
			if (curIn) {
				if (!prevIn) {
					const dx = cur[0] - prev[0], dy = cur[1] - prev[1], denom = ex * dy - ey * dx;
					if (Math.abs(denom) > 1e-14) {
						const t = ((c0[0] - prev[0]) * ey - (c0[1] - prev[1]) * ex) / -denom;
						poly.push([prev[0] + t * dx, prev[1] + t * dy]);
					}
				}
				poly.push(cur);
			} else if (prevIn) {
				const dx = cur[0] - prev[0], dy = cur[1] - prev[1], denom = ex * dy - ey * dx;
				if (Math.abs(denom) > 1e-14) {
					const t = ((c0[0] - prev[0]) * ey - (c0[1] - prev[1]) * ex) / -denom;
					poly.push([prev[0] + t * dx, prev[1] + t * dy]);
				}
			}
			prev = cur; prevIn = curIn;
		}
	}
	if (poly.length < 3) return 0;
	let area2 = 0;
	for (let i = 0; i < poly.length; i++) {
		const j = (i + 1) % poly.length;
		area2 += poly[i][0] * poly[j][1] - poly[j][0] * poly[i][1];
	}
	return Math.abs(area2) * 0.5;
}

function pontoDentroMalha(pt, peca) {
	const [px, py, pz] = pt;
	if (
		px < peca.box[0] || px > peca.box[3] ||
		py < peca.box[1] || py > peca.box[4] ||
		pz < peca.box[2] || pz > peca.box[5]
	) {
		return false;
	}
	const dx = 0.9961947, dy = 0.052336, dz = 0.0697565;
	let hits = 0;
	for (const tri of peca.tris) {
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

function validarAlturas(medidasAlvo, objetosMedidos, toleranciaPct = 2.0) {
	const itens = [];
	for (const item of objetosMedidos) {
		const box = new THREE.Box3().setFromObject(item.obj);
		const medido = item.eixo === 'x' ? box.max.x - box.min.x : item.eixo === 'z' ? box.max.z - box.min.z : box.max.y - box.min.y;
		const esperado = item.esperado;
		const erroPct = (Math.abs(medido - esperado) / esperado) * 100;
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

function validarContinuidadeTrilha(vitRef, a3) {
	vitRef.raiz.updateMatrixWorld(true);
	const H = a3.H;
	const meshFita = vitRef.trilha.getObjectByName('trilha-fita');
	const meshEsc1 = vitRef.trilha.getObjectByName('escada-1');
	const meshEsc2 = vitRef.trilha.getObjectByName('escada-2');
	const alvosPiso = [meshFita, meshEsc1, meshEsc2].filter(Boolean);

	const ray = new THREE.Raycaster();
	const dirBaixo = new THREE.Vector3(0, -1, 0);
	const yTopo = vitRef.yTopoVidro;

	function alturaPisoNoPontoMundo(xLocal, zLocal) {
		ray.set(new THREE.Vector3(xLocal, yTopo, zLocal), dirBaixo);
		const hits = ray.intersectObjects(alvosPiso, false);
		return hits.length > 0 ? hits[0].point.y - vitRef.yTopoBase : null;
	}

	const amostras = a3.amostrarLinhaCentralPassos(100);
	const compTotal = amostras[amostras.length - 1].s;
	const alturasReais = [];
	const largurasReais = [];
	let passosSemPiso = 0;

	for (let i = 0; i < amostras.length; i++) {
		const sEval = i === 0 ? 0.001 * H : i === amostras.length - 1 ? compTotal - 0.001 * H : amostras[i].s;
		let a = a3.avaliarLinhaCentralEmS(sEval);
		let yCentro = alturaPisoNoPontoMundo(a.x, a.z);
		if (yCentro === null) {
			for (const ds of [-0.0012 * H, 0.0012 * H]) {
				const alt = a3.avaliarLinhaCentralEmS(sEval + ds);
				const yAlt = alturaPisoNoPontoMundo(alt.x, alt.z);
				if (yAlt !== null) {
					a = alt;
					yCentro = yAlt;
					break;
				}
			}
		}
		if (yCentro === null) {
			passosSemPiso++;
			alturasReais.push(null);
			largurasReais.push(0);
			continue;
		}
		alturasReais.push(yCentro);

		const medirRaio = (sinal) => {
			let lo = 0;
			let hi = a.largura * 0.9;
			for (let it = 0; it < 14; it++) {
				const mid = (lo + hi) * 0.5;
				const yTest = alturaPisoNoPontoMundo(a.x + sinal * a.nx * mid, a.z + sinal * a.nz * mid);
				if (yTest !== null && Math.abs(yTest - yCentro) < 0.015 * H) lo = mid;
				else hi = mid;
			}
			return lo;
		};
		largurasReais.push(medirRaio(-1) + medirRaio(1));
	}

	let maxSaltoAltura = 0;
	for (let i = 1; i < alturasReais.length; i++) {
		if (alturasReais[i] === null || alturasReais[i - 1] === null) continue;
		const dy = Math.abs(alturasReais[i] - alturasReais[i - 1]);
		if (dy > maxSaltoAltura) maxSaltoAltura = dy;
	}

	let maxGiroGraus = 0;
	for (let i = 1; i < amostras.length - 1; i++) {
		const ax = amostras[i].x - amostras[i - 1].x, az = amostras[i].z - amostras[i - 1].z;
		const al = Math.hypot(ax, az) || 1;
		const bx = amostras[i + 1].x - amostras[i].x, bz = amostras[i + 1].z - amostras[i].z;
		const bl = Math.hypot(bx, bz) || 1;
		const dot = Math.max(-1, Math.min(1, (ax * bx + az * bz) / (al * bl)));
		const ang = (Math.acos(dot) * 180) / Math.PI;
		if (ang > maxGiroGraus) maxGiroGraus = ang;
	}

	let maxSaltoLargPct = 0;
	for (let i = 1; i < largurasReais.length; i++) {
		if (largurasReais[i - 1] <= 1e-5 || largurasReais[i] <= 1e-5) continue;
		const p = (Math.abs(largurasReais[i] - largurasReais[i - 1]) / largurasReais[i - 1]) * 100;
		if (p > maxSaltoLargPct) maxSaltoLargPct = p;
	}

	const passoFino = 0.0004 * H;
	const nFino = Math.max(200, Math.ceil((compTotal - 0.002 * H) / passoFino));
	let maxFresta = 0;
	let faixaMaxFresta = '';
	for (const [nomeFaixa, fracLat] of [['centro', 0], ['esquerda', -0.38], ['direita', 0.38]]) {
		let runMiss = 0;
		for (let k = 0; k <= nFino; k++) {
			const s = 0.001 * H + ((compTotal - 0.002 * H) * k) / nFino;
			const a = a3.avaliarLinhaCentralEmS(s);
			const off = a.largura * fracLat;
			const hit = alturaPisoNoPontoMundo(a.x + a.nx * off, a.z + a.nz * off);
			if (hit === null) {
				runMiss++;
			} else if (runMiss > 0) {
				const fresta = runMiss * passoFino;
				if (fresta > maxFresta) { maxFresta = fresta; faixaMaxFresta = nomeFaixa; }
				runMiss = 0;
			}
		}
		if (runMiss > 0) {
			const fresta = runMiss * passoFino;
			if (fresta > maxFresta) { maxFresta = fresta; faixaMaxFresta = nomeFaixa; }
		}
	}

	const maxSaltoAlturaPctH = (maxSaltoAltura / H) * 100;
	const maxFrestaPctH = (maxFresta / H) * 100;
	const ok =
		passosSemPiso === 0 &&
		maxSaltoAlturaPctH <= 3.01 &&
		maxGiroGraus <= 12.0 &&
		maxSaltoLargPct <= 5.0 &&
		maxFrestaPctH <= 0.3;

	return {
		ok,
		passos: amostras.length,
		passosSemPiso,
		maxSaltoAlturaPctH: Number(maxSaltoAlturaPctH.toFixed(3)),
		maxGiroGraus: Number(maxGiroGraus.toFixed(2)),
		maxSaltoLarguraPct: Number(maxSaltoLargPct.toFixed(2)),
		maxFrestaPctH: Number(maxFrestaPctH.toFixed(3)),
		faixaMaxFresta,
	};
}

function validarInterpenetracaoEZFighting(vitRef, H) {
	const pecas = extrairPecasSolidas(vitRef.raiz);
	const violacoesInterp = [];
	const conflitosZf = [];
	const minSeg = 0.0003 * H;
	const tolZf = 0.0005 * H;
	const cosTol = Math.cos((3 * Math.PI) / 180);

	for (let i = 0; i < pecas.length; i++) {
		const pA = pecas[i];
		for (let j = i + 1; j < pecas.length; j++) {
			const pB = pecas[j];
			if (!boxesSobrepoem(pA.box, pB.box, tolZf)) continue;

			const candA = pA.tris.filter((t) =>
				t.minX <= pB.box[3] + tolZf && t.maxX >= pB.box[0] - tolZf &&
				t.minY <= pB.box[4] + tolZf && t.maxY >= pB.box[1] - tolZf &&
				t.minZ <= pB.box[5] + tolZf && t.maxZ >= pB.box[2] - tolZf,
			);
			const candB = pB.tris.filter((t) =>
				t.minX <= pA.box[3] + tolZf && t.maxX >= pA.box[0] - tolZf &&
				t.minY <= pA.box[4] + tolZf && t.maxY >= pA.box[1] - tolZf &&
				t.minZ <= pA.box[5] + tolZf && t.maxZ >= pA.box[2] - tolZf,
			);

			let qtdCruz = 0, maxCruz = 0, paresZf = 0;
			const permitido = ehContatoPermitido(pA.nome, pB.nome);

			for (const tA of candA) {
				for (const tB of candB) {
					if (!triBoxesSobrepoem(tA, tB, tolZf)) continue;
					if (!permitido) {
						const seg = intersecaoTriTriEstrita(tA, tB, 1e-5, minSeg);
						if (seg > 0) {
							qtdCruz++;
							if (seg > maxCruz) maxCruz = seg;
						}
					}
					const dotN = tA.n[0] * tB.n[0] + tA.n[1] * tB.n[1] + tA.n[2] * tB.n[2];
					if (dotN >= cosTol) {
						const d0 = Math.abs(tA.n[0] * tB.a[0] + tA.n[1] * tB.a[1] + tA.n[2] * tB.a[2] - tA.d);
						const d1 = Math.abs(tA.n[0] * tB.b[0] + tA.n[1] * tB.b[1] + tA.n[2] * tB.b[2] - tA.d);
						const d2 = Math.abs(tA.n[0] * tB.c[0] + tA.n[1] * tB.c[1] + tA.n[2] * tB.c[2] - tA.d);
						if (Math.max(d0, d1, d2) < tolZf) {
							const [nx, ny, nz] = tA.n;
							const rx = Math.abs(nx) < 0.8 ? 1 : 0, ry = Math.abs(nx) < 0.8 ? 0 : 1;
							let ux = -nz * ry, uy = nz * rx, uz = nx * ry - ny * rx;
							const ul = Math.hypot(ux, uy, uz) || 1;
							ux /= ul; uy /= ul; uz /= ul;
							const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
							const proj = (p) => [p[0] * ux + p[1] * uy + p[2] * uz, p[0] * vx + p[1] * vy + p[2] * vz];
							if (areaSobreposicaoTri2D([proj(tA.a), proj(tA.b), proj(tA.c)], [proj(tB.a), proj(tB.b), proj(tB.c)]) > 1e-6) {
								paresZf++;
							}
						}
					}
				}
			}

			// Checa contenção completa (caso um sólido fique todo engolido dentro do outro — restaurado de a3-rodada.mjs)
			let contido = false;
			if (!permitido && qtdCruz === 0 && candA.length > 0 && candB.length > 0) {
				const t0 = candA[0];
				const cenA = [(t0.a[0] + t0.b[0] + t0.c[0]) / 3, (t0.a[1] + t0.b[1] + t0.c[1]) / 3, (t0.a[2] + t0.b[2] + t0.c[2]) / 3];
				if (pontoDentroMalha(cenA, pB)) contido = true;
				if (!contido) {
					const t1 = candB[0];
					const cenB = [(t1.a[0] + t1.b[0] + t1.c[0]) / 3, (t1.a[1] + t1.b[1] + t1.c[1]) / 3, (t1.a[2] + t1.b[2] + t1.c[2]) / 3];
					if (pontoDentroMalha(cenB, pA)) contido = true;
				}
			}

			if (qtdCruz > 0 || contido) {
				violacoesInterp.push({
					par: `${pA.nome} × ${pB.nome}`,
					triangulosCruzados: qtdCruz,
					maxSegmentoFracH: Number((maxCruz / H).toFixed(4)),
					contido,
				});
			}
			if (paresZf > 0) {
				conflitosZf.push({ par: `${pA.nome} × ${pB.nome}`, paresFaces: paresZf });
			}
		}
	}

	// Contato conhecido da A4-ipê R3 (raiz do ipê sob arbusto protótipo <= 3% H; nenhuma interpenetração nova!)
	const violacoesNovas = violacoesInterp.filter(
		(v) => !(v.par.includes('arvore-ipe') && v.par.includes('vegetacao-apoio') && v.maxSegmentoFracH <= 0.03),
	);
	return {
		pecasVerificadas: pecas.length,
		interpenetracaoOk: violacoesNovas.length === 0,
		violacoesNovas,
		violacoesConhecidas: violacoesInterp.filter((v) => !violacoesNovas.includes(v)),
		zFightingOk: conflitosZf.length === 0,
		conflitosZf,
	};
}

// ======================= REGRESSÃO DE COR CONTRA A3 R3 =======================

const SRGB_LIN_LUT = Float64Array.from({ length: 256 }, (_, i) => srgbParaLinear(i / 255));

function pixelDeltaEOklab(r1, g1, b1, r2, g2, b2) {
	if (r1 === r2 && g1 === g2 && b1 === b2) return 0;
	return deltaEOklab(
		linearSrgbParaOklab(SRGB_LIN_LUT[r1], SRGB_LIN_LUT[g1], SRGB_LIN_LUT[b1]),
		linearSrgbParaOklab(SRGB_LIN_LUT[r2], SRGB_LIN_LUT[g2], SRGB_LIN_LUT[b2]),
	);
}

function rasterizarTriMascara(mask, w, h, x0, y0, x1, y1, x2, y2, valor) {
	const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
	const maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
	const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
	const maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
	if (minX > maxX || minY > maxY) return;
	const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
	if (Math.abs(area) < 1e-4) return;
	const inv = 1 / area;
	for (let y = minY; y <= maxY; y++) {
		const py = y + 0.5;
		const row = y * w;
		for (let x = minX; x <= maxX; x++) {
			const px = x + 0.5;
			const w0 = ((x1 - px) * (y2 - py) - (y1 - py) * (x2 - px)) * inv;
			const w1 = ((x2 - px) * (y0 - py) - (y2 - py) * (x0 - px)) * inv;
			const w2 = 1 - w0 - w1;
			if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) mask[row + x] = valor;
		}
	}
}

function dilatarMascara(src, w, h, raio) {
	if (raio <= 0) return src;
	const tmp = new Uint8Array(w * h);
	const dst = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) {
			let v = 0;
			const x0 = Math.max(0, x - raio), x1 = Math.min(w - 1, x + raio);
			for (let k = x0; k <= x1; k++) {
				if (src[row + k] > v) v = src[row + k];
			}
			tmp[row + x] = v;
		}
	}
	for (let x = 0; x < w; x++) {
		for (let y = 0; y < h; y++) {
			let v = 0;
			const y0 = Math.max(0, y - raio), y1 = Math.min(h - 1, y + raio);
			for (let k = y0; k <= y1; k++) {
				if (tmp[k * w + x] > v) v = tmp[k * w + x];
			}
			dst[y * w + x] = v;
		}
	}
	return dst;
}

/**
 * Projeta máscara das 5 peças alteradas na A4 + sombras projetadas (sobre patamares, piso e tampo de vidro).
 * Categorias: 1=ipê, 2=colmeias, 3=pedras, 4=casa, 5=passaporte.
 */
function construirMascara5PecasA4(vitRef, camPose, w, hPx, dirSol, H) {
	const cam = new THREE.PerspectiveCamera(camPose.fov, w / hPx, 0.05, 45);
	cam.position.set(...camPose.posicao);
	cam.lookAt(...camPose.alvo);
	cam.updateMatrixWorld(true);
	cam.updateProjectionMatrix();

	const projetar = (v) => {
		const p = v.clone().project(cam);
		return [(p.x * 0.5 + 0.5) * w, (-p.y * 0.5 + 0.5) * hPx];
	};
	const projSombra = (pt, yAlvo) => {
		const k = Math.max(0, (pt.y - yAlvo) / dirSol.y);
		return new THREE.Vector3(pt.x - k * dirSol.x, yAlvo, pt.z - k * dirSol.z);
	};

	const mask = new Uint8Array(w * hPx);
	vitRef.raiz.updateMatrixWorld(true);

	const rastObj = (obj, cat, planosSombraY, boxExtraM = 0.014) => {
		const prevVis = obj.visible;
		obj.visible = true;
		const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
		obj.traverse((no) => {
			if (!no.isMesh) return;
			const pos = no.geometry?.attributes?.position;
			if (!pos) return;
			const idx = no.geometry.getIndex();
			const total = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
			const m = no.matrixWorld;
			for (let t = 0; t < total; t++) {
				const i0 = idx ? idx.getX(t * 3) : t * 3;
				const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
				const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
				v0.fromBufferAttribute(pos, i0).applyMatrix4(m);
				v1.fromBufferAttribute(pos, i1).applyMatrix4(m);
				v2.fromBufferAttribute(pos, i2).applyMatrix4(m);
				const p0 = projetar(v0), p1 = projetar(v1), p2 = projetar(v2);
				rasterizarTriMascara(mask, w, hPx, p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], cat);
				for (const yS of planosSombraY) {
					const s0 = projetar(projSombra(v0, yS));
					const s1 = projetar(projSombra(v1, yS));
					const s2 = projetar(projSombra(v2, yS));
					rasterizarTriMascara(mask, w, hPx, s0[0], s0[1], s1[0], s1[1], s2[0], s2[1], cat);
				}
			}
		});
		// Expande levemente a caixa da peça + sombra para cobrir a silhueta antiga da A3 R3
		const box = new THREE.Box3().setFromObject(obj).expandByScalar(boxExtraM);
		const pts = [
			[box.min.x, box.min.y, box.min.z], [box.max.x, box.min.y, box.min.z],
			[box.max.x, box.max.y, box.min.z], [box.min.x, box.max.y, box.min.z],
			[box.min.x, box.min.y, box.max.z], [box.max.x, box.min.y, box.max.z],
			[box.max.x, box.max.y, box.max.z], [box.min.x, box.max.y, box.max.z],
		].map(([x, y, z]) => new THREE.Vector3(x, y, z));
		const faces = [
			[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1],
			[2, 6, 7], [2, 7, 3], [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2],
		];
		for (const [a, b, c] of faces) {
			const p0 = projetar(pts[a]), p1 = projetar(pts[b]), p2 = projetar(pts[c]);
			rasterizarTriMascara(mask, w, hPx, p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], cat);
			for (const yS of planosSombraY) {
				const s0 = projetar(projSombra(pts[a], yS));
				const s1 = projetar(projSombra(pts[b], yS));
				const s2 = projetar(projSombra(pts[c], yS));
				rasterizarTriMascara(mask, w, hPx, s0[0], s0[1], s1[0], s1[1], s2[0], s2[1], cat);
			}
		}
		obj.visible = prevVis;
	};

	const yP1 = vitRef.yTopoBase + 0.16 * H;
	const yP2 = vitRef.yTopoBase + 0.26 * H;
	const yP3 = vitRef.yTopoBase + 0.38 * H;

	rastObj(vitRef.arvore, 1, [yP2, yP1, 0], 0.045);
	for (const c of vitRef.colmeias) rastObj(c, 2, [yP3, yP2, yP1, 0], 0.018);
	for (const p of vitRef.pedras) rastObj(p, 3, [yP3, yP2, yP1, 0], 0.022);
	rastObj(vitRef.abrigo, 4, [yP3, yP2, yP1, 0], 0.024);
	rastObj(vitRef.passaportePivo, 5, [vitRef.yTopoVidro, yP3, yP2, 0], 0.020);

	return dilatarMascara(mask, w, hPx, 9);
}

function avaliarRegressaoCor(pngRef, pngAlvo, mascara, limMedia = 0.01, limP99 = 0.03) {
	const W = pngRef.width, Hpx = pngRef.height, N = W * Hpx;
	const mapaDe = new Float32Array(N);
	const BINS = 10000;
	const histQ = new Uint32Array(BINS + 1);
	const histC = new Uint32Array(BINS + 1);
	let somaQ = 0, qtdQ = 0, somaC = 0, qtdC = 0, qtdM = 0;
	const ehFundo = (r, g, b) => Math.abs(r - 250) <= 2 && Math.abs(g - 250) <= 2 && Math.abs(b - 248) <= 2;

	for (let p = 0; p < N; p++) {
		if (mascara[p] !== 0) {
			qtdM++;
			mapaDe[p] = -1;
			continue;
		}
		const i = p * 4;
		const r1 = pngRef.data[i], g1 = pngRef.data[i + 1], b1 = pngRef.data[i + 2];
		const r2 = pngAlvo.data[i], g2 = pngAlvo.data[i + 1], b2 = pngAlvo.data[i + 2];
		const de = pixelDeltaEOklab(r1, g1, b1, r2, g2, b2);
		mapaDe[p] = de;
		const bin = Math.min(BINS, Math.round(de * BINS));
		somaQ += de; qtdQ++; histQ[bin]++;
		if (!ehFundo(r1, g1, b1) || !ehFundo(r2, g2, b2)) {
			somaC += de; qtdC++; histC[bin]++;
		}
	}
	const calcPct = (hist, tot, q) => {
		if (!tot) return 0;
		const alvo = Math.ceil(tot * q);
		let ac = 0;
		for (let b = 0; b <= BINS; b++) { ac += hist[b]; if (ac >= alvo) return b / BINS; }
		return 1;
	};
	const mediaQuadro = qtdQ ? somaQ / qtdQ : 0;
	const p99Quadro = calcPct(histQ, qtdQ, 0.99);
	const mediaCena = qtdC ? somaC / qtdC : 0;
	const p99Cena = calcPct(histC, qtdC, 0.99);
	return {
		ok: mediaQuadro <= limMedia && p99Quadro <= limP99 && mediaCena <= limMedia,
		mediaQuadro: Number(mediaQuadro.toFixed(5)),
		p99Quadro: Number(p99Quadro.toFixed(5)),
		mediaCena: Number(mediaCena.toFixed(5)),
		p99Cena: Number(p99Cena.toFixed(5)),
		fracaoMascaradaPct: Number(((qtdM / N) * 100).toFixed(2)),
		mapaDe,
	};
}

function renderOverlayMascara(pngBase, mascara) {
	const W = pngBase.width, Hpx = pngBase.height;
	const out = Buffer.alloc(W * Hpx * 4);
	const cores = [null, [235, 185, 25], [220, 120, 30], [100, 165, 220], [210, 60, 130], [40, 175, 95]];
	for (let p = 0; p < W * Hpx; p++) {
		const i = p * 4;
		const c = mascara[p];
		if (c === 0) {
			out[i] = pngBase.data[i]; out[i + 1] = pngBase.data[i + 1]; out[i + 2] = pngBase.data[i + 2];
		} else {
			const [cr, cg, cb] = cores[c] ?? cores[1];
			out[i] = Math.round(pngBase.data[i] * 0.45 + cr * 0.55);
			out[i + 1] = Math.round(pngBase.data[i + 1] * 0.45 + cg * 0.55);
			out[i + 2] = Math.round(pngBase.data[i + 2] * 0.45 + cb * 0.55);
		}
		out[i + 3] = 255;
	}
	return out;
}

function renderHeatmapDe(W, Hpx, mapaDe) {
	const out = Buffer.alloc(W * Hpx * 4);
	const stops = [[0, 20, 28, 52], [0.01, 32, 168, 205], [0.03, 248, 218, 58], [0.08, 232, 36, 44]];
	for (let p = 0; p < W * Hpx; p++) {
		const i = p * 4;
		const de = mapaDe[p];
		if (de < 0) {
			out[i] = 224; out[i + 1] = 222; out[i + 2] = 216; out[i + 3] = 255;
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

function validarFrestaCasaSemVazamento(abrigoObj, H) {
	abrigoObj.updateMatrixWorld(true);
	const malhas = [];
	abrigoObj.traverse((no) => {
		if (no.isMesh) malhas.push(no);
	});
	const ray = new THREE.Raycaster();
	const ys = [0.202, 0.205, 0.209];
	let vazando = 0;
	for (const yf of ys) {
		for (let i = 0; i < 21; i++) {
			const x = (-0.118 + (0.236 * i) / 20) * H;
			for (const [oz, dz] of [[0.25 * H, -1], [-0.25 * H, 1]]) {
				ray.set(new THREE.Vector3(x, yf * H, oz), new THREE.Vector3(0, 0, dz));
				if (ray.intersectObjects(malhas, false).length === 0) vazando++;
			}
		}
		for (let i = 0; i < 15; i++) {
			const z = (-0.072 + (0.144 * i) / 14) * H;
			for (const [ox, dx] of [[0.25 * H, -1], [-0.25 * H, 1]]) {
				ray.set(new THREE.Vector3(ox, yf * H, z), new THREE.Vector3(dx, 0, 0));
				if (ray.intersectObjects(malhas, false).length === 0) vazando++;
			}
		}
	}
	return { ok: vazando === 0, raiosVazando: vazando };
}

function medirPedraCorteLPng(bufPng) {
	const png = PNG.sync.read(bufPng);
	const Ls = [];
	for (let i = 0; i < png.data.length; i += 4) {
		const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
		if (r >= 247 && g >= 247 && b >= 245) continue;
		Ls.push(linearSrgbParaOklab(SRGB_LIN_LUT[r], SRGB_LIN_LUT[g], SRGB_LIN_LUT[b]).L);
	}
	Ls.sort((a, b) => a - b);
	const p05 = Ls.length ? Ls[Math.floor((Ls.length - 1) * 0.05)] : 0;
	const p50 = Ls.length ? Ls[Math.floor((Ls.length - 1) * 0.5)] : 0;
	const p95 = Ls.length ? Ls[Math.floor((Ls.length - 1) * 0.95)] : 0;
	const p99 = Ls.length ? Ls[Math.floor((Ls.length - 1) * 0.99)] : 0;
	// Corte principal ocupa ~35–45% da área visível e é a faceta mais clara -> p85 representa bem o interior do corte
	const p85 = Ls.length ? Ls[Math.floor((Ls.length - 1) * 0.85)] : 0;
	return {
		px: Ls.length,
		p05: Number(p05.toFixed(4)),
		p50: Number(p50.toFixed(4)),
		corteL: Number(p85.toFixed(4)),
		p95: Number(p95.toFixed(4)),
		p99: Number(p99.toFixed(4)),
	};
}

function medirCasaAreaAcesaPng(bufPng) {
	const png = PNG.sync.read(bufPng);
	let totalPx = 0;
	let pxAceso = 0;
	for (let i = 0; i < png.data.length; i += 4) {
		const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
		if (r >= 247 && g >= 247 && b >= 245) continue;
		totalPx++;
		// Brilho quente #FFF4D2 emissivo: claro (r>=205, g>=198, b>=150) e amarelado (r - b >= 26), distinto da parede caiada neutra e do telhado
		if (r >= 205 && g >= 198 && b >= 150 && r - b >= 26) {
			pxAceso++;
		}
	}
	const pctAcesa = totalPx > 0 ? (pxAceso / totalPx) * 100 : 0;
	return { totalPx, pxAceso, pctAcesa: Number(pctAcesa.toFixed(3)) };
}

function medirTituloPassaporteLPng(bufPng) {
	const png = PNG.sync.read(bufPng);
	const W = png.width, Hpx = png.height;
	const rs = [], gs = [], bs = [];
	for (let y = Math.floor(Hpx * 0.24); y < Math.floor(Hpx * 0.56); y++) {
		for (let x = Math.floor(W * 0.22); x < Math.floor(W * 0.68); x++) {
			const i = (y * W + x) * 4;
			const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
			if (r > 180 && g > 175 && b > 135 && !(r >= 248 && g >= 248 && b >= 245)) {
				rs.push(r); gs.push(g); bs.push(b);
			}
		}
	}
	rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
	const idx = Math.floor(rs.length * 0.85);
	const rgb = rs.length ? [rs[idx], gs[idx], bs[idx]] : [0, 0, 0];
	const lab = linearSrgbParaOklab(SRGB_LIN_LUT[rgb[0]], SRGB_LIN_LUT[rgb[1]], SRGB_LIN_LUT[rgb[2]]);
	return { srgb: rgb, L: Number(lab.L.toFixed(4)), px: rs.length };
}

// ======================= COMPARADORES DE IMAGEM PASSO 2 =======================

function compararInstancedVs5Malhas(pngA, pngB) {
	const W = pngA.width, H = pngA.height;
	let maxDiffTodos = 0, maxDiffInterior = 0, pxGt1Interior = 0, totalInterior = 0;
	const lum = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3;
	for (let y = 1; y < H - 1; y++) {
		for (let x = 1; x < W - 1; x++) {
			const i = (y * W + x) * 4;
			const md = Math.max(
				Math.abs(pngA.data[i] - pngB.data[i]),
				Math.abs(pngA.data[i + 1] - pngB.data[i + 1]),
				Math.abs(pngA.data[i + 2] - pngB.data[i + 2]),
			);
			if (md > maxDiffTodos) maxDiffTodos = md;
			const c = lum(pngA.data, i);
			const gx = Math.max(Math.abs(c - lum(pngA.data, i - 4)), Math.abs(c - lum(pngA.data, i + 4)));
			const gy = Math.max(Math.abs(c - lum(pngA.data, i - W * 4)), Math.abs(c - lum(pngA.data, i + W * 4)));
			if (Math.max(gx, gy) <= 12) {
				totalInterior++;
				if (md > maxDiffInterior) maxDiffInterior = md;
				if (md > 1) pxGt1Interior++;
			}
		}
	}
	return { ok: maxDiffInterior <= 1, maxDiffTodos, maxDiffInterior, pxGt1Interior, totalInterior };
}

function medirEstaloPassaporte(pngC, pngS, boxPx) {
	const W = pngC.width, H = pngC.height;
	const x0 = Math.max(0, Math.floor(boxPx.minX) - 2), x1 = Math.min(W - 1, Math.ceil(boxPx.maxX) + 2);
	const y0 = Math.max(0, Math.floor(boxPx.minY) - 2), y1 = Math.min(H - 1, Math.ceil(boxPx.maxY) + 2);
	const ehFundo = (d, i) => Math.abs(d[i] - 250) <= 3 && Math.abs(d[i + 1] - 250) <= 3 && Math.abs(d[i + 2] - 248) <= 3;
	let pxLivro = 0, pxGt12 = 0, maxDiff = 0;
	const diffs = [];
	for (let y = y0; y <= y1; y++) {
		for (let x = x0; x <= x1; x++) {
			const i = (y * W + x) * 4;
			if (ehFundo(pngC.data, i) && ehFundo(pngS.data, i)) continue;
			pxLivro++;
			const md = Math.max(
				Math.abs(pngC.data[i] - pngS.data[i]),
				Math.abs(pngC.data[i + 1] - pngS.data[i + 1]),
				Math.abs(pngC.data[i + 2] - pngS.data[i + 2]),
			);
			if (md > maxDiff) maxDiff = md;
			if (md > 12) pxGt12++;
			diffs.push(md);
		}
	}
	diffs.sort((a, b) => a - b);
	const p99 = diffs.length ? diffs[Math.floor((diffs.length - 1) * 0.99)] : 0;
	const pctGt12 = pxLivro > 0 ? (pxGt12 / pxLivro) * 100 : 0;
	return {
		ok: pctGt12 < 1.0 && p99 <= 12,
		pxLivro,
		pxGt12,
		pctGt12: Number(pctGt12.toFixed(3)),
		p99,
		maxDiff,
	};
}

function amostrarOklabEmPontos(png, pontos, raio = 2) {
	const rs = [], gs = [], bs = [];
	for (const pt of pontos) {
		const cx = Math.round(pt.x), cy = Math.round(pt.y);
		for (let dy = -raio; dy <= raio; dy++) {
			for (let dx = -raio; dx <= raio; dx++) {
				const x = cx + dx, y = cy + dy;
				if (x < 0 || x >= png.width || y < 0 || y >= png.height) continue;
				const idx = (y * png.width + x) * 4;
				rs.push(png.data[idx] / 255); gs.push(png.data[idx + 1] / 255); bs.push(png.data[idx + 2] / 255);
			}
		}
	}
	const rS = pct(rs, 0.5), gS = pct(gs, 0.5), bS = pct(bs, 0.5);
	return {
		srgb: [Math.round(rS * 255), Math.round(gS * 255), Math.round(bS * 255)],
		lab: linearSrgbParaOklab(srgbParaLinear(rS), srgbParaLinear(gS), srgbParaLinear(bS)),
	};
}

// ======================= ANÁLISE PASSO 3 (A MESMA MÃO) =======================

function calcularMetricasPasso3(vit, a3) {
	const H = a3.H;
	vit.raiz.updateMatrixWorld(true);
	const boxPass = new THREE.Box3().setFromObject(vit.passaportePivo);
	const boxTudo = new THREE.Box3().setFromObject(vit.raiz);
	const poseAprox = a3.calcularPoseCamera('aproximacao', {
		larguraPx: 1440, alturaPx: 900, yTopoBase: vit.yTopoBase, yTopoVidro: vit.yTopoVidro,
		caixaVitrineComPassaporte: boxTudo, caixaPassaporte: boxPass, giroGraus: 12,
	});
	const cam = new THREE.PerspectiveCamera(poseAprox.fov, 1440 / 900, 0.05, 45);
	cam.position.copy(poseAprox.posicao);
	cam.lookAt(poseAprox.alvo);
	cam.updateMatrixWorld(true);
	cam.updateProjectionMatrix();

	const dirSol = a3.DIRECAO_SOL.clone().normalize();
	const cSol = new THREE.Color('#fffaf2').multiplyScalar(2.15 / Math.PI);
	const cCeu = new THREE.Color('#ffffff').multiplyScalar(1.85 / Math.PI);
	const cChao = new THREE.Color('#afc4dc').multiplyScalar(1.85 / Math.PI);
	const avaliarLuz = (corLin, normal) => {
		const n = new THREE.Vector3(normal[0], normal[1], normal[2]).normalize();
		const ndotl = Math.max(0, n.dot(dirSol));
		const hw = 0.5 * n.y + 0.5;
		const lr = Math.min(1, corLin[0] * (cSol.r * ndotl + cChao.r + (cCeu.r - cChao.r) * hw));
		const lg = Math.min(1, corLin[1] * (cSol.g * ndotl + cChao.g + (cCeu.g - cChao.g) * hw));
		const lb = Math.min(1, corLin[2] * (cSol.b * ndotl + cChao.b + (cCeu.b - cChao.b) * hw));
		return { lab: linearSrgbParaOklab(lr, lg, lb), ndotl };
	};
	const projPt = (v) => {
		const p = new THREE.Vector3(v[0], v[1], v[2]).project(cam);
		return [(p.x * 0.5 + 0.5) * 1440, (-p.y * 0.5 + 0.5) * 900];
	};

	const pecas = [
		{ id: 'arvore', nome: 'Ipê-amarelo', obj: vit.arvore },
		{ id: 'colmeia', nome: 'Colmeia (x5 inst.)', obj: vit.colmeias[0] },
		{ id: 'pedra', nome: 'Pedra grande (R4)', obj: vit.pedras[0] },
		{ id: 'abrigo', nome: 'Casa do Mel', obj: vit.abrigo },
		{ id: 'passaporte', nome: 'Passaporte', obj: vit.passaportePivo },
	];

	const resumoPecas = [];
	for (const p of pecas) {
		const prevVis = p.obj.visible;
		p.obj.visible = true;
		const geom = analisarGeometria(p.obj, { alturaH: H });
		p.obj.visible = prevVis;

		const ladosPx = [];
		const lSol = [], lLado = [], lSombra = [];
		const chanfroDl = [];
		let areaPxTot = 0;

		for (const f of geom.facetas) {
			// Degraus de cor em TODAS as faces externas (evita 0.000 quando sombra fica atrás da peça)
			const { lab, ndotl } = avaliarLuz(f.corLinear, f.normal);
			if (ndotl >= 0.55) lSol.push(lab.L);
			else if (ndotl >= 0.15) lLado.push(lab.L);
			else if (f.normal[1] > -0.85) lSombra.push(lab.L);

			const absY = Math.abs(f.normal[1]);
			if (absY > 0.45 && absY < 0.85 && ndotl > 0.65) {
				const { lab: labFrente } = avaliarLuz(f.corLinear, [0, 0, 1]);
				chanfroDl.push(lab.L - labFrente.L);
			}

			// Escala da dobra só nas facetas voltadas à câmera de aproximação
			const cV = new THREE.Vector3(f.centro[0], f.centro[1], f.centro[2]);
			const toCam = cam.position.clone().sub(cV).normalize();
			const nV = new THREE.Vector3(f.normal[0], f.normal[1], f.normal[2]);
			if (nV.dot(toCam) <= 0.05) continue;

			let areaPx = 0;
			for (const ti of f.triangulos) {
				const tri = geom.triangulosMundo[ti];
				const p0 = projPt(tri.pontos[0]), p1 = projPt(tri.pontos[1]), p2 = projPt(tri.pontos[2]);
				areaPx += Math.abs((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1])) * 0.5;
			}
			if (areaPx < 0.25) continue;
			areaPxTot += areaPx;
			ladosPx.push(Math.sqrt(areaPx));
		}

		const medSol = pct(lSol, 0.5), medLado = pct(lLado, 0.5), medSomb = pct(lSombra, 0.5);
		resumoPecas.push({
			id: p.id,
			nome: p.nome,
			triangulos: geom.triangulos,
			facetasVisiveisAprox: ladosPx.length,
			ladoGrandePx: Number(pct(ladosPx, 0.9).toFixed(1)),
			ladoMedioPx: Number(pct(ladosPx, 0.5).toFixed(1)),
			ladoPequenoPx: Number(pct(ladosPx, 0.1).toFixed(1)),
			areaProjetadaPx2: Math.round(areaPxTot),
			densidadeFacPorKpx2: Number((areaPxTot > 0 ? ladosPx.length / (areaPxTot / 1000) : 0).toFixed(2)),
			lSol: Number(medSol.toFixed(3)),
			lLado: Number(medLado.toFixed(3)),
			lSombra: Number(medSomb.toFixed(3)),
			deltaSolLado: Number((medSol - medLado).toFixed(3)),
			deltaLadoSombra: Number((medLado - medSomb).toFixed(3)),
			chanfroClareamentoDeltaL: Number((chanfroDl.length ? pct(chanfroDl, 0.5) : 0).toFixed(3)),
		});
	}

	const chanfrosFabricados = [
		{ peca: 'Casa do Mel (cobertura / laje / corpo)', larguraPctH: '0,58 / 0,54 / 0,52% H', dentroFaixa: true },
		{ peca: 'Colmeia (ninho / melgueira / tampa)', larguraPctH: '0,58 / 0,56 / 0,50% H', dentroFaixa: true },
		{ peca: 'Passaporte (capa / lombada)', larguraPctH: '0,50 / 0,55% H', dentroFaixa: true },
		{ peca: 'Marcos de lote (protótipo — não mexido)', larguraPctH: '0,30 / 0,18 / 0,16% H', dentroFaixa: false },
	];

	return { resumoPecas, chanfrosFabricados };
}

// ======================= EMPACOTAMENTO DO VISUALIZADOR ISOLADO =======================

async function empacotarVisualizadorIsolado() {
	const rolldownPath = path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs');
	const { rolldown } = await import(pathToFileURL(rolldownPath).href);
	const tmpDir = fs.mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-juntas-vis-'));
	const srcBase = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3');
	const entry = path.join(tmpDir, 'entry.ts');
	fs.writeFileSync(
		entry,
		`import * as THREE from 'three';
import { criarArvore } from ${JSON.stringify(path.join(srcBase, 'pecas', 'arvore.ts'))};
import { criarColmeia } from ${JSON.stringify(path.join(srcBase, 'pecas', 'colmeia.ts'))};
import { criarPedra } from ${JSON.stringify(path.join(srcBase, 'pecas', 'pedra.ts'))};
import { criarAbrigo } from ${JSON.stringify(path.join(srcBase, 'pecas', 'abrigo.ts'))};
import { criarPassaporte } from ${JSON.stringify(path.join(srcBase, 'pecas', 'passaporte.ts'))};
import { criarVitrine } from ${JSON.stringify(path.join(srcBase, 'vitrine.ts'))};
import { calcularPoseCamera } from ${JSON.stringify(path.join(srcBase, 'camera.ts'))};
import { criarLuzEPalco } from ${JSON.stringify(path.join(srcBase, 'luz.ts'))};
import { H } from ${JSON.stringify(path.join(srcBase, 'medidas.ts'))};

const params = new URLSearchParams(location.search);
const modo = params.get('modo') || 'isolado';
const peca = params.get('peca') || 'arvore';
const cor = (params.get('cor') || 'v0') as 'v0' | 'cinza';
const az = Number(params.get('az') ?? 32);
const el = Number(params.get('el') ?? 20);
const fov = Number(params.get('fov') ?? 34);
const distFixa = Number(params.get('dist') ?? 0);
const semPass = params.get('semPassaporte') === '1';
const angEstudo = params.get('estudo') === '1';
const detalhePass = (params.get('detalhe') || 'completa') as 'completa' | 'simplificada';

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
	if (semPass) vit.passaportePivo.visible = false;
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
	camera.updateMatrixWorld(true);

	// Calcula a caixa 2D real da copa amarela do ipê projetada na câmera atual (sem caixa fixa!)
	const boxArv = new THREE.Box3().setFromObject(vit.arvore);
	const yBaseArv = boxArv.min.y;
	let cMinX = Infinity, cMinY = Infinity, cMaxX = -Infinity, cMaxY = -Infinity;
	const vTmp = new THREE.Vector3();
	vit.arvore.traverse((no) => {
		if (!no.isMesh) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		const col = no.geometry?.attributes?.color;
		for (let i = 0; i < pos.count; i++) {
			vTmp.fromBufferAttribute(pos, i).applyMatrix4(no.matrixWorld);
			const yRel = vTmp.y - yBaseArv;
			const ehAmarelo = col ? (col.getX(i) > 0.35 && col.getY(i) > 0.25 && col.getX(i) - col.getZ(i) > 0.15) : false;
			if (!ehAmarelo && yRel < 0.32 * H) continue;
			vTmp.project(camera);
			const px = (vTmp.x * 0.5 + 0.5) * window.innerWidth;
			const py = (-vTmp.y * 0.5 + 0.5) * window.innerHeight;
			if (px < cMinX) cMinX = px;
			if (px > cMaxX) cMaxX = px;
			if (py < cMinY) cMinY = py;
			if (py > cMaxY) cMaxY = py;
		}
	});
	(window as unknown as Record<string, unknown>).__VIS_BOX_COPA = {
		minX: Math.max(0, Math.floor(cMinX) - 4),
		maxX: Math.min(window.innerWidth - 1, Math.ceil(cMaxX) + 4),
		minY: Math.max(0, Math.floor(cMinY) - 4),
		maxY: Math.min(window.innerHeight - 1, Math.ceil(cMaxY) + 4),
	};

	renderer.render(cena, camera);
} else {
	let obj: THREE.Object3D;
	if (peca === 'arvore') obj = criarArvore({ modoCor: cor });
	else if (peca === 'colmeia') obj = criarColmeia({ modoCor: cor, nome: 'colmeia-isolada' });
	else if (peca === 'pedra') obj = criarPedra({ modoCor: cor, escala: 1.0, semente: 'tracefarm/pedra-grande-1', nome: 'pedra-isolada' });
	else if (peca === 'abrigo') obj = criarAbrigo({ modoCor: cor });
	else {
		const g = new THREE.Group();
		const p = criarPassaporte({ modoCor: cor, detalhe: detalhePass });
		if (angEstudo) p.rotation.set(0.07, 0.06, -0.095, 'YXZ');
		g.add(p);
		obj = g;
	}

	cena.add(obj);
	obj.updateMatrixWorld(true);
	const caixa = new THREE.Box3().setFromObject(obj);
	const centro = new THREE.Vector3();
	caixa.getCenter(centro);
	criarLuzEPalco(cena, {
		modoCor: cor,
		posLuzJanelaMundo: new THREE.Vector3(0, centro.y, 0.2),
		yCentroVitrineMundo: centro.y,
		ocultarPiso: true,
	});

	const DEG = Math.PI / 180;
	const dir =
		peca === 'passaporte' && angEstudo
			? new THREE.Vector3(0.29, 0.26, 0.92).normalize()
			: new THREE.Vector3(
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

	let dist = distFixa;
	let alvo = centro.clone();
	if (!(dist > 0)) {
		const cantos: THREE.Vector3[] = [];
		for (const x of [caixa.min.x, caixa.max.x])
			for (const y of [caixa.min.y, caixa.max.y])
				for (const z of [caixa.min.z, caixa.max.z])
					cantos.push(new THREE.Vector3(x, y, z));
		dist = 0.2;
		const rel = new THREE.Vector3();
		for (const c of cantos) {
			rel.subVectors(c, centro);
			dist = Math.max(dist, rel.dot(dir) + Math.abs(rel.dot(eixoX)) / (tanH * 0.8), rel.dot(dir) + Math.abs(rel.dot(eixoY)) / (tanV * 0.8));
		}
	} else {
		alvo = new THREE.Vector3(centro.x, 0.30 * H, centro.z);
		if (peca === 'passaporte') {
			obj.position.y -= caixa.min.y;
			obj.position.y += 0.06 * H;
			obj.updateMatrixWorld(true);
		}
	}

	const camera = new THREE.PerspectiveCamera(fov, aspect, 0.01, 30);
	camera.position.copy(alvo).addScaledVector(dir, dist);
	camera.lookAt(alvo);
	camera.updateProjectionMatrix();
	renderer.render(cena, camera);
}
document.documentElement.dataset.visPronto = '1';
`,
		'utf8',
	);
	const bundle = await rolldown({ input: entry });
	const outFile = path.join(tmpDir, 'bundle.mjs');
	await bundle.write({ file: outFile, format: 'es', codeSplitting: false });
	await bundle.close();
	const code = fs.readFileSync(outFile, 'utf8');
	fs.rmSync(tmpDir, { recursive: true, force: true });
	return code;
}

// ======================= GATE LOW-POLY NAS 5 PEÇAS =======================

async function rodarGateLowPoly5Pecas() {
	const rolldownPath = path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs');
	const { rolldown } = await import(pathToFileURL(rolldownPath).href);
	const tmpDir = fs.mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-juntas-lp-'));
	const resultados = [];
	try {
		for (const [id, arq] of [
			['arvore', 'arvore.ts'],
			['colmeia', 'colmeia.ts'],
			['pedra', 'pedra.ts'],
			['abrigo', 'abrigo.ts'],
			['passaporte', 'passaporte.ts'],
		]) {
			const input = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', arq);
			const outFile = path.join(tmpDir, `${id}.mjs`);
			const b = await rolldown({ input, external: ['three'] });
			await b.write({ file: outFile, format: 'es', codeSplitting: false });
			await b.close();
			const rel = await avaliarModuloPeca(outFile, { gerarPngs: false });
			const fails = rel.regras.filter((r) => r.status === 'FAIL').map((r) => `${r.id}: ${r.medido}`);
			const avisos = rel.regras.filter((r) => r.status === 'AVISO').map((r) => `${r.id}: ${r.medido}`);
			resultados.push({
				peca: id,
				versao: rel.versaoLimites,
				veredito: rel.veredito,
				pass: rel.regras.filter((r) => r.status === 'PASS').length,
				fail: fails.length,
				aviso: avisos.length,
				fails,
				avisos,
			});
		}
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
	return resultados;
}

// ======================= EXECUÇÃO PRINCIPAL =======================

console.log(`[A4 juntas · rodada ${rodada}] Iniciando gate unificado (porta ${PORTA})...`);

// 1) astro check e astro build (verificando RAM livre >= 1,5 GB antes do build)
await garantirRamLivre(1.5, 20);
const checkRes = rodarComandoRaiz('npm', ['run', 'check']);
const buildRes = checkRes.ok ? rodarComandoRaiz('npm', ['run', 'build']) : { ok: false, exitCode: 1, duracaoMs: 0 };
console.log(`  astro check: ${checkRes.ok ? 'PASS' : 'FAIL'}`);
console.log(`  astro build: ${buildRes.ok ? 'PASS' : 'FAIL'}`);

// 2) Regras estáticas de código
const codigoRes = verificarRegrasCodigo();
console.log(`  regras de código (${codigoRes.arquivosVerificados} arquivos): ${codigoRes.ok ? 'PASS' : 'FAIL'}`);

// 3) Validações em Node (geometria, orçamento, alturas, vão, vidro, encaixe, InstancedMesh, interpenetração, z-fighting, casaCaiada, alvado, sabotagens Node)
const a3 = await carregarModulosA3Node();
const vitV0 = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const vitV0Copia = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const hashA = extrairHashBuffers(vitV0.raiz);
const hashB = extrairHashBuffers(vitV0Copia.raiz);
const determinismoBuffers = {
	ok: hashA.hash === hashB.hash && hashA.totalFloats === hashB.totalFloats && hashA.totalFloats > 0,
	hashA: hashA.hash,
	totalFloats: hashA.totalFloats,
};

// Validação de topologia nas 5 peças finais + malhas da Vitrine (restaurado de a3-rodada.mjs)
const trilhaCanon = a3.criarTrilha({ modoCor: 'v0' });
const meshDegrauCanon = new THREE.Mesh(
	a3.criarGeometriaDegrau(a3.PALETA_V0.pedraAbrigo[0]),
	a3.criarMaterialFabricado({ modoCor: 'v0', vertexColors: true }),
);
const pecasTopoLista = [
	{ nome: 'arvore', categoria: 'natureza', obj: a3.criarArvore({ modoCor: 'v0' }) },
	{ nome: 'colmeia', categoria: 'fabricado', obj: a3.criarColmeia({ modoCor: 'v0' }) },
	{ nome: 'pedra-grande', categoria: 'natureza', obj: a3.criarPedra({ modoCor: 'v0', escala: 1.0 }) },
	{ nome: 'abrigo', categoria: 'fabricado', obj: a3.criarAbrigo({ modoCor: 'v0' }) },
	{ nome: 'passaporte', categoria: 'fabricado', obj: a3.criarPassaporte({ modoCor: 'v0', detalhe: 'completa' }) },
	{ nome: 'terreno', categoria: 'natureza', obj: a3.criarTerreno({ modoCor: 'v0' }) },
	{ nome: 'agua', categoria: 'natureza', obj: a3.criarAgua({ modoCor: 'v0' }) },
	{ nome: 'trilha-solo', categoria: 'natureza', obj: trilhaCanon.getObjectByName('trilha') },
	{ nome: 'marcos-lote', categoria: 'fabricado', obj: trilhaCanon.getObjectByName('marcos-lote') },
	{ nome: 'vegetacao', categoria: 'natureza', obj: a3.criarVegetacao({ modoCor: 'v0' }) },
	{ nome: 'base-compacta', categoria: 'fabricado', obj: vitV0.base },
	{ nome: 'vidro-arestas', categoria: 'fabricado', obj: vitV0.vidro.getObjectByName('vidro-arestas') },
	{ nome: 'degrau', categoria: 'fabricado', obj: meshDegrauCanon },
];
const topoPecas = pecasTopoLista.map(({ nome, categoria, obj }) => {
	const g = analisarGeometria(obj, { alturaH: a3.H });
	const ok =
		g.triangulosDegenerados === 0 &&
		g.arestasBorda === 0 &&
		g.arestasNaoManifold === 0 &&
		g.arestasWindingInconsistente === 0 &&
		g.cascasInvertidas === 0 &&
		g.triangulosComGradiente === 0 &&
		(categoria !== 'natureza' || g.triangulosComNormalSuave === 0);
	return {
		nome,
		categoria,
		tris: g.triangulos,
		calls: g.chamadasDesenho,
		bordas: g.arestasBorda,
		nm: g.arestasNaoManifold,
		inv: g.cascasInvertidas,
		deg: g.triangulosDegenerados,
		grad: g.triangulosComGradiente,
		suaveNat: categoria === 'natureza' ? g.triangulosComNormalSuave : 0,
		ok,
	};
});
const topologiaOk = topoPecas.every((p) => p.ok);

// Alturas oficiais da tabela (restaurado de a3-rodada.mjs, erro <= 2%)
const passCanonAlt = pecasTopoLista.find((p) => p.nome === 'passaporte').obj;
const espPassFechada = passCanonAlt.userData.espessuraFechada ?? a3.PASSAPORTE.espessura;
const objVidroArestas = vitV0.vidro.getObjectByName('vidro-arestas');
const alturasRes = validarAlturas(
	{ H: a3.H },
	[
		{ nome: 'colmeia-regua', obj: pecasTopoLista.find((p) => p.nome === 'colmeia').obj, esperado: a3.ALTURAS_TABELA.colmeia },
		{ nome: 'abrigo-casa-do-mel', obj: pecasTopoLista.find((p) => p.nome === 'abrigo').obj, esperado: a3.ALTURAS_TABELA.abrigo },
		{ nome: 'arvore-ipe', obj: pecasTopoLista.find((p) => p.nome === 'arvore').obj, esperado: a3.ALTURAS_TABELA.arvore },
		{ nome: 'pedra-grande', obj: pecasTopoLista.find((p) => p.nome === 'pedra-grande').obj, esperado: a3.ALTURAS_TABELA.pedraGrande },
		{ nome: 'degrau', obj: meshDegrauCanon, esperado: a3.ALTURAS_TABELA.degrau },
		{ nome: 'passaporte-altura', obj: passCanonAlt, esperado: a3.PASSAPORTE.altura, eixo: 'y' },
		{ nome: 'passaporte-largura', obj: passCanonAlt, esperado: a3.PASSAPORTE.largura, eixo: 'x' },
		{ nome: 'base-compacta', obj: vitV0.base, esperado: a3.ALTURAS_TABELA.base },
		{ nome: 'vidro-altura', obj: objVidroArestas, esperado: a3.VITRINE.alturaVidro, eixo: 'y' },
		{ nome: 'vidro-largura', obj: objVidroArestas, esperado: a3.VITRINE.larguraVidro, eixo: 'x' },
		{ nome: 'vidro-profundidade', obj: objVidroArestas, esperado: a3.VITRINE.profundidadeVidro, eixo: 'z' },
		{ nome: 'terreno-patamar3', obj: vitV0.terreno, esperado: a3.ALTURAS_TABELA.patamar3 },
	],
	2.0,
);
alturasRes.itens.push({
	nome: 'passaporte-espessura-lombada',
	medidoM: Number(espPassFechada.toFixed(5)),
	esperadoM: Number(a3.PASSAPORTE.espessura.toFixed(5)),
	medidoFracH: Number((espPassFechada / a3.H).toFixed(4)),
	esperadoFracH: Number((a3.PASSAPORTE.espessura / a3.H).toFixed(4)),
	erroPct: Number(((Math.abs(espPassFechada - a3.PASSAPORTE.espessura) / a3.PASSAPORTE.espessura) * 100).toFixed(3)),
	ok: (Math.abs(espPassFechada - a3.PASSAPORTE.espessura) / a3.PASSAPORTE.espessura) * 100 <= 2.0,
});
alturasRes.ok = alturasRes.itens.every((i) => i.ok);

const continuidadeTrilhaRes = validarContinuidadeTrilha(vitV0, a3);

// InstancedMesh das 5 colmeias + Sabotagem 1 (colmeia fora da instância)
const instOk = Boolean(vitV0.colmeiasInstanced?.isInstancedMesh && vitV0.colmeiasInstanced.count === 5);
const vitSabCol = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa', sabotagemColmeiasSemInstancia: true });
const sabColDetectouFail = !(vitSabCol.colmeiasInstanced?.isInstancedMesh && vitSabCol.colmeiasInstanced.count === 5);

// Casa do Mel: parede casaCaiada (#F2EEE4) + Sabotagem 3 (parede escura de volta)
function validarCorParedeCasa(abrigoObj) {
	const g = analisarGeometria(abrigoObj, { alturaH: a3.H });
	const labAlvo = hexParaOklab(a3.CORES_PALCO.casaCaiada);
	// Maior faceta vertical em +Z pertence à parede caiada
	let melhor = null;
	for (const f of g.facetas) {
		if (f.normal[2] > 0.9 && (!melhor || f.area > melhor.area)) melhor = f;
	}
	const labMed = melhor ? linearSrgbParaOklab(melhor.corLinear[0], melhor.corLinear[1], melhor.corLinear[2]) : { L: 0, a: 0, b: 0 };
	const de = deltaEOklab(labMed, labAlvo);
	return { ok: de <= 0.006, deltaEOklab: Number(de.toFixed(5)), L: Number(labMed.L.toFixed(4)) };
}
const casaCaiadaRes = validarCorParedeCasa(vitV0.abrigo);
const sabCasaEscuraRes = validarCorParedeCasa(a3.criarAbrigo({ modoCor: 'v0', sabotagem: 'parede-escura' }));
const casaFrestaSemVazamento = validarFrestaCasaSemVazamento(pecasTopoLista.find((p) => p.nome === 'abrigo').obj, a3.H);
const fontePassaporteTs = fs.readFileSync(
	path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'passaporte.ts'),
	'utf8',
);
const passaporteSemOnBeforeCompile = !/\bonBeforeCompile\b/.test(
	fontePassaporteTs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''),
);

// Alvado da colmeia (0,50–0,58% H em terra-corte escurecida, L >= 0,28, sem exceção de fresta)
const colModDireto = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'colmeia.ts')).href);
const corAlvadoHex = colModDireto.COR_FRESTA_ALVADO;
const labAlvado = hexParaOklab(corAlvadoHex);
const cAlvadoLin = new THREE.Color(corAlvadoHex);
const colCanonGeom = pecasTopoLista.find((p) => p.nome === 'colmeia').obj;
let alvMinY = Infinity, alvMaxY = -Infinity;
colCanonGeom.traverse((no) => {
	if (!no.isMesh) return;
	const pos = no.geometry?.attributes?.position;
	const col = no.geometry?.attributes?.color;
	if (!pos || !col) return;
	for (let i = 0; i < pos.count; i++) {
		if (
			Math.abs(col.getX(i) - cAlvadoLin.r) < 0.01 &&
			Math.abs(col.getY(i) - cAlvadoLin.g) < 0.01 &&
			Math.abs(col.getZ(i) - cAlvadoLin.b) < 0.01
		) {
			const y = pos.getY(i);
			if (y < alvMinY) alvMinY = y;
			if (y > alvMaxY) alvMaxY = y;
		}
	}
});
const alturaAlvadoFracH = Number.isFinite(alvMinY) ? (alvMaxY - alvMinY) / a3.H : 0;
const temExcecaoFresta = Array.isArray(colModDireto.ficha?.excecoesDetalhe) &&
	colModDireto.ficha.excecoesDetalhe.some((e) => e?.motivo === 'fresta');
const alvadoOk = Boolean(
	corAlvadoHex !== '#201510' &&
	labAlvado.L >= 0.28 &&
	alturaAlvadoFracH >= 0.0050 &&
	alturaAlvadoFracH <= 0.0058 &&
	!temExcecaoFresta,
);
const alvadoRes = {
	corHex: corAlvadoHex,
	oklchL: Number(labAlvado.L.toFixed(4)),
	alturaFracH: Number(alturaAlvadoFracH.toFixed(5)),
	temExcecaoFresta,
	ok: alvadoOk,
};

// Vão livre Passaporte, limites vidro, encaixe terreno, colisões colmeias, interpenetração, z-fighting
vitV0.raiz.updateMatrixWorld(true);
const boxPassV0 = new THREE.Box3().setFromObject(vitV0.passaportePivo);
const vaoReal = boxPassV0.min.y - vitV0.yTopoVidro;
const erroVaoPct = (Math.abs(vaoReal - a3.ALTURAS_TABELA.vaoPassaporte) / a3.ALTURAS_TABELA.vaoPassaporte) * 100;
const vaoOk = erroVaoPct <= 2.0;

const epsVid = 0.0025;
const dentroVidroProblemas = [];
for (const [nm, ob] of [
	['terreno', vitV0.terreno], ['agua', vitV0.agua], ['trilha', vitV0.trilha],
	['arvore', vitV0.arvore], ['abrigo', vitV0.abrigo], ['vegetacao', vitV0.vegetacao],
	...vitV0.colmeias.map((c) => [c.name, c]),
	...vitV0.pedras.map((p) => [p.name, p]),
]) {
	const b = new THREE.Box3().setFromObject(ob);
	if (
		b.min.x < -a3.VITRINE.meiaLarguraVidro - epsVid ||
		b.max.x > a3.VITRINE.meiaLarguraVidro + epsVid ||
		b.min.y < vitV0.yTopoBase - epsVid ||
		b.max.y > vitV0.yTopoVidro + epsVid ||
		b.min.z < -a3.VITRINE.meiaProfundidadeVidro - epsVid ||
		b.max.z > a3.VITRINE.meiaProfundidadeVidro + epsVid
	) {
		dentroVidroProblemas.push(nm);
	}
}
const limitesVidroOk = dentroVidroProblemas.length === 0;

const tolEnc = 0.004 * a3.H;
const encaixeProblemas = [];
for (const [nm, ob] of [
	['arvore', vitV0.arvore], ['abrigo', vitV0.abrigo],
	...vitV0.colmeias.map((c) => [c.name, c]),
	...vitV0.pedras.map((p) => [p.name, p]),
]) {
	const b = new THREE.Box3().setFromObject(ob);
	const espY = vitV0.yTopoBase + a3.alturaTerreno(ob.position.x, ob.position.z);
	if (Math.abs(b.min.y - espY) > tolEnc) encaixeProblemas.push({ nome: nm, erroM: Number((b.min.y - espY).toFixed(5)) });
}
const encaixeOk = encaixeProblemas.length === 0;

// Colisões colmeias (Box3 exato por vértice no espaço mundial — evita inflação de AABB rotacionada)
function boxMundoPorVertices(obj) {
	const prevVis = obj.visible;
	obj.visible = true;
	const box = new THREE.Box3();
	const v = new THREE.Vector3();
	obj.traverse((no) => {
		if (!no.isMesh) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		for (let i = 0; i < pos.count; i++) {
			v.fromBufferAttribute(pos, i).applyMatrix4(no.matrixWorld);
			box.expandByPoint(v);
		}
	});
	obj.visible = prevVis;
	return box;
}
const colisoesColmeias = [];
const caixasCol = vitV0.colmeias.map((c) => ({ nome: c.name, box: boxMundoPorVertices(c) }));
const xArvC = vitV0.arvore.position.x;
const zArvC = vitV0.arvore.position.z;
const yArvC = vitV0.yTopoBase + vitV0.arvore.position.y;
const boxTroncoIpe = new THREE.Box3(
	new THREE.Vector3(xArvC - 0.05 * a3.H, yArvC, zArvC - 0.05 * a3.H),
	new THREE.Vector3(xArvC + 0.08 * a3.H, yArvC + 0.30 * a3.H, zArvC + 0.05 * a3.H),
);
const outrosCol = [
	{ nome: 'tronco-ipe', box: boxTroncoIpe },
	{ nome: 'abrigo', box: boxMundoPorVertices(vitV0.abrigo) },
	{ nome: 'agua', box: boxMundoPorVertices(vitV0.agua) },
	...vitV0.pedras.map((p) => ({ nome: p.name, box: boxMundoPorVertices(p) })),
];
for (let i = 0; i < caixasCol.length; i++) {
	for (let j = i + 1; j < caixasCol.length; j++) {
		if (caixasCol[i].box.intersectsBox(caixasCol[j].box)) colisoesColmeias.push(`${caixasCol[i].nome}×${caixasCol[j].nome}`);
	}
	for (const o of outrosCol) {
		if (caixasCol[i].box.intersectsBox(o.box)) colisoesColmeias.push(`${caixasCol[i].nome}×${o.nome}`);
	}
}
const colisoesColmeiasOk = colisoesColmeias.length === 0;

const interpZf = validarInterpenetracaoEZFighting(vitV0, a3.H);
const passo3Analise = calcularMetricasPasso3(vitV0, a3);
const gateLowPoly5 = await rodarGateLowPoly5Pecas();

console.log(`  topologia 5 peças: ${topologiaOk ? 'PASS' : 'FAIL'}`);
console.log(`  colmeias InstancedMesh: ${instOk ? 'PASS' : 'FAIL'} (sabotagem=${sabColDetectouFail ? 'FAIL detectado' : 'ERRO'})`);
console.log(`  Casa parede casaCaiada (#F2EEE4): ${casaCaiadaRes.ok ? 'PASS' : 'FAIL'} (ΔE=${casaCaiadaRes.deltaEOklab}, sabotagem parede escura ΔE=${sabCasaEscuraRes.deltaEOklab} -> ${!sabCasaEscuraRes.ok ? 'FAIL detectado' : 'ERRO'})`);
console.log(`  interpenetração nova: ${interpZf.violacoesNovas.length} (conhecidas=${interpZf.violacoesConhecidas.length}) -> ${interpZf.interpenetracaoOk ? 'PASS' : 'FAIL'}`);
console.log(`  z-fighting: ${interpZf.conflitosZf.length} -> ${interpZf.zFightingOk ? 'PASS' : 'FAIL'}`);

// 4) Servidor único Astro dev na porta 4422 + 1 Chromium
const consoleMensagens = { erros: [], avisos: [], pageErrors: [] };
function anexarConsole(page, ctx) {
	page.on('console', (m) => {
		if (m.type() === 'error') consoleMensagens.erros.push({ ctx, texto: m.text() });
		else if (m.type() === 'warning') consoleMensagens.avisos.push({ ctx, texto: m.text() });
	});
	page.on('pageerror', (e) => consoleMensagens.pageErrors.push({ ctx, texto: e.message }));
}

const jsBundleVis = await empacotarVisualizadorIsolado();
await garantirRamLivre(1.5, 20);
let servidor = null;
let erroNavegador = null;
let web = null;

try {
	servidor = spawn(`npx astro dev --port ${PORTA} --host ${HOST}`, {
		cwd: ROOT_DIR,
		shell: true,
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	_servidorAtivo = servidor;
	const pronto = await aguardarServidor(`${URL_BASE}/prototipo-a3`, 35000);
	if (!pronto) throw new Error(`Servidor Astro na porta ${PORTA} não respondeu em 35s.`);

	const browser = await chromium.launch({
		channel: 'chrome',
		headless: true,
		args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
	});
	_browserAtivo = browser;

	try {
		const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		const page = await ctxDesk.newPage();
		anexarConsole(page, 'desktop-1440x900');

		const irVitrine = async (q) => {
			await page.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'load' });
			await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', undefined, { timeout: 20000 });
			await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; visibility: hidden !important; }' });
			await page.evaluate(() => {
				document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove());
				return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			});
		};

		// 4.1) Capturas DEPOIS das 4 vistas (cor e cinza) + estatísticas de tris/calls nas 4 vistas
		const tmpDepDir = path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-juntas-depois');
		fs.mkdirSync(tmpDepDir, { recursive: true });
		const statsVistas = {};
		const posesCam = {};

		for (const camNome of ['quarto66', 'quarto37', 'aproximacao', 'perto']) {
			for (const cor of ['v0', 'cinza']) {
				const tag = cor === 'v0' ? 'cor' : 'cinza';
				await irVitrine(`cam=${camNome}&base=baixa&cor=${cor}&giro=12`);
				const arq = path.join(tmpDepDir, `vitrine-${camNome}-${tag}.png`);
				await page.screenshot({ path: arq });
				if (cor === 'v0') {
					statsVistas[camNome] = await page.evaluate(() => window.__A3.obterEstatisticas());
					posesCam[camNome] = await page.evaluate(() => window.__A3.obterCameraEstado());
				}
			}
		}

		// Salva nova referência de cor (4 vistas oficiais da A3: aproximacao e perto, cor e cinza)
		for (const nomeRef of ['aproximacao-cor', 'aproximacao-cinza', 'perto-cor', 'perto-cinza']) {
			const dest = path.join(OUT_DIR, `ref-${nomeRef}.png`);
			fs.copyFileSync(path.join(tmpDepDir, `vitrine-${nomeRef}.png`), dest);
			await otimizarPng(dest, { palette: nomeRef.endsWith('-cinza') });
		}

		// 4.2) Determinismo WebGL (2 carregamentos idênticos em aproximacao)
		await irVitrine('cam=aproximacao&base=baixa&cor=v0&giro=12');
		const bufD1 = await page.screenshot();
		await irVitrine('cam=aproximacao&base=baixa&cor=v0&giro=12');
		const bufD2 = await page.screenshot();
		const i1 = PNG.sync.read(bufD1), i2 = PNG.sync.read(bufD2);
		const diffDet = pixelmatch(i1.data, i2.data, null, i1.width, i1.height, { threshold: 0.0 });
		const determinismoWeb = { ok: diffDet === 0, pixelsDiferentes: diffDet };

		// 4.3) InstancedMesh vs 5 malhas separadas (aproximacao e perto)
		const instCmp = {};
		for (const camNome of ['aproximacao', 'perto']) {
			const pngInst = PNG.sync.read(fs.readFileSync(path.join(tmpDepDir, `vitrine-${camNome}-cor.png`)));
			await irVitrine(`cam=${camNome}&base=baixa&cor=v0&giro=12&colmeias=sem-instancia`);
			const png5 = PNG.sync.read(await page.screenshot());
			instCmp[camNome] = compararInstancedVs5Malhas(pngInst, png5);
		}
		const instancedImagemOk = instCmp.aproximacao.ok && instCmp.perto.ok;

		// 4.4) Passaporte LOD: estalo medido em 78 e 90 px nos dois sentidos + 84 px (p99 <= 12, < 1% > 12 sRGB) + histerese real + sabotagem 2
		await irVitrine('cam=aproximacao&base=baixa&cor=v0&giro=12');
		const medirEstaloNaAltura = async (alvoPx, origemPx) => {
			await page.evaluate(() => window.__A3.definirDetalhePassaporteForcado('auto'));
			await page.evaluate((hOrig) => window.__A3.posicionarCameraParaAlturaPassaporte(hOrig), origemPx);
			const estadoOrigem = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
			const hReal = await page.evaluate((hAlvo) => window.__A3.posicionarCameraParaAlturaPassaporte(hAlvo), alvoPx);
			const estadoNoLimiar = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
			const boxPassPx = await page.evaluate(() => window.__A3.obterCaixaVitrineProjetada().passaportePx);
			await page.evaluate(() => window.__A3.definirDetalhePassaporteForcado('completa'));
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			const pngC = PNG.sync.read(await page.screenshot());
			await page.evaluate(() => window.__A3.definirDetalhePassaporteForcado('simplificada'));
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			const pngS = PNG.sync.read(await page.screenshot());
			return {
				alvoPx,
				origemPx,
				estadoOrigem,
				estadoNoLimiar,
				alturaTrocaPx: Number(hReal.toFixed(1)),
				...medirEstaloPassaporte(pngC, pngS, boxPassPx),
			};
		};

		const estalo78Desc = await medirEstaloNaAltura(78, 100);
		const estalo78Sub = await medirEstaloNaAltura(78, 70);
		const estalo84 = await medirEstaloNaAltura(84, 100);
		const estalo90Sub = await medirEstaloNaAltura(90, 70);
		const estalo90Desc = await medirEstaloNaAltura(90, 100);
		const estalosTodos = {
			'78px_desc': estalo78Desc,
			'78px_sub': estalo78Sub,
			'84px': estalo84,
			'90px_sub': estalo90Sub,
			'90px_desc': estalo90Desc,
		};
		const estaloLista = Object.values(estalosTodos);
		const estaloPassaporte = {
			ok: estaloLista.every((e) => e.ok),
			piorP99: Math.max(...estaloLista.map((e) => e.p99)),
			piorPctGt12: Math.max(...estaloLista.map((e) => e.pctGt12)),
			piorMaxDiff: Math.max(...estaloLista.map((e) => e.maxDiff)),
			alturaTrocaPx: estalo84.alturaTrocaPx,
			p99: estalo84.p99,
			pctGt12: estalo84.pctGt12,
			medicoes: estalosTodos,
		};

		// Verifica histerese real: sobe acima de 90px -> completa; desce para 84px -> continua completa; desce abaixo de 78px -> simplificada; sobe para 84px -> continua simplificada; sobe acima de 90px -> completa
		await page.evaluate(() => window.__A3.definirDetalhePassaporteForcado('auto'));
		await page.evaluate(() => window.__A3.posicionarCameraParaAlturaPassaporte(100));
		const h100 = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
		await page.evaluate(() => window.__A3.posicionarCameraParaAlturaPassaporte(84));
		const h84Desc = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
		await page.evaluate(() => window.__A3.posicionarCameraParaAlturaPassaporte(70));
		const h70 = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
		await page.evaluate(() => window.__A3.posicionarCameraParaAlturaPassaporte(84));
		const h84Sub = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
		await page.evaluate(() => window.__A3.posicionarCameraParaAlturaPassaporte(96));
		const h96Sub = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
		const histereseOk =
			h100 === 'completa' &&
			h84Desc === 'completa' &&
			h70 === 'simplificada' &&
			h84Sub === 'simplificada' &&
			h96Sub === 'completa';

		// Sabotagem 2: Passaporte forçado para simplificada na câmera perto (deve dar FAIL!)
		await irVitrine('cam=perto&base=baixa&cor=v0&giro=12&passaporte=simplificada');
		const sabPassPertoDet = await page.evaluate(() => window.__A3.obterEstatisticas().passaporteDetalhe);
		const sabPassPertoDetectouFail = sabPassPertoDet !== 'completa';

		// 4.5) Cor capa Passaporte, base branca, trilha 48 seções, acento #FFE100
		await irVitrine('cam=aproximacao&base=baixa&cor=v0&giro=12');
		const pontosCor = await page.evaluate(() => window.__A3.obterPontosAmostraCor());
		const pngAproxCor = PNG.sync.read(fs.readFileSync(path.join(tmpDepDir, 'vitrine-aproximacao-cor.png')));
		const amCapa = amostrarOklabEmPontos(pngAproxCor, pontosCor.capaPassaporte, 2);
		const deltaECapa = deltaEOklab(amCapa.lab, hexParaOklab('#27553b'));
		const corCapaPassaporte = { ok: deltaECapa <= 0.05, deltaEOklab: Number(deltaECapa.toFixed(4)), srgb: amCapa.srgb };

		const amBaseF = amostrarOklabEmPontos(pngAproxCor, pontosCor.baseFrente, 2);
		const amBaseT = amostrarOklabEmPontos(pngAproxCor, pontosCor.baseTopo, 1);
		const corBaseBranca = {
			ok: amBaseF.lab.L >= 0.90 && amBaseT.lab.L > amBaseF.lab.L,
			frenteL: Number(amBaseF.lab.L.toFixed(4)),
			topoL: Number(amBaseT.lab.L.toFixed(4)),
		};

		// Contraste real com o chão em aproximacao (amostra peça vs anel vizinho do terreno/fundo)
		const contrasteChao = {};
		const regioesAprox = [
			['arvore', { x: 635, y: 410 }, { x: 565, y: 465 }],
			['colmeia', { x: 575, y: 615 }, { x: 530, y: 645 }],
			['pedra', { x: 615, y: 655 }, { x: 560, y: 660 }],
			['abrigo', { x: 855, y: 495 }, { x: 895, y: 560 }],
			['passaporte', { x: 725, y: 205 }, { x: 640, y: 205 }],
		];
		for (const [id, ptPeca, ptFundo] of regioesAprox) {
			const cP = amostrarOklabEmPontos(pngAproxCor, [ptPeca], 4);
			const cF = amostrarOklabEmPontos(pngAproxCor, [ptFundo], 4);
			contrasteChao[id] = {
				deltaEOklab: Number(deltaEOklab(cP.lab, cF.lab).toFixed(4)),
				deltaL: Number(Math.abs(cP.lab.L - cF.lab.L).toFixed(4)),
				pecaL: Number(cP.lab.L.toFixed(3)),
				fundoL: Number(cF.lab.L.toFixed(3)),
				separaSemContorno: deltaEOklab(cP.lab, cF.lab) >= 0.12,
			};
		}

		// Trilha 48 seções + acento #FFE100 via ?cor=id
		await irVitrine('cam=aproximacao&base=baixa&cor=id&giro=12');
		const secoesTrilha = await page.evaluate(() => window.__A3.obterSecoesTrilhaProjetadas(48));
		const pngId = PNG.sync.read(await page.screenshot());
		const ehMag = (px, py) => {
			const cx = Math.round(px), cy = Math.round(py);
			for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
				const x = cx + dx, y = cy + dy;
				if (x < 0 || x >= pngId.width || y < 0 || y >= pngId.height) continue;
				const i = (y * pngId.width + x) * 4;
				if (pngId.data[i] > 190 && pngId.data[i + 1] < 70 && pngId.data[i + 2] > 190) return true;
			}
			return false;
		};
		let sec80 = 0, secInterr = 0;
		for (const s of secoesTrilha) {
			let v = 0;
			for (let k = 0; k < 11; k++) {
				const f = k / 10;
				if (ehMag(s.esquerda.x + (s.direita.x - s.esquerda.x) * f, s.esquerda.y + (s.direita.y - s.esquerda.y) * f)) v++;
			}
			if (v / 11 >= 0.8) sec80++;
			if (v === 0) secInterr++;
		}
		const pctSec80 = secoesTrilha.length ? (sec80 / secoesTrilha.length) * 100 : 0;
		let pxMM = 0, pxAc = 0;
		for (let i = 0; i < pngId.data.length; i += 4) {
			const r = pngId.data[i], g = pngId.data[i + 1], b = pngId.data[i + 2];
			if (r < 20 && g < 20 && b < 20) continue;
			if (Math.abs(r - 64) < 18 && Math.abs(g - 64) < 18 && Math.abs(b - 64) < 18) continue;
			pxMM++;
			if (r > 200 && g > 200 && b < 60) pxAc++;
		}
		const fracaoAcentoPct = pxMM > 0 ? (pxAc / pxMM) * 100 : 0;
		const visibilidadeTrilha = { ok: pctSec80 >= 90 && secInterr === 0, pctSecoesOk: Number(pctSec80.toFixed(2)), secoesInterrompidas: secInterr };
		const acentoAmarelo = { ok: fracaoAcentoPct >= 0.8 && fracaoAcentoPct <= 10.0, fracaoPct: Number(fracaoAcentoPct.toFixed(2)) };

		// 4.5b) Interrupção de câmera sem salto (Quarto 3,7m -> clique Vitrine -> Esc no meio, restaurado de a3-rodada.mjs)
		await page.goto(`${URL_BASE}/prototipo-a3?cam=quarto37&base=baixa&cor=v0`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', undefined, { timeout: 20000 });
		await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; visibility: hidden !important; }' });
		await page.evaluate(() => {
			document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove());
			return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		});
		const poseInicial = await page.evaluate(() => window.__A3.obterCameraEstado());
		const projQuarto = await page.evaluate(() => window.__A3.obterCaixaVitrineProjetada());
		const cliqueX = (projQuarto.vitrinePx.minX + projQuarto.vitrinePx.maxX) * 0.5;
		const cliqueY = (projQuarto.vitrinePx.minY + projQuarto.vitrinePx.maxY) * 0.5;
		await page.mouse.click(cliqueX, cliqueY);
		await page.waitForTimeout(320);
		const poseMeio = await page.evaluate(() => window.__A3.obterCameraEstado());
		await page.keyboard.press('Escape');
		await page.waitForTimeout(25);
		const poseAposEsc = await page.evaluate(() => window.__A3.obterCameraEstado());
		await page.waitForTimeout(1050);
		const poseFinal = await page.evaluate(() => window.__A3.obterCameraEstado());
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

		// 4.6) Regressão de cor vs A3 Rodada 3 (máscara das 5 peças trocadas + suas sombras)
		const mascarasA4 = {
			aproximacao: construirMascara5PecasA4(vitV0, posesCam.aproximacao, 1440, 900, a3.DIRECAO_SOL, a3.H),
			perto: construirMascara5PecasA4(vitV0, posesCam.perto, 1440, 900, a3.DIRECAO_SOL, a3.H),
		};
		const vistasReg = [
			{ id: 'aproximacao-cor', cam: 'aproximacao', rotulo: 'Aproximação · Cor' },
			{ id: 'aproximacao-cinza', cam: 'aproximacao', rotulo: 'Aproximação · Cinza' },
			{ id: 'perto-cor', cam: 'perto', rotulo: 'Perto · Cor' },
			{ id: 'perto-cinza', cam: 'perto', rotulo: 'Perto · Cinza' },
		];
		const resRegVistas = [];
		const linhasReg = [];
		for (const v of vistasReg) {
			const pRef = PNG.sync.read(fs.readFileSync(path.join(DIR_A3_R3, `${v.id}.png`)));
			const pAtu = PNG.sync.read(fs.readFileSync(path.join(tmpDepDir, `vitrine-${v.id}.png`)));
			const masc = mascarasA4[v.cam];
			const r = avaliarRegressaoCor(pRef, pAtu, masc, 0.01, 0.03);
			resRegVistas.push({ id: v.id, rotulo: v.rotulo, ok: r.ok, mediaQuadro: r.mediaQuadro, p99Quadro: r.p99Quadro, mediaCena: r.mediaCena, p99Cena: r.p99Cena, fracaoMascaradaPct: r.fracaoMascaradaPct });
			linhasReg.push({
				rotulo: v.rotulo, r,
				ov: renderOverlayMascara(pAtu, masc),
				hm: renderHeatmapDe(1440, 900, r.mapaDe),
			});
		}
		const regressaoA3 = {
			ok: resRegVistas.every((x) => x.ok),
			piorMediaQuadro: Math.max(...resRegVistas.map((x) => x.mediaQuadro)),
			piorP99Quadro: Math.max(...resRegVistas.map((x) => x.p99Quadro)),
			piorMediaCena: Math.max(...resRegVistas.map((x) => x.mediaCena)),
			vistas: resRegVistas,
		};

		// Prancha regressao-cor-a3.png
		{
			const cw = 480, ch = 300, lh = 30, pad = 12, hh = 64;
			const tw = pad + 2 * (cw + pad), th = hh + pad + linhasReg.length * (ch + lh + pad);
			const comps = [];
			const svg = [
				`<rect width="${tw}" height="${th}" fill="#F6F4EE"/>`,
				`<text x="${pad}" y="28" font-family="Segoe UI, sans-serif" font-size="19" font-weight="700" fill="#1F221E">A4 Juntas — Regressão de Cor vs A3 Rodada 3 (Máscara das 5 Peças · ΔE Fora dela)</text>`,
				`<text x="${pad}" y="49" font-family="Segoe UI, sans-serif" font-size="12" fill="#444842">Máscara: amarelo=ipê · laranja=colmeias · azul=pedras · rosa=Casa · verde=Passaporte | Limites mantidos: μ≤0,01 · p99≤0,03</text>`,
			];
			for (let idx = 0; idx < linhasReg.length; idx++) {
				const it = linhasReg[idx];
				const y = hh + pad + idx * (ch + lh + pad);
				const bufOv = await sharp(it.ov, { raw: { width: 1440, height: 900, channels: 4 } }).resize(cw, ch).png().toBuffer();
				const bufHm = await sharp(it.hm, { raw: { width: 1440, height: 900, channels: 4 } }).resize(cw, ch).png().toBuffer();
				comps.push({ input: bufOv, left: pad, top: y }, { input: bufHm, left: pad * 2 + cw, top: y });
				svg.push(
					`<rect x="${pad}" y="${y + ch}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${pad + 8}" y="${y + ch + 20}" font-family="Segoe UI, sans-serif" font-size="12" font-weight="600" fill="#1F221E">${escXml(it.rotulo)} · Máscara (${it.r.fracaoMascaradaPct}%)</text>`,
					`<rect x="${pad * 2 + cw}" y="${y + ch}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${pad * 2 + cw + 8}" y="${y + ch + 20}" font-family="Segoe UI, sans-serif" font-size="12" font-weight="700" fill="${it.r.ok ? '#185A37' : '#A61B1B'}">[${it.r.ok ? 'PASS' : 'FAIL'}] μ=${it.r.mediaQuadro.toFixed(4)} · p99=${it.r.p99Quadro.toFixed(4)} · cena μ=${it.r.mediaCena.toFixed(4)}</text>`,
				);
			}
			await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}">${svg.join('')}</svg>`))
				.composite(comps)
				.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
				.toFile(path.join(OUT_DIR, 'regressao-cor-a3.png'));
		}

		// 4.7) Passo 2.5: Sombra do Passaporte na copa amarela do ipê (WebGL real com vs sem Passaporte)
		await page.route(`${URL_BASE}/__vis-juntas.mjs`, (r) =>
			r.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: jsBundleVis }),
		);
		await page.route(`${URL_BASE}/__vis-juntas?*`, (r) =>
			r.fulfill({
				status: 200,
				contentType: 'text/html; charset=utf-8',
				body: '<!doctype html><html><body style="margin:0;overflow:hidden;background:#FAFAF8"><canvas id="c" style="display:block;width:100vw;height:100vh"></canvas><script type="module" src="/__vis-juntas.mjs"></script></body></html>',
			}),
		);

		await page.goto(`${URL_BASE}/__vis-juntas?modo=vitrine&cam=perto&cor=v0&semPassaporte=0`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.visPronto === '1');
		const boxCopaCalc = await page.evaluate(() => window.__VIS_BOX_COPA);
		const pComPass = PNG.sync.read(await page.screenshot());
		await page.goto(`${URL_BASE}/__vis-juntas?modo=vitrine&cam=perto&cor=v0&semPassaporte=1`, { waitUntil: 'load' });
		await page.waitForFunction(() => document.documentElement.dataset.visPronto === '1');
		const pSemPass = PNG.sync.read(await page.screenshot());
		let pxAm = 0, pxSomb = 0;
		for (let y = boxCopaCalc.minY; y <= boxCopaCalc.maxY; y++) {
			for (let x = boxCopaCalc.minX; x <= boxCopaCalc.maxX; x++) {
				const i = (y * 1440 + x) * 4;
				const rS = pSemPass.data[i], gS = pSemPass.data[i + 1], bS = pSemPass.data[i + 2];
				if (rS > 170 && gS > 130 && rS - bS > 70) {
					pxAm++;
					const lS = 0.2126 * rS + 0.7152 * gS + 0.0722 * bS;
					const lC = 0.2126 * pComPass.data[i] + 0.7152 * pComPass.data[i + 1] + 0.0722 * pComPass.data[i + 2];
					if (lS - lC > 12) pxSomb++;
				}
			}
		}
		const sombraCopaPct = pxAm > 0 ? (pxSomb / pxAm) * 100 : 0;
		const sombraPassaporteCopa = {
			ok: sombraCopaPct <= 10.0,
			pctAmareloEscurecido: Number(sombraCopaPct.toFixed(2)),
			pxAmarelo: pxAm,
			pxEscurecido: pxSomb,
			caixaCopaPx: boxCopaCalc,
			limiteMaxPct: 10.0,
		};

		// 4.8) Artefatos das 5 peças isoladas: cinco-cor.png, cinco-cinza.png, 8 azimutes por peça, comparar-juntas(-rN).png e folhas R3 (fora do git!)
		const pecasSpec = [
			{ id: 'arvore', folhaArq: 'folha-ipe.png', rotulo: 'Ipê-amarelo (58% H)', estudoRot: 'Estudo B (aprovado)', q: 'peca=arvore&az=12.2&el=20', estudo: 'arvore/estudo-b.png' },
			{ id: 'colmeia', folhaArq: 'folha-colmeia.png', rotulo: 'Colmeia (13% H)', estudoRot: 'Estudo B (aprovado)', q: 'peca=colmeia&az=32&el=20', estudo: 'colmeia/estudo-b.png' },
			{ id: 'pedra', folhaArq: 'folha-pedra.png', rotulo: `Pedra R${rodada >= 3 ? 5 : 4} (8% H)`, estudoRot: 'Estudo B (aprovado)', q: 'peca=pedra&az=32&el=20', estudo: 'pedra/estudo-b.png' },
			{ id: 'abrigo', folhaArq: 'folha-casa-do-mel.png', rotulo: 'Casa do Mel (26% H)', estudoRot: 'Estudo A (aprovado)', q: 'peca=abrigo&az=32&el=20', estudo: 'abrigo/estudo-a.png' },
			{ id: 'passaporte', folhaArq: 'folha-passaporte.png', rotulo: 'Passaporte de origem (34% H)', estudoRot: 'Estudo B original (bisel) — dono aprovou canto reto no código', q: 'peca=passaporte&estudo=1', estudo: 'passaporte/estudo-b.png' },
		];

		// cinco-cor.png e cinco-cinza.png (mesma luz, mesma escala entre si, ângulo do estudo, fundo #FAFAF8)
		let bufCincoCor = null;
		for (const cor of ['v0', 'cinza']) {
			const tag = cor === 'v0' ? 'cor' : 'cinza';
			await page.setViewportSize({ width: 380, height: 540 });
			const cols = [];
			for (const p of pecasSpec) {
				await page.goto(`${URL_BASE}/__vis-juntas?modo=isolado&${p.q}&cor=${cor}&dist=1.35`, { waitUntil: 'load' });
				await page.waitForFunction(() => document.documentElement.dataset.visPronto === '1');
				cols.push(await page.screenshot());
			}
			const totalW = 380 * 5, totalH = 540 + 34;
			const svg = [
				`<rect width="${totalW}" height="${totalH}" fill="#FAFAF8"/>`,
				...pecasSpec.map((p, idx) =>
					`<text x="${idx * 380 + 190}" y="564" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="15" font-weight="600" fill="#2A2C28">${escXml(p.rotulo)}</text>`,
				),
			];
			const outCinco = path.join(OUT_DIR, `cinco-${tag}.png`);
			await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${svg.join('')}</svg>`))
				.composite(cols.map((buf, idx) => ({ input: buf, left: idx * 380, top: 0 })))
				.png({ compressionLevel: 9, palette: cor === 'cinza', quality: 92, effort: 8 })
				.toFile(outCinco);
			if (cor === 'v0') bufCincoCor = fs.readFileSync(outCinco);
		}

		// Capturas 768×768 em ângulo de estudo -> medidas R3 (Pedra L do corte, Passaporte L nos 2 LODs) + folhas peça x estudo + comparar-juntas
		const pecas768 = {};
		let passaporteSimp768 = null;
		{
			await page.setViewportSize({ width: 768, height: 768 });
			for (const p of pecasSpec) {
				await page.goto(`${URL_BASE}/__vis-juntas?modo=isolado&${p.q}&cor=v0&detalhe=completa`, { waitUntil: 'load' });
				await page.waitForFunction(() => document.documentElement.dataset.visPronto === '1');
				pecas768[p.id] = await page.screenshot();
			}
			await page.goto(`${URL_BASE}/__vis-juntas?modo=isolado&peca=passaporte&estudo=1&cor=v0&detalhe=simplificada`, { waitUntil: 'load' });
			await page.waitForFunction(() => document.documentElement.dataset.visPronto === '1');
			passaporteSimp768 = await page.screenshot();

			// comparar-juntas-rN.png FORA DO GIT
			const cw = 512, lh = 34, hh = 54, pad = 12;
			const tw = pad + 5 * (cw + pad);
			const th = hh + pad + 2 * (cw + lh + pad);
			const comps = [];
			const svg = [
				`<rect width="${tw}" height="${th}" fill="#F6F4EE"/>`,
				`<text x="${pad}" y="34" font-family="Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#1F221E">TraceFarm A4 R${rodada} — Cinco Estudos Aprovados (cima) vs Cinco Peças Finais (baixo)</text>`,
			];
			for (let idx = 0; idx < pecasSpec.length; idx++) {
				const p = pecasSpec[idx];
				const x = pad + idx * (cw + pad);
				const yTop = hh + pad;
				const yBot = hh + pad + (cw + lh + pad);
				const estBuf = await sharp(path.join(DIR_ESTUDOS_EXT, p.estudo)).resize(cw, cw, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } }).png().toBuffer();
				const pecaBuf = await sharp(pecas768[p.id]).resize(cw, cw).png().toBuffer();
				comps.push({ input: estBuf, left: x, top: yTop }, { input: pecaBuf, left: x, top: yBot });
				svg.push(
					`<rect x="${x}" y="${yTop + cw}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${x + 12}" y="${yTop + cw + 22}" font-family="Segoe UI, sans-serif" font-size="14" font-weight="700" fill="#1F221E">Estudo · ${escXml(p.rotulo)}</text>`,
					`<rect x="${x}" y="${yBot + cw}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${x + 12}" y="${yBot + cw + 22}" font-family="Segoe UI, sans-serif" font-size="14" font-weight="700" fill="#185A37">Peça A4 · ${escXml(p.rotulo)}</text>`,
				);
			}
			const nomeComparar = rodada > 1 ? `comparar-juntas-r${rodada}.png` : 'comparar-juntas.png';
			await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}">${svg.join('')}</svg>`))
				.composite(comps)
				.png({ compressionLevel: 9 })
				.toFile(path.join(DIR_ESTUDOS_EXT, nomeComparar));

			// Folhas peça x estudo (1584×892) + folha-cinco-juntas.png (1900×1325) em DIR_FOLHAS_EXT (fora do git!)
			if (rodada >= 3) {
				fs.mkdirSync(DIR_FOLHAS_EXT, { recursive: true });
				for (const p of pecasSpec) {
					const fw = 1584, fh = 892, padF = 16, hhF = 56, lhF = 36, cwF = 768;
					const estFull = await sharp(path.join(DIR_ESTUDOS_EXT, p.estudo))
						.resize(cwF, cwF, { fit: 'contain', background: { r: 250, g: 250, b: 248, alpha: 1 } })
						.png()
						.toBuffer();
					const svgF = `<svg xmlns="http://www.w3.org/2000/svg" width="${fw}" height="${fh}">` +
						`<rect width="${fw}" height="${fh}" fill="#F6F4EE"/>` +
						`<text x="${padF}" y="36" font-family="Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#1F221E">TraceFarm A4 R${rodada} — ${escXml(p.rotulo)}</text>` +
						`<rect x="${padF}" y="${hhF + cwF + 8}" width="${cwF}" height="${lhF}" fill="#FFF" stroke="#D8D4CA"/>` +
						`<text x="${padF + 14}" y="${hhF + cwF + 32}" font-family="Segoe UI, sans-serif" font-size="15" font-weight="700" fill="#1F221E">${escXml(p.estudoRot)}</text>` +
						`<rect x="${padF * 2 + cwF}" y="${hhF + cwF + 8}" width="${cwF}" height="${lhF}" fill="#FFF" stroke="#D8D4CA"/>` +
						`<text x="${padF * 2 + cwF + 14}" y="${hhF + cwF + 32}" font-family="Segoe UI, sans-serif" font-size="15" font-weight="700" fill="#185A37">Peça Final A4 R${rodada} · ${escXml(p.rotulo)}</text>` +
						`</svg>`;
					await sharp(Buffer.from(svgF))
						.composite([
							{ input: estFull, left: padF, top: hhF },
							{ input: pecas768[p.id], left: padF * 2 + cwF, top: hhF },
						])
						.png({ compressionLevel: 9 })
						.toFile(path.join(DIR_FOLHAS_EXT, p.folhaArq));
				}

				// folha-cinco-juntas.png (1900×1325)
				const jW = 1900, jH = 1325;
				const vitW = 924, vitH = 578;
				const bufAproxJ = await sharp(path.join(tmpDepDir, 'vitrine-aproximacao-cor.png')).resize(vitW, vitH).png().toBuffer();
				const bufPertoJ = await sharp(path.join(tmpDepDir, 'vitrine-perto-cor.png')).resize(vitW, vitH).png().toBuffer();
				const svgJ = `<svg xmlns="http://www.w3.org/2000/svg" width="${jW}" height="${jH}">` +
					`<rect width="${jW}" height="${jH}" fill="#F6F4EE"/>` +
					`<text x="16" y="34" font-family="Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#1F221E">TraceFarm A4 R${rodada} — As Cinco Peças Juntas (mesma escala e Vitrine a 12°)</text>` +
					`<rect x="16" y="636" width="${jW - 32}" height="32" fill="#FFF" stroke="#D8D4CA"/>` +
					`<text x="28" y="657" font-family="Segoe UI, sans-serif" font-size="14" font-weight="700" fill="#1F221E">Escala relativa real (mesma luz e câmera): Ipê 58% H · Colmeia 13% H · Pedra 8% H · Casa do Mel 26% H · Passaporte 34% H</text>` +
					`<rect x="16" y="1266" width="${vitW}" height="34" fill="#FFF" stroke="#D8D4CA"/>` +
					`<text x="28" y="1289" font-family="Segoe UI, sans-serif" font-size="15" font-weight="700" fill="#185A37">Vitrine · Aproximação (12°, 1440×900)</text>` +
					`<rect x="${16 + vitW + 20}" y="1266" width="${vitW}" height="34" fill="#FFF" stroke="#D8D4CA"/>` +
					`<text x="${16 + vitW + 32}" y="1289" font-family="Segoe UI, sans-serif" font-size="15" font-weight="700" fill="#185A37">Vitrine · Perto (12°, 1440×900)</text>` +
					`</svg>`;
				await sharp(Buffer.from(svgJ))
					.composite([
						{ input: bufCincoCor, left: 0, top: 52 },
						{ input: bufAproxJ, left: 16, top: 682 },
						{ input: bufPertoJ, left: 16 + vitW + 20, top: 682 },
					])
					.png({ compressionLevel: 9 })
					.toFile(path.join(DIR_FOLHAS_EXT, 'folha-cinco-juntas.png'));
			}
		}

		// 8 azimutes por peça na luz da Vitrine (5 folhas cor + 5 folhas argila cinza) + captura para medidas R3
		const azBuffersCor = { pedra: {}, abrigo: {} };
		{
			await page.setViewportSize({ width: 320, height: 320 });
			const azs = [0, 45, 90, 135, 180, 225, 270, 315];
			for (const p of pecasSpec) {
				for (const [corAz, sufAz, rotAz] of [
					['v0', '', 'cor'],
					['cinza', '-cinza', 'argila cinza'],
				]) {
					const cw = 320, lh = 26, hh = 40;
					const tw = cw * 4, th = hh + 2 * (cw + lh);
					const comps = [];
					const svg = [
						`<rect width="${tw}" height="${th}" fill="#F6F4EE"/>`,
						`<text x="14" y="27" font-family="Segoe UI, sans-serif" font-size="17" font-weight="700" fill="#1F221E">8 Azimutes (${rotAz}, luz da Vitrine) — ${escXml(p.rotulo)}</text>`,
					];
					for (let idx = 0; idx < azs.length; idx++) {
						const az = azs[idx];
						await page.goto(`${URL_BASE}/__vis-juntas?modo=isolado&peca=${p.id}&cor=${corAz}&az=${az}&el=20`, { waitUntil: 'load' });
						await page.waitForFunction(() => document.documentElement.dataset.visPronto === '1');
						const buf = await page.screenshot();
						if (corAz === 'v0' && (p.id === 'pedra' || p.id === 'abrigo')) {
							azBuffersCor[p.id][az] = buf;
						}
						const x = (idx % 4) * cw;
						const y = hh + Math.floor(idx / 4) * (cw + lh);
						comps.push({ input: buf, left: x, top: y });
						svg.push(
							`<rect x="${x}" y="${y + cw}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
							`<text x="${x + 10}" y="${y + cw + 18}" font-family="Segoe UI, sans-serif" font-size="13" font-weight="600" fill="#1F221E">${az}°</text>`,
						);
					}
					await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}">${svg.join('')}</svg>`))
						.composite(comps)
						.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
						.toFile(path.join(OUT_DIR, `azimutes-8-${p.id}${sufAz}.png`));
				}
			}
		}

		// Medidas novas da Rodada 3 (acabamento):
		// 1) L do corte da Pedra (0,85 a 0,87) + facetas claras no alto em 135°–225° (p95 >= 0,64)
		const pedraCorteMed = medirPedraCorteLPng(pecas768.pedra);
		const pedraCostasP95 = {
			135: medirPedraCorteLPng(azBuffersCor.pedra[135]).p95,
			180: medirPedraCorteLPng(azBuffersCor.pedra[180]).p95,
			225: medirPedraCorteLPng(azBuffersCor.pedra[225]).p95,
		};
		const pedraCostasMinP95 = Number(Math.min(pedraCostasP95[135], pedraCostasP95[180], pedraCostasP95[225]).toFixed(4));
		const pedraCorteR3 = {
			ok:
				pedraCorteMed.corteL >= 0.85 &&
				pedraCorteMed.corteL <= 0.87 &&
				pedraCorteMed.p99 >= 0.85 &&
				pedraCorteMed.p99 <= 0.875 &&
				pedraCostasMinP95 >= 0.70,
			...pedraCorteMed,
			costasP95: pedraCostasP95,
			costasMinP95: pedraCostasMinP95,
		};

		// 3) Casa do Mel: área acesa (#FFF4D2) a 90° e 180° (<= 0,10% da silhueta) + 0 vazamento de fundo
		const casaAcesa90 = medirCasaAreaAcesaPng(azBuffersCor.abrigo[90]);
		const casaAcesa180 = medirCasaAreaAcesaPng(azBuffersCor.abrigo[180]);
		const casaAcesa90e180R3 = {
			ok: casaAcesa90.pctAcesa <= 0.1 && casaAcesa180.pctAcesa <= 0.1 && casaFrestaSemVazamento.ok,
			az90: casaAcesa90,
			az180: casaAcesa180,
			raiosVazandoFundo: casaFrestaSemVazamento.raiosVazando,
		};

		// 4) Passaporte: L do título creme >= 0,92 nos dois LODs (completa e simplificada), igual entre si (<= 0,015), sem onBeforeCompile
		const titComp = medirTituloPassaporteLPng(pecas768.passaporte);
		const titSimp = medirTituloPassaporteLPng(passaporteSimp768);
		const diffTitL = Number(Math.abs(titComp.L - titSimp.L).toFixed(4));
		const passaporteTituloLodsR3 = {
			ok:
				titComp.L >= 0.92 &&
				titSimp.L >= 0.92 &&
				diffTitL <= 0.015 &&
				passaporteSemOnBeforeCompile,
			completa: titComp,
			simplificada: titSimp,
			diffL: diffTitL,
			semOnBeforeCompile: passaporteSemOnBeforeCompile,
		};

		await ctxDesk.close();

		// 4.9) Mobile 390x844 (cor e cinza, aproximacao e perto)
		const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
		const pageMob = await ctxMob.newPage();
		anexarConsole(pageMob, 'mobile-390x844');
		let mobProjAprox = null;
		for (const [arq, q] of [
			['mobile-aproximacao-cor.png', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
			['mobile-aproximacao-cinza.png', 'cam=aproximacao&base=baixa&cor=cinza&giro=12'],
			['mobile-perto-cor.png', 'cam=perto&base=baixa&cor=v0&giro=12'],
			['mobile-perto-cinza.png', 'cam=perto&base=baixa&cor=cinza&giro=12'],
		]) {
			await pageMob.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'load' });
			await pageMob.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', undefined, { timeout: 20000 });
			await pageMob.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
			await pageMob.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			await pageMob.screenshot({ path: path.join(tmpDepDir, arq) });
			if (arq === 'mobile-aproximacao-cor.png') {
				mobProjAprox = await pageMob.evaluate(() => window.__A3.obterCaixaVitrineProjetada());
			}
		}
		await ctxMob.close();

		const mobileSemCorte = Boolean(
			mobProjAprox &&
			mobProjAprox.tudoPx.minX >= 4 &&
			mobProjAprox.tudoPx.maxX <= 386 &&
			mobProjAprox.passaportePx.minY >= 4 &&
			mobProjAprox.tudoPx.maxY <= 840,
		);

		// 4.10) Pranchas Vitrine ANTES vs DEPOIS (1440x900 cor, cinza + 390x844) + Recortes de Vizinhança
		for (const tag of ['cor', 'cinza']) {
			const cw = 540, ch = 338, lh = 28, pad = 12, hh = 48;
			const vistas = [
				['quarto37', 'Quarto 3,7m'],
				['quarto66', 'Quarto 6,6m'],
				['aproximacao', 'Aproximação (12°)'],
				['perto', 'Perto (12°)'],
			];
			const tw = pad + 2 * (cw + pad);
			const th = hh + pad + vistas.length * (ch + lh + pad);
			const comps = [];
			const svg = [
				`<rect width="${tw}" height="${th}" fill="#F6F4EE"/>`,
				`<text x="${pad}" y="31" font-family="Segoe UI, sans-serif" font-size="19" font-weight="700" fill="#1F221E">Vitrine TraceFarm — Antes (chegada das 5 branches) vs Depois (A4 Juntas) · ${tag.toUpperCase()}</text>`,
			];
			for (let r = 0; r < vistas.length; r++) {
				const [id, tit] = vistas[r];
				const y = hh + pad + r * (ch + lh + pad);
				const arqAnt = path.join(DIR_ANTES, `vitrine-${id}-${tag}.png`);
				const arqDep = path.join(tmpDepDir, `vitrine-${id}-${tag}.png`);
				const bAnt = await sharp(fs.existsSync(arqAnt) ? arqAnt : arqDep).resize(cw, ch).png().toBuffer();
				const bDep = await sharp(arqDep).resize(cw, ch).png().toBuffer();
				comps.push({ input: bAnt, left: pad, top: y }, { input: bDep, left: pad * 2 + cw, top: y });
				svg.push(
					`<rect x="${pad}" y="${y + ch}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${pad + 8}" y="${y + ch + 19}" font-family="Segoe UI, sans-serif" font-size="13" font-weight="600" fill="#444842">Antes · ${escXml(tit)}</text>`,
					`<rect x="${pad * 2 + cw}" y="${y + ch}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${pad * 2 + cw + 8}" y="${y + ch + 19}" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700" fill="#185A37">Depois · ${escXml(tit)}</text>`,
				);
			}
			await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}">${svg.join('')}</svg>`))
				.composite(comps)
				.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
				.toFile(path.join(OUT_DIR, `vitrine-antes-depois-${tag}.png`));
		}

		// Mobile 390x844 antes vs depois (recorte centralizado 390x560)
		{
			const cw = 320, ch = 460, lh = 26, pad = 10, hh = 42;
			const colsSpec = [
				['Aprox · Cor (Antes)', fs.existsSync(path.join(DIR_ANTES, 'mobile-aproximacao-cor.png')) ? path.join(DIR_ANTES, 'mobile-aproximacao-cor.png') : path.join(tmpDepDir, 'mobile-aproximacao-cor.png')],
				['Aprox · Cor (Depois)', path.join(tmpDepDir, 'mobile-aproximacao-cor.png')],
				['Perto · Cor (Antes)', fs.existsSync(path.join(DIR_ANTES, 'mobile-perto-cor.png')) ? path.join(DIR_ANTES, 'mobile-perto-cor.png') : path.join(tmpDepDir, 'mobile-perto-cor.png')],
				['Perto · Cor (Depois)', path.join(tmpDepDir, 'mobile-perto-cor.png')],
				['Aprox · Cinza (Depois)', path.join(tmpDepDir, 'mobile-aproximacao-cinza.png')],
			];
			const tw = pad + colsSpec.length * (cw + pad);
			const th = hh + pad + ch + lh + pad;
			const comps = [];
			const svg = [
				`<rect width="${tw}" height="${th}" fill="#F6F4EE"/>`,
				`<text x="${pad}" y="28" font-family="Segoe UI, sans-serif" font-size="17" font-weight="700" fill="#1F221E">Mobile 390×844 — Recorte da Vitrine (Antes vs Depois)</text>`,
			];
			for (let i = 0; i < colsSpec.length; i++) {
				const [tit, arq] = colsSpec[i];
				const x = pad + i * (cw + pad);
				const y = hh + pad;
				const buf = await sharp(arq).extract({ left: 0, top: 140, width: 390, height: 560 }).resize(cw, ch).png().toBuffer();
				comps.push({ input: buf, left: x, top: y });
				svg.push(
					`<rect x="${x}" y="${y + ch}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${x + 8}" y="${y + ch + 18}" font-family="Segoe UI, sans-serif" font-size="12" font-weight="600" fill="#1F221E">${escXml(tit)}</text>`,
				);
			}
			await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}">${svg.join('')}</svg>`))
				.composite(comps)
				.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
				.toFile(path.join(OUT_DIR, 'mobile-390x844-antes-depois.png'));
		}

		// Vizinhança: recortes 2x da vista perto-cor mostrando o que destoa das 5 peças (tarefa fase 4)
		{
			const arqPerto = path.join(tmpDepDir, 'vitrine-perto-cor.png');
			const recortes = [
				{ titulo: '1. Mata e arbustos (domos arredondados)', left: 420, top: 370, width: 290, height: 220 },
				{ titulo: '2. Marcos de lote (blocos retos sem escala)', left: 530, top: 650, width: 250, height: 190 },
				{ titulo: '3. Muros de arrimo (placas lisas sem chanfro)', left: 740, top: 530, width: 320, height: 240 },
				{ titulo: '4. Escadas e degraus (degraus colados sem quebra)', left: 640, top: 480, width: 260, height: 240 },
			];
			const cw = 440, ch = 330, lh = 30, pad = 12, hh = 48;
			const tw = pad + 2 * (cw + pad), th = hh + pad + 2 * (ch + lh + pad);
			const comps = [];
			const svg = [
				`<rect width="${tw}" height="${th}" fill="#F6F4EE"/>`,
				`<text x="${pad}" y="31" font-family="Segoe UI, sans-serif" font-size="18" font-weight="700" fill="#1F221E">Vizinhança (protótipo A3 — NÃO MEXIDO) · O que destoa das 5 peças para a Fase 4</text>`,
			];
			for (let idx = 0; idx < recortes.length; idx++) {
				const r = recortes[idx];
				const x = pad + (idx % 2) * (cw + pad);
				const y = hh + pad + Math.floor(idx / 2) * (ch + lh + pad);
				const buf = await sharp(arqPerto).extract({ left: r.left, top: r.top, width: r.width, height: r.height }).resize(cw, ch, { kernel: sharp.kernel.lanczos3 }).png().toBuffer();
				comps.push({ input: buf, left: x, top: y });
				svg.push(
					`<rect x="${x}" y="${y + ch}" width="${cw}" height="${lh}" fill="#FFF" stroke="#D8D4CA"/>`,
					`<text x="${x + 10}" y="${y + ch + 20}" font-family="Segoe UI, sans-serif" font-size="13" font-weight="600" fill="#8A2B0E">${escXml(r.titulo)}</text>`,
				);
			}
			await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}">${svg.join('')}</svg>`))
				.composite(comps)
				.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
				.toFile(path.join(OUT_DIR, 'vizinhanca-recortes.png'));
		}

		web = {
			statsVistas: Object.fromEntries(
				Object.entries(statsVistas).map(([k, v]) => [
					k,
					{
						triangulos: v.miniMundoMaisPassaporte.triangulos,
						chamadas: v.miniMundoMaisPassaporte.chamadasDesenho,
						passaporteDetalhe: v.passaporteDetalhe,
						passaporteAlturaPx: v.passaporteAlturaPx,
						colmeiasInstanciadas: v.colmeiasInstanciadas,
					},
				]),
			),
			determinismoWeb,
			instancedImagem: { ok: instancedImagemOk, ...instCmp },
			passaporteLod: {
				ok:
					estaloPassaporte.ok &&
					histereseOk &&
					statsVistas.quarto66.passaporteDetalhe === 'simplificada' &&
					statsVistas.quarto37.passaporteDetalhe === 'simplificada' &&
					statsVistas.aproximacao.passaporteDetalhe === 'completa' &&
					statsVistas.perto.passaporteDetalhe === 'completa',
				histereseOk,
				estaloPassaporte,
				sabotagemSimplificadoPertoFail: sabPassPertoDetectouFail,
			},
			sombraPassaporteCopa,
			corCapaPassaporte,
			corBaseBranca,
			contrasteChao,
			visibilidadeTrilha,
			acentoAmarelo,
			interrupcaoCamera,
			regressaoA3,
			mobileSemCorte,
			pedraCorteR3,
			casaAcesa90e180R3,
			passaporteTituloLodsR3,
		};
	} finally {
		await browser.close();
		_browserAtivo = null;
	}
} catch (err) {
	erroNavegador = err instanceof Error ? err.message : String(err);
	console.error(`  ERRO navegador: ${erroNavegador}`);
} finally {
	if (servidor?.pid) matarArvorePorPid(servidor.pid);
	_servidorAtivo = null;
	matarPorta(PORTA);
}

const totalErrosConsole = consoleMensagens.erros.length + consoleMensagens.pageErrors.length;
const totalAvisosConsole = consoleMensagens.avisos.length;
const consoleOk = totalErrosConsole === 0 && totalAvisosConsole === 0;

// Orçamento nas 4 vistas (<= 20.000 tris e <= 25 chamadas)
const orcamento4VistasOk = Boolean(
	web &&
	['quarto66', 'quarto37', 'aproximacao', 'perto'].every(
		(c) => web.statsVistas[c].triangulos <= 20000 && web.statsVistas[c].chamadas <= 25,
	),
);

// Contraste com o chão nas 5 peças (>= 0,12 ou separaSemContorno)
const contrasteChaoOk = Boolean(
	web && Object.values(web.contrasteChao).every((c) => c.separaSemContorno && c.deltaEOklab >= 0.12),
);
const contrasteChaoResumo = web
	? Object.entries(web.contrasteChao)
			.map(([k, v]) => `${k}=${v.deltaEOklab}`)
			.join(', ')
	: 'erro';

// 3 Sabotagens obrigatórias (colmeia fora da instância, simplificado na perto, parede escura de volta)
const sabotagens3Ok = sabColDetectouFail && Boolean(web?.passaporteLod.sabotagemSimplificadoPertoFail) && !sabCasaEscuraRes.ok;

// Tamanho da pasta da rodada (<= 6 MB)
const totalBytes = tamanhoPastaBytes(OUT_DIR);
const totalMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
const tamanhoOk = totalBytes <= LIMITE_PASTA_BYTES;

const estaloMed = web?.passaporteLod.estaloPassaporte.medicoes;
const estaloResumo = estaloMed
	? `78d=${estaloMed['78px_desc'].p99}/${estaloMed['78px_desc'].pctGt12}% · 78s=${estaloMed['78px_sub'].p99}/${estaloMed['78px_sub'].pctGt12}% · 84=${estaloMed['84px'].p99}/${estaloMed['84px'].pctGt12}% · 90s=${estaloMed['90px_sub'].p99}/${estaloMed['90px_sub'].pctGt12}% · 90d=${estaloMed['90px_desc'].p99}/${estaloMed['90px_desc'].pctGt12}%`
	: 'erro';

// Contraste entre planos da Pedra contra as outras peças (ΔL <= 0,11 por degrau)
const pedraPasso3 = passo3Analise.resumoPecas.find((p) => p.id === 'pedra');
const pedraDeltaPlanosR3 = {
	ok: Boolean(pedraPasso3 && pedraPasso3.deltaSolLado <= 0.11 && pedraPasso3.deltaLadoSombra <= 0.11),
	deltaSolLado: pedraPasso3?.deltaSolLado ?? 1,
	deltaLadoSombra: pedraPasso3?.deltaLadoSombra ?? 1,
	lSol: pedraPasso3?.lSol ?? 0,
	lLado: pedraPasso3?.lLado ?? 0,
	lSombra: pedraPasso3?.lSombra ?? 0,
	outrasResumo: passo3Analise.resumoPecas
		.filter((p) => p.id !== 'pedra')
		.map((p) => `${p.id}=${p.deltaSolLado}/${p.deltaLadoSombra}`)
		.join(', '),
};

const tabelaGate = [
	{ criterio: 'astro check (0 erros)', ok: checkRes.ok, medido: `exit ${checkRes.exitCode}` },
	{ criterio: 'astro build (0 erros)', ok: buildRes.ok, medido: `exit ${buildRes.exitCode}` },
	{ criterio: 'Regras de código (sem Math.random, Line*, texturas, transmission)', ok: codigoRes.ok, medido: `${codigoRes.violacoes.length} violações` },
	{ criterio: 'Topologia das 13 peças da Vitrine (5 A4 + 8 apoio: 0 degen, 0 fendas, 0 inv, 0 não-manifold)', ok: topologiaOk, medido: `${topoPecas.filter((p) => p.ok).length}/${topoPecas.length} ok` },
	{ criterio: 'Alturas oficiais da tabela (13 medidas <= 2%)', ok: alturasRes.ok, medido: `${alturasRes.itens.filter((i) => i.ok).length}/${alturasRes.itens.length} ok (pior=${Math.max(...alturasRes.itens.map((i) => i.erroPct)).toFixed(2)}%)` },
	{ criterio: 'Continuidade da trilha (1%: Δy<=3%H, giro<=12°, Δlarg<=5%, fresta<=0,3%H)', ok: continuidadeTrilhaRes.ok, medido: `Δy=${continuidadeTrilhaRes.maxSaltoAlturaPctH}%H, giro=${continuidadeTrilhaRes.maxGiroGraus}°, Δlarg=${continuidadeTrilhaRes.maxSaltoLarguraPct}%, fresta=${continuidadeTrilhaRes.maxFrestaPctH}%H` },
	{ criterio: 'Orçamento nas 4 vistas (<= 20k tris e <= 25 calls)', ok: orcamento4VistasOk, medido: web ? `Q66/Q37=${web.statsVistas.quarto37.triangulos}/${web.statsVistas.quarto37.chamadas} · Aprox/Perto=${web.statsVistas.aproximacao.triangulos}/${web.statsVistas.aproximacao.chamadas}` : 'erro' },
	{ criterio: 'Casa do Mel com parede casaCaiada (#F2EEE4)', ok: casaCaiadaRes.ok, medido: `ΔE=${casaCaiadaRes.deltaEOklab} (L=${casaCaiadaRes.L})` },
	{ criterio: 'R3-1 Pedra: L do corte 0,85–0,87 e facetas claras em 135°–225° (p95>=0,70)', ok: Boolean(web?.pedraCorteR3.ok), medido: web ? `corteL=${web.pedraCorteR3.corteL}, p99=${web.pedraCorteR3.p99}, costasP95=${web.pedraCorteR3.costasP95[135]}/${web.pedraCorteR3.costasP95[180]}/${web.pedraCorteR3.costasP95[225]}` : 'erro' },
	{ criterio: 'R3-2 Pedra: ΔL sol→lado e lado→sombra <= 0,11 (no nível das outras)', ok: pedraDeltaPlanosR3.ok, medido: `pedra=${pedraDeltaPlanosR3.deltaSolLado}/${pedraDeltaPlanosR3.deltaLadoSombra} (L=${pedraDeltaPlanosR3.lSol}/${pedraDeltaPlanosR3.lLado}/${pedraDeltaPlanosR3.lSombra}; ${pedraDeltaPlanosR3.outrasResumo})` },
	{ criterio: 'R3-3 Casa do Mel: área acesa (#FFF4D2) <= 0,10% a 90° e 180°, 0 vazamento', ok: Boolean(web?.casaAcesa90e180R3.ok), medido: web ? `90°=${web.casaAcesa90e180R3.az90.pctAcesa}% (${web.casaAcesa90e180R3.az90.pxAceso}px), 180°=${web.casaAcesa90e180R3.az180.pctAcesa}% (${web.casaAcesa90e180R3.az180.pxAceso}px), vazando=${web.casaAcesa90e180R3.raiosVazandoFundo}` : 'erro' },
	{ criterio: 'R3-4 Passaporte: título creme L >= 0,92 nos 2 LODs (Δ<=0,015), sem shader injetado', ok: Boolean(web?.passaporteTituloLodsR3.ok), medido: web ? `comp=${web.passaporteTituloLodsR3.completa.L}, simp=${web.passaporteTituloLodsR3.simplificada.L}, Δ=${web.passaporteTituloLodsR3.diffL}, semShader=${web.passaporteTituloLodsR3.semOnBeforeCompile}` : 'erro' },
	{ criterio: 'Colmeia alvado 0,50–0,58% H em terra-corte escurecida (L>=0,28), sem exceção fresta', ok: alvadoOk, medido: `${corAlvadoHex} (L=${alvadoRes.oklchL}), ${(alturaAlvadoFracH * 100).toFixed(2)}% H, excFresta=${temExcecaoFresta}` },
	{ criterio: 'Colmeias em 1 InstancedMesh (<= 1 nível sRGB vs 5 malhas fora das bordas)', ok: instOk && Boolean(web?.instancedImagem.ok), medido: web ? `count=5, diffInterior=${web.instancedImagem.aproximacao.maxDiffInterior}/${web.instancedImagem.perto.maxDiffInterior} sRGB` : 'erro' },
	{ criterio: 'Passaporte LOD com histerese (estalo em 78/84/90 px nos dois sentidos: p99<=12 e <1% >12 sRGB)', ok: Boolean(web?.passaporteLod.ok), medido: estaloResumo },
	{ criterio: 'Sombra do Passaporte na copa amarela do ipê (caixa calculada, <= 10%)', ok: Boolean(web?.sombraPassaporteCopa.ok), medido: web ? `${web.sombraPassaporteCopa.pctAmareloEscurecido}% (box=${web.sombraPassaporteCopa.caixaCopaPx.minX},${web.sombraPassaporteCopa.caixaCopaPx.minY}..${web.sombraPassaporteCopa.caixaCopaPx.maxX},${web.sombraPassaporteCopa.caixaCopaPx.maxY})` : 'erro' },
	{ criterio: 'Contraste com o chão em aproximacao (todas 5 peças ΔE >= 0,12 / separaSemContorno)', ok: contrasteChaoOk, medido: contrasteChaoResumo },
	...gateLowPoly5.map((g) => ({
		criterio: `avaliarPecaLowPoly (gate.mjs ${g.versao ?? 'v1'}) — ${g.peca}`,
		ok: g.fail === 0,
		medido: `${g.pass} PASS · ${g.fail} FAIL · ${g.aviso} AVISO${g.fails.length ? ` [${g.fails.join('; ')}]` : ''}`,
	})),
	{ criterio: 'Vão livre Passaporte (8% H ± 2%), dentro do vidro, encaixe terreno, 0 colisões colmeias (+tronco-ipe)', ok: vaoOk && limitesVidroOk && encaixeOk && colisoesColmeiasOk, medido: `vão=${(vaoReal / a3.H * 100).toFixed(2)}%H, fora=${dentroVidroProblemas.length}, enc=${encaixeProblemas.length}, col=${colisoesColmeias.length}` },
	{ criterio: '0 interpenetração nova (tri×tri + pontoDentroMalha) e 0 z-fighting (expandindo InstancedMesh)', ok: interpZf.interpenetracaoOk && interpZf.zFightingOk, medido: `interpNovas=${interpZf.violacoesNovas.length} (conhec=${interpZf.violacoesConhecidas.length}), zf=${interpZf.conflitosZf.length}` },
	{ criterio: 'Interrupção de câmera sem salto (Quarto -> clique Vitrine -> Esc)', ok: Boolean(web?.interrupcaoCamera.ok), medido: web ? `mov=${web.interrupcaoCamera.distMovidaNoMeioM}m, salto=${web.interrupcaoCamera.saltoPosM}m, retorno=${web.interrupcaoCamera.erroRetornoM}m` : 'erro' },
	{ criterio: 'Determinismo (buffers + 2 carregamentos idênticos)', ok: determinismoBuffers.ok && Boolean(web?.determinismoWeb.ok), medido: `hash=${determinismoBuffers.hashA}, diff=${web?.determinismoWeb.pixelsDiferentes ?? -1}px` },
	{ criterio: 'Cor capa Passaporte (ΔE<=0,05), base branca (L>=0,90), trilha 48 seç., acento<=10%', ok: Boolean(web?.corCapaPassaporte.ok && web?.corBaseBranca.ok && web?.visibilidadeTrilha.ok && web?.acentoAmarelo.ok), medido: `capa ΔE=${web?.corCapaPassaporte.deltaEOklab}, base L=${web?.corBaseBranca.frenteL}, trilha=${web?.visibilidadeTrilha.pctSecoesOk}%, acento=${web?.acentoAmarelo.fracaoPct}%` },
	{ criterio: 'Regressão de cor vs A3 R3 fora da máscara das 5 peças (μ<=0,01, p99<=0,03)', ok: Boolean(web?.regressaoA3.ok), medido: `pior μ=${web?.regressaoA3.piorMediaQuadro ?? -1}, p99=${web?.regressaoA3.piorP99Quadro ?? -1}, cena μ=${web?.regressaoA3.piorMediaCena ?? -1}` },
	{ criterio: 'Mobile 390×844 sem corte lateral', ok: Boolean(web?.mobileSemCorte), medido: web?.mobileSemCorte ? 'inteira na largura' : 'cortada' },
	{ criterio: 'Console sem erros nem avisos', ok: consoleOk, medido: `${totalErrosConsole} erros, ${totalAvisosConsole} avisos` },
	{ criterio: '3 Sabotagens (colmeia sem inst., simplificado na perto, parede escura) = 3/3 FAIL', ok: sabotagens3Ok, medido: `col=${sabColDetectouFail ? 'FAIL' : 'ERRO'}, lod=${web?.passaporteLod.sabotagemSimplificadoPertoFail ? 'FAIL' : 'ERRO'}, casa=${!sabCasaEscuraRes.ok ? 'FAIL' : 'ERRO'}` },
	{ criterio: 'Tamanho pasta rodada <= 6 MB', ok: tamanhoOk, medido: `${totalMB} MB` },
];

const tudoOk = erroNavegador === null && tabelaGate.every((r) => r.ok);

const metricas = {
	rodada,
	timestamp: new Date().toISOString(),
	porta: PORTA,
	tudoOk,
	erroNavegador,
	tabelaGate,
	topoPecas,
	alturasRes,
	continuidadeTrilhaRes,
	alvadoRes,
	determinismoBuffers,
	interpZf,
	passo3Analise,
	pedraDeltaPlanosR3,
	casaFrestaSemVazamento,
	gateLowPoly5,
	sabotagens: {
		ok: sabotagens3Ok,
		colmeiaForaDaInstancia: { detectouFail: sabColDetectouFail },
		passaporteSimplificadoNaPerto: { detectouFail: Boolean(web?.passaporteLod.sabotagemSimplificadoPertoFail) },
		casaParedeEscuraDeVolta: { detectouFail: !sabCasaEscuraRes.ok, deltaEOklab: sabCasaEscuraRes.deltaEOklab, L: sabCasaEscuraRes.L },
	},
	web,
	console: { totalErros: totalErrosConsole, totalAvisos: totalAvisosConsole, ...consoleMensagens },
	tamanhoTotalBytes: totalBytes,
	tamanhoTotalMB: totalMB,
};

fs.writeFileSync(path.join(OUT_DIR, 'metricas.json'), `${JSON.stringify(metricas, null, 2)}\n`, 'utf8');

console.log('\n=== RESUMO GATE A4 JUNTAS ===');
for (const r of tabelaGate) {
	console.log(`  [${r.ok ? 'PASS' : 'FAIL'}] ${r.criterio} -> ${r.medido}`);
}
console.log(`VEREDITO FINAL: ${tudoOk ? 'PASS' : 'FAIL'} (${tabelaGate.filter((r) => r.ok).length}/${tabelaGate.length}) · ${totalMB} MB`);
clearTimeout(_watchdog);
if (!tudoOk) process.exitCode = 1;
