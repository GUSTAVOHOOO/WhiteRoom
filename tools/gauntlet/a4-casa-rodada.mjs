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
import { avaliarModuloPeca } from '../low-poly/gate.mjs';
import { analisarGeometria } from '../low-poly/geometria.mjs';
import { deltaEOklab, linearSrgbParaOklab, srgbParaLinear } from '../low-poly/cor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const PORTA = Number(process.env.PORTA_GATE || 4417);
const HOST = '127.0.0.1';
const URL_BASE = `http://${HOST}:${PORTA}`;

const _watchdogCasa = setTimeout(() => {
	console.error('[TIMEOUT] Gate A4 Casa excedeu 5 minutos.');
	process.exit(124);
}, 300_000);
_watchdogCasa.unref();

const argRodada = process.argv[2] ?? '1';
if (!/^\d+$/.test(argRodada)) {
	console.error('Uso: node tools/gauntlet/a4-casa-rodada.mjs [numero-da-rodada]');
	process.exit(1);
}

const rodada = Number(argRodada);
const outDir = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'casa', `rodada-${rodada}`);
const cacheDir = path.join(ROOT_DIR, 'node_modules', '.cache', 'a4-casa-gate');
const estudosAbrigoDir = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/abrigo';
const dirA3R3 = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(cacheDir, { recursive: true });

function rodarComandoRaiz(linha) {
	const inicio = Date.now();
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
	const limite = Date.now() + timeoutMs;
	while (Date.now() < limite) {
		if (await servidorRespondendo(url)) return true;
		await new Promise((r) => setTimeout(r, 250));
	}
	return false;
}

function encerrarArvorePid(pid) {
	if (!pid) return;
	if (process.platform === 'win32') {
		spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
	} else {
		try {
			process.kill(-pid, 'SIGTERM');
		} catch {
			try {
				process.kill(pid, 'SIGTERM');
			} catch {
				// já encerrado
			}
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

async function otimizarPng(caminho, { palette = false, quality = 90 } = {}) {
	const buf = fs.readFileSync(caminho);
	const out = await sharp(buf)
		.png({
			compressionLevel: 9,
			palette,
			quality: palette ? quality : 100,
			effort: 8,
		})
		.toBuffer();
	fs.writeFileSync(caminho, out);
}

/**
 * Carrega src/scripts/prototipo-a3 diretamente no Node via strip-types + hook para imports .ts sem extensão.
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
	const [medidas, paleta, vitrine, abrigo] = await Promise.all([
		imp('medidas.ts'),
		imp('paleta.ts'),
		imp('vitrine.ts'),
		imp('pecas/abrigo.ts'),
	]);
	return { medidas, paleta, vitrine, abrigo };
}

function verificarRegrasCodigoAbrigo() {
	const arq = path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'abrigo.ts');
	const txt = fs.readFileSync(arq, 'utf8');
	const semCom = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
	const padroes = [
		{ nome: 'Math.random', re: /\bMath\.random\b/ },
		{ nome: 'seededRandom', re: /\bseededRandom\b/ },
		{ nome: 'THREE.Line*', re: /\b(?:new\s+THREE\.)?Line(?:Segments|Loop)?\s*\(/ },
		{ nome: 'TextureLoader/CanvasTexture', re: /\b(?:TextureLoader|CanvasTexture|DataTexture)\b/ },
		{ nome: 'transmission', re: /\btransmission\s*:/ },
		{ nome: 'EffectComposer', re: /\bEffectComposer\b/ },
	];
	const violacoes = [];
	for (const p of padroes) {
		if (p.re.test(semCom)) violacoes.push(p.nome);
	}
	return { ok: violacoes.length === 0, violacoes };
}

function hashObjeto3D(obj) {
	obj.updateMatrixWorld(true);
	const h = crypto.createHash('sha256');
	obj.traverse((no) => {
		if (!no.isMesh) return;
		h.update(no.name || '');
		h.update(Buffer.from(new Float32Array(no.matrixWorld.elements).buffer));
		const pos = no.geometry?.attributes?.position?.array;
		const col = no.geometry?.attributes?.color?.array;
		if (pos) h.update(Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength));
		if (col) h.update(Buffer.from(col.buffer, col.byteOffset, col.byteLength));
	});
	return h.digest('hex').slice(0, 16);
}

// ==================== VALIDADORES GEOMÉTRICOS DA CASA DO MEL ====================

function validarCaixaDeclarada(abrigoObj, H, toleranciaPct = 0.5) {
	abrigoObj.updateMatrixWorld(true);
	const box = new THREE.Box3().setFromObject(abrigoObj);
	const med = {
		largura: box.max.x - box.min.x,
		altura: box.max.y - box.min.y,
		profundidade: box.max.z - box.min.z,
		minY: box.min.y,
	};
	const alvos = [
		{ eixo: 'largura', medido: med.largura, esperado: 0.32 * H },
		{ eixo: 'altura', medido: med.altura, esperado: 0.26 * H },
		{ eixo: 'profundidade', medido: med.profundidade, esperado: 0.24 * H },
	];
	const itens = alvos.map((a) => {
		const erroPct = (Math.abs(a.medido - a.esperado) / a.esperado) * 100;
		return {
			eixo: a.eixo,
			medidoFracH: Number((a.medido / H).toFixed(4)),
			esperadoFracH: Number((a.esperado / H).toFixed(4)),
			erroPct: Number(erroPct.toFixed(3)),
			ok: erroPct <= toleranciaPct,
		};
	});
	const baseZeroOk = Math.abs(med.minY) <= 0.0005 * H;
	return {
		ok: itens.every((i) => i.ok) && baseZeroOk,
		toleranciaPct,
		minYFracH: Number((med.minY / H).toFixed(5)),
		baseZeroOk,
		itens,
	};
}

/**
 * Valida a fresta recuada sob os caibros entre parede e telhado diretamente via raycast horizontal
 * sobre a malha 3D real da peça (R2: fechada por dentro com filete quente #FFF4D2 e miolo recuado,
 * sem vazar o fundo a 90°/270°; detecta sabotagem de parede rente fechando o recuo).
 */
function validarFrestaVentilada(abrigoObj, H) {
	abrigoObj.updateMatrixWorld(true);
	const malhas = [];
	abrigoObj.traverse((no) => {
		if (no.isMesh) malhas.push(no);
	});
	const ray = new THREE.Raycaster();

	// Faixa sob os caibros [20,1% H .. 21,1% H]: acima da folga de 0,05% H no topo da parede (19,9% H);
	// filete interno luminoso/madeira recuado fica em z <= +0,082 H (caibros se destacam à frente).
	const ysFrac = [0.201, 0.2035, 0.206, 0.2085, 0.211];
	const nx = 41;
	const xMin = -0.118 * H;
	const xMax = 0.118 * H;

	let totalRaios = 0;
	let raiosRecuados = 0;
	let raiosVazandoFundo = 0;
	let raiosLuzQuente = 0;
	let totalVolumeBranco = 0;
	const livrePorY = [];

	for (const yf of ysFrac) {
		let recuadosLinha = 0;
		for (let i = 0; i < nx; i++) {
			const x = xMin + ((xMax - xMin) * i) / (nx - 1);
			ray.set(new THREE.Vector3(x, yf * H, 0.25 * H), new THREE.Vector3(0, 0, -1));
			const hits = ray.intersectObjects(malhas, false);
			totalRaios++;
			if (x >= -0.042 * H) totalVolumeBranco++;
			if (hits.length === 0) {
				raiosVazandoFundo++;
			} else if (hits[0].point.z < 0.082 * H) {
				raiosRecuados++;
				recuadosLinha++;
				if (x >= -0.042 * H && hits[0].object?.name === 'abrigo-janela-luz') raiosLuzQuente++;
			}
		}
		livrePorY.push({ yFracH: yf, fracaoLivre: Number((recuadosLinha / nx).toFixed(3)) });
	}

	// Raios laterais (+X -> -X a 90°): 0% vazamento para o fundo e plano recuado atrás da fachada lateral (x < 0,1275 H; filete=+0,126 H, fachada=+0,129 H)
	let raiosLatRecuados = 0;
	let raiosLatVazando = 0;
	const nz = 21;
	for (let i = 0; i < nz; i++) {
		const z = (-0.075 + (0.15 * i) / (nz - 1)) * H;
		ray.set(new THREE.Vector3(0.25 * H, 0.205 * H, z), new THREE.Vector3(-1, 0, 0));
		const hits = ray.intersectObjects(malhas, false);
		if (hits.length === 0) raiosLatVazando++;
		else if (hits[0].point.x < 0.1275 * H) raiosLatRecuados++;
	}

	const fracaoLivreFrontal = raiosRecuados / totalRaios;
	const fracaoLivreLateral = raiosLatRecuados / nz;
	const fracaoLuzQuente = totalVolumeBranco > 0 ? raiosLuzQuente / totalVolumeBranco : 0;
	const ok =
		raiosVazandoFundo === 0 &&
		raiosLatVazando === 0 &&
		fracaoLivreFrontal >= 0.65 &&
		fracaoLivreLateral >= 0.5 &&
		fracaoLuzQuente >= 0.6;
	return {
		ok,
		fracaoLivreFrontal: Number(fracaoLivreFrontal.toFixed(4)),
		fracaoLivreLateral: Number(fracaoLivreLateral.toFixed(4)),
		fracaoLuzQuente: Number(fracaoLuzQuente.toFixed(4)),
		raiosVazandoFundo,
		raiosLatVazando,
		minimoFrontal: 0.65,
		minimoLateral: 0.5,
		livrePorY,
	};
}

/**
 * Valida que o telhado é um plano limpo único (sem canto caído como no Estudo B)
 * e que o beiral mantém espessura vertical constante nos 4 cantos (consertando o canto fino do Estudo A).
 */
function validarTelhadoPlanoEBeiral(abrigoObj, H) {
	abrigoObj.updateMatrixWorld(true);
	const meshEst = abrigoObj.getObjectByName('abrigo-estrutura');
	const pos = meshEst?.geometry?.attributes?.position;
	if (!pos) return { ok: false, motivo: 'abrigo-estrutura ausente' };

	const v0 = new THREE.Vector3();
	const v1 = new THREE.Vector3();
	const v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const n = new THREE.Vector3();
	const mat = meshEst.matrixWorld;

	// Coleta triângulos do plano superior da folha de cobertura (exclui o forro abaixo dela)
	const candTopo = [];
	const totalTri = Math.floor(pos.count / 3);
	let maxYmCobertura = -Infinity;
	for (let t = 0; t < totalTri; t++) {
		v0.fromBufferAttribute(pos, t * 3).applyMatrix4(mat);
		v1.fromBufferAttribute(pos, t * 3 + 1).applyMatrix4(mat);
		v2.fromBufferAttribute(pos, t * 3 + 2).applyMatrix4(mat);
		e1.subVectors(v1, v0);
		e2.subVectors(v2, v0);
		n.crossVectors(e1, e2).normalize();
		const ym = (v0.y + v1.y + v2.y) / 3;
		const spanX = Math.max(Math.abs(v0.x), Math.abs(v1.x), Math.abs(v2.x));
		if (ym > 0.22 * H && n.y > 0.85 && spanX > 0.135 * H) {
			if (ym > maxYmCobertura) maxYmCobertura = ym;
			candTopo.push({ ym, pts: [v0.clone(), v1.clone(), v2.clone()] });
		}
	}

	// Seleciona apenas a face superior da folha de cobertura (descarta o topo do forro, ~1,38% H abaixo),
	// preservando triângulos do topo mesmo se um canto for puxado para baixo na sabotagem (-2% H).
	const ptsTopo = [];
	const trisTelhadoTop = candTopo.filter((c) => c.ym >= maxYmCobertura - 0.0125 * H);
	// Se a sabotagem abaixou um canto de um triângulo do topo (ym cai ~0,7% H), ele ainda entra na janela de 1,1% H,
	// enquanto o forro fica ~1,45% H abaixo do topo da cobertura!
	for (const c of trisTelhadoTop) {
		ptsTopo.push(...c.pts);
	}

	if (ptsTopo.length < 4) {
		return { ok: false, motivo: 'face superior do telhado não encontrada' };
	}

	// Ajusta plano y = a*x + b*z + c por mínimos quadrados nos vértices do topo do telhado
	let sXX = 0, sXZ = 0, sX = 0, sZZ = 0, sZ = 0, sXY = 0, sZY = 0, sY = 0;
	const m = ptsTopo.length;
	for (const p of ptsTopo) {
		sXX += p.x * p.x;
		sXZ += p.x * p.z;
		sX += p.x;
		sZZ += p.z * p.z;
		sZ += p.z;
		sXY += p.x * p.y;
		sZY += p.z * p.y;
		sY += p.y;
	}
	const M = new THREE.Matrix3().set(sXX, sXZ, sX, sXZ, sZZ, sZ, sX, sZ, m);
	const rhs = new THREE.Vector3(sXY, sZY, sY);
	const coef = rhs.clone().applyMatrix3(M.clone().invert());

	let maxDesvioPlano = 0;
	for (const p of ptsTopo) {
		const yEsp = coef.x * p.x + coef.y * p.z + coef.z;
		const d = Math.abs(p.y - yEsp);
		if (d > maxDesvioPlano) maxDesvioPlano = d;
	}

	// Verifica espessura nos 4 cantos do beiral externo (vértices com |x| > 15% H e |z| > 11% H)
	const cantos = [
		{ nome: 'frente-esq', sx: -1, sz: 1 },
		{ nome: 'frente-dir', sx: 1, sz: 1 },
		{ nome: 'fundo-dir', sx: 1, sz: -1 },
		{ nome: 'fundo-esq', sx: -1, sz: -1 },
	];
	const espessurasCantos = [];
	for (const c of cantos) {
		let minY = Infinity;
		let maxY = -Infinity;
		for (let i = 0; i < pos.count; i++) {
			v0.fromBufferAttribute(pos, i).applyMatrix4(mat);
			if (v0.y < 0.21 * H) continue;
			if (c.sx * v0.x > 0.145 * H && c.sz * v0.z > 0.105 * H) {
				if (v0.y < minY) minY = v0.y;
				if (v0.y > maxY) maxY = v0.y;
			}
		}
		const esp = Number.isFinite(minY) && Number.isFinite(maxY) ? maxY - minY : 0;
		espessurasCantos.push({
			canto: c.nome,
			espessuraFracH: Number((esp / H).toFixed(4)),
		});
	}

	const esps = espessurasCantos.map((e) => e.espessuraFracH);
	const minEsp = Math.min(...esps);
	const maxEsp = Math.max(...esps);
	const variacaoEsp = maxEsp - minEsp;
	const maxDesvioFracH = maxDesvioPlano / H;

	// Plano deve ter desvio <= 0,2% H, e espessura nos 4 cantos >= 0,8% H com variação <= 0,2% H
	const ok = maxDesvioFracH <= 0.002 && minEsp >= 0.008 && variacaoEsp <= 0.002;
	return {
		ok,
		maxDesvioPlanoFracH: Number(maxDesvioFracH.toFixed(5)),
		limiteDesvioFracH: 0.002,
		minEspessuraCantoFracH: Number(minEsp.toFixed(4)),
		variacaoEspessuraFracH: Number(variacaoEsp.toFixed(4)),
		inclinacaoXGraus: Number(((Math.atan(-coef.y) * 180) / Math.PI).toFixed(2)),
		cantos: espessurasCantos,
	};
}

/**
 * Valida folga do telhado/abrigo contra a copa do ipê e contra as paredes do vidro (>= 2% H).
 */
function validarFolgasVizinhanca(vitRef, VITRINE, H) {
	vitRef.raiz.updateMatrixWorld(true);
	const boxAbr = new THREE.Box3().setFromObject(vitRef.abrigo);
	const boxArv = new THREE.Box3().setFromObject(vitRef.arvore);

	const folgaVidroDir = VITRINE.meiaLarguraVidro - boxAbr.max.x;
	const folgaVidroEsq = boxAbr.min.x - -VITRINE.meiaLarguraVidro;
	const folgaVidroFundo = boxAbr.min.z - -VITRINE.meiaProfundidadeVidro;
	const folgaVidroFrente = VITRINE.meiaProfundidadeVidro - boxAbr.max.z;
	const folgaVidroTopo = vitRef.yTopoVidro - boxAbr.max.y;
	const folgaVidroMin = Math.min(folgaVidroDir, folgaVidroEsq, folgaVidroFundo, folgaVidroFrente, folgaVidroTopo);

	// Distância euclidiana entre AABBs do abrigo e do ipê
	const dx = Math.max(0, boxAbr.min.x - boxArv.max.x, boxArv.min.x - boxAbr.max.x);
	const dy = Math.max(0, boxAbr.min.y - boxArv.max.y, boxArv.min.y - boxAbr.max.y);
	const dz = Math.max(0, boxAbr.min.z - boxArv.max.z, boxArv.min.z - boxAbr.max.z);
	const folgaIpe = Math.hypot(dx, dy, dz);

	const minExigida = 0.02 * H;
	return {
		ok: folgaVidroMin >= minExigida && folgaIpe >= minExigida,
		folgaVidroMinFracH: Number((folgaVidroMin / H).toFixed(4)),
		folgaIpeFracH: Number((folgaIpe / H).toFixed(4)),
		minimoFracH: 0.02,
	};
}

// ==================== INTERPENETRAÇÃO E Z-FIGHTING (MESMO CONTRATO DA A3) ====================

const CONTATOS_PERMITIDOS = [
	['terreno-solo', 'base-compacta'],
	['vidro-arestas', 'base-compacta'],
	['terreno-solo', 'arvore-ipe'],
	['terreno-solo', 'abrigo-estrutura'],
	['terreno-solo', 'colmeia-*'],
	['terreno-solo', 'colmeias-instanciadas*'],
	['terreno-solo', 'pedra-*'],
	['terreno-solo', 'vegetacao-apoio'],
	['terreno-solo', 'marcos-lote'],
	['abrigo-estrutura', 'abrigo-telhado'],
	['abrigo-estrutura', 'abrigo-janela-luz'],
];

const MALHAS_NAO_SOLIDAS = new Set([
	'vidro-tras', 'vidro-esq', 'vidro-dir', 'vidro-frente', 'vidro-topo', 'vidro-topo-sombra', 'piso-sombra',
]);

function casaNome(nome, padrao) {
	return padrao.endsWith('*') ? nome.startsWith(padrao.slice(0, -1)) : nome === padrao;
}

function ehContatoPermitido(a, b) {
	return CONTATOS_PERMITIDOS.some(([p1, p2]) => (casaNome(a, p1) && casaNome(b, p2)) || (casaNome(a, p2) && casaNome(b, p1)));
}

function extrairPecasSolidas(raiz) {
	raiz.updateMatrixWorld(true);
	const pecas = [];
	const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
	const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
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
		if (tris.length > 0) pecas.push({ nome: nomePeca, tris, box: [bMinX, bMinY, bMinZ, bMaxX, bMaxY, bMaxZ] });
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
	return a[0] <= b[3] + pad && a[3] >= b[0] - pad && a[1] <= b[4] + pad && a[4] >= b[1] - pad && a[2] <= b[5] + pad && a[5] >= b[2] - pad;
}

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

function validarInterpenetracaoVitrine(vitRef, H) {
	const pecas = extrairPecasSolidas(vitRef.raiz);
	const violacoes = [];
	const minSeg = 0.0003 * H;
	for (let i = 0; i < pecas.length; i++) {
		for (let j = i + 1; j < pecas.length; j++) {
			const pA = pecas[i], pB = pecas[j];
			if (ehContatoPermitido(pA.nome, pB.nome)) continue;
			if (!boxesSobrepoem(pA.box, pB.box, -1e-4)) continue;
			let qtd = 0;
			for (const tA of pA.tris) {
				if (tA.minX > pB.box[3] || tA.maxX < pB.box[0] || tA.minY > pB.box[4] || tA.maxY < pB.box[1] || tA.minZ > pB.box[5] || tA.maxZ < pB.box[2]) continue;
				for (const tB of pB.tris) {
					if (tA.minX > tB.maxX || tA.maxX < tB.minX || tA.minY > tB.maxY || tA.maxY < tB.minY || tA.minZ > tB.maxZ || tA.maxZ < tB.minZ) continue;
					if (intersecaoTriTriEstrita(tA, tB, 1e-5, minSeg) > 0) qtd++;
				}
			}
			if (qtd > 0) violacoes.push({ par: `${pA.nome} × ${pB.nome}`, triangulosCruzados: qtd });
		}
	}
	return { ok: violacoes.length === 0, pecasVerificadas: pecas.length, violacoes };
}

// ==================== REGRESSÃO DE COR (SÓ ÁREA DA CASA DO MEL + SOMBRA DELA) ====================

function rasterizarMascaraPolis(largura, altura, tris, dilatePx = 8) {
	const raw = new Uint8Array(largura * altura);
	for (const [ax, ay, bx, by, cx, cy] of tris) {
		const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
		const maxX = Math.min(largura - 1, Math.ceil(Math.max(ax, bx, cx)));
		const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
		const maxY = Math.min(altura - 1, Math.ceil(Math.max(ay, by, cy)));
		const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
		if (Math.abs(area) < 1e-5) continue;
		const sinal = area > 0 ? 1 : -1;
		for (let y = minY; y <= maxY; y++) {
			const py = y + 0.5;
			for (let x = minX; x <= maxX; x++) {
				const px = x + 0.5;
				const e0 = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) * sinal;
				if (e0 < -1e-4) continue;
				const e1 = ((cx - bx) * (py - by) - (cy - by) * (px - bx)) * sinal;
				if (e1 < -1e-4) continue;
				const e2 = ((ax - cx) * (py - cy) - (ay - cy) * (px - cx)) * sinal;
				if (e2 < -1e-4) continue;
				raw[y * largura + x] = 1;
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
				const dy = yy - y;
				for (let xx = x0; xx <= x1; xx++) {
					const dx = xx - x;
					if (dx * dx + dy * dy <= r2) out[yy * largura + xx] = 1;
				}
			}
		}
	}
	return out;
}

function avaliarRegressaoForaMascara(pngRef, pngAtual, mascara, limMedia = 0.01, limP99 = 0.03) {
	const w = pngRef.width, hPx = pngRef.height;
	const total = w * hPx;
	const mapaDe = new Float32Array(total);
	const valoresQuadro = [];
	const valoresCena = [];
	let mascarados = 0;

	for (let i = 0; i < total; i++) {
		if (mascara[i]) {
			mascarados++;
			continue;
		}
		const off = i * 4;
		const r0 = pngRef.data[off] / 255, g0 = pngRef.data[off + 1] / 255, b0 = pngRef.data[off + 2] / 255;
		const r1 = pngAtual.data[off] / 255, g1 = pngAtual.data[off + 1] / 255, b1 = pngAtual.data[off + 2] / 255;
		const lab0 = linearSrgbParaOklab(srgbParaLinear(r0), srgbParaLinear(g0), srgbParaLinear(b0));
		const lab1 = linearSrgbParaOklab(srgbParaLinear(r1), srgbParaLinear(g1), srgbParaLinear(b1));
		const de = deltaEOklab(lab0, lab1);
		mapaDe[i] = de;
		valoresQuadro.push(de);
		// Fundo #FAFAF8 tem (250,250,248)
		const ehFundo = Math.abs(r0 - 250 / 255) < 0.02 && Math.abs(g0 - 250 / 255) < 0.02 && Math.abs(b0 - 248 / 255) < 0.02;
		if (!ehFundo) valoresCena.push(de);
	}

	valoresQuadro.sort((a, b) => a - b);
	valoresCena.sort((a, b) => a - b);
	const mean = (arr) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);
	const p99 = (arr) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.99))] : 0);

	const mediaQuadro = mean(valoresQuadro);
	const p99Quadro = p99(valoresQuadro);
	const mediaCena = mean(valoresCena);
	const p99Cena = p99(valoresCena);
	const ok = mediaQuadro <= limMedia && p99Quadro <= limP99 && mediaCena <= limMedia;

	return {
		ok,
		pctMascara: Number(((mascarados / total) * 100).toFixed(2)),
		mediaQuadro: Number(mediaQuadro.toFixed(5)),
		p99Quadro: Number(p99Quadro.toFixed(5)),
		mediaCena: Number(mediaCena.toFixed(5)),
		p99Cena: Number(p99Cena.toFixed(5)),
		mapaDe,
	};
}

function renderizarOverlayMascaraRgba(pngAtual, mascara) {
	const w = pngAtual.width, hPx = pngAtual.height;
	const out = Buffer.alloc(w * hPx * 4);
	for (let i = 0; i < w * hPx; i++) {
		const o = i * 4;
		if (mascara[i]) {
			out[o] = Math.round(pngAtual.data[o] * 0.55 + 240 * 0.45);
			out[o + 1] = Math.round(pngAtual.data[o + 1] * 0.55 + 160 * 0.45);
			out[o + 2] = Math.round(pngAtual.data[o + 2] * 0.55 + 40 * 0.45);
			out[o + 3] = 255;
		} else {
			out[o] = pngAtual.data[o];
			out[o + 1] = pngAtual.data[o + 1];
			out[o + 2] = pngAtual.data[o + 2];
			out[o + 3] = 255;
		}
	}
	return out;
}

function renderizarHeatmapDeltaERgba(w, hPx, mapaDe, mascara) {
	const out = Buffer.alloc(w * hPx * 4);
	for (let i = 0; i < w * hPx; i++) {
		const o = i * 4;
		if (mascara[i]) {
			out[o] = 36; out[o + 1] = 42; out[o + 2] = 48; out[o + 3] = 255;
			continue;
		}
		const t = Math.min(1, mapaDe[i] / 0.05);
		out[o] = Math.round(248 - t * 20);
		out[o + 1] = Math.round(248 - t * 210);
		out[o + 2] = Math.round(246 - t * 220);
		out[o + 3] = 255;
	}
	return out;
}

function svgCabecalho(largura, altura, titulo, subtitulo = '') {
	return Buffer.from(
		`<svg width="${largura}" height="${altura}" xmlns="http://www.w3.org/2000/svg">` +
			`<rect width="${largura}" height="${altura}" fill="#FAFAF8"/>` +
			`<text x="16" y="26" font-family="system-ui,Segoe UI,sans-serif" font-size="18" font-weight="700" fill="#1E201D">${titulo}</text>` +
			(subtitulo
				? `<text x="16" y="45" font-family="system-ui,Segoe UI,sans-serif" font-size="13" fill="#5A5D58">${subtitulo}</text>`
				: '') +
			`</svg>`,
	);
}

// ==================== EXECUÇÃO PRINCIPAL DO GATE ====================

console.log(`=== Gate A4 Casa do Mel — Rodada ${rodada} (porta ${PORTA}) ===`);

// 1) Check, Build e Regras de Código
const checkRes = rodarComandoRaiz('npm run check');
const buildRes = rodarComandoRaiz('npm run build');
const codigoRes = verificarRegrasCodigoAbrigo();
console.log(`  astro check: ${checkRes.ok ? 'PASS' : 'FAIL'}`);
console.log(`  astro build: ${buildRes.ok ? 'PASS' : 'FAIL'}`);
console.log(`  regras código abrigo.ts: ${codigoRes.ok ? 'PASS' : 'FAIL'}`);

// 2) Empacota abrigo.ts com rolldown (three externo) e roda tools/low-poly/gate.mjs
const bundlePath = path.join(cacheDir, 'abrigo.mjs');
const binRolldown = path.join(ROOT_DIR, 'node_modules', '.bin', process.platform === 'win32' ? 'rolldown.cmd' : 'rolldown');
const bundleRes = rodarComandoRaiz(`"${binRolldown}" src/scripts/prototipo-a3/pecas/abrigo.ts --format esm --external three -o "${bundlePath}"`);
if (!bundleRes.ok) {
	console.error('Erro ao empacotar abrigo.ts:', bundleRes.stderr || bundleRes.stdout);
	process.exit(1);
}
const gateLowPoly = await avaliarModuloPeca(bundlePath, { gerarPngs: false });
const { silhuetasPng: _ign, ...gateLowPolyLimpo } = gateLowPoly;
console.log(
	`  tools/low-poly/gate.mjs: ${gateLowPoly.veredito} (${gateLowPoly.resumo.PASS} PASS, ${gateLowPoly.resumo.FAIL} FAIL, ${gateLowPoly.resumo.AVISO} AVISO, ${gateLowPoly.resumo.HUMANO} HUMANO)`,
);

// 3) Validações geométricas em Node (caixa, folgas, fresta, telhado plano, interpenetração, determinismo, 2 sabotagens)
const { medidas, vitrine, abrigo } = await carregarModulosA3Node();
const peca1 = abrigo.criarAbrigo({ modoCor: 'v0' });
const peca2 = abrigo.criarAbrigo({ modoCor: 'v0' });
const hash1 = hashObjeto3D(peca1);
const hash2 = hashObjeto3D(peca2);
const determinismoNode = { ok: hash1 === hash2, hash1, hash2 };

const geomPeca = analisarGeometria(peca1, { alturaH: medidas.H });
const orcamentoPeca = {
	ok:
		geomPeca.triangulos >= 300 &&
		geomPeca.triangulos <= 900 &&
		geomPeca.chamadasDesenho >= 1 &&
		geomPeca.chamadasDesenho <= 2 &&
		geomPeca.triangulosDegenerados === 0,
	triangulos: geomPeca.triangulos,
	chamadasDesenho: geomPeca.chamadasDesenho,
	degenerados: geomPeca.triangulosDegenerados,
	bordas: geomPeca.arestasBorda,
	naoManifold: geomPeca.arestasNaoManifold,
	windingInconsistente: geomPeca.arestasWindingInconsistente,
	cascasInvertidas: geomPeca.cascasInvertidas,
};

const caixaRes = validarCaixaDeclarada(peca1, medidas.H, 0.5);
const frestaRes = validarFrestaVentilada(peca1, medidas.H);
const telhadoRes = validarTelhadoPlanoEBeiral(peca1, medidas.H);

const vitRef = vitrine.criarVitrine({ modoCor: 'v0', modoBase: 'baixa' });
const folgasRes = validarFolgasVizinhanca(vitRef, medidas.VITRINE, medidas.H);
const interpRes = validarInterpenetracaoVitrine(vitRef, medidas.H);

// 3b) Duas sabotagens obrigatórias do briefing (docs/gauntlet/a4/casa.md):
// Sabotagem 1: fresta fechada (parede fechando o vão entre corpo e telhado)
const pecaSabFresta = abrigo.criarAbrigo({ modoCor: 'v0' });
const tampaFresta = new THREE.Mesh(
	new THREE.BoxGeometry(0.258 * medidas.H, 0.036 * medidas.H, 0.178 * medidas.H),
	new THREE.MeshBasicMaterial(),
);
tampaFresta.position.set(0, 0.20 * medidas.H, 0);
pecaSabFresta.add(tampaFresta);
const sabFrestaRes = validarFrestaVentilada(pecaSabFresta, medidas.H);

// Sabotagem 2: canto do telhado 2% H mais baixo (como o defeito do Estudo B)
const pecaSabCanto = abrigo.criarAbrigo({ modoCor: 'v0' });
const meshSab = pecaSabCanto.getObjectByName('abrigo-estrutura');
const posSab = meshSab.geometry.attributes.position;
for (let i = 0; i < posSab.count; i++) {
	const x = posSab.getX(i);
	const y = posSab.getY(i);
	const z = posSab.getZ(i);
	// Puxa o canto frente-direito (+X, +Z) do telhado para baixo em 2% H
	if (y > 0.205 * medidas.H && x > 0.10 * medidas.H && z > 0.08 * medidas.H) {
		posSab.setY(i, y - 0.02 * medidas.H);
	}
}
posSab.needsUpdate = true;
const sabCantoRes = validarTelhadoPlanoEBeiral(pecaSabCanto, medidas.H);

const sabotagensRes = {
	ok: !sabFrestaRes.ok && !sabCantoRes.ok,
	frestaFechada: { detectouFail: !sabFrestaRes.ok, resultado: sabFrestaRes },
	cantoTelhadoBaixo: { detectouFail: !sabCantoRes.ok, resultado: sabCantoRes },
};

console.log(`  orçamento peça: ${orcamentoPeca.triangulos} tris / ${orcamentoPeca.chamadasDesenho} calls -> ${orcamentoPeca.ok ? 'PASS' : 'FAIL'}`);
console.log(`  caixa declarada (<=0,5%): ${caixaRes.ok ? 'PASS' : 'FAIL'} (${caixaRes.itens.map((i) => `${i.eixo}=${(i.medidoFracH * 100).toFixed(2)}%H`).join(', ')})`);
console.log(`  fresta ventilada: ${frestaRes.ok ? 'PASS' : 'FAIL'} (frente=${(frestaRes.fracaoLivreFrontal * 100).toFixed(1)}%, lat=${(frestaRes.fracaoLivreLateral * 100).toFixed(1)}%)`);
console.log(`  telhado plano e beiral constante: ${telhadoRes.ok ? 'PASS' : 'FAIL'} (desvio=${(telhadoRes.maxDesvioPlanoFracH * 100).toFixed(3)}%H, minCanto=${(telhadoRes.minEspessuraCantoFracH * 100).toFixed(2)}%H)`);
console.log(`  folgas vidro/ipê (>=2% H): ${folgasRes.ok ? 'PASS' : 'FAIL'} (vidro=${(folgasRes.folgaVidroMinFracH * 100).toFixed(2)}%H, ipê=${(folgasRes.folgaIpeFracH * 100).toFixed(2)}%H)`);
console.log(`  interpenetração Vitrine (${interpRes.pecasVerificadas} sólidos): ${interpRes.violacoes.length} violações -> ${interpRes.ok ? 'PASS' : 'FAIL'}`);
console.log(`  sabotagens (2/2 FAIL): fresta=${!sabFrestaRes.ok ? 'FAIL(ok)' : 'ESCAPOU'}, canto=${!sabCantoRes.ok ? 'FAIL(ok)' : 'ESCAPOU'} -> ${sabotagensRes.ok ? 'PASS' : 'FAIL'}`);

// 4) Servidor Astro dedicado na porta 4417 + 1 navegador Chromium
const consoleMsgs = { erros: [], avisos: [], pageErrors: [] };
function anexarConsole(page, ctx) {
	page.on('console', (m) => {
		if (m.type() === 'error') consoleMsgs.erros.push({ ctx, txt: m.text() });
		else if (m.type() === 'warning') consoleMsgs.avisos.push({ ctx, txt: m.text() });
	});
	page.on('pageerror', (e) => consoleMsgs.pageErrors.push({ ctx, txt: e.message }));
}

let servidor = null;
let carregamentosIdenticos = { ok: false, pixelsDiferentes: -1 };
let regressaoCasa = null;

try {
	const jaAtivo = await servidorRespondendo(`${URL_BASE}/prototipo-a3`);
	if (!jaAtivo) {
		servidor = spawn(`npx astro dev --port ${PORTA} --host ${HOST}`, {
			cwd: ROOT_DIR,
			shell: true,
			stdio: ['ignore', 'pipe', 'pipe'],
		});
		const pronto = await aguardarServidor(`${URL_BASE}/prototipo-a3`, 35000);
		if (!pronto) throw new Error(`Servidor Astro na porta ${PORTA} não respondeu em 35s.`);
	}

	const browser = await abrirNavegador();
	try {
		async function silenciarToolbar(ctx) {
			await ctx.addInitScript(() => {
				const rm = () => document.querySelectorAll('astro-dev-toolbar').forEach((e) => e.remove());
				const init = () => {
					rm();
					if (document.documentElement) {
						new MutationObserver(rm).observe(document.documentElement, { childList: true, subtree: true });
					}
				};
				if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', init);
				else init();
			});
		}

		async function aguardarPronto(page) {
			await page.waitForFunction(() => document.documentElement.dataset.a3Pronto === '1', undefined, { timeout: 25000 });
			await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; visibility: hidden !important; }' });
			await page.evaluate(() => {
				document.querySelectorAll('astro-dev-toolbar').forEach((e) => e.remove());
				return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			});
		}

		// 4.1) Capturas isoladas 1536×1536 (3/4, frente, perfil, topo × cinza e cor) + 3 silhuetas pretas
		const ctxIso = await browser.newContext({ viewport: { width: 1536, height: 1536 }, deviceScaleFactor: 1 });
		await silenciarToolbar(ctxIso);
		const pageIso = await ctxIso.newPage();
		anexarConsole(pageIso, 'isolada-1536');

		// Intercepta camera.ts só quando solicitamos ângulos alternativos (frente/perfil/topo),
		// mantendo 100% intacto o motor de luz, renderer e enquadramento da A3 sem editar src/!
		let overrideAngulo = null;
		await pageIso.route('**/src/scripts/prototipo-a3/camera.ts*', async (route) => {
			const resp = await route.fetch();
			let body = await resp.text();
			if (overrideAngulo) {
				body = body.replace(
					/vetorDirecaoEsferica\(\s*32\s*,\s*20\s*\)/,
					`vetorDirecaoEsferica(${overrideAngulo.az}, ${overrideAngulo.el})`,
				);
			}
			await route.fulfill({ response: resp, body });
		});

		const angulosIsolados = [
			{ id: 'tres-quartos', ang: null }, // câmera oficial codex-peca (32°, 20°)
			{ id: 'frente', ang: { az: 0, el: 8 } },
			{ id: 'perfil', ang: { az: 90, el: 8 } },
			{ id: 'topo', ang: { az: 0, el: 86 } },
		];

		for (const corModo of ['cinza', 'v0']) {
			const sufixo = corModo === 'cinza' ? 'cinza' : 'cor';
			for (const item of angulosIsolados) {
				overrideAngulo = item.ang;
				await pageIso.goto(`${URL_BASE}/prototipo-a3?peca=abrigo&cor=${corModo}&estatico=1&limpo=1`, {
					waitUntil: 'networkidle',
				});
				await aguardarPronto(pageIso);
				const arq = path.join(outDir, `isolada-${item.id}-${sufixo}.png`);
				await pageIso.screenshot({ path: arq });
				await otimizarPng(arq, { palette: corModo === 'cinza', quality: 95 });
			}
		}

		// 3 silhuetas pretas (frente, tres-quartos, perfil) em 768×768 para leitura imediata
		await pageIso.setViewportSize({ width: 768, height: 768 });
		for (const item of [
			{ id: 'frente', ang: { az: 0, el: 12 } },
			{ id: 'tres-quartos', ang: null },
			{ id: 'perfil', ang: { az: 90, el: 12 } },
		]) {
			overrideAngulo = item.ang;
			await pageIso.goto(`${URL_BASE}/prototipo-a3?peca=abrigo&cor=silhueta&estatico=1&limpo=1`, {
				waitUntil: 'networkidle',
			});
			await aguardarPronto(pageIso);
			const arq = path.join(outDir, `silhueta-${item.id}.png`);
			await pageIso.screenshot({ path: arq });
			await otimizarPng(arq, { palette: true, quality: 100 });
		}
		overrideAngulo = null;
		await ctxIso.close();

		// 4.2) Vitrine 1440×900: aproximação e perto (cor + cinza), determinismo 2 execuções e regressão vs A3 R3
		const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
		await silenciarToolbar(ctxDesk);
		const pageDesk = await ctxDesk.newPage();
		anexarConsole(pageDesk, 'vitrine-1440x900');

		const capturasVitrine = {};
		for (const [id, q] of [
			['aproximacao-cor', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
			['aproximacao-cinza', 'cam=aproximacao&base=baixa&cor=cinza&giro=12'],
			['perto-cor', 'cam=perto&base=baixa&cor=v0&giro=12'],
			['perto-cinza', 'cam=perto&base=baixa&cor=cinza&giro=12'],
		]) {
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await aguardarPronto(pageDesk);
			const buf = await pageDesk.screenshot();
			capturasVitrine[id] = buf;
			if (id === 'aproximacao-cor' || id === 'perto-cor') {
				const arq = path.join(outDir, `vitrine-${id.replace('-cor', '')}-depois.png`);
				fs.writeFileSync(arq, buf);
				await otimizarPng(arq, { palette: false });
			}
		}

		// Determinismo no navegador: segundo carregamento de aproximacao-cor
		await pageDesk.goto(`${URL_BASE}/prototipo-a3?cam=aproximacao&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, {
			waitUntil: 'networkidle',
		});
		await aguardarPronto(pageDesk);
		const buf2 = await pageDesk.screenshot();
		const p1 = PNG.sync.read(capturasVitrine['aproximacao-cor']);
		const p2 = PNG.sync.read(buf2);
		const diffPx = pixelmatch(p1.data, p2.data, null, p1.width, p1.height, { threshold: 0.0 });
		carregamentosIdenticos = { ok: diffPx === 0, pixelsDiferentes: diffPx };
		console.log(`  dois carregamentos idênticos: diff=${diffPx}px -> ${carregamentosIdenticos.ok ? 'PASS' : 'FAIL'}`);

		// Regressão de cor vs A3 Rodada 3 (máscara APENAS da Casa do Mel + sombra dela!)
		// Calculamos os triângulos projetados da caixa do abrigo + caixa da sombra do abrigo no Patamar 3/fundo
		// diretamente em Node usando a câmera exata do controlador!
		const mascarasPorCam = {};
		const posAbrX = medidas.ABRIGO_POS_FRAC.x * medidas.H;
		const posAbrZ = medidas.ABRIGO_POS_FRAC.z * medidas.H;
		const yP3 = medidas.VITRINE.baseAltura + medidas.PATAMARES.p3;
		// Direção oposta ao sol (DIRECAO_SOL = (0.435, 0.707, 0.557).normalize()): sombra cai para (-X, -Z)
		const sol = new THREE.Vector3(0.435, 0.707, 0.557).normalize();

		for (const [camId, q] of [
			['aproximacao', 'cam=aproximacao&base=baixa&cor=v0&giro=12'],
			['perto', 'cam=perto&base=baixa&cor=v0&giro=12'],
		]) {
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?${q}&estatico=1&limpo=1`, { waitUntil: 'networkidle' });
			await aguardarPronto(pageDesk);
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
			const trisCaixa = (x0, x1, y0, y1, z0, z1) => {
				const c = [
					[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
					[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
				].map(([x, y, z]) => proj(new THREE.Vector3(x, y, z)));
				const f = [
					[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
					[0, 4, 5], [0, 5, 1], [2, 6, 7], [2, 7, 3],
					[0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2],
				];
				return f.map(([a, b, d]) => [c[a][0], c[a][1], c[b][0], c[b][1], c[d][0], c[d][1]]);
			};

			// 1) Volume da Casa do Mel
			const ax0 = posAbrX - 0.165 * medidas.H;
			const ax1 = posAbrX + 0.165 * medidas.H;
			const ay0 = yP3 - 0.005 * medidas.H;
			const ay1 = yP3 + 0.265 * medidas.H;
			const az0 = posAbrZ - 0.125 * medidas.H;
			const az1 = posAbrZ + 0.125 * medidas.H;

			// 2) Sombra projetada da Casa do Mel sobre o terreno P3/P2 e vegetação atrás-esquerda (-X, -Z)
			const hCasa = 0.26 * medidas.H;
			const sxOff = -(sol.x / sol.y) * hCasa;
			const szOff = -(sol.z / sol.y) * hCasa;
			const trisSombra = trisCaixa(
				ax0 + sxOff,
				ax1,
				yP3 - 0.015 * medidas.H,
				yP3 + 0.16 * medidas.H,
				az0 + szOff,
				az1,
			);
			const trisAbr = trisCaixa(ax0, ax1, ay0, ay1, az0, az1);
			// 3) Halo curto da PointLight da janela na fachada/patamar imediato
			const trisHalo = trisCaixa(
				ax0 - 0.02 * medidas.H,
				ax1 + 0.02 * medidas.H,
				yP3 - 0.01 * medidas.H,
				yP3 + 0.20 * medidas.H,
				az1 - 0.02 * medidas.H,
				az1 + 0.06 * medidas.H,
			);
			mascarasPorCam[camId] = rasterizarMascaraPolis(1440, 900, [...trisAbr, ...trisSombra, ...trisHalo], 10);
		}

		const vistasReg = [
			{ id: 'aproximacao-cor', cam: 'aproximacao', rotulo: 'Aproximação · Cor' },
			{ id: 'aproximacao-cinza', cam: 'aproximacao', rotulo: 'Aproximação · Cinza' },
			{ id: 'perto-cor', cam: 'perto', rotulo: 'Perto · Cor' },
			{ id: 'perto-cinza', cam: 'perto', rotulo: 'Perto · Cinza' },
		];
		const resReg = [];
		const linhasReg = [];
		for (const v of vistasReg) {
			const pngRef = PNG.sync.read(fs.readFileSync(path.join(dirA3R3, `${v.id}.png`)));
			const pngAtu = PNG.sync.read(capturasVitrine[v.id]);
			const masc = mascarasPorCam[v.cam];
			const r = avaliarRegressaoForaMascara(pngRef, pngAtu, masc, 0.01, 0.03);
			const { mapaDe, ...limpo } = r;
			resReg.push({ id: v.id, rotulo: v.rotulo, ...limpo });
			linhasReg.push({
				rotulo: v.rotulo,
				limpo,
				overlay: renderizarOverlayMascaraRgba(pngAtu, masc),
				heatmap: renderizarHeatmapDeltaERgba(1440, 900, mapaDe, masc),
			});
		}
		regressaoCasa = {
			ok: resReg.every((r) => r.ok),
			vistas: resReg,
		};
		console.log(`  regressão de cor vs A3 R3 (fora da Casa + sombra): ${regressaoCasa.ok ? 'PASS' : 'FAIL'}`);
		for (const r of resReg) {
			console.log(`    ${r.id}: máscara=${r.pctMascara}%, quadro μ=${r.mediaQuadro}, p99=${r.p99Quadro}, cena μ=${r.mediaCena} -> ${r.ok ? 'PASS' : 'FAIL'}`);
		}

		// Gera prancha visual de máscara + diferença (regressao-casa.png)
		const pw = 640, ph = 400, head = 46;
		const compReg = [];
		for (let i = 0; i < linhasReg.length; i++) {
			const l = linhasReg[i];
			const y0 = i * (ph + head);
			const ovBuf = await sharp(l.overlay, { raw: { width: 1440, height: 900, channels: 4 } }).resize(pw, ph).png().toBuffer();
			const hmBuf = await sharp(l.heatmap, { raw: { width: 1440, height: 900, channels: 4 } }).resize(pw, ph).png().toBuffer();
			compReg.push({
				input: svgCabecalho(
					pw * 2,
					head,
					`${l.rotulo} — ${l.limpo.ok ? 'PASS' : 'FAIL'}`,
					`Máscara Casa+sombra: ${l.limpo.pctMascara}% | Fora da máscara: quadro μ=${l.limpo.mediaQuadro}, p99=${l.limpo.p99Quadro}, cena μ=${l.limpo.mediaCena}`,
				),
				left: 0,
				top: y0,
			});
			compReg.push({ input: ovBuf, left: 0, top: y0 + head });
			compReg.push({ input: hmBuf, left: pw, top: y0 + head });
		}
		const regPath = path.join(outDir, 'regressao-casa.png');
		await sharp({
			create: { width: pw * 2, height: linhasReg.length * (ph + head), channels: 4, background: { r: 250, g: 250, b: 248, alpha: 1 } },
		})
			.composite(compReg)
			.png({ compressionLevel: 9, palette: true, quality: 90 })
			.toFile(regPath);

		// Gera prancha Antes (A3 R3) × Depois (A4) da Vitrine (aproximação e perto)
		const aw = 720, ah = 450, aHead = 44;
		const antesAprox = await sharp(path.join(dirA3R3, 'aproximacao-cor.png')).resize(aw, ah).png().toBuffer();
		const depoisAprox = await sharp(capturasVitrine['aproximacao-cor']).resize(aw, ah).png().toBuffer();
		const antesPerto = await sharp(path.join(dirA3R3, 'perto-cor.png')).resize(aw, ah).png().toBuffer();
		const depoisPerto = await sharp(capturasVitrine['perto-cor']).resize(aw, ah).png().toBuffer();
		await sharp({
			create: { width: aw * 2, height: (ah + aHead) * 2, channels: 4, background: { r: 250, g: 250, b: 248, alpha: 1 } },
		})
			.composite([
				{ input: svgCabecalho(aw, aHead, 'Aproximação — Antes (A3 R3)'), left: 0, top: 0 },
				{ input: svgCabecalho(aw, aHead, 'Aproximação — Depois (A4 Casa do Mel)'), left: aw, top: 0 },
				{ input: antesAprox, left: 0, top: aHead },
				{ input: depoisAprox, left: aw, top: aHead },
				{ input: svgCabecalho(aw, aHead, 'Perto — Antes (A3 R3)'), left: 0, top: ah + aHead },
				{ input: svgCabecalho(aw, aHead, 'Perto — Depois (A4 Casa do Mel)'), left: aw, top: ah + aHead },
				{ input: antesPerto, left: 0, top: ah + aHead * 2 },
				{ input: depoisPerto, left: aw, top: ah + aHead * 2 },
			])
			.png({ compressionLevel: 9, palette: true, quality: 92 })
			.toFile(path.join(outDir, 'vitrine-antes-depois.png'));

		await ctxDesk.close();

		// 4.3) Mobile 390×844 (Vitrine inteira + recorte focado na Casa do Mel)
		const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
		await silenciarToolbar(ctxMob);
		const pageMob = await ctxMob.newPage();
		anexarConsole(pageMob, 'mobile-390x844');

		await pageMob.goto(`${URL_BASE}/prototipo-a3?cam=perto&base=baixa&cor=v0&giro=12&estatico=1&limpo=1`, {
			waitUntil: 'networkidle',
		});
		await aguardarPronto(pageMob);
		const mobPath = path.join(outDir, 'vitrine-mobile-390x844.png');
		await pageMob.screenshot({ path: mobPath });
		await otimizarPng(mobPath, { palette: true, quality: 92 });
		await ctxMob.close();
	} finally {
		await browser.close();
	}
} finally {
	if (servidor) encerrarArvorePid(servidor.pid);
}

// 5) Gera comparar-a4.png FORA do repositório (protótipo A3 | Estudo A aprovado | Peça A4)
const protPath = path.join(estudosAbrigoDir, 'entrada-cor.png');
const estudoPath = path.join(estudosAbrigoDir, 'estudo-a.png');
const pecaA4Path = path.join(outDir, 'isolada-tres-quartos-cor.png');
const compararPath = path.join(estudosAbrigoDir, 'comparar-a4.png');
if (fs.existsSync(protPath) && fs.existsSync(estudoPath) && fs.existsSync(pecaA4Path)) {
	const cw = 768, ch = 768, cHead = 54;
	const pProt = await sharp(protPath).resize(cw, ch).png().toBuffer();
	const pEst = await sharp(estudoPath).resize(cw, ch).png().toBuffer();
	const pA4 = await sharp(pecaA4Path).resize(cw, ch).png().toBuffer();
	await sharp({
		create: { width: cw * 3, height: ch + cHead, channels: 4, background: { r: 250, g: 250, b: 248, alpha: 1 } },
	})
		.composite([
			{ input: svgCabecalho(cw, cHead, '1. Protótipo A3 (entrada-cor)', '1188 tris · 3 chamadas'), left: 0, top: 0 },
			{ input: svgCabecalho(cw, cHead, '2. Estudo A aprovado pelo dono', 'Alvo de forma, fresta e proporção'), left: cw, top: 0 },
			{
				input: svgCabecalho(
					cw,
					cHead,
					`3. Peça A4 — Casa do Mel (R${rodada})`,
					`${orcamentoPeca.triangulos} tris · ${orcamentoPeca.chamadasDesenho} chamadas · paleta 20 cores`,
				),
				left: cw * 2,
				top: 0,
			},
			{ input: pProt, left: 0, top: cHead },
			{ input: pEst, left: cw, top: cHead },
			{ input: pA4, left: cw * 2, top: cHead },
		])
		.png({ compressionLevel: 9 })
		.toFile(compararPath);
	console.log(`  comparar-a4.png salvo fora do git: ${compararPath}`);
}

// 6) Calcula tamanho total da pasta da rodada (limite <= 3 MB)
const consoleLimpo =
	consoleMsgs.erros.length === 0 && consoleMsgs.avisos.length === 0 && consoleMsgs.pageErrors.length === 0;

function medirTamanhoPasta(dir) {
	let bytes = 0;
	for (const f of fs.readdirSync(dir)) {
		const st = fs.statSync(path.join(dir, f));
		if (st.isFile()) bytes += st.size;
	}
	return bytes;
}

const criterios = [
	{ nome: 'astro check (0 erros)', ok: checkRes.ok, medido: `exit ${checkRes.exitCode}` },
	{ nome: 'astro build (0 erros)', ok: buildRes.ok, medido: `exit ${buildRes.exitCode}` },
	{ nome: 'Console sem erros nem avisos', ok: consoleLimpo, medido: `${consoleMsgs.erros.length} erros, ${consoleMsgs.avisos.length} avisos, ${consoleMsgs.pageErrors.length} pageErrors` },
	{ nome: 'Regras de código em abrigo.ts', ok: codigoRes.ok, medido: `${codigoRes.violacoes.length} violações` },
	{ nome: 'Triângulos (300–900), chamadas (1–2) e 0 degenerados', ok: orcamentoPeca.ok, medido: `${orcamentoPeca.triangulos} tris, ${orcamentoPeca.chamadasDesenho} calls, ${orcamentoPeca.degenerados} degen` },
	{ nome: 'Topologia fechada (0 bordas, 0 inv, 0 não-manifold)', ok: orcamentoPeca.bordas === 0 && orcamentoPeca.naoManifold === 0 && orcamentoPeca.windingInconsistente === 0 && orcamentoPeca.cascasInvertidas === 0, medido: `${orcamentoPeca.bordas} bordas, ${orcamentoPeca.naoManifold} não-manifold, ${orcamentoPeca.windingInconsistente} winding, ${orcamentoPeca.cascasInvertidas} cascas inv` },
	{ nome: 'Altura e caixa declaradas (<= 0,5%)', ok: caixaRes.ok, medido: caixaRes.itens.map((i) => `${i.eixo}=${(i.medidoFracH * 100).toFixed(2)}%H (${i.erroPct}%)`).join('; ') },
	{ nome: 'Fresta ventilada contínua aberta', ok: frestaRes.ok, medido: `frente=${(frestaRes.fracaoLivreFrontal * 100).toFixed(1)}%, lateral=${(frestaRes.fracaoLivreLateral * 100).toFixed(1)}%` },
	{ nome: 'Telhado único plano e beiral de espessura constante', ok: telhadoRes.ok, medido: `desvio=${(telhadoRes.maxDesvioPlanoFracH * 100).toFixed(3)}%H, minCanto=${(telhadoRes.minEspessuraCantoFracH * 100).toFixed(2)}%H, Δ=${(telhadoRes.variacaoEspessuraFracH * 100).toFixed(3)}%H` },
	{ nome: 'Folgas vidro e copa do ipê (>= 2% H)', ok: folgasRes.ok, medido: `vidro=${(folgasRes.folgaVidroMinFracH * 100).toFixed(2)}%H, ipê=${(folgasRes.folgaIpeFracH * 100).toFixed(2)}%H` },
	{ nome: 'Interpenetração Vitrine inteira (0 violações)', ok: interpRes.ok, medido: `${interpRes.violacoes.length} violações em ${interpRes.pecasVerificadas} sólidos` },
	{ nome: 'Regressão de cor vs A3 R3 (só área da Casa + sombra)', ok: Boolean(regressaoCasa?.ok), medido: regressaoCasa ? regressaoCasa.vistas.map((v) => `${v.id}: μ=${v.mediaQuadro}/p99=${v.p99Quadro}`).join('; ') : 'n/a' },
	{ nome: 'Determinismo (2 execuções + 2 carregamentos idênticos)', ok: determinismoNode.ok && carregamentosIdenticos.ok, medido: `hash=${determinismoNode.hash1}, diff=${carregamentosIdenticos.pixelsDiferentes}px` },
	{ nome: 'Sabotagens (fresta fechada; canto telhado -2% H)', ok: sabotagensRes.ok, medido: `fresta=${sabotagensRes.frestaFechada.detectouFail ? 'FAIL' : 'PASS'}, canto=${sabotagensRes.cantoTelhadoBaixo.detectouFail ? 'FAIL' : 'PASS'}` },
];

const resumoObj = {
	rodada,
	vereditoGatePeca: criterios.every((c) => c.ok) ? 'PASS' : 'FAIL',
	gateLowPoly: gateLowPolyLimpo,
	criterios,
	orcamentoPeca,
	caixaRes,
	frestaRes,
	telhadoRes,
	folgasRes,
	interpRes,
	regressaoCasa,
	determinismoNode,
	carregamentosIdenticos,
	sabotagensRes,
	consoleMsgs,
};

fs.writeFileSync(path.join(outDir, 'metricas.json'), JSON.stringify(resumoObj, null, 2) + '\n', 'utf8');

const bytesTotais = medirTamanhoPasta(outDir);
const mbTotais = bytesTotais / (1024 * 1024);
criterios.push({
	nome: 'Tamanho total da rodada (<= 3 MB)',
	ok: mbTotais <= 3.0,
	medido: `${mbTotais.toFixed(2)} MB`,
});

const linhasMd = [
	`# Gate A4 — Casa do Mel (Rodada ${rodada})`,
	'',
	`- **Gate da peça:** \`${criterios.every((c) => c.ok) ? 'PASS' : 'FAIL'}\` · Tamanho da pasta: **${mbTotais.toFixed(2)} MB** (limite 3,00 MB)`,
	`- **Gate low-poly v0 (\`tools/low-poly/gate.mjs\`):** \`${gateLowPoly.veredito}\` (${gateLowPoly.resumo.PASS} PASS · ${gateLowPoly.resumo.FAIL} FAIL · ${gateLowPoly.resumo.AVISO} AVISO · ${gateLowPoly.resumo.HUMANO} HUMANO)`,
	'',
	'## Critérios da peça',
	'| Critério | Status | Medido |',
	'|---|---|---|',
	...criterios.map((c) => `| ${c.nome} | **${c.ok ? 'PASS' : 'FAIL'}** | ${c.medido} |`),
	'',
	'## Regras de `tools/low-poly/gate.mjs` (v0)',
	'| Regra | Status | Medido | Limite |',
	'|---|---|---|---|',
	...gateLowPoly.regras.map((r) => `| ${r.regra} | **${r.status}** | ${String(r.medido).replace(/\|/g, '\\|')} | ${String(r.limite).replace(/\|/g, '\\|')} |`),
	'',
];
fs.writeFileSync(path.join(outDir, 'resumo.md'), linhasMd.join('\n'), 'utf8');
console.log(`=== Concluído: ${mbTotais.toFixed(2)} MB em ${path.relative(ROOT_DIR, outDir)} ===`);
console.log(`Gate da peça: ${criterios.every((c) => c.ok) ? 'PASS' : 'FAIL'}`);
if (!criterios.every((c) => c.ok)) {
	for (const c of criterios.filter((x) => !x.ok)) console.log(`  FAIL: ${c.nome} -> ${c.medido}`);
	process.exit(1);
}
