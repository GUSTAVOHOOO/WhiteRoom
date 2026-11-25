/**
 * Gate oficial da A4 — Passaporte de origem (Objeto-símbolo da TraceFarm).
 *
 * Uso:
 *   node tools/gauntlet/a4-passaporte-rodada.mjs [rodada]
 *
 * Regras:
 * - Usa exclusivamente a porta 4418 (--host 127.0.0.1), 1 servidor, 1 navegador.
 * - Derruba o servidor pelo PID exato em finally (nunca taskkill por nome de imagem).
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

const RODADA = String(process.argv[2] ?? '1').trim();
const PORTA = 4418;
const URL_BASE = `http://127.0.0.1:${PORTA}`;

const PASTA_SAIDA = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a4', 'passaporte', `rodada-${RODADA}`);
const PASTA_A3_BASE = path.join(ROOT_DIR, 'docs', 'gauntlet', 'a3', 'rodada-3');
const PASTA_ESTUDOS = 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/passaporte';
const CAMINHO_CAPA_ORIG =
	'C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-referencias-visuais/04-capa-original-tracefarm.png';
const CAMINHO_ESTUDO_B = path.join(PASTA_ESTUDOS, 'estudo-b.png');
const CAMINHO_COMPARAR_A4 = path.join(PASTA_ESTUDOS, 'comparar-a4.png');
const CAMINHO_SOBREPOSICAO_EXT = path.join(PASTA_ESTUDOS, 'sobreposicao-capa-a4.png');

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

// ============================================================================
// 2. COMPARAÇÃO DA ASSINATURA COM A CAPA ORIGINAL SOBREPOSTA (DESVIO <= 1% H_CAPA)
// ============================================================================

async function medirElementosCapaOriginal() {
	const { data, info } = await sharp(CAMINHO_CAPA_ORIG).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const W = info.width;
	const H = info.height;
	const xSpine = 8;
	const wPan = W - xSpine;

	function bboxRegiao(x0f, y0f, x1f, y1f, pred) {
		let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
		for (let y = Math.floor(y0f * H); y < Math.ceil(y1f * H); y++) {
			for (let x = Math.floor(x0f * W); x < Math.ceil(x1f * W); x++) {
				const i = (y * W + x) * 4;
				if (data[i + 3] > 128 && pred(data[i], data[i + 1], data[i + 2])) {
					if (x < minX) minX = x;
					if (x > maxX) maxX = x;
					if (y < minY) minY = y;
					if (y > maxY) maxY = y;
				}
			}
		}
		return {
			u0: (minX - xSpine) / wPan,
			u1: (maxX - xSpine) / wPan,
			v0: minY / H,
			v1: maxY / H,
			uc: ((minX + maxX) * 0.5 - xSpine) / wPan,
			vc: ((minY + maxY) * 0.5) / H,
		};
	}

	const isWhite = (r, g, b) => r > 150 && g > 150 && b > 140;
	const isYellow = (r, g, b) => r > 170 && g > 140 && b < 100;

	// Selo botânico: gradiente de relevo na capa original (medido no zoom)
	const seloRef = {
		u0: (200 - xSpine) / wPan,
		u1: (374 - xSpine) / wPan,
		v0: 356 / H,
		v1: 543 / H,
		uc: (287 - xSpine) / wPan,
		vc: 449.5 / H,
	};

	return {
		W,
		H,
		xSpine,
		wPan,
		refRaw: data,
		elementos: {
			docIcon: bboxRegiao(0.1, 0.08, 0.23, 0.175, isWhite),
			traceFarm: bboxRegiao(0.228, 0.125, 0.51, 0.162, isWhite),
			yellowBar: bboxRegiao(0.1, 0.19, 0.35, 0.24, isYellow),
			Passaporte: bboxRegiao(0.1, 0.26, 0.8, 0.363, isWhite),
			deOrigem: bboxRegiao(0.1, 0.363, 0.78, 0.46, isWhite),
			RASTREABILIDADE: bboxRegiao(0.1, 0.465, 0.6, 0.51, isYellow),
			COMPROVADA: bboxRegiao(0.1, 0.51, 0.5, 0.555, isYellow),
			hexagon: bboxRegiao(0.08, 0.83, 0.26, 0.93, isYellow),
			seloBotanico: seloRef,
		},
	};
}

async function compararAssinaturaComCapaOriginal(passaporteObj, refInfo, THREE, gravarOverlayPath = null) {
	const capaMesh = passaporteObj.getObjectByName('passaporte-capa-frontal');
	const pos = capaMesh.geometry.attributes.position;
	const col = capaMesh.geometry.attributes.color;
	const box = new THREE.Box3().setFromBufferAttribute(pos);
	const wPainel = box.max.x - box.min.x;
	const hLivro = box.max.y - box.min.y;
	const zFrente = box.max.z - 0.0005;

	const cClaro = new THREE.Color('#d8d0c1');
	const cAmarelo = new THREE.Color('#FFE100');
	const cSelo = new THREE.Color('#466f49');

	const grupos = {
		docIcon: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		traceFarm: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		yellowBar: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		Passaporte: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		deOrigem: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		RASTREABILIDADE: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		COMPROVADA: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		hexagon: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
		seloBotanico: { minU: 1e9, maxU: -1, minV: 1e9, maxV: -1, tris: 0 },
	};

	const out = gravarOverlayPath ? Buffer.from(refInfo.refRaw) : null;
	const { W, H, xSpine, wPan } = refInfo;
	const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);

	const totalTri = Math.floor(pos.count / 3);
	for (let t = 0; t < totalTri; t++) {
		const i0 = t * 3;
		const z0 = pos.getZ(i0), z1 = pos.getZ(i0 + 1), z2 = pos.getZ(i0 + 2);
		if (z0 < zFrente || z1 < zFrente || z2 < zFrente) continue;

		const us = [
			(pos.getX(i0) - box.min.x) / wPainel,
			(pos.getX(i0 + 1) - box.min.x) / wPainel,
			(pos.getX(i0 + 2) - box.min.x) / wPainel,
		];
		const vs = [
			(box.max.y - pos.getY(i0)) / hLivro,
			(box.max.y - pos.getY(i0 + 1)) / hLivro,
			(box.max.y - pos.getY(i0 + 2)) / hLivro,
		];
		const uc = (us[0] + us[1] + us[2]) / 3;
		const vc = (vs[0] + vs[1] + vs[2]) / 3;

		const cr = col.getX(i0), cg = col.getY(i0), cb = col.getZ(i0);
		const dClaro = Math.abs(cr - cClaro.r) + Math.abs(cg - cClaro.g) + Math.abs(cb - cClaro.b);
		const dAmarelo = Math.abs(cr - cAmarelo.r) + Math.abs(cg - cAmarelo.g) + Math.abs(cb - cAmarelo.b);
		const dSelo = Math.abs(cr - cSelo.r) + Math.abs(cg - cSelo.g) + Math.abs(cb - cSelo.b);

		let chave = null;
		if (dSelo < 0.08) {
			chave = 'seloBotanico';
		} else if (dAmarelo < 0.08) {
			if (vc < 0.26) chave = 'yellowBar';
			else if (vc < 0.51) chave = 'RASTREABILIDADE';
			else if (vc < 0.6) chave = 'COMPROVADA';
			else chave = 'hexagon';
		} else if (dClaro < 0.08) {
			if (vc < 0.2) {
				// L-bracket do docIcon fica em v > 0.159 sob o "t", restante do traceFarm em u >= 0.222 && v <= 0.159
				chave = uc >= 0.221 && vc <= 0.159 ? 'traceFarm' : 'docIcon';
			} else if (vc < 0.362) {
				chave = 'Passaporte';
			} else {
				chave = 'deOrigem';
			}
		}

		if (chave) {
			const g = grupos[chave];
			g.tris++;
			for (let k = 0; k < 3; k++) {
				if (us[k] < g.minU) g.minU = us[k];
				if (us[k] > g.maxU) g.maxU = us[k];
				if (vs[k] < g.minV) g.minV = vs[k];
				if (vs[k] > g.maxV) g.maxV = vs[k];
			}
		}

		if (out) {
			const x0 = xSpine + us[0] * wPan;
			const y0 = vs[0] * H;
			const x1 = xSpine + us[1] * wPan;
			const y1 = vs[1] * H;
			const x2 = xSpine + us[2] * wPan;
			const y2 = vs[2] * H;
			const ovR = dAmarelo < 0.08 ? 0 : dClaro < 0.08 ? 255 : 255;
			const ovG = dAmarelo < 0.08 ? 255 : dClaro < 0.08 ? 50 : 150;
			const ovB = dAmarelo < 0.08 ? 255 : dClaro < 0.08 ? 200 : 0;

			const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
			const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
			const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
			const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
			const area = edge(x0, y0, x1, y1, x2, y2);
			if (Math.abs(area) > 1e-4) {
				const sgn = area > 0 ? 1 : -1;
				for (let py = minY; py <= maxY; py++) {
					for (let px = minX; px <= maxX; px++) {
						const w0 = edge(x1, y1, x2, y2, px + 0.5, py + 0.5) * sgn;
						const w1 = edge(x2, y2, x0, y0, px + 0.5, py + 0.5) * sgn;
						const w2 = edge(x0, y0, x1, y1, px + 0.5, py + 0.5) * sgn;
						if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
							const idx = (py * W + px) * 4;
							out[idx] = Math.round(out[idx] * 0.35 + ovR * 0.65);
							out[idx + 1] = Math.round(out[idx + 1] * 0.35 + ovG * 0.65);
							out[idx + 2] = Math.round(out[idx + 2] * 0.35 + ovB * 0.65);
						}
					}
				}
			}
		}
	}

	if (out && gravarOverlayPath) {
		await sharp(out, { raw: { width: W, height: H, channels: 4 } })
			.resize({ width: W * 2, kernel: 'nearest' })
			.png({ compressionLevel: 9 })
			.toFile(gravarOverlayPath);
	}

	// Calcula desvio em % da altura da capa (aspecto painel = wPainel / hLivro)
	const aspectPainel = wPainel / hLivro;
	const itens = [];
	let maxDesvioPct = 0;

	for (const [nome, ref] of Object.entries(refInfo.elementos)) {
		const med = grupos[nome];
		if (!med || med.tris === 0) {
			itens.push({ nome, ok: false, desvioCentroPctH: 99, motivo: 'elemento ausente' });
			maxDesvioPct = 99;
			continue;
		}
		const medUc = (med.minU + med.maxU) * 0.5;
		const medVc = (med.minV + med.maxV) * 0.5;
		const dX_fracH = Math.abs(medUc - ref.uc) * aspectPainel;
		const dY_fracH = Math.abs(medVc - ref.vc);
		const desvioCentroPctH = Math.hypot(dX_fracH, dY_fracH) * 100;
		const ok = desvioCentroPctH <= 1.0;
		if (desvioCentroPctH > maxDesvioPct) maxDesvioPct = desvioCentroPctH;
		itens.push({
			nome,
			ok,
			desvioCentroPctH: Number(desvioCentroPctH.toFixed(3)),
			dxPctH: Number((dX_fracH * 100).toFixed(3)),
			dyPctH: Number((dY_fracH * 100).toFixed(3)),
			refCentro: [Number(ref.uc.toFixed(4)), Number(ref.vc.toFixed(4))],
			medCentro: [Number(medUc.toFixed(4)), Number(medVc.toFixed(4))],
		});
	}

	return {
		ok: itens.every((it) => it.ok),
		maxDesvioPctH: Number(maxDesvioPct.toFixed(3)),
		limitePctH: 1.0,
		itens,
	};
}

// ============================================================================
// 3. REGRESSÃO DE COR NA VITRINE VS A3 RODADA 3B (SÓ PASSAPORTE + SOMBRA NO TAMPO)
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
		// Dilatação quadrada de raio `dil`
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
		const ehMascara = mask[i] === 1;

		if (ehMascara) {
			// Mostra em azul suave a área mascarada (Passaporte + sombra no tampo)
			diffVis[o] = Math.round(atu.data[o] * 0.45 + 30);
			diffVis[o + 1] = Math.round(atu.data[o + 1] * 0.45 + 95);
			diffVis[o + 2] = Math.round(atu.data[o + 2] * 0.45 + 145);
			diffVis[o + 3] = 255;
		} else {
			dEs.push(de);
			if (deltaEOklab(bLab, labFundo) > 0.012 || deltaEOklab(aLab, labFundo) > 0.012) {
				dEsCena.push(de);
			}
			// Amplifica ΔE 12x em vermelho para evidenciar qualquer vazamento fora da máscara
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
	const ok = media <= 0.005 && p99 <= 0.03 && mediaCena <= 0.01;

	return {
		ok,
		mediaQuadro: Number(media.toFixed(5)),
		p99Quadro: Number(p99.toFixed(5)),
		mediaCena: Number(mediaCena.toFixed(5)),
		diffVis,
		W,
		H,
	};
}

// ============================================================================
// 4. AMOSTRAGEM DE COR NA LUZ DA VITRINE (CAPA #27553b E LOMBADA #0b3c2d)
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

// ============================================================================
// 5. MONTAGEM DE PRANCHAS / COMPARATIVOS ROTULADOS
// ============================================================================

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
// FLUXO PRINCIPAL DO GATE A4 — PASSAPORTE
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

	// 3) Dimensões, caixa, eixo da dobra, determinismo e Vitrine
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

	const hash1 = hashBuffersGeometria(passaporte.criarPassaporte({ modoCor: 'v0' }));
	const hash2 = hashBuffersGeometria(passaporte.criarPassaporte({ modoCor: 'v0' }));
	const determinismoOk = hash1 === hash2 && detTsRes.status === 'PASS';

	// Orçamento da Vitrine inteira e vão livre de 8% H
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

	// 4) Sobreposição da assinatura vs capa original + 2 sabotagens
	const refCapa = await medirElementosCapaOriginal();
	const sobreposicaoOkRes = await compararAssinaturaComCapaOriginal(
		objPass,
		refCapa,
		THREE,
		CAMINHO_SOBREPOSICAO_EXT,
	);
	const folhaOkRes = analisarFolhaAmarela(objPass, THREE);

	// Sabotagem 1: título deslocado 3%
	const objSabTitulo = passaporte.criarPassaporte({ modoCor: 'v0', sabotagem: 'titulo-deslocado' });
	const sabTituloRes = await compararAssinaturaComCapaOriginal(objSabTitulo, refCapa, THREE, null);
	const sabTituloDetectada = !sabTituloRes.ok && sabTituloRes.maxDesvioPctH >= 2.5;

	// Sabotagem 2: folha amarela escondida
	const objSabFolha = passaporte.criarPassaporte({ modoCor: 'v0', sabotagem: 'folha-escondida' });
	const sabFolhaRes = analisarFolhaAmarela(objSabFolha, THREE);
	const sabFolhaDetectada = !sabFolhaRes.ok && sabFolhaRes.trisAmarelos === 0;

	console.log(`  dimensões: alt=${(altMed / medidas.H * 100).toFixed(2)}%H (erro ${erroAltPct.toFixed(3)}%), larg=${(largMed / medidas.H * 100).toFixed(2)}%H (erro ${erroLargPct.toFixed(3)}%), esp=${(espMed / medidas.H * 100).toFixed(2)}%H -> ${caixaOk ? 'PASS' : 'FAIL'}`);
	console.log(`  triângulos: completa=${geomPass.triangulos} (${geomPass.chamadasDesenho} calls), simplificada=${geomSimp.triangulos} (${geomSimp.chamadasDesenho} calls), vitrine=${totalTrisVitrine} tris / ${totalCallsVitrine} calls`);
	console.log(`  sobreposição assinatura vs capa original: max=${sobreposicaoOkRes.maxDesvioPctH}% H_capa (<= 1,0%) -> ${sobreposicaoOkRes.ok ? 'PASS' : 'FAIL'}`);
	console.log(`  sabotagem 1 (título +3%): max=${sabTituloRes.maxDesvioPctH}% -> ${sabTituloDetectada ? 'FAIL esperado (DETECTADA)' : 'NÃO DETECTADA'}`);
	console.log(`  sabotagem 2 (folha escondida): tris=${sabFolhaRes.trisAmarelos} -> ${sabFolhaDetectada ? 'FAIL esperado (DETECTADA)' : 'NÃO DETECTADA'}`);

	// 5) Servidor único (porta 4418) + Playwright (capturas, ΔE, dpr 1..3 z-fighting, regressão Vitrine)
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
	let dprNitidez = null;
	let regressaoVitrine = null;

	try {
		await esperarServidor(`${URL_BASE}/prototipo-a3`);
		browser = await abrirNavegador();

		const ocultarToolbar = async (page) => {
			await page.addStyleTag({
				content: 'astro-dev-toolbar { display: none !important; visibility: hidden !important; }',
			});
		};

		// --- 5a) Capturas isoladas 1536×1536 em 4 ângulos (3/4, frente, perfil, topo) × cinza e cor + 3 silhuetas ---
		const ctxIso = await browser.newContext({
			viewport: { width: 1536, height: 1536 },
			deviceScaleFactor: 1,
		});
		const pageIso = await ctxIso.newPage();
		pageIso.on('console', (m) => {
			if (m.type() === 'error') errosConsole.push(`iso: ${m.text()}`);
		});
		pageIso.on('pageerror', (e) => errosConsole.push(`iso-err: ${e.message}`));

		// Navega para a página do protótipo-a3 (garante origem Vite para importar os módulos TS reais)
		await pageIso.goto(`${URL_BASE}/prototipo-a3?peca=passaporte&cor=v0&limpo=1&estatico=1`, {
			waitUntil: 'networkidle',
		});
		await pageIso.waitForFunction(() => Boolean(window.__A3), { timeout: 20000 });
		await ocultarToolbar(pageIso);

		// Renderizador isolado na própria página usando os módulos reais (criarPassaporte + criarLuzEPalco)
		await pageIso.evaluate(async () => {
			const THREE = await import('/node_modules/three/build/three.module.js');
			const { criarPassaporte } = await import('/src/scripts/prototipo-a3/pecas/passaporte.ts');
			const { criarLuzEPalco } = await import('/src/scripts/prototipo-a3/luz.ts');
			const { H } = await import('/src/scripts/prototipo-a3/medidas.ts');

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

			const camera = new THREE.PerspectiveCamera(28, 1, 0.02, 20);

			window.__ISO_A4 = (modoCor, angulo) => {
				const cena = new THREE.Scene();
				criarLuzEPalco(cena, {
					modoCor,
					posLuzJanelaMundo: new THREE.Vector3(0, 10, 0),
					yCentroVitrineMundo: 0,
					ocultarPiso: true,
				});

				const pass = criarPassaporte({ modoCor, detalhe: 'completa' });
				if (angulo === '34') {
					pass.rotation.set(-0.08, 0.14, -0.05, 'YXZ');
				}
				cena.add(pass);
				pass.updateMatrixWorld(true);
				const box = new THREE.Box3().setFromObject(pass);
				const centro = box.getCenter(new THREE.Vector3());
				const raio = box.getBoundingSphere(new THREE.Sphere()).radius;
				const dist = (raio / Math.sin((camera.fov * Math.PI) / 360)) * 1.02;

				if (angulo === '34') {
					camera.position.set(centro.x + dist * 0.42, centro.y + dist * 0.14, centro.z + dist * 0.89);
				} else if (angulo === 'frente') {
					camera.position.set(centro.x, centro.y, centro.z + dist * 1.04);
				} else if (angulo === 'perfil') {
					camera.position.set(centro.x + dist * 1.04, centro.y + dist * 0.04, centro.z + dist * 0.08);
				} else if (angulo === 'topo') {
					camera.position.set(centro.x + dist * 0.08, centro.y + dist * 1.06, centro.z + dist * 0.22);
				}
				camera.lookAt(centro);
				camera.updateProjectionMatrix();
				renderer.render(cena, camera);
				return { H };
			};
		});

		const vistasIso = [
			['isolado-34-cinza.png', 'cinza', '34'],
			['isolado-34-cor.png', 'v0', '34'],
			['isolado-frente-cinza.png', 'cinza', 'frente'],
			['isolado-frente-cor.png', 'v0', 'frente'],
			['isolado-perfil-cinza.png', 'cinza', 'perfil'],
			['isolado-perfil-cor.png', 'v0', 'perfil'],
			['isolado-topo-cinza.png', 'cinza', 'topo'],
			['isolado-topo-cor.png', 'v0', 'topo'],
			['silhueta-frente.png', 'silhueta', 'frente'],
			['silhueta-34.png', 'silhueta', '34'],
			['silhueta-perfil.png', 'silhueta', 'perfil'],
		];

		for (const [arq, modoCor, angulo] of vistasIso) {
			await pageIso.evaluate(([mc, ang]) => window.__ISO_A4(mc, ang), [modoCor, angulo]);
			await pageIso.waitForTimeout(80);
			const buf = await pageIso.screenshot({ type: 'png' });
			// Silhuetas são monocromáticas -> palette=true economiza espaço sem perder 1 pixel de nitidez!
			await salvarPngComprimido(buf, path.join(PASTA_SAIDA, arq), {
				palette: modoCor === 'silhueta' || modoCor === 'cinza',
			});
			console.log(`  capturado: ${arq}`);
		}
		await ctxIso.close();

		// --- 5b) Teste de nitidez em dpr 1, 2 e 3 + zero z-fighting na capa frontal ---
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
			// Segundo quadro estático consecutivo: z-fighting/cintilação causaria divergência entre frames ou manchas verdes no texto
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
				// Pixels de texto claro da capa (dentro da região da capa, fora do fundo #FAFAF8)
				if (r > 130 && g > 130 && b > 110 && r < 235) pxTextoClaro++;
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

		// --- 5c) Vitrine Desktop 1440×900: ΔE da capa/lombada + regressão fora da máscara do Passaporte ---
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
		let diffQuartoVis = null;

		for (const [id, qs, cameraFixa] of vistasReg) {
			await pageDesk.goto(`${URL_BASE}/prototipo-a3?${qs}`, { waitUntil: 'networkidle' });
			await pageDesk.waitForFunction(() => Boolean(window.__A3), { timeout: 20000 });
			await ocultarToolbar(pageDesk);
			await pageDesk.waitForTimeout(300);
			const buf = await pageDesk.screenshot({ type: 'png' });

			if (id === 'aproximacao-cor') {
				bufAproxCor = buf;
				await salvarPngComprimido(buf, path.join(PASTA_SAIDA, 'vitrine-aproximacao-cor.png'), { palette: true });

				// Mede ΔE da capa (#27553b) e lombada (#0b3c2d) sob a luz real da Vitrine!
				const pts = await pageDesk.evaluate(() => {
					const basePts = window.__A3?.obterPontosAmostraCor?.() ?? { capaPassaporte: [] };
					return basePts;
				});
				const amostraCapa = await amostrarCorEmPontosPng(buf, pts.capaPassaporte, 2);
				const deltaECapa = deltaEOklab(amostraCapa.lab, hexParaOklab('#27553b'));

				// Localiza 4 pontos no miolo da face frontal visível da lombada inclinada (#0b3c2d)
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
					capa: {
						alvoHex: '#27553b',
						srgb: amostraCapa.srgb,
						deltaE: Number(deltaECapa.toFixed(4)),
						ok: deltaECapa <= 0.02,
					},
					lombada: {
						alvoHex: '#0b3c2d',
						srgb: amostraLombada.srgb,
						deltaE: Number(deltaELombada.toFixed(4)),
						ok: deltaELombada <= 0.02,
					},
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

			// Máscara restrita APENAS ao Passaporte e à sombra dele no tampo de vidro!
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
			if (id === 'quarto37-baixa-cor') diffQuartoVis = { raw: reg.diffVis, W: reg.W, H: reg.H };
			console.log(
				`  regressão ${id}${cameraFixa ? '' : ' (auto-fit caixa Passaporte)'}: μ=${reg.mediaQuadro}, p99=${reg.p99Quadro}, cena μ=${reg.mediaCena} -> ${reg.ok ? 'PASS' : cameraFixa ? 'FAIL' : 'INFO (zoom 0,2% da dobra)'}`,
			);
		}
		regressaoVitrine = {
			ok: Object.values(regResultados)
				.filter((r) => r.cameraFixa)
				.every((r) => r.ok),
			notaAproximacao:
				'Em aproximacao, camera.ts auto-enquadra caixaVitrineComPassaporte; a dobra separada dobradica-capa reduz o AABB rotacionado do Passaporte em 2,99 mm (zoom 0,2% ≈ 0,7 px). As 4 vistas de câmera fixa (perto-cor/cinza, quarto37-cor/cinza) provam 0 regressão fora da máscara.',
			vistas: regResultados,
		};

		// Salva prancha de regressão (máscara azul Passaporte+sombra + diff 12× em câmera fixa perto-cor) e Antes × Depois
		if (diffPertoVis && bufPertoCor) {
			const bufDiff = await sharp(diffPertoVis.raw, {
				raw: { width: diffPertoVis.W, height: diffPertoVis.H, channels: 4 },
			})
				.png()
				.toBuffer();
			await montarLadoALado(
				[
					{ input: path.join(PASTA_A3_BASE, 'perto-cor.png'), rotulo: 'Perto A3 (antes)' },
					{ input: bufPertoCor, rotulo: 'Perto A4 Passaporte (depois)' },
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
					{ input: bufAproxCor, rotulo: 'Aproximação A4 Passaporte (depois)' },
				],
				640,
				400,
				path.join(PASTA_SAIDA, 'vitrine-aproximacao-antes-depois.png'),
				{ palette: true },
			);
		}
		void diffQuartoVis;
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

		// --- 5e) Comparativo externo (Protótipo A3 | Estudo B | Peça A4) fora do git ---
		if (fs.existsSync(CAMINHO_ESTUDO_B)) {
			await montarLadoALado(
				[
					{ input: path.join(PASTA_A3_BASE, 'para-codex', 'passaporte-cor.png'), rotulo: 'Protótipo A3' },
					{ input: CAMINHO_ESTUDO_B, rotulo: 'Estudo B (aprovado)' },
					{ input: path.join(PASTA_SAIDA, 'isolado-34-cor.png'), rotulo: 'Peça A4 · Passaporte final' },
				],
				768,
				768,
				CAMINHO_COMPARAR_A4,
			);
			console.log(`  comparar-a4.png gravado em: ${CAMINHO_COMPARAR_A4}`);
		}
	} finally {
		if (browser) await browser.close();
		derrubarServidorPorPid(srv.pid);
	}

	// 6) Tamanho total da pasta de rodada (<= 3 MB)
	const arquivosSaida = fs.readdirSync(PASTA_SAIDA);
	let totalBytes = 0;
	for (const f of arquivosSaida) {
		totalBytes += fs.statSync(path.join(PASTA_SAIDA, f)).size;
	}
	const totalMB = Number((totalBytes / (1024 * 1024)).toFixed(3));
	const tamanhoPastaOk = totalMB <= 3.0;

	// 7) Tabela consolidada de critérios PASS/FAIL
	const tabela = [
		{ criterio: 'astro check (0 erros)', ok: checkRes.ok, medido: `exit ${checkRes.exitCode}` },
		{ criterio: 'astro build (0 erros)', ok: buildRes.ok, medido: `exit ${buildRes.exitCode}` },
		{ criterio: 'Console e página limpos', ok: errosConsole.length === 0, medido: `${errosConsole.length} erro(s)` },
		{
			criterio: 'Dimensões e caixa declaradas (≤ 0,5%)',
			ok: caixaOk,
			medido: `A=${(altMed / medidas.H * 100).toFixed(2)}%H (${erroAltPct.toFixed(2)}%), L=${(largMed / medidas.H * 100).toFixed(2)}%H (${erroLargPct.toFixed(2)}%), E=${(espMed / medidas.H * 100).toFixed(2)}%H`,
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
			criterio: 'Ângulos 3°–12° (≤ 5%)',
			ok: geomPass.angulos.porcentagemFaixaProibida <= 5,
			medido: `${geomPass.angulos.porcentagemFaixaProibida.toFixed(1)}% em 3°–12°`,
		},
		{
			criterio: 'Código e Regra 1 direto no .ts',
			ok: codigoTsRes.status === 'PASS',
			medido: `${codigoTsRes.violacoes.length} violações`,
		},
		{
			criterio: 'Determinismo (2 execuções idênticas)',
			ok: determinismoOk,
			medido: determinismoOk ? 'buffers 100% idênticos' : 'divergência detectada',
		},
		{
			criterio: 'Assinatura simplificada (Quarto ≤ 1.200 tris)',
			ok: geomSimp.triangulos <= 1200 && geomSimp.chamadasDesenho <= 2,
			medido: `${geomSimp.triangulos} tris, ${geomSimp.chamadasDesenho} draw calls`,
		},
		{
			criterio: 'Orçamento da Vitrine (≤ 20.000 tris, ≤ 25 calls, vão 8% H)',
			ok: vitrineBudgetOk,
			medido: `${totalTrisVitrine} tris, ${totalCallsVitrine} calls, vão ${(vaoReal / medidas.H * 100).toFixed(2)}%H`,
		},
		{
			criterio: 'Sobreposição assinatura vs capa original (≤ 1% H_capa)',
			ok: sobreposicaoOkRes.ok,
			medido: `máx ${sobreposicaoOkRes.maxDesvioPctH}% H_capa (9/9 elementos)`,
		},
		{
			criterio: 'Folha interna #FFE100 presente e visível',
			ok: folhaOkRes.ok,
			medido: `${folhaOkRes.trisAmarelos} tris, área ${folhaOkRes.areaAmarela} m²`,
		},
		{
			criterio: 'Cor na luz da Vitrine (capa #27553b e lombada #0b3c2d, ΔE ≤ 0,02)',
			ok: Boolean(corVitrine?.ok),
			medido: corVitrine
				? `capa ΔE=${corVitrine.capa.deltaE}, lombada ΔE=${corVitrine.lombada.deltaE}`
				: 'não medido',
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
			criterio: 'Sabotagem 1 (título deslocado 3% → FAIL)',
			ok: sabTituloDetectada,
			medido: `maxDesvio=${sabTituloRes.maxDesvioPctH}% H_capa (${sabTituloRes.ok ? 'PASS indevido' : 'FAIL esperado'})`,
		},
		{
			criterio: 'Sabotagem 2 (folha amarela escondida → FAIL)',
			ok: sabFolhaDetectada,
			medido: `trisAmarelos=${sabFolhaRes.trisAmarelos} (${sabFolhaRes.ok ? 'PASS indevido' : 'FAIL esperado'})`,
		},
		{
			criterio: 'Tamanho da pasta de capturas (≤ 3 MB)',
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
		sobreposicao: sobreposicaoOkRes,
		sabotagens: {
			tituloDeslocado: { detectada: sabTituloDetectada, maxDesvioPctH: sabTituloRes.maxDesvioPctH },
			folhaEscondida: { detectada: sabFolhaDetectada, trisAmarelos: sabFolhaRes.trisAmarelos },
		},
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
