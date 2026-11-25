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

// ==================== NOVOS GATES DA RODADA 3 ====================
// 1) Interpenetração entre peças sólidas diferentes (triângulo×triângulo exato + contenção)
// 2) Continuidade da trilha (passo 1%: altura <= 1 espelho, giro <= 12°, largura <= 5%, frestas <= 0,3% H)
// 3) Z-fighting (nenhum par de faces de peças diferentes coplanar < 0,05% H e sobreposto)

/** Lista curta e justificada de contatos de apoio/acoplamento permitidos (apenas fronteira, nunca atravessamento) */
const CONTATOS_PERMITIDOS = [
	{ a: 'terreno-solo', b: 'base-compacta', motivo: 'terreno assenta sobre o topo da base branca (y = yTopoBase)' },
	{ a: 'vidro-arestas', b: 'base-compacta', motivo: 'moldura do vidro apoia no topo da base branca' },
	{ a: 'terreno-solo', b: 'arvore-ipe', motivo: 'base do tronco do ipê assenta no Patamar 2' },
	{ a: 'terreno-solo', b: 'abrigo-estrutura', motivo: 'pilares da Casa do Mel assentam no Patamar 3' },
	{ a: 'terreno-solo', b: 'colmeia-*', motivo: 'pés dos cavaletes das colmeias assentam no solo' },
	{ a: 'terreno-solo', b: 'pedra-*', motivo: 'base plana das pedras Noguchi assenta no solo' },
	{ a: 'terreno-solo', b: 'vegetacao-apoio', motivo: 'base da vegetação de apoio assenta no solo' },
	{ a: 'terreno-solo', b: 'marcos-lote', motivo: 'sapatas dos marcos de lote assentam no solo' },
	{ a: 'abrigo-estrutura', b: 'abrigo-telhado', motivo: 'montantes da fresta apoiam o forro da cobertura da Casa do Mel' },
	{ a: 'abrigo-estrutura', b: 'abrigo-janela-luz', motivo: 'plano luminoso encaixa na moldura da janela da Casa do Mel' },
];

function casaPadraoNome(nome, padrao) {
	if (padrao.endsWith('*')) return nome.startsWith(padrao.slice(0, -1));
	return nome === padrao;
}

function ehContatoPermitido(nomeA, nomeB) {
	for (const regra of CONTATOS_PERMITIDOS) {
		if (
			(casaPadraoNome(nomeA, regra.a) && casaPadraoNome(nomeB, regra.b)) ||
			(casaPadraoNome(nomeA, regra.b) && casaPadraoNome(nomeB, regra.a))
		) {
			return true;
		}
	}
	return false;
}

const MALHAS_NAO_SOLIDAS = new Set([
	'vidro-tras',
	'vidro-esq',
	'vidro-dir',
	'vidro-frente',
	'vidro-topo',
	'vidro-topo-sombra',
	'piso-sombra',
]);

function extrairPecasSolidas(raiz) {
	raiz.updateMatrixWorld(true);
	const pecas = [];
	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const n = new THREE.Vector3();

	raiz.traverse((no) => {
		if (!no.visible || !no.isMesh) return;
		const nome = no.name || 'sem-nome';
		if (MALHAS_NAO_SOLIDAS.has(nome)) return;
		const pos = no.geometry?.attributes?.position;
		if (!pos) return;
		const idx = no.geometry.getIndex();
		const totalTri = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
		const mat = no.matrixWorld;
		const invWinding = mat.determinant() < 0;

		const tris = [];
		let bMinX = Infinity, bMinY = Infinity, bMinZ = Infinity;
		let bMaxX = -Infinity, bMaxY = -Infinity, bMaxZ = -Infinity;

		for (let t = 0; t < totalTri; t++) {
			const i0 = idx ? idx.getX(t * 3) : t * 3;
			const i1 = idx ? idx.getX(t * 3 + (invWinding ? 2 : 1)) : t * 3 + (invWinding ? 2 : 1);
			const i2 = idx ? idx.getX(t * 3 + (invWinding ? 1 : 2)) : t * 3 + (invWinding ? 1 : 2);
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
			pecas.push({
				nome,
				mesh: no,
				tris,
				box: [bMinX, bMinY, bMinZ, bMaxX, bMaxY, bMaxZ],
			});
		}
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

function triBoxesSobrepoem(ta, tb, pad = 0) {
	return (
		ta.minX <= tb.maxX + pad && ta.maxX >= tb.minX - pad &&
		ta.minY <= tb.maxY + pad && ta.maxY >= tb.minY - pad &&
		ta.minZ <= tb.maxZ + pad && ta.maxZ >= tb.minZ - pad
	);
}

/**
 * Interseção estrita 3D triângulo×triângulo (Möller 1997):
 * retorna comprimento do segmento de penetração não-coplanar (> 0 indica cruzamento real).
 */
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
	// 1) Distâncias dos vértices de B ao plano de A
	const db0 = ta.n[0] * tb.a[0] + ta.n[1] * tb.a[1] + ta.n[2] * tb.a[2] - ta.d;
	const db1 = ta.n[0] * tb.b[0] + ta.n[1] * tb.b[1] + ta.n[2] * tb.b[2] - ta.d;
	const db2 = ta.n[0] * tb.c[0] + ta.n[1] * tb.c[1] + ta.n[2] * tb.c[2] - ta.d;
	if ((db0 >= -epsPlano && db1 >= -epsPlano && db2 >= -epsPlano) ||
		(db0 <= epsPlano && db1 <= epsPlano && db2 <= epsPlano)) {
		return 0;
	}

	// 2) Distâncias dos vértices de A ao plano de B
	const da0 = tb.n[0] * ta.a[0] + tb.n[1] * ta.a[1] + tb.n[2] * ta.a[2] - tb.d;
	const da1 = tb.n[0] * ta.b[0] + tb.n[1] * ta.b[1] + tb.n[2] * ta.b[2] - tb.d;
	const da2 = tb.n[0] * ta.c[0] + tb.n[1] * ta.c[1] + tb.n[2] * ta.c[2] - tb.d;
	if ((da0 >= -epsPlano && da1 >= -epsPlano && da2 >= -epsPlano) ||
		(da0 <= epsPlano && da1 <= epsPlano && da2 <= epsPlano)) {
		return 0;
	}

	// 3) Direção da linha de interseção L = nA × nB
	const lx = ta.n[1] * tb.n[2] - ta.n[2] * tb.n[1];
	const ly = ta.n[2] * tb.n[0] - ta.n[0] * tb.n[2];
	const lz = ta.n[0] * tb.n[1] - ta.n[1] * tb.n[0];
	const ll = Math.hypot(lx, ly, lz);
	if (ll <= 1e-7) return 0; // coplanares (tratados por validarZFighting)
	const dir = [lx / ll, ly / ll, lz / ll];

	const intA = intervaloNoEixoTri(ta, [da0, da1, da2], dir);
	const intB = intervaloNoEixoTri(tb, [db0, db1, db2], dir);
	if (!intA || !intB) return 0;

	const sobrep = Math.min(intA[1], intB[1]) - Math.max(intA[0], intB[0]);
	return sobrep > minSeg ? sobrep : 0;
}

/** Verifica se um ponto está estritamente no interior de uma malha fechada (raycast +X com perturbação determinística) */
function pontoDentroMalha(pt, peca) {
	const [px, py, pz] = pt;
	if (
		px < peca.box[0] || px > peca.box[3] ||
		py < peca.box[1] || py > peca.box[4] ||
		pz < peca.box[2] || pz > peca.box[5]
	) {
		return false;
	}
	// Direção levemente inclinada determinística evita acertar arestas coplanares em eixos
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

/**
 * Gate 3.1: Detecta interpenetração real (triângulo×triângulo e contenção interna) entre TODAS as peças sólidas distintas,
 * respeitando apenas a lista curta e justificada CONTATOS_PERMITIDOS.
 */
function validarInterpenetracao(vitRef, H) {
	const pecas = extrairPecasSolidas(vitRef.raiz);
	const violacoes = [];
	const minSeg = 0.0003 * H; // 0,3 mm de cruzamento real

	for (let i = 0; i < pecas.length; i++) {
		const pA = pecas[i];
		for (let j = i + 1; j < pecas.length; j++) {
			const pB = pecas[j];
			if (ehContatoPermitido(pA.nome, pB.nome)) continue;
			if (!boxesSobrepoem(pA.box, pB.box, -1e-4)) continue;

			const candA = pA.tris.filter((t) =>
				t.minX <= pB.box[3] && t.maxX >= pB.box[0] &&
				t.minY <= pB.box[4] && t.maxY >= pB.box[1] &&
				t.minZ <= pB.box[5] && t.maxZ >= pB.box[2],
			);
			const candB = pB.tris.filter((t) =>
				t.minX <= pA.box[3] && t.maxX >= pA.box[0] &&
				t.minY <= pA.box[4] && t.maxY >= pA.box[1] &&
				t.minZ <= pA.box[5] && t.maxZ >= pA.box[2],
			);

			let maxCruz = 0;
			let qtdCruz = 0;
			for (const tA of candA) {
				for (const tB of candB) {
					if (!triBoxesSobrepoem(tA, tB, -1e-5)) continue;
					const seg = intersecaoTriTriEstrita(tA, tB, 1e-5, minSeg);
					if (seg > 0) {
						qtdCruz++;
						if (seg > maxCruz) maxCruz = seg;
					}
				}
			}

			// Checa contenção completa (caso um sólido fique todo engolido dentro do outro)
			let contido = false;
			if (qtdCruz === 0 && candA.length > 0 && candB.length > 0) {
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
				violacoes.push({
					par: `${pA.nome} × ${pB.nome}`,
					triangulosCruzados: qtdCruz,
					maxSegmentoFracH: Number((maxCruz / H).toFixed(4)),
					contido,
				});
			}
		}
	}

	return {
		ok: violacoes.length === 0,
		pecasVerificadas: pecas.length,
		contatosPermitidos: CONTATOS_PERMITIDOS,
		violacoes,
	};
}

/**
 * Recorte 2D de polígono convexo (Sutherland-Hodgman) para área exata de sobreposição entre 2 triângulos coplanares.
 */
function areaSobreposicaoTri2D(triA, triB) {
	// Orienta triA para CCW em 2D
	const crossA = (triA[1][0] - triA[0][0]) * (triA[2][1] - triA[0][1]) - (triA[1][1] - triA[0][1]) * (triA[2][0] - triA[0][0]);
	const clip = crossA >= 0 ? triA : [triA[0], triA[2], triA[1]];
	let poly = [triB[0], triB[1], triB[2]];

	for (let i = 0; i < 3; i++) {
		const c0 = clip[i];
		const c1 = clip[(i + 1) % 3];
		const ex = c1[0] - c0[0];
		const ey = c1[1] - c0[1];
		const dentro = (p) => ex * (p[1] - c0[1]) - ey * (p[0] - c0[0]) >= -1e-10;
		const entrada = poly;
		poly = [];
		if (entrada.length === 0) return 0;
		let prev = entrada[entrada.length - 1];
		let prevIn = dentro(prev);
		for (const cur of entrada) {
			const curIn = dentro(cur);
			if (curIn) {
				if (!prevIn) {
					const dx = cur[0] - prev[0];
					const dy = cur[1] - prev[1];
					const denom = ex * dy - ey * dx;
					if (Math.abs(denom) > 1e-14) {
						const t = ((c0[0] - prev[0]) * ey - (c0[1] - prev[1]) * ex) / -denom;
						poly.push([prev[0] + t * dx, prev[1] + t * dy]);
					}
				}
				poly.push(cur);
			} else if (prevIn) {
				const dx = cur[0] - prev[0];
				const dy = cur[1] - prev[1];
				const denom = ex * dy - ey * dx;
				if (Math.abs(denom) > 1e-14) {
					const t = ((c0[0] - prev[0]) * ey - (c0[1] - prev[1]) * ex) / -denom;
					poly.push([prev[0] + t * dx, prev[1] + t * dy]);
				}
			}
			prev = cur;
			prevIn = curIn;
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

/**
 * Gate 3.3: Nenhum par de faces de peças sólidas diferentes coplanar (< 0,05% H) e sobreposto (mesma orientação).
 */
function validarZFighting(vitRef, H) {
	const pecas = extrairPecasSolidas(vitRef.raiz);
	const tolDist = 0.0005 * H; // 0,05% H
	const cosTol = Math.cos((3 * Math.PI) / 180);
	const areaMin = 1e-6; // 1 mm² (exclui apenas aresta encostada de área 0)
	const conflitos = [];

	for (let i = 0; i < pecas.length; i++) {
		const pA = pecas[i];
		for (let j = i + 1; j < pecas.length; j++) {
			const pB = pecas[j];
			if (!boxesSobrepoem(pA.box, pB.box, tolDist)) continue;

			const candA = pA.tris.filter((t) =>
				t.minX <= pB.box[3] + tolDist && t.maxX >= pB.box[0] - tolDist &&
				t.minY <= pB.box[4] + tolDist && t.maxY >= pB.box[1] - tolDist &&
				t.minZ <= pB.box[5] + tolDist && t.maxZ >= pB.box[2] - tolDist,
			);
			const candB = pB.tris.filter((t) =>
				t.minX <= pA.box[3] + tolDist && t.maxX >= pA.box[0] - tolDist &&
				t.minY <= pA.box[4] + tolDist && t.maxY >= pA.box[1] - tolDist &&
				t.minZ <= pA.box[5] + tolDist && t.maxZ >= pA.box[2] - tolDist,
			);

			let paresConflito = 0;
			let areaMax = 0;
			let minDist = Infinity;

			for (const tA of candA) {
				for (const tB of candB) {
					if (!triBoxesSobrepoem(tA, tB, tolDist)) continue;
					// Mesma orientação de face (FrontSide coplanar gera z-fighting!)
					const dotN = tA.n[0] * tB.n[0] + tA.n[1] * tB.n[1] + tA.n[2] * tB.n[2];
					if (dotN < cosTol) continue;

					const dB0 = Math.abs(tA.n[0] * tB.a[0] + tA.n[1] * tB.a[1] + tA.n[2] * tB.a[2] - tA.d);
					const dB1 = Math.abs(tA.n[0] * tB.b[0] + tA.n[1] * tB.b[1] + tA.n[2] * tB.b[2] - tA.d);
					const dB2 = Math.abs(tA.n[0] * tB.c[0] + tA.n[1] * tB.c[1] + tA.n[2] * tB.c[2] - tA.d);
					const distPlano = Math.max(dB0, dB1, dB2);
					if (distPlano >= tolDist) continue;

					// Projeta ambos triângulos no plano de tA e mede área exata de sobreposição 2D
					const [nx, ny, nz] = tA.n;
					const rx = Math.abs(nx) < 0.8 ? 1 : 0;
					const ry = Math.abs(nx) < 0.8 ? 0 : 1;
					const rz = 0;
					let ux = ny * rz - nz * ry, uy = nz * rx - nx * rz, uz = nx * ry - ny * rx;
					const ul = Math.hypot(ux, uy, uz) || 1;
					ux /= ul; uy /= ul; uz /= ul;
					const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;

					const proj = (p) => [p[0] * ux + p[1] * uy + p[2] * uz, p[0] * vx + p[1] * vy + p[2] * vz];
					const area = areaSobreposicaoTri2D(
						[proj(tA.a), proj(tA.b), proj(tA.c)],
						[proj(tB.a), proj(tB.b), proj(tB.c)],
					);
					if (area > areaMin) {
						paresConflito++;
						if (area > areaMax) areaMax = area;
						if (distPlano < minDist) minDist = distPlano;
					}
				}
			}

			if (paresConflito > 0) {
				conflitos.push({
					par: `${pA.nome} × ${pB.nome}`,
					paresFaces: paresConflito,
					minDistFracH: Number((minDist / H).toFixed(5)),
					areaMaxCm2: Number((areaMax * 1e4).toFixed(3)),
				});
			}
		}
	}

	return {
		ok: conflitos.length === 0,
		toleranciaFracH: 0.0005,
		conflitos,
	};
}

/**
 * Gate 3.2: Continuidade real da trilha ao longo da linha central a 1% de passo,
 * medindo diretamente via raycast nas malhas reais (trilha-fita + escada-1 + escada-2):
 * - Salto de altura <= 1 espelho (<= 3,0% H)
 * - Giro entre passos consecutivos <= 12°
 * - Degrau de largura real medida <= 5%
 * - Nenhuma fresta > 0,3% H entre superfícies consecutivas (no eixo e nas duas faixas laterais!)
 */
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

	// 1) 101 amostras a 1% de passo (u = 0,00 .. 1,00)
	const amostras = a3.amostrarLinhaCentralPassos(100);
	const compTotal = amostras[amostras.length - 1].s;

	const alturasReais = [];
	const largurasReais = [];
	let passosSemPiso = 0;

	for (let i = 0; i < amostras.length; i++) {
		// Evita cair exatamente na tampa de 0,0000/1,0000 ou dentro de junta anti-z-fighting (< 0,3% H já verificada abaixo)
		const sEval = i === 0 ? 0.001 * H : i === amostras.length - 1 ? compTotal - 0.001 * H : amostras[i].s;
		let a = a3.avaliarLinhaCentralEmS(sEval);
		let yCentro = alturaPisoNoPontoMundo(a.x, a.z);
		if (yCentro === null) {
			// Tenta micro-deslocamento <= 0,15% H (metade do limite 0,3% H de fresta); se continuar nulo, é fresta real!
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

		// Mede largura real via busca binária à esquerda e à direita perpendicular à linha central!
		const medirRaio = (sinal) => {
			let lo = 0;
			let hi = a.largura * 0.9;
			// Garante ponto dentro em lo = 0 e fora em hi
			for (let it = 0; it < 14; it++) {
				const mid = (lo + hi) * 0.5;
				const yTest = alturaPisoNoPontoMundo(a.x + sinal * a.nx * mid, a.z + sinal * a.nz * mid);
				if (yTest !== null && Math.abs(yTest - yCentro) < 0.015 * H) {
					lo = mid;
				} else {
					hi = mid;
				}
			}
			return lo;
		};
		largurasReais.push(medirRaio(-1) + medirRaio(1));
	}

	// 2) Salto máximo de altura (limite <= 1 espelho = 3,0% H)
	let maxSaltoAltura = 0;
	let idxMaxSalto = -1;
	for (let i = 1; i < alturasReais.length; i++) {
		if (alturasReais[i] === null || alturasReais[i - 1] === null) continue;
		const dy = Math.abs(alturasReais[i] - alturasReais[i - 1]);
		if (dy > maxSaltoAltura) {
			maxSaltoAltura = dy;
			idxMaxSalto = i;
		}
	}

	// 3) Giro máximo por passo de 1% (limite <= 12°)
	let maxGiroGraus = 0;
	let idxMaxGiro = -1;
	for (let i = 1; i < amostras.length - 1; i++) {
		const ax = amostras[i].x - amostras[i - 1].x;
		const az = amostras[i].z - amostras[i - 1].z;
		const al = Math.hypot(ax, az) || 1;
		const bx = amostras[i + 1].x - amostras[i].x;
		const bz = amostras[i + 1].z - amostras[i].z;
		const bl = Math.hypot(bx, bz) || 1;
		const dot = Math.max(-1, Math.min(1, (ax * bx + az * bz) / (al * bl)));
		const ang = (Math.acos(dot) * 180) / Math.PI;
		if (ang > maxGiroGraus) {
			maxGiroGraus = ang;
			idxMaxGiro = i;
		}
	}

	// 4) Salto máximo de largura entre passos consecutivos (limite <= 5%)
	let maxSaltoLargPct = 0;
	let idxMaxLarg = -1;
	for (let i = 1; i < largurasReais.length; i++) {
		if (largurasReais[i - 1] <= 1e-5 || largurasReais[i] <= 1e-5) continue;
		const pct = (Math.abs(largurasReais[i] - largurasReais[i - 1]) / largurasReais[i - 1]) * 100;
		if (pct > maxSaltoLargPct) {
			maxSaltoLargPct = pct;
			idxMaxLarg = i;
		}
	}

	// 5) Varredura fina de frestas ao longo do eixo central e das duas faixas laterais (±38% largura)
	// Resolução 0,04% H (0,42 mm) => mede com precisão qualquer fresta > 0,3% H (3,15 mm)
	const passoFino = 0.0004 * H;
	const nFino = Math.max(200, Math.ceil((compTotal - 0.002 * H) / passoFino));
	let maxFresta = 0;
	let faixaMaxFresta = '';
	for (const [nomeFaixa, fracLat] of [
		['centro', 0],
		['esquerda', -0.38],
		['direita', 0.38],
	]) {
		let runMiss = 0;
		for (let k = 0; k <= nFino; k++) {
			const s = 0.001 * H + ((compTotal - 0.002 * H) * k) / nFino;
			const a = a3.avaliarLinhaCentralEmS(s);
			const off = a.largura * fracLat;
			const hit = alturaPisoNoPontoMundo(a.x + a.nx * off, a.z + a.nz * off);
			if (hit === null) {
				runMiss++;
			} else {
				if (runMiss > 0) {
					const fresta = runMiss * passoFino;
					if (fresta > maxFresta) {
						maxFresta = fresta;
						faixaMaxFresta = nomeFaixa;
					}
					runMiss = 0;
				}
			}
		}
		if (runMiss > 0) {
			const fresta = runMiss * passoFino;
			if (fresta > maxFresta) {
				maxFresta = fresta;
				faixaMaxFresta = nomeFaixa;
			}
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
		idxMaxSalto,
		limiteEspelhoPctH: 3.0,
		maxGiroGraus: Number(maxGiroGraus.toFixed(2)),
		idxMaxGiro,
		limiteGiroGraus: 12.0,
		maxSaltoLarguraPct: Number(maxSaltoLargPct.toFixed(2)),
		idxMaxLarg,
		limiteLarguraPct: 5.0,
		maxFrestaPctH: Number(maxFrestaPctH.toFixed(3)),
		faixaMaxFresta,
		limiteFrestaPctH: 0.3,
	};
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

/**
 * Gera emendas.png (Rodada 3): 4 recortes ampliados (3x) das duas escadas e das emendas,
 * de frente e de cima, antes (Rodada 2) e depois (Rodada atual).
 */
async function gerarEmendasComparativo(dirSaida, rodadaAtual) {
	const dirR2 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-2');
	const srcAproxAntes = path.join(dirR2, 'aproximacao-cor.png');
	const srcAproxDepois = path.join(dirSaida, 'aproximacao-cor.png');
	const srcTopoAntes = path.join(dirR2, 'topo-cor.png');
	const srcTopoDepois = path.join(dirSaida, 'topo-cor.png');
	if (
		!fs.existsSync(srcAproxAntes) ||
		!fs.existsSync(srcAproxDepois) ||
		!fs.existsSync(srcTopoAntes) ||
		!fs.existsSync(srcTopoDepois)
	) {
		return null;
	}

	// 4 regiões-chave (180×140 px -> ampliadas 3x para 540×420 px!)
	const recortes = [
		{
			titulo: '1. Escada 1 e emendas (Frente · Aproximação 12°)',
			antes: srcAproxAntes,
			depois: srcAproxDepois,
			box: { left: 650, top: 580, width: 200, height: 150 },
		},
		{
			titulo: '2. Escada 2 e emendas (Frente · Aproximação 12°)',
			antes: srcAproxAntes,
			depois: srcAproxDepois,
			box: { left: 685, top: 460, width: 200, height: 150 },
		},
		{
			titulo: '3. Escada 1 e emendas (De cima · Topo)',
			antes: srcTopoAntes,
			depois: srcTopoDepois,
			box: { left: 665, top: 530, width: 200, height: 150 },
		},
		{
			titulo: '4. Escada 2 e emendas (De cima · Topo)',
			antes: srcTopoAntes,
			depois: srcTopoDepois,
			box: { left: 685, top: 405, width: 200, height: 150 },
		},
	];

	const escala = 3;
	const cellW = 200 * escala; // 600 px (3x exato!)
	const cellH = 150 * escala; // 450 px (3x exato!)
	const labelH = 34;
	const pad = 16;
	const headerH = 56;
	const totalW = pad + 2 * (cellW + pad);
	const totalH = headerH + pad + recortes.length * (cellH + labelH + pad);

	const composites = [];
	const textos = [
		`<rect width="${totalW}" height="${totalH}" fill="#F6F4EE"/>`,
		`<text x="${pad}" y="36" font-family="Segoe UI, system-ui, sans-serif" font-size="22" font-weight="700" fill="#1F221E">TraceFarm A3 — Emendas e Escadas 3× (Rodada 2 Antes × Rodada ${rodadaAtual} Depois)</text>`,
	];

	for (let r = 0; r < recortes.length; r++) {
		const rec = recortes[r];
		const y = headerH + pad + r * (cellH + labelH + pad);
		const pares = [
			{ arq: rec.antes, col: 0, sufixo: 'ANTES (Rodada 2)' },
			{ arq: rec.depois, col: 1, sufixo: `DEPOIS (Rodada ${rodadaAtual})` },
		];
		for (const p of pares) {
			const x = pad + p.col * (cellW + pad);
			const buf = await sharp(p.arq)
				.extract(rec.box)
				.resize(cellW, cellH, { kernel: sharp.kernel.lanczos3 })
				.png({ compressionLevel: 9 })
				.toBuffer();
			composites.push({ input: buf, left: x, top: y });
			textos.push(
				`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#D8D4CA" stroke-width="1"/>`,
				`<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${labelH}" fill="#FFFFFF" stroke="#D8D4CA" stroke-width="1"/>`,
				`<text x="${x + 12}" y="${y + cellH + 22}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="700" fill="#1F221E">${rec.titulo} — ${p.sufixo}</text>`,
			);
		}
	}

	const destino = path.join(dirSaida, 'emendas.png');
	await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}">${textos.join('')}</svg>`))
		.composite(composites)
		.png({ compressionLevel: 9, palette: true, quality: 92, effort: 8 })
		.toFile(destino);
	return destino;
}

// ==================== REGRESSÃO DE COR CONTRA RODADA 2 (3B) ====================

const SRGB_PARA_LIN_LUT = Float64Array.from({ length: 256 }, (_, i) => srgbParaLinear(i / 255));

function pixelDeltaEOklabRapido(r1, g1, b1, r2, g2, b2) {
	if (r1 === r2 && g1 === g2 && b1 === b2) return 0;
	const lab1 = linearSrgbParaOklab(SRGB_PARA_LIN_LUT[r1], SRGB_PARA_LIN_LUT[g1], SRGB_PARA_LIN_LUT[b1]);
	const lab2 = linearSrgbParaOklab(SRGB_PARA_LIN_LUT[r2], SRGB_PARA_LIN_LUT[g2], SRGB_PARA_LIN_LUT[b2]);
	return deltaEOklab(lab1, lab2);
}

/**
 * Rasteriza triângulos 2D projetados das áreas alteradas de propósito em uma máscara categórica (0 = não mascarado, 1..4 = categoria),
 * aplicando dilatação separável (Chebyshev) configurada por categoria para cobrir bordas de antialiasing e recortes.
 */
function rasterizarMascaraRegressao(largura, altura, gruposMascara) {
	const mascaraFinal = new Uint8Array(largura * altura);
	const catIdxPorNome = {
		'trilha-escadas': 1,
		muros: 2,
		'segunda-arvore-mata-dir': 3,
		'sombra-tampo': 4,
	};

	const dilatarBinaria = (src, raio) => {
		if (raio <= 0) return src;
		const tmp = new Uint8Array(largura * altura);
		const dst = new Uint8Array(largura * altura);
		// Passo horizontal (janela deslizante O(W*H))
		for (let y = 0; y < altura; y++) {
			const row = y * largura;
			let soma = 0;
			for (let x = 0; x <= Math.min(largura - 1, raio); x++) soma += src[row + x];
			for (let x = 0; x < largura; x++) {
				if (soma > 0) tmp[row + x] = 1;
				const sai = x - raio;
				const entra = x + raio + 1;
				if (sai >= 0) soma -= src[row + sai];
				if (entra < largura) soma += src[row + entra];
			}
		}
		// Passo vertical
		for (let x = 0; x < largura; x++) {
			let soma = 0;
			for (let y = 0; y <= Math.min(altura - 1, raio); y++) soma += tmp[y * largura + x];
			for (let y = 0; y < altura; y++) {
				if (soma > 0) dst[y * largura + x] = 1;
				const sai = y - raio;
				const entra = y + raio + 1;
				if (sai >= 0) soma -= tmp[sai * largura + x];
				if (entra < altura) soma += tmp[entra * largura + x];
			}
		}
		return dst;
	};

	for (const g of gruposMascara) {
		const idCat = catIdxPorNome[g.categoria] ?? 1;
		const buf = new Uint8Array(largura * altura);
		for (const [x0, y0, x1, y1, x2, y2] of g.tris) {
			const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
			const maxX = Math.min(largura - 1, Math.ceil(Math.max(x0, x1, x2)));
			const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
			const maxY = Math.min(altura - 1, Math.ceil(Math.max(y0, y1, y2)));
			if (minX > maxX || minY > maxY) continue;
			const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
			if (Math.abs(area) < 1e-4) continue;
			const inv = 1 / area;
			for (let y = minY; y <= maxY; y++) {
				const py = y + 0.5;
				const row = y * largura;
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
		const dilatada = dilatarBinaria(buf, g.dilatePx ?? 0);
		for (let i = 0; i < mascaraFinal.length; i++) {
			if (dilatada[i] && mascaraFinal[i] === 0) mascaraFinal[i] = idCat;
		}
	}
	return mascaraFinal;
}

/**
 * Compara imagem alvo contra referência (Rodada 2) fora da máscara de alterações intencionais.
 * Mede média e percentil 99 de ΔE OKLab tanto no quadro inteiro não-mascarado quanto apenas nos pixels
 * de cena (Vitrine + Passaporte + sombra no piso, excluindo o fundo branco liso #FAFAF8 para zero diluição).
 */
function avaliarRegressaoCorR2(pngRef, pngAlvo, mascara, limiteMedia = 0.01, limiteP99 = 0.03) {
	const W = pngRef.width;
	const Hpx = pngRef.height;
	const N = W * Hpx;
	const mapaDe = new Float32Array(N);

	// Histograma fino (0..1 em 10.000 bins de 0,0001) para percentil 99 exato em O(N)
	const BINS = 10000;
	const histQuadro = new Uint32Array(BINS + 1);
	const histCena = new Uint32Array(BINS + 1);

	let somaQuadro = 0;
	let qtdQuadro = 0;
	let maxQuadro = 0;

	let somaCena = 0;
	let qtdCena = 0;
	let maxCena = 0;
	let qtdMascarados = 0;

	const ehFundoLiso = (r, g, b) => Math.abs(r - 250) <= 2 && Math.abs(g - 250) <= 2 && Math.abs(b - 248) <= 2;

	for (let p = 0; p < N; p++) {
		if (mascara[p] !== 0) {
			qtdMascarados++;
			mapaDe[p] = -1;
			continue;
		}
		const idx = p * 4;
		const r1 = pngRef.data[idx], g1 = pngRef.data[idx + 1], b1 = pngRef.data[idx + 2];
		const r2 = pngAlvo.data[idx], g2 = pngAlvo.data[idx + 1], b2 = pngAlvo.data[idx + 2];
		const de = pixelDeltaEOklabRapido(r1, g1, b1, r2, g2, b2);
		mapaDe[p] = de;

		const bin = Math.min(BINS, Math.round(de * BINS));
		somaQuadro += de;
		qtdQuadro++;
		if (de > maxQuadro) maxQuadro = de;
		histQuadro[bin]++;

		if (!ehFundoLiso(r1, g1, b1) || !ehFundoLiso(r2, g2, b2)) {
			somaCena += de;
			qtdCena++;
			if (de > maxCena) maxCena = de;
			histCena[bin]++;
		}
	}

	const calcularPercentil = (hist, total, q) => {
		if (total === 0) return 0;
		const alvo = Math.ceil(total * q);
		let acum = 0;
		for (let b = 0; b <= BINS; b++) {
			acum += hist[b];
			if (acum >= alvo) return b / BINS;
		}
		return 1;
	};

	const mediaQuadro = qtdQuadro > 0 ? somaQuadro / qtdQuadro : 0;
	const p99Quadro = calcularPercentil(histQuadro, qtdQuadro, 0.99);
	const mediaCena = qtdCena > 0 ? somaCena / qtdCena : 0;
	const p99Cena = calcularPercentil(histCena, qtdCena, 0.99);

	const okQuadro = mediaQuadro <= limiteMedia && p99Quadro <= limiteP99;
	const okCena = mediaCena <= limiteMedia;

	return {
		ok: okQuadro && okCena,
		okQuadro,
		okCena,
		mediaQuadro: Number(mediaQuadro.toFixed(5)),
		p99Quadro: Number(p99Quadro.toFixed(5)),
		maxQuadro: Number(maxQuadro.toFixed(5)),
		mediaCena: Number(mediaCena.toFixed(5)),
		p99Cena: Number(p99Cena.toFixed(5)),
		maxCena: Number(maxCena.toFixed(5)),
		pixelsAvaliadosQuadro: qtdQuadro,
		pixelsAvaliadosCena: qtdCena,
		pixelsMascarados: qtdMascarados,
		fracaoMascaradaPct: Number(((qtdMascarados / N) * 100).toFixed(2)),
		mapaDe,
	};
}

function renderizarOverlayMascaraRgba(pngBase, mascara) {
	const W = pngBase.width;
	const Hpx = pngBase.height;
	const out = Buffer.alloc(W * Hpx * 4);
	// Cores por categoria: 1=trilha/escadas (magenta), 2=muros (ciano), 3=2a arvore/mata dir (verde), 4=sombra tampo (ambar)
	const cores = [
		null,
		[224, 48, 168],
		[24, 178, 212],
		[44, 176, 84],
		[235, 160, 24],
	];
	for (let p = 0; p < W * Hpx; p++) {
		const i = p * 4;
		const r = pngBase.data[i], g = pngBase.data[i + 1], b = pngBase.data[i + 2];
		const c = mascara[p];
		if (c === 0) {
			out[i] = r;
			out[i + 1] = g;
			out[i + 2] = b;
		} else {
			const [cr, cg, cb] = cores[c] ?? cores[1];
			out[i] = Math.round(r * 0.42 + cr * 0.58);
			out[i + 1] = Math.round(g * 0.42 + cg * 0.58);
			out[i + 2] = Math.round(b * 0.42 + cb * 0.58);
		}
		out[i + 3] = 255;
	}
	return out;
}

function renderizarHeatmapDeltaERgba(W, Hpx, mapaDe) {
	const out = Buffer.alloc(W * Hpx * 4);
	// Escala perceptiva: 0.00 azul-marinho -> 0.01 ciano -> 0.03 amarelo -> >=0.08 vermelho vivo; mascarado = cinza neutro
	const stops = [
		[0.0, 20, 28, 52],
		[0.01, 32, 168, 205],
		[0.03, 248, 218, 58],
		[0.08, 232, 36, 44],
		[0.18, 255, 130, 180],
	];
	for (let p = 0; p < W * Hpx; p++) {
		const i = p * 4;
		const de = mapaDe[p];
		if (de < 0) {
			out[i] = 222;
			out[i + 1] = 220;
			out[i + 2] = 214;
			out[i + 3] = 255;
			continue;
		}
		let r = stops[stops.length - 1][1];
		let g = stops[stops.length - 1][2];
		let b = stops[stops.length - 1][3];
		for (let s = 0; s < stops.length - 1; s++) {
			const a = stops[s];
			const c = stops[s + 1];
			if (de <= c[0]) {
				const t = Math.max(0, Math.min(1, (de - a[0]) / (c[0] - a[0])));
				r = Math.round(a[1] + (c[1] - a[1]) * t);
				g = Math.round(a[2] + (c[2] - a[2]) * t);
				b = Math.round(a[3] + (c[3] - a[3]) * t);
				break;
			}
		}
		out[i] = r;
		out[i + 1] = g;
		out[i + 2] = b;
		out[i + 3] = 255;
	}
	return out;
}

async function gerarPranchaRegressaoCor(dirSaida, rodadaAtual, linhas) {
	const cellW = 480;
	const cellH = 300;
	const labelH = 34;
	const pad = 14;
	const headerH = 74;
	const totalW = pad + 3 * (cellW + pad);
	const totalH = headerH + pad + linhas.length * (cellH + labelH + pad);

	const composites = [];
	const textos = [
		`<rect width="${totalW}" height="${totalH}" fill="#F6F4EE"/>`,
		`<text x="${pad}" y="32" font-family="Segoe UI, system-ui, sans-serif" font-size="21" font-weight="700" fill="#1F221E">TraceFarm A3 — Regressão de Cor vs Rodada 2 (Máscara · Diferença R${rodadaAtual} PCF · Sabotagem VSM)</text>`,
		`<text x="${pad}" y="56" font-family="Segoe UI, system-ui, sans-serif" font-size="13" fill="#444842">Máscara: magenta=trilha/escadas · ciano=muros · verde=2ª árvore/mata dir. · âmbar=sombra tampo  |  Heatmap ΔE OKLab: azul=0 · ciano=0,01 · amarelo=0,03 · vermelho≥0,08</text>`,
	];

	for (let r = 0; r < linhas.length; r++) {
		const item = linhas[r];
		const y = headerH + pad + r * (cellH + labelH + pad);
		const colunas = [
			{
				rgba: item.overlayMascaraRgba,
				w: item.largura,
				h: item.altura,
				rotulo: `${item.rotulo} · Máscara (${item.resAtual.fracaoMascaradaPct}% quadro)`,
				corTexto: '#1F221E',
			},
			{
				rgba: item.heatmapAtualRgba,
				w: item.largura,
				h: item.altura,
				rotulo: `R${rodadaAtual} PCF [${item.resAtual.ok ? 'PASS' : 'FAIL'}] μ=${item.resAtual.mediaQuadro.toFixed(4)} p99=${item.resAtual.p99Quadro.toFixed(4)} (cena μ=${item.resAtual.mediaCena.toFixed(4)})`,
				corTexto: item.resAtual.ok ? '#185A37' : '#A61B1B',
			},
			{
				rgba: item.heatmapVsmRgba,
				w: item.largura,
				h: item.altura,
				rotulo: `Sabotagem VSM [${item.resVsm.ok ? 'PASS (ERRO)' : 'FAIL'}] μ=${item.resVsm.mediaQuadro.toFixed(4)} p99=${item.resVsm.p99Quadro.toFixed(4)} (cena μ=${item.resVsm.mediaCena.toFixed(4)})`,
				corTexto: item.resVsm.ok ? '#A61B1B' : '#8A2B0E',
			},
		];

		for (let c = 0; c < colunas.length; c++) {
			const col = colunas[c];
			const x = pad + c * (cellW + pad);
			const buf = await sharp(col.rgba, { raw: { width: col.w, height: col.h, channels: 4 } })
				.resize(cellW, cellH, { kernel: sharp.kernel.lanczos3 })
				.png({ compressionLevel: 9 })
				.toBuffer();
			composites.push({ input: buf, left: x, top: y });
			textos.push(
				`<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="none" stroke="#D8D4CA" stroke-width="1"/>`,
				`<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${labelH}" fill="#FFFFFF" stroke="#D8D4CA" stroke-width="1"/>`,
				`<text x="${x + 10}" y="${y + cellH + 22}" font-family="Segoe UI, system-ui, sans-serif" font-size="12.5" font-weight="700" fill="${col.corTexto}">${col.rotulo.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
			);
		}
	}

	const destino = path.join(dirSaida, 'regressao-cor.png');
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
	alturas.ok = alturas.itens.every((i) => i.ok);

	const vaoPassaporte = validarVaoPassaporte(vitV0, a3.H, a3.ALTURAS_TABELA.vaoPassaporte, 2.0);
	const limitesVidro = validarLimitesVidro(vitV0, a3.VITRINE);
	const encaixeTerreno = validarEncaixeTerreno(vitV0, a3.alturaTerreno, a3.H);
	const colisoesColmeias = validarColisoesColmeias(vitV0, a3.H);
	const interpenetracao = validarInterpenetracao(vitV0, a3.H);
	const continuidadeTrilha = validarContinuidadeTrilha(vitV0, a3);
	const zFighting = validarZFighting(vitV0, a3.H);

	// === PROVA DE QUE O GATE REPROVA (6 sabotagens controladas: 3 clássicas + 3 da rodada 3!) ===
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

	// Sabotagem 4 (R3): Interpenetração — copa de árvore furando o telhado da Casa do Mel (reproduz bug R2!)
	const vitSabInterp = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	const copaIntrusa = new THREE.Mesh(
		new THREE.IcosahedronGeometry(0.08 * a3.H, 1),
		a3.criarMaterialNatureza({ modoCor: 'v0' }),
	);
	copaIntrusa.name = 'arvore-sabotada';
	copaIntrusa.position.set(a3.ABRIGO_POS_FRAC.x * a3.H + 0.06 * a3.H, a3.PATAMARES.p3 + 0.24 * a3.H, a3.ABRIGO_POS_FRAC.z * a3.H);
	vitSabInterp.miniMundo.add(copaIntrusa);
	vitSabInterp.raiz.updateMatrixWorld(true);
	const sabInterpRes = validarInterpenetracao(vitSabInterp, a3.H);

	// Sabotagem 5 (R3): Continuidade da trilha — escada-2 deslocada em +2% H abrindo fresta > 0,3% H
	const vitSabCont = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	const esc2Sab = vitSabCont.trilha.getObjectByName('escada-2');
	esc2Sab.position.x += 0.02 * a3.H;
	vitSabCont.raiz.updateMatrixWorld(true);
	const sabContRes = validarContinuidadeTrilha(vitSabCont, a3);

	// Sabotagem 6 (R3): Z-fighting — placa coplanar sobreposta a 0,01% H sobre o Patamar 2 (reproduz listras R2!)
	const vitSabZf = a3.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
	const placaCoplanar = new THREE.Mesh(
		new THREE.BoxGeometry(0.08 * a3.H, 0.01 * a3.H, 0.08 * a3.H),
		a3.criarMaterialNatureza({ modoCor: 'v0' }),
	);
	placaCoplanar.name = 'patamar-coplanar-sabotado';
	// Topo da placa em PATAMARES.p2 + 0,0001 H (< 0,05% H do topo do Patamar 2 em terreno-solo!)
	placaCoplanar.position.set(0.02 * a3.H, a3.PATAMARES.p2 - 0.0049 * a3.H, 0.06 * a3.H);
	vitSabZf.miniMundo.add(placaCoplanar);
	vitSabZf.raiz.updateMatrixWorld(true);
	const sabZfRes = validarZFighting(vitSabZf, a3.H);

	const sabotagens = {
		ok:
			!sabAlturaRes.ok &&
			!sabFaceRes.ok &&
			!sabFlutuaRes.ok &&
			!sabInterpRes.ok &&
			!sabContRes.ok &&
			!sabZfRes.ok,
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
		interpenetracao: {
			detectouFail: !sabInterpRes.ok,
			violacoes: sabInterpRes.violacoes,
		},
		continuidadeTrilha: {
			detectouFail: !sabContRes.ok,
			maxFrestaPctH: sabContRes.maxFrestaPctH,
			passosSemPiso: sabContRes.passosSemPiso,
		},
		zFighting: {
			detectouFail: !sabZfRes.ok,
			conflitos: sabZfRes.conflitos,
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
		interpenetracao,
		continuidadeTrilha,
		zFighting,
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
	console.log(`  interpenetração (${interpenetracao.pecasVerificadas} sólidos): ${interpenetracao.violacoes.length} violações -> ${interpenetracao.ok ? 'PASS' : 'FAIL'}`);
	for (const v of interpenetracao.violacoes) console.log(`    FAIL interp: ${v.par} (tris=${v.triangulosCruzados}, seg=${(v.maxSegmentoFracH * 100).toFixed(2)}%H, contido=${v.contido})`);
	console.log(`  continuidade trilha (1%): Δy=${continuidadeTrilha.maxSaltoAlturaPctH}%H, giro=${continuidadeTrilha.maxGiroGraus}°, Δlarg=${continuidadeTrilha.maxSaltoLarguraPct}%, fresta=${continuidadeTrilha.maxFrestaPctH}%H (${continuidadeTrilha.faixaMaxFresta || 'ok'}) -> ${continuidadeTrilha.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  z-fighting (<0,05%H coplanar): ${zFighting.conflitos.length} conflitos -> ${zFighting.ok ? 'PASS' : 'FAIL'}`);
	for (const c of zFighting.conflitos) console.log(`    FAIL zf: ${c.par} (faces=${c.paresFaces}, dist=${(c.minDistFracH * 100).toFixed(4)}%H, area=${c.areaMaxCm2}cm²)`);
	console.log(`  sabotagens (6/6 devem dar FAIL): ${sabotagens.ok ? 'PASS' : 'FAIL'}`);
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

		// 4.1b) Regressão de cor contra Rodada 2 (aproximação e perto, cor e cinza, 1440×900) + Sabotagem VSM
		let regressaoCorR2 = null;
		let sabotagemVsmRegressao = null;
		let regressaoRel = null;
		if (rodada >= 3) {
			const dirR2 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-2');
			const vistasReg = [
				{ id: 'aproximacao-cor', cam: 'aproximacao', q: 'cam=aproximacao&base=baixa&cor=v0&giro=12', rotulo: 'Aproximação · Cor' },
				{ id: 'aproximacao-cinza', cam: 'aproximacao', q: 'cam=aproximacao&base=baixa&cor=cinza&giro=12', rotulo: 'Aproximação · Cinza' },
				{ id: 'perto-cor', cam: 'perto', q: 'cam=perto&base=baixa&cor=v0&giro=12', rotulo: 'Perto · Cor' },
				{ id: 'perto-cinza', cam: 'perto', q: 'cam=perto&base=baixa&cor=cinza&giro=12', rotulo: 'Perto · Cinza' },
			];

			// Obtém os triângulos projetados da máscara 3D para cada câmera (aproximacao e perto)
			const mascarasPorCam = {};
			for (const [camNome, qCam] of [
				['aproximacao', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
				['perto', 'cam=perto&base=baixa&cor=v0&giro=12'],
			]) {
				await pageDesk.goto(`${URL_BASE}/prototipo-a3?${qCam}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
				await aguardarPronto(pageDesk);
				const grupos = await pageDesk.evaluate(() => window.__A3?.obterTriangulosMascaraRegressao?.() ?? []);
				mascarasPorCam[camNome] = rasterizarMascaraRegressao(1440, 900, grupos);
			}

			const resultadosAtual = [];
			const resultadosVsm = [];
			const linhasPrancha = [];

			for (const v of vistasReg) {
				const arqRef = path.join(dirR2, `${v.id}.png`);
				const arqAtual = capturasDesk[v.id].caminho;
				const pngRef = PNG.sync.read(fs.readFileSync(arqRef));
				const pngAtual = PNG.sync.read(fs.readFileSync(arqAtual));
				const mascara = mascarasPorCam[v.cam];

				const resAtual = avaliarRegressaoCorR2(pngRef, pngAtual, mascara, 0.01, 0.03);

				// Sabotagem controlada com a sombra VSM da rodada 3a na mesma vista e com a mesma máscara!
				await pageDesk.goto(`${URL_BASE}/prototipo-a3?${v.q}&sombra=vsm&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
				await aguardarPronto(pageDesk);
				const bufVsm = await pageDesk.screenshot();
				const pngVsm = PNG.sync.read(bufVsm);
				const resVsm = avaliarRegressaoCorR2(pngRef, pngVsm, mascara, 0.01, 0.03);

				const semMapa = ({ mapaDe: _m, ...resto }) => resto;
				resultadosAtual.push({ id: v.id, rotulo: v.rotulo, ...semMapa(resAtual) });
				resultadosVsm.push({ id: v.id, rotulo: v.rotulo, ...semMapa(resVsm) });

				linhasPrancha.push({
					id: v.id,
					rotulo: v.rotulo,
					largura: pngAtual.width,
					altura: pngAtual.height,
					resAtual,
					resVsm,
					overlayMascaraRgba: renderizarOverlayMascaraRgba(pngAtual, mascara),
					heatmapAtualRgba: renderizarHeatmapDeltaERgba(pngAtual.width, pngAtual.height, resAtual.mapaDe),
					heatmapVsmRgba: renderizarHeatmapDeltaERgba(pngAtual.width, pngAtual.height, resVsm.mapaDe),
				});
			}

			const pranchaRegPath = await gerarPranchaRegressaoCor(outDir, rodada, linhasPrancha);
			regressaoRel = path.relative(ROOT_DIR, pranchaRegPath).replace(/\\/g, '/');

			const piorMediaCena = Math.max(...resultadosAtual.map((r) => r.mediaCena));
			const piorP99Cena = Math.max(...resultadosAtual.map((r) => r.p99Cena));
			const piorMediaQuadro = Math.max(...resultadosAtual.map((r) => r.mediaQuadro));
			const piorP99Quadro = Math.max(...resultadosAtual.map((r) => r.p99Quadro));

			regressaoCorR2 = {
				ok: resultadosAtual.every((r) => r.ok),
				limiteMedia: 0.01,
				limiteP99: 0.03,
				piorMediaCena: Number(piorMediaCena.toFixed(5)),
				piorP99Cena: Number(piorP99Cena.toFixed(5)),
				piorMediaQuadro: Number(piorMediaQuadro.toFixed(5)),
				piorP99Quadro: Number(piorP99Quadro.toFixed(5)),
				pranchaRel: regressaoRel,
				vistas: resultadosAtual,
			};

			const vsmFalhouEmTodas = resultadosVsm.every((r) => !r.ok);
			const vsmPiorMediaCena = Math.max(...resultadosVsm.map((r) => r.mediaCena));
			const vsmPiorP99Cena = Math.max(...resultadosVsm.map((r) => r.p99Cena));
			const vsmPiorMediaQuadro = Math.max(...resultadosVsm.map((r) => r.mediaQuadro));
			const vsmPiorP99Quadro = Math.max(...resultadosVsm.map((r) => r.p99Quadro));
			sabotagemVsmRegressao = {
				detectouFail: vsmFalhouEmTodas,
				vistasQueFalharam: resultadosVsm.filter((r) => !r.ok).length,
				totalVistas: resultadosVsm.length,
				piorMediaQuadro: Number(vsmPiorMediaQuadro.toFixed(5)),
				piorP99Quadro: Number(vsmPiorP99Quadro.toFixed(5)),
				piorMediaCena: Number(vsmPiorMediaCena.toFixed(5)),
				piorP99Cena: Number(vsmPiorP99Cena.toFixed(5)),
				vistas: resultadosVsm,
			};

			console.log(`  regressão de cor vs R2 (4 vistas): quadro pior μ=${regressaoCorR2.piorMediaQuadro} (<=0,01), p99=${regressaoCorR2.piorP99Quadro} (<=0,03) | cena pior μ=${regressaoCorR2.piorMediaCena} (<=0,01) -> ${regressaoCorR2.ok ? 'PASS' : 'FAIL'}`);
			for (const r of resultadosAtual) {
				console.log(`    ${r.id}: quadro μ=${r.mediaQuadro} p99=${r.p99Quadro} | cena μ=${r.mediaCena} p99=${r.p99Cena} -> ${r.ok ? 'PASS' : 'FAIL'}`);
			}
			console.log(`  sabotagem VSM (4/4 devem dar FAIL): ${sabotagemVsmRegressao.vistasQueFalharam}/${sabotagemVsmRegressao.totalVistas} FAIL (quadro p99=${sabotagemVsmRegressao.piorP99Quadro}, cena μ=${sabotagemVsmRegressao.piorMediaCena}, p99=${sabotagemVsmRegressao.piorP99Cena}) -> ${sabotagemVsmRegressao.detectouFail ? 'PASS' : 'FAIL'}`);
			console.log(`  prancha regressão salva: ${regressaoRel}`);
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

		let emendasRel = null;
		if (rodada >= 3) {
			const emPath = await gerarEmendasComparativo(outDir, rodada);
			if (emPath) {
				emendasRel = path.relative(ROOT_DIR, emPath).replace(/\\/g, '/');
				console.log(`  emendas 3x salvo: ${emendasRel}`);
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
			emendasRel,
			regressaoCorR2,
			sabotagemVsmRegressao,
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
	{ criterio: 'Sem interpenetração entre sólidos diferentes (tri×tri)', ok: analiseNode.interpenetracao.ok, medido: `${analiseNode.interpenetracao.violacoes.length} violações (${analiseNode.interpenetracao.pecasVerificadas} sólidos)` },
	{ criterio: 'Continuidade da trilha (1%: Δy<=3%H, giro<=12°, Δlarg<=5%, fresta<=0,3%H)', ok: analiseNode.continuidadeTrilha.ok, medido: `Δy=${analiseNode.continuidadeTrilha.maxSaltoAlturaPctH}%H, giro=${analiseNode.continuidadeTrilha.maxGiroGraus}°, Δlarg=${analiseNode.continuidadeTrilha.maxSaltoLarguraPct}%, fresta=${analiseNode.continuidadeTrilha.maxFrestaPctH}%H` },
	{ criterio: 'Zero z-fighting (faces coplanares < 0,05% H sobrepostas)', ok: analiseNode.zFighting.ok, medido: `${analiseNode.zFighting.conflitos.length} conflitos` },
	{ criterio: 'Orçamento Mini-mundo (<= 20k tris, <= 25 draw calls)', ok: analiseNode.orcamento.ok, medido: `${analiseNode.orcamento.triangulosTotal} tris / ${analiseNode.orcamento.chamadasDesenhoTotal} calls` },
	{ criterio: 'analisarGeometria em cada peça (0 degen, 0 inv, 0 fendas)', ok: analiseNode.geometriaOk, medido: `${analiseNode.geometriaPorPeca.filter((g) => g.ok).length}/${analiseNode.geometriaPorPeca.length} peças ok` },
	{ criterio: 'Determinismo de buffers e 2 carregamentos idênticos', ok: analiseNode.determinismoBuffers.ok && Boolean(testesWeb?.carregamentosIdenticos.ok), medido: `hash=${analiseNode.determinismoBuffers.hashA}, diff=${testesWeb?.carregamentosIdenticos.pixelsDiferentes ?? -1}px` },
	{ criterio: 'Trilha 48 seções (>=80% larg em >=90%, 0 interrup)', ok: Boolean(testesWeb?.visibilidadeTrilha.ok), medido: `${testesWeb?.visibilidadeTrilha.secoesComPeloMenos80PctLargura ?? 0}/${testesWeb?.visibilidadeTrilha.totalSecoes ?? 48} (${testesWeb?.visibilidadeTrilha.pctSecoesOk ?? 0}%, média ${testesWeb?.visibilidadeTrilha.larguraVisivelMediaPct ?? 0}%, interrup=${testesWeb?.visibilidadeTrilha.secoesInterrompidas ?? -1})` },
	{ criterio: 'Cor capa Passaporte vs #27553b (ΔE OKLab <= 0,05)', ok: Boolean(testesWeb?.corCapaPassaporte.ok), medido: `ΔE=${testesWeb?.corCapaPassaporte.deltaEOklab ?? -1} (rgb ${testesWeb?.corCapaPassaporte.amostraSrgb?.join(',') ?? ''})` },
	{ criterio: 'Base branca (frente L >= 0,90 e topo > frente)', ok: Boolean(testesWeb?.corBaseBranca.ok), medido: `frente L=${testesWeb?.corBaseBranca.frenteL ?? -1}, topo L=${testesWeb?.corBaseBranca.topoL ?? -1}` },
	...(rodada >= 3
		? [
				{
					criterio: 'Regressão de cor vs Rodada 2 (4 vistas, ΔE μ<=0,01 e p99<=0,03)',
					ok: Boolean(testesWeb?.regressaoCorR2?.ok),
					medido: `quadro μ<=${testesWeb?.regressaoCorR2?.piorMediaQuadro ?? -1}, p99<=${testesWeb?.regressaoCorR2?.piorP99Quadro ?? -1} (cena μ<=${testesWeb?.regressaoCorR2?.piorMediaCena ?? -1})`,
				},
			]
		: []),
	{ criterio: 'Fração de #FFE100 (<= 10%)', ok: Boolean(testesWeb?.acentoAmarelo.ok), medido: `${testesWeb?.acentoAmarelo.fracaoPct ?? 0}%` },
	{ criterio: 'Interrupção da câmera sem salto', ok: Boolean(testesWeb?.interrupcaoCamera.ok), medido: `salto=${testesWeb?.interrupcaoCamera.saltoPosM ?? -1}m` },
	{ criterio: 'Mobile 390×844 sem corte lateral', ok: Boolean(testesWeb?.mobileSemCorte), medido: testesWeb?.mobileSemCorte ? 'inteira na largura' : 'cortada' },
	{ criterio: 'Console sem erros nem avisos', ok: consoleOk, medido: `${totalErrosConsole} erros, ${totalAvisosConsole} avisos` },
	{
		criterio: rodada >= 3 ? 'Prova de sabotagem (7/7 reprovam no gate)' : 'Prova de sabotagem (6/6 reprovam no gate)',
		ok: analiseNode.sabotagens.ok && (rodada < 3 || Boolean(testesWeb?.sabotagemVsmRegressao?.detectouFail)),
		medido:
			rodada >= 3
				? `altura, faceInv, flutua, interp, continuidade, zFight, sombraVSM = ${analiseNode.sabotagens.ok && testesWeb?.sabotagemVsmRegressao?.detectouFail ? '7/7 FAIL' : 'INCOMPLETO'}`
				: 'altura, faceInv, flutua, interp, continuidade, zFight = 6/6 FAIL',
	},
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
	'## Contatos permitidos no teste de interpenetração',
	'| Par | Justificativa |',
	'|---|---|',
	...CONTATOS_PERMITIDOS.map((c) => `| \`${c.a}\` × \`${c.b}\` | ${c.motivo} |`),
	'',
	...(testesWeb?.regressaoCorR2
		? [
				'## Regressão de cor vs Rodada 2 (1440×900, fora da máscara intencional)',
				`Prancha de máscara, diferença e sabotagem VSM: \`${testesWeb.regressaoCorR2.pranchaRel}\`.`,
				'| Vista | Máscara (% quadro) | Quadro μ ΔE (<=0,01) | Quadro p99 ΔE (<=0,03) | Cena μ ΔE (<=0,01) | Cena p99 ΔE | Status |',
				'|---|---:|---:|---:|---:|---:|---|',
				...testesWeb.regressaoCorR2.vistas.map(
					(v) =>
						`| ${v.rotulo} | ${v.fracaoMascaradaPct.toFixed(2)}% | ${v.mediaQuadro.toFixed(5)} | ${v.p99Quadro.toFixed(5)} | ${v.mediaCena.toFixed(5)} | ${v.p99Cena.toFixed(5)} | **${v.ok ? 'PASS' : 'FAIL'}** |`,
				),
				'',
			]
		: []),
	'## Prova de que o gate reprova (sabotagens controladas)',
	'| Sabotagem | Mutação aplicada | Resultado da função do gate | Gate pegou? |',
	'|---|---|---|---|',
	`| Altura | Casa do Mel escalada em +8% no eixo Y | **${analiseNode.sabotagens.altura.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (erro ${analiseNode.sabotagens.altura.detalhe?.erroPct}% > 2%) | ${analiseNode.sabotagens.altura.detectouFail ? 'SIM' : 'NÃO'} |`,
	`| Face invertida | Winding invertido (v1↔v2) no triângulo 0 da pedra | **${analiseNode.sabotagens.faceInvertida.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (windingInconsistente=${analiseNode.sabotagens.faceInvertida.windingInconsistente}) | ${analiseNode.sabotagens.faceInvertida.detectouFail ? 'SIM' : 'NÃO'} |`,
	`| Colmeia flutuando | Colmeia-1 elevada em +4% H acima do terreno | **${analiseNode.sabotagens.colmeiaFlutuando.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (erro=${analiseNode.sabotagens.colmeiaFlutuando.detalhe?.erroM} m > tol) | ${analiseNode.sabotagens.colmeiaFlutuando.detectouFail ? 'SIM' : 'NÃO'} |`,
	`| Interpenetração | Copa intrusa inserida atravessando o telhado da Casa do Mel | **${analiseNode.sabotagens.interpenetracao.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (${analiseNode.sabotagens.interpenetracao.violacoes.map((v) => v.par).join(', ')}) | ${analiseNode.sabotagens.interpenetracao.detectouFail ? 'SIM' : 'NÃO'} |`,
	`| Continuidade da trilha | Escada 2 deslocada em +2% H abrindo fresta na emenda | **${analiseNode.sabotagens.continuidadeTrilha.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (fresta=${analiseNode.sabotagens.continuidadeTrilha.maxFrestaPctH}% H > 0,3% H) | ${analiseNode.sabotagens.continuidadeTrilha.detectouFail ? 'SIM' : 'NÃO'} |`,
	`| Z-fighting | Placa coplanar a 0,01% H sobreposta ao Patamar 2 | **${analiseNode.sabotagens.zFighting.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (${analiseNode.sabotagens.zFighting.conflitos.map((c) => `${c.par} ${c.areaMaxCm2}cm²`).join(', ')}) | ${analiseNode.sabotagens.zFighting.detectouFail ? 'SIM' : 'NÃO'} |`,
	...(testesWeb?.sabotagemVsmRegressao
		? [
				`| Sombra VSM (R3a) | \`?sombra=vsm\` (\`VSMShadowMap\` onde \`vidro-topo-sombra\` projeta sombra) | **${testesWeb.sabotagemVsmRegressao.detectouFail ? 'FAIL' : 'PASS (ERRO)'}** (${testesWeb.sabotagemVsmRegressao.vistasQueFalharam}/${testesWeb.sabotagemVsmRegressao.totalVistas} vistas FAIL; quadro p99=${testesWeb.sabotagemVsmRegressao.piorP99Quadro.toFixed(4)} > 0,03; cena μ=${testesWeb.sabotagemVsmRegressao.piorMediaCena.toFixed(4)} > 0,01) | ${testesWeb.sabotagemVsmRegressao.detectouFail ? 'SIM' : 'NÃO'} |`,
			]
		: []),
	'',
];

fs.writeFileSync(path.join(outDir, 'resumo.md'), `${linhasResumo.join('\n')}\n`, 'utf8');
console.log(`[A3 rodada ${rodada}] Resumo gravado em docs/gauntlet/a3/rodada-${rodada}/resumo.md`);

if (!tudoOk) {
	console.error('[A3] Gate REPROVADO em pelo menos um critério. Consulte resumo.md e metricas.json.');
	process.exit(1);
}
console.log('[A3] Gate concluído com TODOS os critérios PASS!');
