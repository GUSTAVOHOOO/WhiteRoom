import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { chromium } from 'playwright';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const args = process.argv.slice(2);
const flag = (k) => args.includes(k);
const argVal = (p) => {
	const m = args.find((a) => a.startsWith(`${p}=`));
	return m ? m.slice(p.length + 1) : null;
};

const URL_EXTERNA = argVal('--url');
const SEM_BUILD = flag('--sem-build') || Boolean(URL_EXTERNA);
const SEM_SABOTAGENS = flag('--sem-sabotagens') || Boolean(URL_EXTERNA);
const SOMENTE_CONTROLE = flag('--somente-controle');
const SALVAR_CAPTURAS = flag('--capturas');
const PORTA = Number(argVal('--porta') || process.env.WR_GAUNTLET_PORT || 4433);
const HOST = '127.0.0.1';
const URL_BASE = URL_EXTERNA ? URL_EXTERNA.replace(/\/$/, '') : `http://${HOST}:${PORTA}`;
const OUT_IDEIAS = argVal('--ideias') || 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r5';
const OUT_DOCS = path.join(ROOT_DIR, 'docs', 'gauntlet', 'navbar', 'rodada-5');
const SOMENTE_R2 = flag('--somente-r2');
const SOMENTE_R3 = flag('--somente-r3');
const SOMENTE_R4 = flag('--somente-r4') || flag('--somente-r5');
const OUT_REL = argVal('--relatorio');

const BASE_TOTAL_3D_GZ = 279_986; // 6a9af92 (Parte 4, já incluindo o menu antigo)
const LIMITE_DELTA_GZ = 4096; // +4,0 KB gz líquido sobre a base
const MIN_RAM_BYTES = 1.5 * 1024 * 1024 * 1024;
const MAX_ESPERA_RAM_MS = 20 * 60 * 1000;
const TIMEOUT_GLOBAL_MS = 25 * 60 * 1000;

const MIN_SALA = -1.325;
const MAX_SALA = 0.365;
const Y_TETO = 0.5;

const VIEWPORTS_DESK = [
	{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false, full: true },
	{ id: '1635x664', width: 1635, height: 664, dpr: 1, isMobile: false, hasTouch: false, full: true },
	{ id: '1103x848', width: 1103, height: 848, dpr: 1, isMobile: false, hasTouch: false, full: true },
	{ id: '1920x1080', width: 1920, height: 1080, dpr: 1, isMobile: false, hasTouch: false, full: false },
	{ id: '1280x720', width: 1280, height: 720, dpr: 1, isMobile: false, hasTouch: false, full: false },
	{ id: '900x460', width: 900, height: 460, dpr: 1, isMobile: false, hasTouch: false, full: false },
	{ id: '2560x1080', width: 2560, height: 1080, dpr: 1, isMobile: false, hasTouch: false, full: false },
];

const VIEWPORTS_MOB = [
	{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, retrato: true },
	{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true, retrato: false },
];

const OBRAS = ['tracefarm', 'clipes', 'pde', 'setac2'];

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.ico': 'image/x-icon',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
};

const gz9 = (buf) => zlib.gzipSync(buf, { level: 9 }).length;

async function aguardarRam(etapa) {
	const ini = Date.now();
	while (true) {
		const livre = os.freemem();
		const gb = (livre / 1024 ** 3).toFixed(2);
		if (livre >= MIN_RAM_BYTES) {
			console.log(`  [RAM ${etapa}] livre: ${gb} GB`);
			return;
		}
		if (Date.now() - ini >= MAX_ESPERA_RAM_MS) {
			throw new Error(`RAM livre abaixo de 1,5 GB por 20 min em ${etapa} (${gb} GB)`);
		}
		console.log(`  [RAM ${etapa}] ${gb} GB < 1,50 GB — aguardando 60 s...`);
		await new Promise((r) => setTimeout(r, 60_000));
	}
}

function rodarCmd(cmd) {
	const t0 = Date.now();
	const r = spawnSync(cmd, { cwd: ROOT_DIR, shell: true, encoding: 'utf8', maxBuffer: 15 * 1024 * 1024 });
	return { ok: r.status === 0, status: r.status ?? 1, ms: Date.now() - t0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

function subirServidor(distDir, porta) {
	return new Promise((resolve, reject) => {
		const srv = http.createServer((req, res) => {
			const u = new URL(req.url || '/', `http://${HOST}:${porta}`);
			let p = decodeURIComponent(u.pathname);
			if (p.endsWith('/')) p += 'index.html';
			let arq = path.join(distDir, p.replace(/^\/+/, ''));
			if (!fs.existsSync(arq) || fs.statSync(arq).isDirectory()) {
				const alt = path.join(arq, 'index.html');
				arq = fs.existsSync(alt) ? alt : path.join(distDir, '404.html');
				res.statusCode = arq.endsWith('404.html') ? 404 : 200;
			} else {
				res.statusCode = 200;
			}
			const ext = path.extname(arq).toLowerCase();
			res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
			fs.createReadStream(arq).pipe(res);
		});
		srv.on('error', reject);
		srv.listen(porta, HOST, () => resolve(srv));
	});
}

function medirBytesDist(distDir) {
	const astroDir = path.join(distDir, '_astro');
	const arqs = fs.existsSync(astroDir) ? fs.readdirSync(astroDir) : [];
	const soma = (re) => arqs.filter((n) => re.test(n)).reduce((s, n) => s + gz9(fs.readFileSync(path.join(astroDir, n))), 0);
	const indexHtml = gz9(fs.readFileSync(path.join(distDir, 'index.html')));
	const baseCss = soma(/^Base\..*\.css$/);
	const baseJs = soma(/^Base\..*\.js$/);
	const splashJs = soma(/^Splash\..*\.js$/);
	const rotasJs = soma(/^rotas\..*\.js$/);
	const navbarJs = soma(/^navbar\..*\.js$/) + soma(/^ponte-quarto\..*\.js$/);
	const animJs = soma(/^animacao\..*\.js$/);
	const pecasJs = soma(/^pecas\..*\.js$/);
	const modoQuartoJs = soma(/^modo-quarto\..*\.js$/);
	const navJs = soma(/^navegacao\..*\.js$/);
	const criticoDireto = indexHtml + baseCss + baseJs + splashJs;
	const criticoTransitivo = criticoDireto + rotasJs;
	const totalHome3d = criticoTransitivo + navbarJs + animJs + pecasJs + modoQuartoJs + navJs;
	const deltaVsBase = totalHome3d - BASE_TOTAL_3D_GZ;
	return {
		indexHtml, baseCss, baseJs, splashJs, rotasJs, navbarJs, animJs, pecasJs, modoQuartoJs, navJs,
		criticoDireto, criticoTransitivo, totalHome3d, baseTotal3d: BASE_TOTAL_3D_GZ, deltaVsBase,
		ok: deltaVsBase <= LIMITE_DELTA_GZ,
	};
}

async function raf2(page) {
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function aguardarQuarto(page) {
	await page.waitForFunction(
		() => document.documentElement.classList.contains('quarto-ativo') &&
			document.documentElement.dataset.quartoPronto === '1' &&
			document.documentElement.dataset.navEstado === 'pronta' &&
			Boolean(window.__wrNavegacao?.obterPoseAtual?.()),
		{ timeout: 25_000 },
	);
	await raf2(page);
}

// ===== Matemática de projeção da quina real e medição por pixel =====
function projCamera(pt, pose, w, h) {
	const [px, py, pz] = pose.posicao;
	const [ax, ay, az] = pose.alvo;
	let fx = ax - px, fy = ay - py, fz = az - pz;
	const fl = Math.hypot(fx, fy, fz) || 1;
	fx /= fl; fy /= fl; fz /= fl;
	// Right = cross(fwd, up(0,1,0)) = (-fz, 0, fx)
	let rx = -fz, rz = fx;
	const rl = Math.hypot(rx, rz) || 1;
	rx /= rl; rz /= rl;
	// Up = cross(right, fwd) = (-rz*fy, rz*fx - rx*fz, rx*fy)
	const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
	const dx = pt[0] - px, dy = pt[1] - py, dz = pt[2] - pz;
	const cz = dx * fx + dy * fy + dz * fz;
	const cx = dx * rx + dz * rz;
	const cy = dx * ux + dy * uy + dz * uz;
	const tanH = Math.tan(((pose.fovGraus * Math.PI) / 180) * 0.5);
	const asp = w / Math.max(1, h);
	return { cx, cy, cz, x: ((cx / (cz * tanH * asp)) * 0.5 + 0.5) * w, y: (0.5 - (cy / (cz * tanH)) * 0.5) * h };
}

function clipSegmento3D(a3, b3, pose, w, h) {
	const pa = projCamera(a3, pose, w, h);
	const pb = projCamera(b3, pose, w, h);
	const near = 0.03;
	if (pa.cz <= near && pb.cz <= near) return null;
	let A = a3, B = b3;
	if (pa.cz <= near) {
		const t = (near - pa.cz) / (pb.cz - pa.cz);
		A = [a3[0] + (b3[0] - a3[0]) * t, a3[1] + (b3[1] - a3[1]) * t, a3[2] + (b3[2] - a3[2]) * t];
	} else if (pb.cz <= near) {
		const t = (near - pb.cz) / (pa.cz - pb.cz);
		B = [b3[0] + (a3[0] - b3[0]) * t, b3[1] + (a3[1] - b3[1]) * t, b3[2] + (a3[2] - b3[2]) * t];
	}
	const q0 = projCamera(A, pose, w, h);
	const q1 = projCamera(B, pose, w, h);
	// Clip 2D Cohen-Sutherland / Liang-Barsky contra [0..w, 0..h]
	let t0 = 0, t1 = 1;
	const dx = q1.x - q0.x, dy = q1.y - q0.y;
	const clip = (p, q) => {
		if (Math.abs(p) < 1e-9) return q >= 0;
		const r = q / p;
		if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
		else { if (r < t0) return false; if (r < t1) t1 = r; }
		return true;
	};
	if (!clip(-dx, q0.x) || !clip(dx, w - q0.x) || !clip(-dy, q0.y) || !clip(dy, h - q0.y)) return null;
	return [
		{ x: q0.x + t0 * dx, y: q0.y + t0 * dy },
		{ x: q0.x + t1 * dx, y: q0.y + t1 * dy },
	];
}

function distPontoSegmento(px, py, a, b) {
	const dx = b.x - a.x, dy = b.y - a.y;
	const l2 = dx * dx + dy * dy;
	if (l2 < 1e-9) return Math.hypot(px - a.x, py - a.y);
	const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
	return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

function segmentosQuinaTeto(pose, w, h) {
	const segs = [
		[[MIN_SALA, Y_TETO, MAX_SALA], [MIN_SALA, Y_TETO, MIN_SALA]], // parede esquerda
		[[MIN_SALA, Y_TETO, MIN_SALA], [MAX_SALA, Y_TETO, MIN_SALA]], // parede direita
	];
	return segs.map(([a, b]) => clipSegmento3D(a, b, pose, w, h)).filter(Boolean);
}

function parseSvgPathPontos(d) {
	if (!d) return [];
	const nums = d.match(/-?\d+(\.\d+)?/g);
	if (!nums || nums.length < 4) return [];
	const pts = [];
	for (let i = 0; i + 1 < nums.length; i += 2) {
		pts.push({ x: Number(nums[i]), y: Number(nums[i + 1]) });
	}
	return pts;
}

function medirDistanciaReguaQuina(infoRegua, pose, w, h) {
	const segsQuina = segmentosQuinaTeto(pose, w, h);
	const quinaVisivel = segsQuina.some(([a, b]) => Math.hypot(b.x - a.x, b.y - a.y) >= 24);
	if (!infoRegua.temRegua) {
		return { ok: false, motivo: 'sem-regua', quinaVisivel, reguaVisivel: false, maxDistPx: Infinity };
	}
	if (!infoRegua.visivel || infoRegua.pontos.length < 2) {
		// Se quina saiu da tela, sumir é o comportamento correto!
		return {
			ok: !quinaVisivel || infoRegua.modoRetrato,
			motivo: quinaVisivel && !infoRegua.modoRetrato ? 'regua-sumiu-com-quina-visivel' : 'oculta-sem-quina',
			quinaVisivel,
			reguaVisivel: false,
			maxDistPx: 0,
		};
	}
	if (!quinaVisivel) {
		return { ok: false, motivo: 'regua-flutuando-sem-quina', quinaVisivel: false, reguaVisivel: true, maxDistPx: 999 };
	}
	// Mede pontos da régua dentro do viewport contra a quina real
	const dentro = infoRegua.pontos.filter((p) => p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h);
	if (dentro.length < 2) {
		return { ok: false, motivo: 'regua-fora-viewport', quinaVisivel, reguaVisivel: true, maxDistPx: 999 };
	}
	let maxDist = 0;
	for (const p of dentro) {
		let dMin = Infinity;
		for (const [a, b] of segsQuina) {
			const d = distPontoSegmento(p.x, p.y, a, b);
			if (d < dMin) dMin = d;
		}
		if (dMin > maxDist) maxDist = dMin;
	}
	return { ok: maxDist <= 1.0, motivo: maxDist <= 1.0 ? 'ok' : `desvio-${maxDist.toFixed(2)}px`, quinaVisivel, reguaVisivel: true, maxDistPx: Number(maxDist.toFixed(2)) };
}

function areaInter(a, b) {
	if (!a || !b) return 0;
	const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
	const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
	return x * y;
}

function distRects(a, b) {
	if (!a || !b) return Infinity;
	const dx = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
	const dy = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
	return Math.hypot(dx, dy);
}

// ===== Contraste 7:1 e detector de cruzamento de aresta/sombra no pixel real =====
function srgbLin(c) {
	const v = c / 255;
	return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function lum(r, g, b) {
	return 0.2126 * srgbLin(r) + 0.7152 * srgbLin(g) + 0.0722 * srgbLin(b);
}
function contraste(l1, l2) {
	const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
	return (hi + 0.05) / (lo + 0.05);
}

async function decodificar(buf) {
	const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	return { data, width: info.width, height: info.height };
}

function medirPixelsCaixas(fg, bg, caixas, dpr) {
	const resultados = [];
	const W = fg.width, H = fg.height;
	for (const c of caixas) {
		const x0 = Math.max(1, Math.floor(c.left * dpr));
		const x1 = Math.min(W - 2, Math.ceil(c.right * dpr));
		const y0 = Math.max(1, Math.floor(c.top * dpr));
		const y1 = Math.min(H - 2, Math.ceil(c.bottom * dpr));
		if (x1 <= x0 + 2 || y1 <= y0 + 2) continue;
		const fgLums = [];
		const bgLums = [];
		const bgBoxLums = [];
		const bgGrays = [];
		let maxGrad = 0;
		for (let y = y0; y < y1; y++) {
			for (let x = x0; x < x1; x++) {
				const i = (y * W + x) * 4;
				const dr = Math.abs(fg.data[i] - bg.data[i]);
				const dg = Math.abs(fg.data[i + 1] - bg.data[i + 1]);
				const db = Math.abs(fg.data[i + 2] - bg.data[i + 2]);
				const diff = dr + dg + db;
				const g0 = 0.299 * bg.data[i] + 0.587 * bg.data[i + 1] + 0.114 * bg.data[i + 2];
				bgGrays.push(g0);
				const bLum = lum(bg.data[i], bg.data[i + 1], bg.data[i + 2]);
				bgBoxLums.push(bLum);
				const iR = (y * W + (x + 1)) * 4;
				const iD = ((y + 1) * W + x) * 4;
				const gR = 0.299 * bg.data[iR] + 0.587 * bg.data[iR + 1] + 0.114 * bg.data[iR + 2];
				const gD = 0.299 * bg.data[iD] + 0.587 * bg.data[iD + 1] + 0.114 * bg.data[iD + 2];
				const grad = Math.hypot(gR - g0, gD - g0);
				if (grad > maxGrad) maxGrad = grad;
				if (diff > 35) {
					fgLums.push(lum(fg.data[i], fg.data[i + 1], fg.data[i + 2]));
					bgLums.push(bLum);
				}
			}
		}
		if (fgLums.length < 4) continue;
		fgLums.sort((a, b) => a - b);
		bgLums.sort((a, b) => a - b);
		bgBoxLums.sort((a, b) => a - b);
		bgGrays.sort((a, b) => a - b);
		const lInk = fgLums[Math.floor(fgLums.length * 0.02)];
		const lBg = bgLums[Math.floor(bgLums.length * 0.15)];
		const lBgBox = bgBoxLums[Math.floor(bgBoxLums.length * 0.15)];
		const cr = contraste(lInk, lBg);
		const crBox = contraste(lInk, lBgBox);
		const p01 = bgGrays[Math.floor(bgGrays.length * 0.01)];
		const p99 = bgGrays[Math.floor(bgGrays.length * 0.99)];
		const span = p99 - p01;
		// Gradiente > 16 sRGB/px = aresta de sala/vidro/janela/porta; span > 22 com grad > 4 = borda de sombra dura
		const cruzaAresta = maxGrad > 16 || (span > 22 && maxGrad > 4.0);
		resultados.push({
			label: c.label,
			fixoTransparente: Boolean(c.fixoTransparente),
			contraste: Number(cr.toFixed(2)),
			contrasteBox: Number(crBox.toFixed(2)),
			maxGrad: Number(maxGrad.toFixed(1)),
			span: Number(span.toFixed(1)),
			cruzaAresta,
			contrasteOk: cr >= 7.0 && (!c.fixoTransparente || crBox >= 7.0),
		});
	}
	return resultados;
}

// ===== Coleta de DOM agnóstica (funciona no site novo, na base antiga e no protótipo v2!) =====
async function coletarEstadoDom(page) {
	return page.evaluate(() => {
		const norm = (el) => {
			if (!el) return null;
			const cs = getComputedStyle(el);
			if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;
			const r = el.getBoundingClientRect();
			if (r.width < 1 || r.height < 1) return null;
			return {
				left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height,
				bg: cs.backgroundColor, borderW: parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth),
				shadow: cs.boxShadow,
			};
		};
		const textRect = (el) => {
			if (!el) return null;
			const cs = getComputedStyle(el);
			if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;
			const range = document.createRange();
			const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
			let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
			const addR = (r) => {
				if (r.width < 0.5 || r.height < 0.5) return;
				if (r.left < minL) minL = r.left;
				if (r.top < minT) minT = r.top;
				if (r.right > maxR) maxR = r.right;
				if (r.bottom > maxB) maxB = r.bottom;
			};
			let n;
			while ((n = walker.nextNode())) {
				if (!n.textContent || !n.textContent.trim()) continue;
				range.selectNodeContents(n);
				addR(range.getBoundingClientRect());
			}
			// R3 Item 7: inclui os marcadores visuais .wd (losango) e .wo (círculo do VOLTAR)
			for (const mk of el.querySelectorAll('.wd, .wo')) {
				const mcs = getComputedStyle(mk);
				if (mcs.display === 'none' || mcs.visibility === 'hidden' || parseFloat(mcs.opacity) < 0.05) continue;
				addR(mk.getBoundingClientRect());
			}
			if (!Number.isFinite(minL)) return norm(el);
			return { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT };
		};
		const logoA = document.querySelector('header > div > a');
		const logoSpan = logoA?.querySelector('span:last-child') || logoA;
		const obrasBtn =
			document.querySelector('[data-wr-gatilho]') ||
			document.querySelector('[data-menu-obras-gatilho]');
		const contatoEl =
			document.querySelector('[data-wr-contato]') ||
			document.querySelector('[data-navbar-contato]');
		const voltarBtn =
			document.querySelector('[data-wr-voltar]') ||
			document.querySelector('[data-nav-voltar]');
		const voltarVis =
			voltarBtn &&
			voltarBtn.getAttribute('data-ativo') !== '0' &&
			voltarBtn.getAttribute('data-visivel') !== '0' &&
			norm(voltarBtn);
		const voltarBox = (() => {
			if (!voltarBtn) return null;
			const cs = getComputedStyle(voltarBtn);
			if (cs.display === 'none') return null;
			const r = voltarBtn.getBoundingClientRect();
			if (r.width < 1 || r.height < 1) return null;
			return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
		})();

		// Régua SVG (suporta novo [data-wr-regua-linha] e v2 .wr-v2-sanca-*)
		const pathFull = document.querySelector('[data-wr-regua-cheia], .wr-v2-sanca-full');
		const pathRep = document.querySelector('[data-wr-regua-repouso], .wr-v2-sanca-repouso');
		const svgRegua = pathFull?.closest('svg') || pathRep?.closest('svg') || null;
		const temRegua = Boolean(pathFull || pathRep);
		let reguaVis = false;
		let dAtivo = '';
		if (temRegua) {
			const csSvg = svgRegua ? getComputedStyle(svgRegua) : null;
			const svgOk = !csSvg || (csSvg.display !== 'none' && csSvg.visibility !== 'hidden' && parseFloat(csSvg.opacity) > 0.05);
			if (svgOk) {
				for (const p of [pathFull, pathRep]) {
					if (!p) continue;
					const cs = getComputedStyle(p);
					const d = p.getAttribute('d') || '';
					if (d.trim() && cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05) {
						reguaVis = true;
						dAtivo = d;
						break;
					}
				}
			}
		}

		// Itens de obra/parede visíveis (só quando o menu está aberto)
		const aberto =
			document.querySelector('[data-wr-nav]')?.getAttribute('data-aberto') === '1' ||
			document.querySelector('[data-wr-v2]')?.getAttribute('data-aberto') === '1' ||
			Boolean(document.querySelector('[data-menu-obras][open]'));
		const itensSel = aberto
			? document.querySelectorAll('.wi, .wr-item, [data-wr-parede-item], .wr-v2-parede-item, [data-menu-obras][open] [data-menu-obra]')
			: [];
		const itens = [];
		for (const el of itensSel) {
			const r = norm(el);
			if (!r) continue;
			const tr = textRect(el);
			const csIt = getComputedStyle(el);
			itens.push({
				id: el.getAttribute('data-alvo-id') || el.getAttribute('data-menu-obra') || (el.hasAttribute('data-menu-contato') ? 'porta' : el.textContent?.trim()),
				modo: el.getAttribute('data-modo') || 'lista',
				ativa: el.getAttribute('data-ativa') === '1',
				rect: r,
				textRect: tr,
				fontSize: parseFloat(csIt.fontSize) || 0,
				alturaMundo: el.getAttribute('data-altura-mundo') ? Number(el.getAttribute('data-altura-mundo')) : null,
				yMundo: el.getAttribute('data-y-mundo') ? Number(el.getAttribute('data-y-mundo')) : null,
			});
		}

		const mobBarra = document.querySelector('[data-wr-mob-regua], [data-nav-barra-movel]');
		const mobBarraRect = norm(mobBarra);
		const mobNome = document.querySelector('[data-wr-mob-nome], [data-nav-nome-movel]');
		const mobAnt = document.querySelector('[data-wr-mob-ant], [data-nav-ant]');
		const mobProx = document.querySelector('[data-wr-mob-prox], [data-nav-prox]');

		const simplesEl = document.querySelector('a[href="/?simples=1"][data-wr-slot-simples]');
		const simplesRect = norm(simplesEl);
		const simplesTxt = simplesRect ? textRect(simplesEl) : null;
		const simplesFs = simplesEl ? parseFloat(getComputedStyle(simplesEl).fontSize) : 0;
		const simplesClipped = Boolean(
			simplesEl &&
			simplesRect &&
			(simplesEl.scrollWidth > simplesEl.clientWidth + 1 || simplesEl.scrollHeight > simplesEl.clientHeight + 1),
		);

		const conviteEl = document.querySelector('[data-wr-convite-porta]');
		const conviteRect = norm(conviteEl);
		const conviteTxt = conviteRect ? textRect(conviteEl) : null;

		const miraG = document.querySelector('.wm, .wr-v2-mira-ativa');
		const miraLinha = document.querySelector('.wml, .wr-v2-mira-linha');
		const miraAtiva = Boolean(miraG && (miraG.getAttribute('data-wr-mira-ativa') === '1' || miraG.classList.contains('wr-v2-mira-ativa')));
		const miraOp = miraG ? parseFloat(getComputedStyle(miraG).opacity) : 0;
		const miraLinhaOp = miraLinha ? parseFloat(getComputedStyle(miraLinha).opacity) : 0;
		const miraD = miraLinha?.getAttribute('d') || (miraLinha ? `M${miraLinha.getAttribute('x1') || 0},${miraLinha.getAttribute('y1') || 0}L${miraLinha.getAttribute('x2') || 0},${miraLinha.getAttribute('y2') || 0}` : '');

		// Contagem de CONTATO visível na tela (detecta duplicata em 390x844 com menu aberto)
		const contatosVis = Array.from(document.querySelectorAll('header a, header button, [data-wr-nav] a, [data-wr-nav] button'))
			.filter((el) => {
				if (el.hasAttribute('data-nav-nome-movel')) return false;
				const t = (el.textContent || '').replace(/[^\p{L}]/gu, '').toLowerCase();
				return t === 'contato' && Boolean(norm(el));
			}).length;

		const pose = window.__wrNavegacao?.obterPoseAtual?.() ?? null;
		const navSt = window.__wrNavegacao?.obterEstado?.() ?? null;
		const ponteS = window.__wrPonte?.s ?? null;
		const focoId = ponteS ? (ponteS[3] ? (ponteS[6] ? 'porta' : ponteS[4]) : ponteS[5]) : (navSt?.obraAtual ?? null);
		const vitrines = window.__wrVitrines?.medirChegada?.()?.obras?.map((o) => ({ id: o.id, visivel: o.visivel, parcialmenteNoQuadro: o.parcialmenteNoQuadro, bbox: o.bboxTela })) ?? [];

		return {
			w: window.innerWidth,
			h: window.innerHeight,
			overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
			aberto,
			logo: norm(logoA),
			logoTxt: textRect(logoSpan),
			obras: norm(obrasBtn),
			obrasTxt: textRect(obrasBtn),
			contato: norm(contatoEl),
			contatoTxt: textRect(contatoEl),
			voltar: voltarVis || null,
			voltarBox,
			voltarTxt: voltarVis ? textRect(voltarBtn) : null,
			simples: simplesRect,
			simplesTxt,
			simplesFs,
			simplesClipped,
			convite: conviteRect,
			conviteTxt,
			miraAtiva,
			miraOp: Number(Math.min(miraOp, miraLinhaOp).toFixed(3)),
			miraD,
			contatosVis,
			temRegua,
			reguaVis,
			dAtivo,
			itens,
			mobBarra: mobBarraRect,
			mobNome: norm(mobNome),
			mobAnt: norm(mobAnt),
			mobProx: norm(mobProx),
			pose,
			navSt,
			focoId,
			vitrines,
		};
	});
}

function semCaixa(r) {
	if (!r) return true;
	const bgTransparente = !r.bg || r.bg === 'rgba(0, 0, 0, 0)' || r.bg === 'transparent';
	const semBorda = !r.borderW || r.borderW < 0.5;
	const semSombra = !r.shadow || r.shadow === 'none';
	return bgTransparente && semBorda && semSombra;
}

async function esconderNavbar(page, ocultar) {
	await page.evaluate((h) => {
		const sels = ['header', '[data-quarto-nav] [data-nav-voltar]', '[data-quarto-nav] [data-nav-barra-movel]', '[data-wr-nav]'];
		for (const s of sels) {
			for (const el of document.querySelectorAll(s)) {
				if (h) el.style.visibility = 'hidden';
				else el.style.removeProperty('visibility');
			}
		}
	}, ocultar);
	await raf2(page);
}

async function auditarEstado(page, vp, label, opcoes = {}) {
	const dom = await coletarEstadoDom(page);
	const modoRetrato = vp.height > vp.width && vp.width <= 639;
	const ptsRegua = parseSvgPathPontos(dom.dAtivo);
	const regua = dom.pose
		? medirDistanciaReguaQuina({ temRegua: dom.temRegua, visivel: dom.reguaVis, pontos: ptsRegua, modoRetrato }, dom.pose, vp.width, vp.height)
		: { ok: false, motivo: 'sem-pose', quinaVisivel: false, reguaVisivel: dom.reguaVis, maxDistPx: Infinity };

	// Distância VOLTAR <-> logo (>= 24 px) e ausência de caixa
	const distVoltarLogo = dom.voltar && dom.logo ? Number(distRects(dom.voltar, dom.logo).toFixed(1)) : null;
	const voltarOk = !dom.voltar || (distVoltarLogo >= 24 && semCaixa(dom.voltar));

	// Linha de base OBRAS e CONTATO vs logo (em desktop/paisagem ou se estiverem no header)
	let baselineOk = true;
	let baselineDiffPx = 0;
	if (!modoRetrato && dom.logoTxt && dom.obrasTxt) {
		baselineDiffPx = Math.max(baselineDiffPx, Math.abs(dom.obrasTxt.bottom - dom.logoTxt.bottom));
	}
	if (!modoRetrato && dom.logoTxt && dom.contatoTxt) {
		baselineDiffPx = Math.max(baselineDiffPx, Math.abs(dom.contatoTxt.bottom - dom.logoTxt.bottom));
	}
	if (baselineDiffPx > 4.5) baselineOk = false;

	// Sobreposições entre textos e logo / entre textos / bordas do viewport (R3: inclui SIMPLES e .wd/.wo)
	// R5: cabeçalho fixo (OBRAS, CONTATO, VOLTAR) e Versão simples (SIMPLES) são elementos fixos transparentes aprovados;
	// trocam cruzaAresta (inevitável sobre quinas 3D em rotação) por contraste estrito >= 7:1 sobre tinta e caixa de fundo.
	// Itens móveis/contextuais (item:*, CONVITE, mobNome) mantêm integralmente cruzaAresta + contraste >= 7:1.
	const caixasTexto = [];
	if (dom.obrasTxt) caixasTexto.push({ label: 'OBRAS', fixoTransparente: true, minCr: 7.0, ...dom.obrasTxt });
	if (dom.contatoTxt) caixasTexto.push({ label: 'CONTATO', fixoTransparente: true, minCr: 7.0, ...dom.contatoTxt });
	if (dom.voltarTxt) caixasTexto.push({ label: 'VOLTAR', fixoTransparente: true, minCr: 7.0, ...dom.voltarTxt });
	if (dom.conviteTxt) caixasTexto.push({ label: 'CONVITE', fixoTransparente: false, minCr: 7.0, ...dom.conviteTxt });
	if (dom.simplesTxt) caixasTexto.push({ label: 'SIMPLES', fixoTransparente: true, minCr: 7.0, ...dom.simplesTxt });
	for (const it of dom.itens) {
		if (it.textRect) caixasTexto.push({ label: `item:${it.id}`, fixoTransparente: false, minCr: 7.0, ...it.textRect });
	}
	if (dom.mobNome) caixasTexto.push({ label: 'mobNome', fixoTransparente: false, minCr: 7.0, ...dom.mobNome });

	const colisoes = [];
	for (const c of caixasTexto) {
		if (dom.logo && areaInter(c, dom.logo) > 1) colisoes.push(`${c.label} x LOGO`);
		if (c.left < -0.5 || c.top < -0.5 || c.right > vp.width + 0.5 || c.bottom > vp.height + 0.5) {
			colisoes.push(`${c.label}:fora-borda(${Math.round(c.left)},${Math.round(c.top)},${Math.round(c.right)},${Math.round(c.bottom)})`);
		}
	}
	for (let i = 0; i < caixasTexto.length; i++) {
		for (let j = i + 1; j < caixasTexto.length; j++) {
			if (areaInter(caixasTexto[i], caixasTexto[j]) > 1) {
				colisoes.push(`${caixasTexto[i].label} x ${caixasTexto[j].label}`);
			}
		}
	}

	// Alvos de 44 px (restaura exceção de 84c6363 apenas para texto projetado na parede 3D; coluna, piso e header seguem >= 44 px)
	const alvosPequenos = [];
	for (const [nm, r] of [['OBRAS', dom.obras], ['CONTATO', dom.contato], ['VOLTAR', dom.voltar], ['mobAnt', dom.mobAnt], ['mobProx', dom.mobProx], ['mobNome', dom.mobNome]]) {
		if (r && (r.width < 43.5 || r.height < 43.5)) alvosPequenos.push(`${nm}:${Math.round(r.width)}x${Math.round(r.height)}`);
	}
	for (const it of dom.itens) {
		if (it.modo !== 'parede' && (it.rect.width < 43.5 || it.rect.height < 43.5)) {
			alvosPequenos.push(`item:${it.id}:${Math.round(it.rect.width)}x${Math.round(it.rect.height)}`);
		}
	}

	// Sem caixa em OBRAS, CONTATO, VOLTAR, mobBarra
	const caixasProibidas = [];
	for (const [nm, r] of [['OBRAS', dom.obras], ['CONTATO', dom.contato], ['VOLTAR', dom.voltar], ['mobBarra', dom.mobBarra]]) {
		if (r && !semCaixa(r)) caixasProibidas.push(`${nm}(bg=${r.bg},b=${r.borderW})`);
	}

	// Uniformidade na parede (restaurado de 84c6363 para modo === 'parede' na Home)
	const itensParede = dom.itens.filter((it) => it.modo === 'parede');
	let paredeUniformeOk = true;
	const paredeDesvios = [];
	if (itensParede.length >= 2) {
		const alts = itensParede.map((i) => i.alturaMundo).filter((v) => typeof v === 'number' && v > 0);
		const ys = itensParede.map((i) => i.yMundo).filter((v) => typeof v === 'number');
		if (alts.length >= 2) {
			const mn = Math.min(...alts), mx = Math.max(...alts);
			if ((mx - mn) / mn > 0.05) {
				paredeUniformeOk = false;
				paredeDesvios.push(`alturaMundo(${mn.toFixed(3)}..${mx.toFixed(3)})`);
			}
		}
		if (ys.length >= 2) {
			const mn = Math.min(...ys), mx = Math.max(...ys);
			if (mx - mn > 0.01) {
				paredeUniformeOk = false;
				paredeDesvios.push(`yMundo(${mn.toFixed(3)}..${mx.toFixed(3)})`);
			}
		}
	}

	// Uniformidade da coluna lateral (modo === 'coluna' dentro das obras)
	const itensColuna = dom.itens.filter((it) => it.modo === 'coluna');
	let colunaUniformeOk = true;
	const colunaDesvios = [];
	if (itensColuna.length >= 2) {
		const lefts = itensColuna.map((i) => i.rect.left);
		const hs = itensColuna.map((i) => i.rect.height);
		const tLefts = itensColuna.map((i) => i.textRect?.left).filter((v) => typeof v === 'number');
		const tops = itensColuna.map((i) => i.rect.top);
		if (Math.max(...lefts) - Math.min(...lefts) > 1.0) {
			colunaUniformeOk = false;
			colunaDesvios.push(`x-desalinhado(${(Math.max(...lefts) - Math.min(...lefts)).toFixed(1)}px)`);
		}
		if (tLefts.length >= 2 && Math.max(...tLefts) - Math.min(...tLefts) > 1.0) {
			colunaUniformeOk = false;
			colunaDesvios.push(`texto-desalinhado(${(Math.max(...tLefts) - Math.min(...tLefts)).toFixed(1)}px)`);
		}
		if (Math.max(...hs) - Math.min(...hs) > 1.0) {
			colunaUniformeOk = false;
			colunaDesvios.push(`altura-desigual(${(Math.max(...hs) - Math.min(...hs)).toFixed(1)}px)`);
		}
		const steps = [];
		for (let i = 1; i < tops.length; i++) {
			const dy = tops[i] - tops[i - 1];
			if (dy <= 0) {
				colunaUniformeOk = false;
				colunaDesvios.push(`ordem-y-invalida(${dy.toFixed(1)})`);
			}
			steps.push(dy);
		}
		if (steps.length >= 2 && Math.max(...steps) - Math.min(...steps) > 1.0) {
			colunaUniformeOk = false;
			colunaDesvios.push(`passo-y-desigual(${(Math.max(...steps) - Math.min(...steps)).toFixed(1)}px)`);
		}
	}

	// Medição por pixel:
	// - Contraste >= 7:1 em TODOS os textos (inclusive cabeçalho fixo e Versão simples).
	// - Para fixos transparentes (OBRAS/CONTATO/VOLTAR/SIMPLES), também exige contrasteBox >= 7:1 sobre o fundo real da caixa (em vez de reprovar por fio de aresta 3D passando sob o header transparente).
	// - Para itens móveis/contextuais (item:*, CONVITE, mobNome), mantém integralmente cruzaAresta = false.
	let pixelResumo = { piorContraste: 99, baixoContraste: [], cruzamentos: [], cruzamentosFixos: [], ok: true };
	if (opcoes.medirPixel) {
		const fgBuf = await page.screenshot();
		if (opcoes.salvarPath) {
			fs.mkdirSync(path.dirname(opcoes.salvarPath), { recursive: true });
			fs.writeFileSync(opcoes.salvarPath, fgBuf);
		}
		await esconderNavbar(page, true);
		const bgBuf = await page.screenshot();
		await esconderNavbar(page, false);
		const fg = await decodificar(fgBuf);
		const bg = await decodificar(bgBuf);
		const medidas = medirPixelsCaixas(fg, bg, caixasTexto, vp.dpr);
		const pior = medidas.length
			? Math.min(...medidas.map((m) => (m.fixoTransparente ? Math.min(m.contraste, m.contrasteBox) : m.contraste)))
			: 99;
		const baixoCr = medidas.filter((m) => {
			const c = caixasTexto.find((x) => x.label === m.label);
			const lim = c?.minCr ?? 7.0;
			return m.contraste < lim || (m.fixoTransparente && m.contrasteBox < lim);
		});
		const cruz = medidas.filter((m) => !m.fixoTransparente && m.cruzaAresta).map((m) => `${m.label}(g=${m.maxGrad},s=${m.span})`);
		const cruzFixos = medidas.filter((m) => m.fixoTransparente && m.cruzaAresta).map((m) => `${m.label}(g=${m.maxGrad},s=${m.span},cr=${m.contraste}/${m.contrasteBox})`);
		pixelResumo = {
			piorContraste: Number(pior.toFixed(2)),
			baixoContraste: baixoCr.map((m) => `${m.label}(cr=${m.contraste}${m.fixoTransparente ? `/box=${m.contrasteBox}` : ''})`),
			cruzamentos: cruz,
			cruzamentosFixos: cruzFixos,
			ok: baixoCr.length === 0 && cruz.length === 0,
		};
	} else if (opcoes.salvarPath) {
		fs.mkdirSync(path.dirname(opcoes.salvarPath), { recursive: true });
		await page.screenshot({ path: opcoes.salvarPath });
	}

	const ok =
		regua.ok &&
		voltarOk &&
		baselineOk &&
		colisoes.length === 0 &&
		alvosPequenos.length === 0 &&
		caixasProibidas.length === 0 &&
		paredeUniformeOk &&
		colunaUniformeOk &&
		!dom.overflowX &&
		pixelResumo.ok;

	return {
		label,
		ok,
		regua,
		distVoltarLogo,
		voltarRect: dom.voltar ? { x: Math.round(dom.voltar.left), y: Math.round(dom.voltar.top) } : null,
		baselineDiffPx: Number(baselineDiffPx.toFixed(1)),
		baselineOk,
		colisoes,
		alvosPequenos,
		caixasProibidas,
		paredeUniformeOk,
		paredeDesvios,
		colunaUniformeOk,
		colunaDesvios,
		overflowX: dom.overflowX,
		pixel: pixelResumo,
	};
}

// ===== Helpers de verificação da Direção Nova (Rodada 4) =====
function verificarOrdemCabecalho(dom, vp) {
	const motivos = [];
	if (!dom.logo) motivos.push('sem-logo');
	if (!dom.obras) motivos.push('sem-OBRAS');
	if (!dom.voltarBox) motivos.push('sem-VOLTAR-box');
	if (vp.width >= 360 && !dom.contato) motivos.push('sem-CONTATO');
	if (motivos.length) return { ok: false, motivos };

	if (vp.width >= 600) {
		if (!(dom.logo.left < dom.obras.left && dom.obras.left < dom.contato.left && dom.contato.left < dom.voltarBox.left)) {
			motivos.push(`ordem-invalida(logo=${dom.logo.left.toFixed(1)},obras=${dom.obras.left.toFixed(1)},contato=${dom.contato.left.toFixed(1)},voltar=${dom.voltarBox.left.toFixed(1)})`);
		}
		if (dom.logo.right > dom.obras.left + 0.5) motivos.push('sobrepoe-logo-OBRAS');
		if (dom.obras.right > dom.contato.left + 0.5) motivos.push('sobrepoe-OBRAS-CONTATO');
		if (dom.contato.right > dom.voltarBox.left + 0.5) motivos.push('sobrepoe-CONTATO-VOLTAR');
	} else if (vp.width >= 360) {
		if (!(dom.logo.left < dom.obras.left && dom.obras.left < dom.contato.left)) {
			motivos.push(`ordem-mob-invalida(logo=${dom.logo.left.toFixed(1)},obras=${dom.obras.left.toFixed(1)},contato=${dom.contato.left.toFixed(1)})`);
		}
		if (dom.logo.right > dom.obras.left + 0.5) motivos.push('sobrepoe-logo-OBRAS');
		if (dom.obras.right > dom.contato.left + 0.5) motivos.push('sobrepoe-OBRAS-CONTATO');
	} else {
		if (!(dom.logo.left < dom.obras.left)) {
			motivos.push(`ordem-sm-invalida(logo=${dom.logo.left.toFixed(1)},obras=${dom.obras.left.toFixed(1)})`);
		}
		if (dom.logo.right > dom.obras.left + 0.5) motivos.push('sobrepoe-logo-OBRAS');
	}
	return { ok: motivos.length === 0, motivos };
}

function verificarVersaoSimplesRecuo(dom, vp) {
	const motivos = [];
	if (!dom.simples || !dom.simplesTxt) {
		return { ok: false, motivos: ['ausente'], recuos: null };
	}
	const s = dom.simples;
	const t = dom.simplesTxt;
	if (dom.simplesClipped) motivos.push('texto-cortado-interno');
	if (s.left < -0.5 || s.top < -0.5 || s.right > vp.width + 0.5 || s.bottom > vp.height + 0.5) {
		motivos.push(`caixa-fora-tela(${s.left.toFixed(1)},${s.top.toFixed(1)},${s.right.toFixed(1)},${s.bottom.toFixed(1)})`);
	}
	if (t.left < -0.5 || t.top < -0.5 || t.right > vp.width + 0.5 || t.bottom > vp.height + 0.5) {
		motivos.push(`texto-fora-tela(${t.left.toFixed(1)},${t.top.toFixed(1)},${t.right.toFixed(1)},${t.bottom.toFixed(1)})`);
	}
	const recBox = { l: s.left, t: s.top, r: vp.width - s.right, b: vp.height - s.bottom };
	const recTxt = { l: t.left, t: t.top, r: vp.width - t.right, b: vp.height - t.bottom };
	const minBox = vp.width >= 600 ? 12 : 6;
	const minTxt = vp.width >= 600 ? 12 : 8;
	if (recBox.l < minBox - 0.5 || recBox.t < minBox - 0.5 || recBox.r < minBox - 0.5 || recBox.b < minBox - 0.5) {
		motivos.push(`recuo-caixa<${minBox}px(l=${recBox.l.toFixed(1)},t=${recBox.t.toFixed(1)},r=${recBox.r.toFixed(1)},b=${recBox.b.toFixed(1)})`);
	}
	if (recTxt.l < minTxt - 0.5 || recTxt.t < minTxt - 0.5 || recTxt.r < minTxt - 0.5 || recTxt.b < minTxt - 0.5) {
		motivos.push(`recuo-texto<${minTxt}px(l=${recTxt.l.toFixed(1)},t=${recTxt.t.toFixed(1)},r=${recTxt.r.toFixed(1)},b=${recTxt.b.toFixed(1)})`);
	}
	return {
		ok: motivos.length === 0,
		motivos,
		recuos: {
			box: { l: Number(recBox.l.toFixed(1)), t: Number(recBox.t.toFixed(1)), r: Number(recBox.r.toFixed(1)), b: Number(recBox.b.toFixed(1)) },
			txt: { l: Number(recTxt.l.toFixed(1)), t: Number(recTxt.t.toFixed(1)), r: Number(recTxt.r.toFixed(1)), b: Number(recTxt.b.toFixed(1)) },
		},
	};
}

function verificarColunaEstado(dom, vp) {
	const motivos = [];
	const its = dom.itens;
	if (its.length !== 4) motivos.push(`qtd-itens=${its.length}(esperado=4)`);
	const naoCol = its.filter((i) => i.modo !== 'coluna');
	if (naoCol.length) motivos.push(`modo-nao-coluna:${naoCol.map((i) => `${i.id}=${i.modo}`).join(',')}`);
	if (its.length < 2) {
		return { ok: false, motivos, xCol: null, yTop: null, yBot: null, ys: [], alignOff: null, side: null, focoId: dom.focoId, cobreVitrine: false };
	}

	const lefts = its.map((i) => i.rect.left);
	const hs = its.map((i) => i.rect.height);
	const tops = its.map((i) => i.rect.top);
	const bottoms = its.map((i) => i.rect.bottom);
	const tLefts = its.map((i) => i.textRect?.left).filter((v) => typeof v === 'number');
	const alignOffs = its.map((i) => (i.textRect ? i.textRect.left - i.rect.left : null)).filter((v) => typeof v === 'number');

	const dxCol = Math.max(...lefts) - Math.min(...lefts);
	if (dxCol > 1.0) motivos.push(`x-desalinhado(${dxCol.toFixed(1)}px)`);
	if (tLefts.length >= 2) {
		const dxTxt = Math.max(...tLefts) - Math.min(...tLefts);
		if (dxTxt > 1.0) motivos.push(`alinhamento-texto(${dxTxt.toFixed(1)}px)`);
	}
	const dh = Math.max(...hs) - Math.min(...hs);
	if (dh > 1.0) motivos.push(`altura-item-desigual(${dh.toFixed(1)}px)`);
	const steps = [];
	for (let i = 1; i < tops.length; i++) {
		const dy = tops[i] - tops[i - 1];
		if (dy <= 0) motivos.push(`ordem-y-invalida(${dy.toFixed(1)})`);
		steps.push(dy);
	}
	if (steps.length >= 2 && Math.max(...steps) - Math.min(...steps) > 1.0) {
		motivos.push(`passo-y-desigual(${(Math.max(...steps) - Math.min(...steps)).toFixed(1)}px)`);
	}

	const xCol = lefts.reduce((s, v) => s + v, 0) / lefts.length;
	const side = xCol + (its[0].rect.width || 0) * 0.5 < vp.width * 0.5 ? 'L' : 'R';

	// Nunca cobre a vitrine em foco
	let cobreVitrine = false;
	let focoAlvo = null;
	if (dom.focoId && dom.focoId !== 'porta') {
		focoAlvo = dom.vitrines.find((v) => v.id === dom.focoId) || null;
	} else if (!dom.focoId) {
		let bestD = Infinity;
		for (const v of dom.vitrines) {
			if (!v.bbox || (!v.visivel && !v.parcialmenteNoQuadro)) continue;
			const cx = (v.bbox.minX + v.bbox.maxX) * 0.5;
			const d = Math.abs(cx - vp.width * 0.5);
			if (d < bestD) { bestD = d; focoAlvo = v; }
		}
	}
	if (focoAlvo?.bbox && (focoAlvo.visivel || focoAlvo.parcialmenteNoQuadro)) {
		const vb = { left: focoAlvo.bbox.minX, top: focoAlvo.bbox.minY, right: focoAlvo.bbox.maxX, bottom: focoAlvo.bbox.maxY };
		for (const it of its) {
			const area = areaInter(it.rect, vb);
			if (area > 1) {
				cobreVitrine = true;
				motivos.push(`cobre-vitrine-${focoAlvo.id}(item=${it.id},area=${Math.round(area)}px2)`);
				break;
			}
		}
	}

	return {
		ok: motivos.length === 0,
		motivos,
		xCol: Number(xCol.toFixed(1)),
		yTop: Number(Math.min(...tops).toFixed(1)),
		yBot: Number(Math.max(...bottoms).toFixed(1)),
		ys: tops.map((v) => Number(v.toFixed(1))),
		alignOff: alignOffs.length ? Number((alignOffs.reduce((s, v) => s + v, 0) / alignOffs.length).toFixed(1)) : null,
		side,
		focoId: focoAlvo?.id ?? dom.focoId ?? null,
		cobreVitrine,
	};
}

// ===== Helper de verificação do Modo Parede na Home (Rodada 5 — regras de 84c6363 para UMA pose) =====
function verificarParedeHomeEstado(dom, vp, pixelMedidas = null) {
	const motivos = [];
	const its = dom.itens;
	if (its.length !== 4) motivos.push(`qtd-itens=${its.length}(esperado=4)`);
	const naoParede = its.filter((i) => i.modo !== 'parede');
	if (naoParede.length) motivos.push(`modo-nao-parede:${naoParede.map((i) => `${i.id}=${i.modo}`).join(',')}`);

	// Sem duplicata (4 obras únicas + CONTATO único no header)
	const ids = its.map((i) => i.id);
	const unicos = new Set(ids);
	if (unicos.size !== ids.length) motivos.push(`duplicata-itens:${ids.join(',')}`);
	for (const ob of OBRAS) {
		if (!unicos.has(ob)) motivos.push(`falta-obra:${ob}`);
	}
	if (vp.width >= 360 && dom.contatosVis !== 1) motivos.push(`contatos-vis=${dom.contatosVis}(esperado=1)`);

	// Uniformidade de parede (exata de 84c6363: alturaMundo <= 5%, yMundo <= 0.01)
	const alts = its.map((i) => i.alturaMundo).filter((v) => typeof v === 'number' && v > 0);
	const ys = its.map((i) => i.yMundo).filter((v) => typeof v === 'number');
	if (alts.length >= 2) {
		const mn = Math.min(...alts), mx = Math.max(...alts);
		if ((mx - mn) / mn > 0.05) motivos.push(`alturaMundo-desigual(${mn.toFixed(3)}..${mx.toFixed(3)})`);
	}
	if (ys.length >= 2) {
		const mn = Math.min(...ys), mx = Math.max(...ys);
		if (mx - mn > 0.01) motivos.push(`yMundo-desigual(${mn.toFixed(3)}..${mx.toFixed(3)})`);
	}

	// Tamanho mínimo legível na parede (em 1440x900 mantém corte exato de 84c6363: tf >= 68x30, setac2 >= 72x30)
	let tamanhoV2Ok = true;
	const dims = {};
	for (const it of its) {
		const tr = it.textRect;
		dims[it.id] = tr ? { w: Math.round(tr.width), h: Math.round(tr.height), fs: Number(it.fontSize.toFixed(1)), altM: it.alturaMundo, yM: it.yMundo } : null;
		if (!tr || it.fontSize < 16 || tr.width < 40 || tr.height < 16) {
			tamanhoV2Ok = false;
			motivos.push(`tamanho-ilegivel:${it.id}(fs=${it.fontSize.toFixed(1)},${Math.round(tr?.width ?? 0)}x${Math.round(tr?.height ?? 0)})`);
		}
		if (vp.id === '1440x900' && it.id === 'tracefarm' && (!tr || tr.width < 68 || tr.height < 30)) {
			tamanhoV2Ok = false;
			motivos.push(`tamanho-v2-tf(${Math.round(tr?.width ?? 0)}x${Math.round(tr?.height ?? 0)}<68x30)`);
		}
		if (vp.id === '1440x900' && it.id === 'setac2' && (!tr || tr.width < 72 || tr.height < 30)) {
			tamanhoV2Ok = false;
			motivos.push(`tamanho-v2-setac2(${Math.round(tr?.width ?? 0)}x${Math.round(tr?.height ?? 0)}<72x30)`);
		}
	}

	// Sem cobrir nenhuma vitrine visível na Home, nem logo/cabeçalho/SIMPLES/irmãos/bordas
	let cobreVitrine = false;
	for (const it of its) {
		const tr = it.textRect;
		if (!tr) continue;
		if (tr.left < -0.5 || tr.top < -0.5 || tr.right > vp.width + 0.5 || tr.bottom > vp.height + 0.5) {
			motivos.push(`fora-borda:${it.id}`);
		}
		for (const [nm, ref] of [['LOGO', dom.logo], ['OBRAS', dom.obrasTxt], ['CONTATO', dom.contatoTxt], ['SIMPLES', dom.simplesTxt]]) {
			if (ref && areaInter(tr, ref) > 1) motivos.push(`colisao:${it.id}x${nm}`);
		}
		for (const v of dom.vitrines) {
			if (!v.bbox || (!v.visivel && !v.parcialmenteNoQuadro)) continue;
			const vb = { left: v.bbox.minX, top: v.bbox.minY, right: v.bbox.maxX, bottom: v.bbox.maxY };
			const area = areaInter(tr, vb);
			if (area > 1) {
				cobreVitrine = true;
				motivos.push(`cobre-vitrine-${v.id}(item=${it.id},area=${Math.round(area)}px2)`);
			}
		}
	}
	for (let i = 0; i < its.length; i++) {
		for (let j = i + 1; j < its.length; j++) {
			if (its[i].textRect && its[j].textRect && areaInter(its[i].textRect, its[j].textRect) > 1) {
				motivos.push(`colisao-irmaos:${its[i].id}x${its[j].id}`);
			}
		}
	}

	// Contraste >= 7:1 e zero cruzamento de aresta/sombra no pixel real para todos os itens na parede
	let piorContraste = 99;
	const cruzamentos = [];
	if (Array.isArray(pixelMedidas)) {
		const medItens = pixelMedidas.filter((m) => m.label.startsWith('item:'));
		if (medItens.length < its.length) motivos.push(`pixel-incompleto(${medItens.length}/${its.length})`);
		for (const m of medItens) {
			if (m.contraste < piorContraste) piorContraste = m.contraste;
			if (m.contraste < 7.0) motivos.push(`contraste<7:${m.label}(cr=${m.contraste})`);
			if (m.cruzaAresta) {
				cruzamentos.push(`${m.label}(g=${m.maxGrad},s=${m.span})`);
				motivos.push(`cruza-aresta:${m.label}(g=${m.maxGrad},s=${m.span})`);
			}
		}
	}

	return {
		ok: motivos.length === 0,
		motivos,
		qtdItens: its.length,
		tamanhoV2Ok,
		cobreVitrine,
		piorContraste: Number(piorContraste.toFixed(2)),
		cruzamentos,
		dims,
	};
}

async function abrirMenu(page) {
	const sel = (await page.$('[data-wr-gatilho]')) ? '[data-wr-gatilho]' : '[data-menu-obras-gatilho]';
	await page.click(sel, { timeout: 6000 });
	await page.waitForTimeout(260);
	await raf2(page);
}

async function fecharMenuEsc(page) {
	await page.keyboard.press('Escape');
	await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur());
	await page.waitForTimeout(120);
	await raf2(page);
}

async function main() {
	const inicioGlobal = Date.now();
	const timerGlobal = setTimeout(() => {
		console.error('TIMEOUT GLOBAL (15 min) atingido em navbar-rodada.mjs');
		process.exit(2);
	}, TIMEOUT_GLOBAL_MS);
	timerGlobal.unref();

	let srv = null;
	let browser = null;
	const relatorio = {
		urlBase: URL_BASE,
		modoControle: Boolean(URL_EXTERNA || SOMENTE_CONTROLE),
		checks: {},
		consoleErros: [],
	};

	try {
		if (!SEM_BUILD) {
			await aguardarRam('build');
			const ck = rodarCmd('npm run check');
			const bd = rodarCmd('npm run build');
			relatorio.checks.checkBuild = { ok: ck.ok && bd.ok, checkMs: ck.ms, buildMs: bd.ms };
			if (!ck.ok || !bd.ok) {
				console.error('Check/Build falhou:', ck.err || bd.err);
				process.exitCode = 1;
				return;
			}
		}

		if (!URL_EXTERNA) {
			relatorio.checks.bytes = medirBytesDist(DIST_DIR);
			console.log(`  [Bytes] totalHome3d=${relatorio.checks.bytes.totalHome3d} B, deltaVsBase=${relatorio.checks.bytes.deltaVsBase} B (limite <= ${LIMITE_DELTA_GZ} B) => ${relatorio.checks.bytes.ok ? 'PASS' : 'FAIL'}`);
			srv = await subirServidor(DIST_DIR, PORTA);
		}

		await aguardarRam('chrome');
		browser = await chromium.launch({
			channel: 'chrome',
			headless: true,
			args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
		});

		const anexarErros = (page, tag) => {
			page.on('pageerror', (e) => relatorio.consoleErros.push(`[${tag}] pageerror: ${e.message}`));
			page.on('console', (m) => {
				if (m.type() === 'error') relatorio.consoleErros.push(`[${tag}] console: ${m.text()}`);
			});
		};

		// =====================================================================
		// 1. AUDITORIA GEOMÉTRICA E PIXEL EM TODAS AS JANELAS DESKTOP
		// =====================================================================
		if (!SOMENTE_R2 && !SOMENTE_R3 && !SOMENTE_R4) {
		console.log('[Navbar Gate] 1/6 Desktop (7 janelas, chegada, aberto, apontado, 4 Obras, extremos, voo 50ms)...');
		const deskResultados = [];
		const vpsDeskRodar = SOMENTE_CONTROLE ? VIEWPORTS_DESK.slice(0, 3) : VIEWPORTS_DESK;
		for (const vp of vpsDeskRodar) {
			const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr });
			const page = await ctx.newPage();
			anexarErros(page, vp.id);
			try {
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);

				// Chegada repouso
				const rep = await auditarEstado(page, vp, `${vp.id}:chegada`, {
					medirPixel: vp.full,
					salvarPath: SALVAR_CAPTURAS && vp.id === '1440x900' ? path.join(OUT_IDEIAS, '01-chegada-1440x900.png') : null,
				});
				deskResultados.push(rep);

				// Menu aberto
				await abrirMenu(page);
				const ab = await auditarEstado(page, vp, `${vp.id}:aberto`, {
					medirPixel: vp.full,
					salvarPath: SALVAR_CAPTURAS && vp.id === '1440x900' ? path.join(OUT_IDEIAS, '02-aberto-1440x900.png') : null,
				});
				deskResultados.push(ab);

				// Apontado (hover em TraceFarm) no 1440x900
				if (vp.id === '1440x900') {
					const tfSel = (await page.$('[data-alvo-id="tracefarm"]')) ? '[data-alvo-id="tracefarm"]' : '[data-menu-obra="tracefarm"]';
					if (await page.$(tfSel)) {
						await page.hover(tfSel);
						await page.waitForTimeout(180);
						await raf2(page);
						const ap = await auditarEstado(page, vp, `${vp.id}:apontado-tracefarm`, {
							medirPixel: true,
							salvarPath: SALVAR_CAPTURAS ? path.join(OUT_IDEIAS, '03-apontado-1440x900.png') : null,
						});
						deskResultados.push(ap);
					}
				}
				await fecharMenuEsc(page);

				// 4 Obras aproximadas (confere posição fixa do VOLTAR e régua colada na quina real!)
				const voltarPosicoes = [];
				const obrasTestar = vp.full ? OBRAS : ['setac2', 'pde'];
				for (const obraId of obrasTestar) {
					await page.evaluate((id) => window.__wrNavegacao?.aproximarObra(id, true), obraId);
					await page.waitForTimeout(120);
					await raf2(page);
					let salvar = null;
					if (SALVAR_CAPTURAS) {
						if (vp.id === '1440x900') salvar = path.join(OUT_IDEIAS, `04-obra-${obraId}-1440x900.png`);
						else if (vp.id === '1635x664' && obraId === 'setac2') salvar = path.join(OUT_IDEIAS, '05-print5-setac2-1635x664.png');
						else if (vp.id === '1103x848' && obraId === 'pde') salvar = path.join(OUT_IDEIAS, '06-print8-pde-1103x848.png');
					}
					const resOb = await auditarEstado(page, vp, `${vp.id}:obra-${obraId}`, {
						medirPixel: vp.full,
						salvarPath: salvar,
					});
					if (resOb.voltarRect) voltarPosicoes.push(resOb.voltarRect);
					deskResultados.push(resOb);
				}

				// Verifica que VOLTAR fica sempre no mesmo lugar nesse viewport
				if (voltarPosicoes.length >= 2) {
					const dxV = Math.max(...voltarPosicoes.map((p) => p.x)) - Math.min(...voltarPosicoes.map((p) => p.x));
					const dyV = Math.max(...voltarPosicoes.map((p) => p.y)) - Math.min(...voltarPosicoes.map((p) => p.y));
					if (dxV > 2 || dyV > 2) {
						deskResultados.push({ label: `${vp.id}:voltar-fixo`, ok: false, motivo: `voltar-moveu dx=${dxV}, dy=${dyV}` });
					}
				}

				// Volta ao Quarto + Extremos + Voo amostrado a cada 50 ms (em 1440x900 e 1635x664)
				await page.evaluate(() => window.__wrNavegacao?.voltarAoQuarto(true));
				await page.waitForTimeout(120);
				await raf2(page);
				if (vp.id === '1440x900') {
					deskResultados.push(await auditarEstado(page, vp, '1440x900:volta-quarto', { medirPixel: true }));
					// Extremos de giro (esquerda e direita)
					for (const [tag, yawDeg] of [['extremo-esq', -30], ['extremo-dir', 30]]) {
						await page.evaluate((y) => window.__wrPonte?.a?.[4](y, false), yawDeg);
						await page.waitForTimeout(550);
						await raf2(page);
						deskResultados.push(await auditarEstado(page, vp, `1440x900:${tag}`, { medirPixel: true }));
					}
					await page.evaluate(() => window.__wrPonte?.a?.[4](0, false));
					await page.waitForTimeout(550);
					await raf2(page);
				}

				if (vp.id === '1440x900' || vp.id === '1635x664') {
					// Voo real quarto -> setac2 -> quarto amostrado a cada 50 ms
					const vooAmostras = [];
					const promVoo = page.evaluate(() => window.__wrNavegacao?.aproximarObra('setac2', false));
					for (let k = 0; k < 22; k++) {
						await page.waitForTimeout(50);
						const domV = await coletarEstadoDom(page);
						if (!domV.pose) continue;
						const rg = medirDistanciaReguaQuina({ temRegua: domV.temRegua, visivel: domV.reguaVis, pontos: parseSvgPathPontos(domV.dAtivo), modoRetrato: false }, domV.pose, vp.width, vp.height);
						vooAmostras.push({ k, ok: rg.ok, maxDistPx: rg.maxDistPx, motivo: rg.motivo });
						if (SALVAR_CAPTURAS && vp.id === '1440x900' && (k === 3 || k === 7 || k === 11 || k === 15)) {
							await page.screenshot({ path: path.join(OUT_IDEIAS, `voo-k${String(k).padStart(2, '0')}.png`) });
						}
						if (!domV.navSt?.emViagem && k > 4) break;
					}
					await promVoo;
					const piorVoo = Math.max(0, ...vooAmostras.map((a) => a.maxDistPx));
					const vooOk = vooAmostras.length >= 4 && vooAmostras.every((a) => a.ok);
					deskResultados.push({ label: `${vp.id}:voo-50ms`, ok: vooOk, amostras: vooAmostras.length, piorDistPx: piorVoo });
				}
			} finally {
				await ctx.close();
			}
		}
		relatorio.checks.desktop = {
			ok: deskResultados.every((r) => r.ok),
			total: deskResultados.length,
			falhas: deskResultados.filter((r) => !r.ok),
		};
		console.log(`  [Desktop] ${deskResultados.filter((r) => r.ok).length}/${deskResultados.length} PASS`);
		for (const f of relatorio.checks.desktop.falhas.slice(0, 8)) {
			console.log(`    FAIL ${f.label}: regua=${f.regua?.motivo}, distV=${f.distVoltarLogo}, base=${f.baselineDiffPx}, col=${JSON.stringify(f.colisoes)}, alv=${JSON.stringify(f.alvosPequenos)}, cx=${JSON.stringify(f.caixasProibidas)}, parU=${f.paredeUniformeOk}, cruz=${JSON.stringify(f.pixel?.cruzamentos)}, cr=${f.pixel?.piorContraste}`);
		}

		// =====================================================================
		// 2. REGRA NOVA DE ESCOLHA (MOUSE, TECLADO, EXPOSIÇÃO, CONTATO, DESTAQUE 3D)
		// =====================================================================
		console.log('[Navbar Gate] 2/5 Regra nova (mouse, teclado, destaque 3D, Contato -> porta, Exposição -> Quarto na vitrine)...');
		{
			const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			anexarErros(page, 'regra-nova');
			try {
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);

				let hoverDestaque3d = false, mouseParaNaVitrineOk = false, segundoCliqueNomeFicaNoQuarto = false;
				let vitrineAbrePaginaOk = false, exposicaoParaNaVitrineOk = { ok: false, splashExecs: -1 };
				let hoverPortaAcende = false, contatoParaNaPortaOk = false, portaAbreContatoOk = false, tecladoOk = false;
				let erroRegra = null;
				try {
					await abrirMenu(page);
					const selPde = (await page.$('[data-alvo-id="pde"]')) ? '[data-alvo-id="pde"]' : '[data-menu-obra="pde"]';
					await page.hover(selPde);
					await page.waitForTimeout(160);
					await raf2(page);
					hoverDestaque3d = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.obraHover === 'pde' || Boolean(document.querySelector('[data-wr-mira-ativa="1"]')));
					await page.click(selPde);
					await page.waitForTimeout(1400);
					await raf2(page);
					const aposCliquePde = await page.evaluate(() => ({
						path: location.pathname,
						aberto: document.querySelector('[data-wr-nav]')?.getAttribute('data-aberto') === '1' || Boolean(document.querySelector('[data-menu-obras][open]')),
						st: window.__wrNavegacao?.obterEstado(),
					}));
					mouseParaNaVitrineOk = aposCliquePde.path === '/' && !aposCliquePde.aberto && aposCliquePde.st?.nivel === 'obra' && aposCliquePde.st?.obraAtual === 'pde';

					await abrirMenu(page);
					await page.click(selPde);
					await page.waitForTimeout(300);
					segundoCliqueNomeFicaNoQuarto = await page.evaluate(() => location.pathname === '/');

					await page.evaluate(() => document.querySelector('main [data-quarto-obras] a[data-obra-link="pde"]')?.click());
					await page.waitForFunction(() => location.pathname === '/obras/pde/' && document.documentElement.dataset.wrPassagem !== '1', { timeout: 10_000 });
					vitrineAbrePaginaOk = true;

					await abrirMenu(page);
					const selTf = (await page.$('[data-alvo-id="tracefarm"]')) ? '[data-alvo-id="tracefarm"]' : '[data-menu-obra="tracefarm"]';
					await page.click(selTf);
					await page.waitForFunction(
						() => location.pathname === '/' && window.__wrNavegacao?.obterEstado()?.nivel === 'obra' && window.__wrNavegacao?.obterEstado()?.obraAtual === 'tracefarm' && !window.__wrNavegacao?.obterEstado()?.emViagem,
						{ timeout: 12_000 },
					);
					exposicaoParaNaVitrineOk = await page.evaluate(() => ({
						ok: location.pathname === '/' && window.__wrNavegacao?.obterEstado()?.obraAtual === 'tracefarm',
						splashExecs: window.__wrRotas?.obterTelemetria()?.splash?.execucoesNaPagina ?? 0,
					}));

					await page.evaluate(() => window.__wrNavegacao?.voltarAoQuarto(true));
					await raf2(page);
					const selCont = (await page.$('[data-wr-contato]')) ? '[data-wr-contato]' : '[data-navbar-contato]';
					await page.hover(selCont);
					await page.waitForTimeout(350);
					hoverPortaAcende = await page.evaluate(() => (window.__wrPorta?.obterEstado?.()?.progresso ?? 0) > 0.2);
					await page.click(selCont);
					await page.waitForTimeout(1300);
					await raf2(page);
					const aposCliqueContato = await page.evaluate(() => ({
						path: location.pathname,
						voltarVis: document.querySelector('[data-nav-voltar]')?.getAttribute('data-visivel') === '1' || document.querySelector('[data-wr-voltar]')?.getAttribute('data-ativo') === '1',
					}));
					contatoParaNaPortaOk = aposCliqueContato.path === '/' && aposCliqueContato.voltarVis;

					await page.evaluate(() => document.querySelector('main [data-porta-contato-link]')?.click());
					await page.waitForFunction(() => location.pathname === '/contato/', { timeout: 10_000 });
					portaAbreContatoOk = true;

					await page.click('main a[data-voltar-quarto]');
					await page.waitForFunction(
						() =>
							location.pathname === '/' &&
							document.documentElement.classList.contains('quarto-ativo') &&
							document.documentElement.dataset.wrPassagem !== '1' &&
							document.documentElement.dataset.navEstado === 'pronta',
						{ timeout: 12_000 },
					);
					await page.waitForTimeout(220);
					await raf2(page);
					const gatSel = (await page.$('[data-wr-gatilho]')) ? '[data-wr-gatilho]' : '[data-menu-obras-gatilho]';
					await page.focus(gatSel);
					await page.keyboard.press('ArrowDown');
					await page.waitForTimeout(180);
					await page.keyboard.press('ArrowDown');
					await page.waitForTimeout(180);
					await page.keyboard.press('Enter');
					await page.waitForFunction(
						() => location.pathname === '/' && window.__wrNavegacao?.obterEstado()?.nivel === 'obra' && window.__wrNavegacao?.obterEstado()?.obraAtual === 'clipes' && !window.__wrNavegacao?.obterEstado()?.emViagem,
						{ timeout: 8_000 },
					);
					const tecInfo = await page.evaluate(() => ({ path: location.pathname, st: window.__wrNavegacao?.obterEstado() }));
					tecladoOk = tecInfo.path === '/' && tecInfo.st?.nivel === 'obra' && tecInfo.st?.obraAtual === 'clipes';
				} catch (err) {
					erroRegra = String(err?.message || err).slice(0, 180);
				}

				relatorio.checks.regraNova = {
					ok: !erroRegra && hoverDestaque3d && mouseParaNaVitrineOk && segundoCliqueNomeFicaNoQuarto && vitrineAbrePaginaOk && exposicaoParaNaVitrineOk.ok && hoverPortaAcende && contatoParaNaPortaOk && portaAbreContatoOk && tecladoOk,
					hoverDestaque3d, mouseParaNaVitrineOk, segundoCliqueNomeFicaNoQuarto, vitrineAbrePaginaOk, exposicaoParaNaVitrineOk, hoverPortaAcende, contatoParaNaPortaOk, portaAbreContatoOk, tecladoOk, erroRegra,
				};
			} finally {
				await ctx.close();
			}
		}
		console.log(`  [Regra Nova] ${relatorio.checks.regraNova.ok ? 'PASS' : 'FAIL'}`, JSON.stringify(relatorio.checks.regraNova));

		// =====================================================================
		// 3. CELULAR (RETRATO: RÉGUA DESLIZANTE NO PISO; DEITADO: SEM CRUZAR)
		// =====================================================================
		console.log('[Navbar Gate] 3/5 Celular (390x844 retrato régua deslizante + 844x390 deitado)...');
		const mobRes = [];
		for (const vp of VIEWPORTS_MOB) {
			const ctx = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: vp.dpr,
				isMobile: true,
				hasTouch: true,
			});
			const page = await ctx.newPage();
			anexarErros(page, vp.id);
			try {
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);

				const rep = await auditarEstado(page, vp, `${vp.id}:chegada`, {
					medirPixel: true,
					salvarPath: SALVAR_CAPTURAS ? path.join(OUT_IDEIAS, `07-mob-${vp.id}-repouso.png`) : null,
				});
				mobRes.push(rep);

				if (vp.retrato) {
					// Arrastar a régua deslizante gira a câmera junto e soltar para na Obra mais próxima!
					const reguaBox = await page.evaluate(() => {
						const el = document.querySelector('[data-wr-mob-trilho], [data-wr-mob-regua], [data-nav-barra-movel]');
						if (!el) return null;
						const r = el.getBoundingClientRect();
						return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width };
					});
					let arrastoOk = false;
					if (reguaBox && reguaBox.w > 40) {
						const yawAntes = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.yawGraus ?? 0);
						await page.mouse.move(reguaBox.cx, reguaBox.cy);
						await page.mouse.down();
						await page.mouse.move(reguaBox.cx + 70, reguaBox.cy, { steps: 10 });
						await page.waitForTimeout(140);
						const yawDurante = await page.evaluate(() => window.__wrNavegacao?.obterEstado()?.yawGraus ?? 0);
						await page.mouse.up();
						await page.waitForTimeout(450);
						arrastoOk = Math.abs(yawDurante - yawAntes) > 2.5;
					}
					mobRes.push({ label: '390x844:arrasto-regua-gira-sala', ok: arrastoOk });
				}

				await abrirMenu(page);
				const ab = await auditarEstado(page, vp, `${vp.id}:aberto`, {
					medirPixel: true,
					salvarPath: SALVAR_CAPTURAS ? path.join(OUT_IDEIAS, `08-mob-${vp.id}-aberto.png`) : null,
				});
				mobRes.push(ab);
				await fecharMenuEsc(page);

				await page.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', true));
				await page.waitForTimeout(160);
				await raf2(page);
				const ob = await auditarEstado(page, vp, `${vp.id}:obra-tracefarm`, {
					medirPixel: true,
					salvarPath: SALVAR_CAPTURAS ? path.join(OUT_IDEIAS, `09-mob-${vp.id}-obra.png`) : null,
				});
				mobRes.push(ob);
			} finally {
				await ctx.close();
			}
		}
		relatorio.checks.celular = {
			ok: mobRes.every((r) => r.ok),
			total: mobRes.length,
			falhas: mobRes.filter((r) => !r.ok),
		};
		console.log(`  [Celular] ${mobRes.filter((r) => r.ok).length}/${mobRes.length} PASS`);
		} // fim !SOMENTE_R2

		// =====================================================================
		// 3b. RODADA 2 — ITENS 1 A 5 (MIRA, RÉGUA CONTATO, ENTER DUPLO, VARREDURA COMPLETA, LEGIBILIDADE/SEM DUPLICATA, CELULAR CONTATO, VERSÃO SIMPLES)
		// =====================================================================
		if (!SOMENTE_CONTROLE && !SOMENTE_R3 && !SOMENTE_R4) {
			console.log('[Navbar Gate] 4/6 Rodada 2 (Itens 1..5: mira, régua Contato, Enter duplo, varredura 5×18, encanto v2, celular Contato, Versão simples)...');

			// --- ITEM 1: Mira visível + Régua celular parada em Contato + Enter duplo em CONTATO ---
			let item1MiraOk = false, item1MiraInfo = {};
			let item1ReguaContatoOk = false, item1ReguaInfo = {};
			let item1EnterContatoOk = false, item1EnterInfo = {};
			{
				const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
				const page = await ctx.newPage();
				anexarErros(page, 'r2-item1-desk');
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					await abrirMenu(page);
					const tfSel = (await page.$('[data-alvo-id="tracefarm"]')) ? '[data-alvo-id="tracefarm"]' : '[data-menu-obra="tracefarm"]';
					await page.hover(tfSel);
					await page.waitForTimeout(240);
					await raf2(page);
					const domM = await coletarEstadoDom(page);
					const ptsM = parseSvgPathPontos(domM.miraD);
					const lenM = ptsM.length >= 2 ? Math.hypot(ptsM[1].x - ptsM[0].x, ptsM[1].y - ptsM[0].y) : 0;
					// Verifica no pixel real que o traço realmente apareceu na tela
					const bufComMira = await page.screenshot();
					await page.evaluate(() => { const g = document.querySelector('.wm'); if (g) g.style.visibility = 'hidden'; });
					await raf2(page);
					const bufSemMira = await page.screenshot();
					await page.evaluate(() => { const g = document.querySelector('.wm'); if (g) g.style.removeProperty('visibility'); });
					let pxMiraDiff = 0;
					if (ptsM.length >= 2) {
						const imA = await decodificar(bufComMira);
						const imB = await decodificar(bufSemMira);
						const x0 = Math.max(0, Math.floor(Math.min(ptsM[0].x, ptsM[1].x) - 8));
						const x1 = Math.min(imA.width - 1, Math.ceil(Math.max(ptsM[0].x, ptsM[1].x) + 8));
						const y0 = Math.max(0, Math.floor(Math.min(ptsM[0].y, ptsM[1].y) - 8));
						const y1 = Math.min(imA.height - 1, Math.ceil(Math.max(ptsM[0].y, ptsM[1].y) + 8));
						for (let y = y0; y <= y1; y++) {
							for (let x = x0; x <= x1; x++) {
								const i = (y * imA.width + x) * 4;
								if (Math.abs(imA.data[i] - imB.data[i]) + Math.abs(imA.data[i + 1] - imB.data[i + 1]) + Math.abs(imA.data[i + 2] - imB.data[i + 2]) > 35) pxMiraDiff++;
							}
						}
					}
					item1MiraInfo = { ativa: domM.miraAtiva, op: domM.miraOp, lenPx: Number(lenM.toFixed(1)), pxMiraDiff };
					item1MiraOk = domM.miraAtiva && domM.miraOp >= 0.9 && lenM >= 40 && pxMiraDiff >= 25;

					await fecharMenuEsc(page);
					// Enter duas vezes em CONTATO no header sem blur manual -> 1º vai à porta, 2º abre /contato/
					await page.focus('[data-navbar-contato]');
					await page.keyboard.press('Enter');
					await page.waitForTimeout(1300);
					await raf2(page);
					const apos1 = await page.evaluate(() => ({ path: location.pathname, pAp: Boolean(window.__wrPonte?.s?.[6]), voltarVis: document.querySelector('[data-nav-voltar]')?.getAttribute('data-visivel') === '1' }));
					await page.keyboard.press('Enter');
					await page.waitForFunction(() => location.pathname === '/contato/', { timeout: 6000 }).catch(() => {});
					const apos2 = await page.evaluate(() => ({ path: location.pathname }));
					item1EnterInfo = { apos1, apos2 };
					item1EnterContatoOk = apos1.path === '/' && apos1.pAp && apos1.voltarVis && apos2.path === '/contato/';
				} finally {
					await ctx.close();
				}
			}
			{
				const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
				const page = await ctx.newPage();
				anexarErros(page, 'r2-item1-mob');
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					// TraceFarm -> ‹ SETAC² -> ‹ Contato (deve FICAR em Contato!) -> ‹ PDE
					await page.click('[data-nav-ant]');
					await page.waitForTimeout(350);
					const nm1 = (await page.textContent('[data-nav-nome-movel]'))?.trim() || '';
					await page.click('[data-nav-ant]');
					await page.waitForTimeout(700);
					await raf2(page);
					const stContato = await page.evaluate(() => ({
						nome: document.querySelector('[data-nav-nome-movel]')?.textContent?.trim() || '',
						yaw: Number((window.__wrNavegacao?.obterEstado?.()?.yawGraus ?? 0).toFixed(1)),
					}));
					await page.click('[data-nav-ant]');
					await page.waitForTimeout(450);
					const nm3 = (await page.textContent('[data-nav-nome-movel]'))?.trim() || '';
					item1ReguaInfo = { nm1, stContato, nm3 };
					item1ReguaContatoOk = /contato/i.test(stContato.nome) && stContato.yaw > 10 && /pde/i.test(nm3);
				} finally {
					await ctx.close();
				}
			}
			relatorio.checks.r2Item1 = {
				ok: item1MiraOk && item1ReguaContatoOk && item1EnterContatoOk,
				miraOk: item1MiraOk, mira: item1MiraInfo,
				reguaContatoOk: item1ReguaContatoOk, regua: item1ReguaInfo,
				enterContatoOk: item1EnterContatoOk, enter: item1EnterInfo,
			};
			console.log(`  [R2 Item 1] ${relatorio.checks.r2Item1.ok ? 'PASS' : 'FAIL'} · mira=${item1MiraOk}(op=${item1MiraInfo.op},px=${item1MiraInfo.pxMiraDiff}) · reguaContato=${item1ReguaContatoOk}(${item1ReguaInfo.stContato?.nome}) · enterContato=${item1EnterContatoOk}`);

			// --- ITEM 2 + ITEM 3: Varredura completa (5 viewports × yaw -30..+30 passo 5° + 4 Obras + Porta) + salto 0 do cabeçalho + legibilidade/sem duplicata ---
			const VPS_VAR = [
				{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '1635x664', width: 1635, height: 664, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '1103x848', width: 1103, height: 848, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
				{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
			];
			const varFalhas = [];
			let varTotal = 0;
			let tfBox1440 = null, setacBox1440 = null;
			let maxSaltoHeaderPx = 0;
			let contatosVis390Aberto = 0;
			let contatosVis390ObraAberto = 0;

			for (const vp of VPS_VAR) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarErros(page, `r2-var-${vp.id}`);
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);

					// 13 ângulos yaw -30..+30 em passos de 5° (menu aberto cobre header + parede/piso em um único par de capturas!)
					await abrirMenu(page);
					if (vp.id === '390x844') {
						const d390 = await coletarEstadoDom(page);
						contatosVis390Aberto = d390.contatosVis;
					}
					let prevObrasX = null, prevContX = null;
					for (let yaw = -30; yaw <= 30; yaw += 5) {
						await page.evaluate((y) => window.__wrPonte?.a?.[4](y, false), yaw);
						await page.waitForTimeout(520);
						await raf2(page);
						const domY = await coletarEstadoDom(page);
						if (vp.id === '1440x900') {
							if (domY.obras && prevObrasX !== null) {
								const dx = Math.abs(domY.obras.left - prevObrasX);
								if (dx > maxSaltoHeaderPx) maxSaltoHeaderPx = dx;
							}
							if (domY.contato && prevContX !== null) {
								const dx = Math.abs(domY.contato.left - prevContX);
								if (dx > maxSaltoHeaderPx) maxSaltoHeaderPx = dx;
							}
							prevObrasX = domY.obras?.left ?? prevObrasX;
							prevContX = domY.contato?.left ?? prevContX;
						}
						const r = await auditarEstado(page, vp, `${vp.id}:yaw${yaw}`, { medirPixel: true });
						varTotal++;
						if (!r.ok) varFalhas.push({ label: r.label, regua: r.regua?.motivo, col: r.colisoes, parU: r.paredeUniformeOk, cruz: r.pixel?.cruzamentos, cr: r.pixel?.piorContraste });
					}
					await fecharMenuEsc(page);
					await page.evaluate(() => window.__wrPonte?.a?.[4](0, false));
					await page.waitForTimeout(380);

					// 4 Obras + Porta aproximadas (fechado e aberto)
					for (const alvo of [...OBRAS, 'porta']) {
						if (alvo === 'porta') {
							await page.evaluate(() => window.__wrPonte?.a?.[1]());
							await page.waitForTimeout(1300);
						} else {
							await page.evaluate((id) => window.__wrNavegacao?.aproximarObra(id, true), alvo);
							await page.waitForTimeout(140);
						}
						await raf2(page);
						let salvarAprox = null;
						if (SALVAR_CAPTURAS) {
							if (vp.id === '1635x664' && alvo === 'clipes') salvarAprox = path.join(OUT_IDEIAS, 'r2-clipes-1635x664.png');
							else if (vp.id === '1635x664' && alvo === 'porta') salvarAprox = path.join(OUT_IDEIAS, 'r2-porta-1635x664.png');
							else if (vp.id === '1103x848' && alvo === 'clipes') salvarAprox = path.join(OUT_IDEIAS, 'r2-clipes-1103x848.png');
							else if (vp.id === '1103x848' && alvo === 'tracefarm') salvarAprox = path.join(OUT_IDEIAS, '06-print6-tracefarm-1103x848.png');
							else if (vp.id === '844x390' && alvo === 'pde') salvarAprox = path.join(OUT_IDEIAS, 'r2-pde-844x390.png');
						}
						const rF = await auditarEstado(page, vp, `${vp.id}:aprox-${alvo}-fechado`, { medirPixel: true, salvarPath: salvarAprox });
						varTotal++;
						if (!rF.ok) varFalhas.push({ label: rF.label, regua: rF.regua?.motivo, col: rF.colisoes, parU: rF.paredeUniformeOk, cruz: rF.pixel?.cruzamentos, cr: rF.pixel?.piorContraste });

						await abrirMenu(page);
						if (vp.id === '1440x900' && alvo === 'tracefarm') {
							// R5: r2Item3ColunaSemDuplicata vale exclusivamente dentro das obras (modo === 'coluna')
							const domCol = await coletarEstadoDom(page);
							const tf = domCol.itens.find((i) => i.id === 'tracefarm');
							const st = domCol.itens.find((i) => i.id === 'setac2');
							if (tf?.textRect) tfBox1440 = { w: Math.round(tf.textRect.width), h: Math.round(tf.textRect.height), fs: Number(tf.fontSize.toFixed(1)), modo: tf.modo };
							if (st?.textRect) setacBox1440 = { w: Math.round(st.textRect.width), h: Math.round(st.textRect.height), fs: Number(st.fontSize.toFixed(1)), modo: st.modo };
						}
						if (vp.id === '390x844' && alvo === 'tracefarm') {
							const d390Ob = await coletarEstadoDom(page);
							contatosVis390ObraAberto = d390Ob.contatosVis;
						}
						const rA = await auditarEstado(page, vp, `${vp.id}:aprox-${alvo}-aberto`, { medirPixel: true });
						varTotal++;
						if (!rA.ok) varFalhas.push({ label: rA.label, regua: rA.regua?.motivo, col: rA.colisoes, parU: rA.paredeUniformeOk, cruz: rA.pixel?.cruzamentos, cr: rA.pixel?.piorContraste });
						await fecharMenuEsc(page);
					}
				} finally {
					await ctx.close();
				}
			}

			// Verificação fina de saltos (passo 1° em 1440x900)
			{
				const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
				const page = await ctx.newPage();
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					let pO = null, pC = null;
					for (let y = -30; y <= 30; y += 2) {
						await page.evaluate((deg) => window.__wrPonte?.a?.[4](deg, false), y);
						await page.waitForTimeout(160);
						const pos = await page.evaluate(() => ({
							o: document.querySelector('[data-menu-obras-gatilho]')?.getBoundingClientRect().left ?? null,
							c: document.querySelector('[data-navbar-contato]')?.getBoundingClientRect().left ?? null,
						}));
						if (pO !== null && pos.o !== null) {
							const d = Math.abs(pos.o - pO);
							if (d > maxSaltoHeaderPx) maxSaltoHeaderPx = d;
						}
						if (pC !== null && pos.c !== null) {
							const d = Math.abs(pos.c - pC);
							if (d > maxSaltoHeaderPx) maxSaltoHeaderPx = d;
						}
						pO = pos.o; pC = pos.c;
					}
				} finally {
					await ctx.close();
				}
			}

			// Direção nova: cabeçalho fixo -> salto do cabeçalho = 0 px (substitui continuoOk <= 130px da direção antiga)
			const cabecalhoSaltoZeroOk = maxSaltoHeaderPx <= 0.05;
			relatorio.checks.r2Item2Varredura = {
				ok: varFalhas.length === 0 && cabecalhoSaltoZeroOk,
				pass: varTotal - varFalhas.length,
				total: varTotal,
				maxSaltoHeaderPx: Number(maxSaltoHeaderPx.toFixed(2)),
				cabecalhoSaltoZeroOk,
				falhas: varFalhas.slice(0, 20),
			};
			console.log(`  [R2 Item 2] ${relatorio.checks.r2Item2Varredura.ok ? 'PASS' : 'FAIL'} · varredura=${varTotal - varFalhas.length}/${varTotal} · maxSalto=${maxSaltoHeaderPx.toFixed(2)}px · saltoZero=${cabecalhoSaltoZeroOk}`);
			for (const f of varFalhas.slice(0, 8)) {
				console.log(`    VAR FAIL ${f.label}: regua=${f.regua}, col=${JSON.stringify(f.col)}, parU=${f.parU}, cruz=${JSON.stringify(f.cruz)}, cr=${f.cr}`);
			}

			// R5 (dois modos): legibilidade da coluna vale exclusivamente dentro das obras (1440x900:aprox-tracefarm-aberto);
			// sem duplicata de CONTATO no 390x844 (tanto Home quanto dentro da obra).
			const legibilidadeColunaOk = Boolean(
				tfBox1440 && tfBox1440.modo === 'coluna' && tfBox1440.fs >= 12 && tfBox1440.w >= 68 && tfBox1440.h >= 12 &&
				setacBox1440 && setacBox1440.modo === 'coluna' && setacBox1440.fs >= 12 && setacBox1440.w >= 72 && setacBox1440.h >= 12,
			);
			const semDuplicataOk = contatosVis390Aberto === 1 && contatosVis390ObraAberto === 1;
			relatorio.checks.r2Item3ColunaSemDuplicata = {
				ok: legibilidadeColunaOk && semDuplicataOk,
				escopo: 'dentro-das-obras (1440x900:aprox-tracefarm-aberto)',
				legibilidadeColunaOk, tfBox1440, setacBox1440,
				semDuplicataOk, contatosVis390Aberto, contatosVis390ObraAberto,
			};
			console.log(`  [R2 Item 3 Coluna/SemDup] ${relatorio.checks.r2Item3ColunaSemDuplicata.ok ? 'PASS' : 'FAIL'} · tf=${JSON.stringify(tfBox1440)} · setac=${JSON.stringify(setacBox1440)} · contatos390=${contatosVis390Aberto}/${contatosVis390ObraAberto}`);

			// --- ITEM 4: Contato no celular (topo abre direto; régua do piso 2 toques + convite visível na porta) ---
			let item4TopoDiretoOk = false, item4Regua2ToquesOk = false, item4ConviteOk = false, item4Info = {};
			{
				const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
				const page = await ctx.newPage();
				anexarErros(page, 'r2-item4');
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					// 1) CONTATO do topo abre /contato/ direto
					await page.click('[data-navbar-contato]');
					await page.waitForFunction(() => location.pathname === '/contato/', { timeout: 6000 }).catch(() => {});
					item4TopoDiretoOk = await page.evaluate(() => location.pathname === '/contato/');

					// Volta ao Quarto
					if (item4TopoDiretoOk) {
						await page.click('main a[data-voltar-quarto]');
						await page.waitForFunction(() => location.pathname === '/' && document.documentElement.classList.contains('quarto-ativo') && document.documentElement.dataset.wrPassagem !== '1', { timeout: 10000 });
						await page.waitForTimeout(300);
					} else {
						await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
						await aguardarQuarto(page);
					}

					// 2) Pela régua do piso: ir até Contato -> 1º toque para na porta com convite visível -> 2º toque abre /contato/
					await page.click('[data-nav-ant]');
					await page.waitForTimeout(250);
					await page.click('[data-nav-ant]');
					await page.waitForTimeout(600);
					await page.click('[data-nav-nome-movel]');
					await page.waitForTimeout(1300);
					await raf2(page);
					const domP = await coletarEstadoDom(page);
					if (SALVAR_CAPTURAS) {
						await page.screenshot({ path: path.join(OUT_IDEIAS, 'r2-mob-porta-convite-390x844.png') });
					}
					const parouNaPorta = await page.evaluate(() => location.pathname === '/' && Boolean(window.__wrPonte?.s?.[6]));
					item4ConviteOk = Boolean(domP.convite && domP.convite.width >= 44 && domP.convite.height >= 44);
					if (domP.convite) {
						await page.click('[data-wr-convite-porta]');
					} else {
						await page.evaluate(() => document.querySelector('main [data-porta-contato-link]')?.click());
					}
					await page.waitForFunction(() => location.pathname === '/contato/', { timeout: 6000 }).catch(() => {});
					const abriuApos2 = await page.evaluate(() => location.pathname === '/contato/');
					item4Regua2ToquesOk = parouNaPorta && abriuApos2;
					item4Info = { parouNaPorta, convite: domP.convite, abriuApos2 };
				} finally {
					await ctx.close();
				}
			}
			relatorio.checks.r2Item4CelularContato = {
				ok: item4TopoDiretoOk && item4Regua2ToquesOk && item4ConviteOk,
				topoDiretoOk: item4TopoDiretoOk,
				regua2ToquesOk: item4Regua2ToquesOk,
				conviteOk: item4ConviteOk,
				info: item4Info,
			};
			console.log(`  [R2 Item 4] ${relatorio.checks.r2Item4CelularContato.ok ? 'PASS' : 'FAIL'} · topoDireto=${item4TopoDiretoOk} · regua2Toques=${item4Regua2ToquesOk} · convite=${item4ConviteOk}`);

			// --- ITEM 5: Lugar da "Versão simples" (desktop canto livre, celular >=360 topo esq livre do Voltar, <360 header ao lado de OBRAS) ---
			const item5Res = {};
			for (const vp of [
				{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
				{ id: '320x568', width: 320, height: 568, dpr: 2, isMobile: true, hasTouch: true },
			]) {
				const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr, isMobile: vp.isMobile, hasTouch: vp.hasTouch });
				const page = await ctx.newPage();
				anexarErros(page, `r2-item5-${vp.id}`);
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					const domS = await coletarEstadoDom(page);
					let crSimples = 0;
					if (domS.simplesTxt) {
						const fgB = await page.screenshot();
						await esconderNavbar(page, true);
						const bgB = await page.screenshot();
						await esconderNavbar(page, false);
						const m = medirPixelsCaixas(await decodificar(fgB), await decodificar(bgB), [{ label: 'SIMPLES', ...domS.simplesTxt }], vp.dpr);
						crSimples = m[0]?.contraste ?? 0;
					}
					const semCx = semCaixa(domS.simples);
					let posOk = false;
					if (domS.simples) {
						if (vp.id === '1440x900') {
							// Canto livre ou piso inferior livre, longe do header
							posOk = domS.simples.top > vp.height - 120 && domS.simples.bottom <= vp.height;
						} else if (vp.id === '390x844') {
							// Lugar livre de molduras e fora de colisão com logo/OBRAS/CONTATO/régua
							posOk = domS.simples.left >= 0 && domS.simples.right <= vp.width + 0.5 && domS.simples.top >= 0 && domS.simples.bottom <= vp.height + 0.5 && (!domS.mobBarra || areaInter(domS.simples, domS.mobBarra) === 0);
						} else {
							// < 360px: no header ao lado de OBRAS, sem overflow, CONTATO oculto no topo
							posOk = domS.simples.top < 64 && !domS.contato && !domS.overflowX && domS.obras && areaInter(domS.simples, domS.obras) === 0 && areaInter(domS.simples, domS.logo) === 0;
						}
					}
					const colLogo = domS.simples && domS.logo ? areaInter(domS.simples, domS.logo) : 0;
					const colObras = domS.simples && domS.obras ? areaInter(domS.simples, domS.obras) : 0;
					const ok5 = Boolean(domS.simples && domS.simplesFs >= 12 && crSimples >= 7.0 && semCx && posOk && colLogo === 0 && colObras === 0 && !domS.overflowX);
					item5Res[vp.id] = { ok: ok5, fs: domS.simplesFs, cr: crSimples, semCx, posOk, overflowX: domS.overflowX, rect: domS.simples ? { l: Math.round(domS.simples.left), t: Math.round(domS.simples.top), w: Math.round(domS.simples.width), h: Math.round(domS.simples.height) } : null };
				} finally {
					await ctx.close();
				}
			}
			relatorio.checks.r2Item5VersaoSimples = {
				ok: Object.values(item5Res).every((v) => v.ok),
				porViewport: item5Res,
			};
			console.log(`  [R2 Item 5] ${relatorio.checks.r2Item5VersaoSimples.ok ? 'PASS' : 'FAIL'}`, JSON.stringify(item5Res));
		}

		// =====================================================================
		// 3c. RODADA 3 — VARREDURA 1° (7 VIEWPORTS), SALTO POR QUADRO <= 8px (+ CABEÇALHO 0px), VERSÃO SIMPLES SÓ NO QUARTO, ARRASTO RÁPIDO 54px/30ms
		// =====================================================================
		if (!SOMENTE_CONTROLE && !SOMENTE_R2 && !SOMENTE_R4) {
			console.log('[Navbar Gate] R3 — Varredura 1° (-30..+30°, 7 viewports), salto/quadro <= 8px, Versão simples, arrasto rápido...');
			const VPS_R3 = [
				{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false, desk: true },
				{ id: '1280x720', width: 1280, height: 720, dpr: 1, isMobile: false, hasTouch: false, desk: true },
				{ id: '1635x664', width: 1635, height: 664, dpr: 1, isMobile: false, hasTouch: false, desk: true },
				{ id: '1103x848', width: 1103, height: 848, dpr: 1, isMobile: false, hasTouch: false, desk: true },
				{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true, desk: false },
				{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true, desk: false },
				{ id: '320x568', width: 320, height: 568, dpr: 2, isMobile: true, hasTouch: true, desk: false },
			];

			const r3VarPorVp = {};
			const r3SaltosPorVp = {};

			const esperarYawEDissolve = async (page, targetYaw) => {
				await page.evaluate((y) => window.__wrPonte?.a?.[4](y, false), targetYaw);
				await page.waitForFunction(
					(ty) => {
						const st = window.__wrNavegacao?.obterEstado?.();
						const yawOk = st && Math.abs((st.yawGraus ?? 0) - ty) < 0.35;
						const semDiss = !document.querySelector('[data-wr-dissolve="1"]');
						return Boolean(yawOk && semDiss);
					},
					targetYaw,
					{ timeout: 1400 },
				).catch(() => {});
				await raf2(page);
			};

			// 1) Varredura 1° (-30..+30°, 61 ângulos) + 4 Obras + Porta (fechado e aberto) nos 7 viewports
			for (const vp of VPS_R3) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarErros(page, `r3-${vp.id}`);
				const falhasVp = [];
				let totalVp = 0;
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					await abrirMenu(page);

					for (let yaw = -30; yaw <= 30; yaw += 1) {
						await esperarYawEDissolve(page, yaw);
						const r = await auditarEstado(page, vp, `${vp.id}:y${yaw}`, { medirPixel: true });
						totalVp++;
						if (!r.ok) {
							falhasVp.push({ label: r.label, regua: r.regua?.motivo, col: r.colisoes, cruz: r.pixel?.cruzamentos, baixoCr: r.pixel?.baixoContraste, cr: r.pixel?.piorContraste });
						}
					}
					await fecharMenuEsc(page);
					await esperarYawEDissolve(page, 0);

					// 4 Obras + Porta aproximadas (fechado e aberto)
					for (const alvo of [...OBRAS, 'porta']) {
						if (alvo === 'porta') {
							await page.evaluate(() => window.__wrPonte?.a?.[1]());
							await page.waitForTimeout(1300);
						} else {
							await page.evaluate((id) => window.__wrNavegacao?.aproximarObra(id, true), alvo);
							await page.waitForTimeout(140);
						}
						await page.waitForFunction(() => !document.querySelector('[data-wr-dissolve="1"]'), { timeout: 600 }).catch(() => {});
						await raf2(page);
						const rF = await auditarEstado(page, vp, `${vp.id}:aprox-${alvo}-f`, { medirPixel: true });
						totalVp++;
						if (!rF.ok) falhasVp.push({ label: rF.label, regua: rF.regua?.motivo, col: rF.colisoes, cruz: rF.pixel?.cruzamentos, baixoCr: rF.pixel?.baixoContraste, cr: rF.pixel?.piorContraste });

						try {
							await abrirMenu(page);
							await page.waitForFunction(() => !document.querySelector('[data-wr-dissolve="1"]'), { timeout: 600 }).catch(() => {});
							await raf2(page);
							const rA = await auditarEstado(page, vp, `${vp.id}:aprox-${alvo}-a`, { medirPixel: true });
							totalVp++;
							if (!rA.ok) falhasVp.push({ label: rA.label, regua: rA.regua?.motivo, col: rA.colisoes, cruz: rA.pixel?.cruzamentos, baixoCr: rA.pixel?.baixoContraste, cr: rA.pixel?.piorContraste });
							await fecharMenuEsc(page);
						} catch (err) {
							totalVp++;
							falhasVp.push({ label: `${vp.id}:aprox-${alvo}-a`, regua: 'click-bloqueado', col: [String(err?.message || err).slice(0, 120)], cruz: [], cr: 0 });
						}
					}
				} catch (err) {
					totalVp++;
					falhasVp.push({ label: `${vp.id}:erro`, regua: 'erro', col: [String(err?.message || err).slice(0, 120)], cruz: [], cr: 0 });
				} finally {
					await ctx.close();
				}
				r3VarPorVp[vp.id] = {
					ok: falhasVp.length === 0,
					pass: totalVp - falhasVp.length,
					total: totalVp,
					falhas: falhasVp.slice(0, 15),
				};
				console.log(`  [R3 Var ${vp.id}] ${totalVp - falhasVp.length}/${totalVp} PASS`);
				for (const f of falhasVp.slice(0, 5)) {
					console.log(`    R3 FAIL ${f.label}: col=${JSON.stringify(f.col)} cruz=${JSON.stringify(f.cruz)} regua=${f.regua} cr=${f.cr}`);
				}
			}

			// 2) Medição contínua de salto por quadro (rAF consecutivo, -30° -> +30°, <= 8 px fora de dissolve)
			for (const vp of VPS_R3.filter((v) => v.desk)) {
				const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
				const page = await ctx.newPage();
				anexarErros(page, `r3-salto-${vp.id}`);
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					let maxSaltoFora = 0;
					let maxSaltoHeaderSweep = 0;
					let saltoPiorDet = null;
					let swapsVisiveis = 0;
					let totalDissolves = 0;

					for (const abertoModo of [false, true]) {
						if (abertoModo) await abrirMenu(page);
						await esperarYawEDissolve(page, -30);
						const resSweep = await page.evaluate(async () => {
							const getEls = () => {
								const out = [];
								const add = (id, el, isHdr = false) => { if (el) out.push([id, el, isHdr]); };
								add('LOGO', document.querySelector('header > div > a'), true);
								add('OBRAS', document.querySelector('[data-menu-obras-gatilho]'), true);
								add('CONTATO', document.querySelector('[data-navbar-contato]'), true);
								add('SIMPLES', document.querySelector('[data-wr-slot-simples]'), false);
								for (const a of document.querySelectorAll('.wi')) {
									add(`wi:${a.dataset.menuObra || 'porta'}`, a, false);
								}
								return out;
							};
							const prev = new Map();
							let maxJump = 0, maxHdrJump = 0, worst = null, visSwaps = 0, dissCount = 0;
							const totalFrames = 210;
							await new Promise((resolve) => {
								let f = 0;
								const step = () => {
									const yaw = -30 + (60 * f) / totalFrames;
									window.__wrPonte?.a?.[4](yaw, f < totalFrames);
									for (const [id, el, isHdr] of getEls()) {
										const cs = getComputedStyle(el);
										const op = parseFloat(cs.opacity);
										const vis = cs.display !== 'none' && cs.visibility !== 'hidden' && op > 0.02;
										const r = vis ? el.getBoundingClientRect() : null;
										const diss = el.getAttribute('data-wr-dissolve') === '1';
										const p = prev.get(id);
										if (diss && (!p || !p.diss)) dissCount++;
										if (p && p.r && r) {
											const dx = Math.abs((r.left + r.right) * 0.5 - (p.r.left + p.r.right) * 0.5);
											const dy = Math.abs((r.top + r.bottom) * 0.5 - (p.r.top + p.r.bottom) * 0.5);
											const dist = Math.hypot(dx, dy);
											if (isHdr && dist > maxHdrJump) maxHdrJump = dist;
											if (p.op >= 0.85 && op >= 0.85 && !p.diss && !diss) {
												if (dist > maxJump) {
													maxJump = dist;
													worst = { id, f, yaw: Number(yaw.toFixed(1)), dist: Number(dist.toFixed(1)), dx: Number(dx.toFixed(1)), dy: Number(dy.toFixed(1)) };
												}
											} else if (dist > 14 && op > 0.15 && p.op > 0.15) {
												visSwaps++;
											}
										}
										prev.set(id, { r, op, diss });
									}
									f++;
									if (f <= totalFrames) requestAnimationFrame(step);
									else resolve();
								};
								requestAnimationFrame(step);
							});
							return { maxJump: Number(maxJump.toFixed(1)), maxHdrJump: Number(maxHdrJump.toFixed(2)), worst, visSwaps, dissCount };
						});
						if (resSweep.maxJump > maxSaltoFora) {
							maxSaltoFora = resSweep.maxJump;
							saltoPiorDet = { aberto: abertoModo, ...resSweep.worst };
						}
						if (resSweep.maxHdrJump > maxSaltoHeaderSweep) maxSaltoHeaderSweep = resSweep.maxHdrJump;
						swapsVisiveis += resSweep.visSwaps;
						totalDissolves += resSweep.dissCount;
						if (abertoModo) await fecharMenuEsc(page);
					}
					r3SaltosPorVp[vp.id] = {
						ok: maxSaltoFora <= 8.0 && maxSaltoHeaderSweep <= 0.05 && swapsVisiveis === 0,
						maxSaltoForaPx: maxSaltoFora,
						maxSaltoHeaderSweepPx: maxSaltoHeaderSweep,
						pior: saltoPiorDet,
						swapsVisiveis,
						totalDissolves,
					};
					console.log(`  [R3 Salto ${vp.id}] ${r3SaltosPorVp[vp.id].ok ? 'PASS' : 'FAIL'} · maxForaDissolve=${maxSaltoFora}px · maxHeader=${maxSaltoHeaderSweep}px · swapsVisiveis=${swapsVisiveis} · dissolves=${totalDissolves}`);
				} finally {
					await ctx.close();
				}
			}

			// 3) Item 4: Versão simples só existe com Quarto ativo (some em /obras/* e /contato/)
			const r3SimplesRotas = {};
			for (const vp of [
				{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
			]) {
				const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr, isMobile: vp.isMobile, hasTouch: vp.hasTouch });
				const page = await ctx.newPage();
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					const visHome = Boolean((await coletarEstadoDom(page)).simples);
					await page.goto(`${URL_BASE}/obras/tracefarm/`, { waitUntil: 'load' });
					await raf2(page);
					const visObra = Boolean((await coletarEstadoDom(page)).simples);
					await page.goto(`${URL_BASE}/contato/`, { waitUntil: 'load' });
					await raf2(page);
					const visCont = Boolean((await coletarEstadoDom(page)).simples);
					r3SimplesRotas[vp.id] = { ok: visHome && !visObra && !visCont, visHome, visObra, visCont };
				} finally {
					await ctx.close();
				}
			}
			console.log(`  [R3 Item 4 Simples só Quarto] ${Object.values(r3SimplesRotas).every((x) => x.ok) ? 'PASS' : 'FAIL'}`, JSON.stringify(r3SimplesRotas));

			// 4) Item 6: Arrasto rápido na régua do celular (dx=54px em ~30ms) para no item certo (Contato)
			let r3ArrastoRapido = { ok: false };
			{
				const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
				const page = await ctx.newPage();
				anexarErros(page, 'r3-arrasto-rapido');
				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);
					// Vai para SETAC² 2026 (1 clique em ‹), depois arrasto rápido dx=+54px em ~30ms -> DEVE parar em Contato!
					await page.click('[data-nav-ant]');
					await page.waitForTimeout(450);
					const antes = (await page.textContent('[data-nav-nome-movel]'))?.trim() || '';
					// Arrasto rápido real (~30 ms dentro da página, dx=+54 px) -> em 468f0e8 falha por ultYaw atrasado!
					await page.evaluate(async () => {
						const el = document.querySelector('[data-wr-mob-trilho]');
						if (!el) return;
						const r = el.getBoundingClientRect();
						const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
						const mk = (t, x) => new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientX: x, clientY: cy, buttons: t === 'pointerup' ? 0 : 1 });
						el.dispatchEvent(mk('pointerdown', cx));
						await new Promise((r) => setTimeout(r, 10));
						el.dispatchEvent(mk('pointermove', cx + 27));
						await new Promise((r) => setTimeout(r, 10));
						el.dispatchEvent(mk('pointermove', cx + 54));
						await new Promise((r) => setTimeout(r, 10));
						el.dispatchEvent(mk('pointerup', cx + 54));
					});
					await page.waitForTimeout(650);
					await raf2(page);
					const depois = await page.evaluate(() => ({
						nome: document.querySelector('[data-nav-nome-movel]')?.textContent?.trim() || '',
						yaw: Number((window.__wrNavegacao?.obterEstado?.()?.yawGraus ?? 0).toFixed(1)),
					}));
					r3ArrastoRapido = {
						ok: /setac/i.test(antes) && /contato/i.test(depois.nome) && depois.yaw > 10,
						antes,
						depois,
					};
				} finally {
					await ctx.close();
				}
			}
			console.log(`  [R3 Item 6 Arrasto rápido 54px/30ms] ${r3ArrastoRapido.ok ? 'PASS' : 'FAIL'}`, JSON.stringify(r3ArrastoRapido));

			const maxSaltoGlobal = Math.max(0, ...Object.values(r3SaltosPorVp).map((s) => s.maxSaltoForaPx));
			const maxSaltoHeaderGlobal = Math.max(0, ...Object.values(r3SaltosPorVp).map((s) => s.maxSaltoHeaderSweepPx));
			relatorio.checks.r3Varredura1Grau = {
				ok: Object.values(r3VarPorVp).every((v) => v.ok),
				porViewport: r3VarPorVp,
			};
			relatorio.checks.r3SaltoPorQuadro = {
				ok: Object.values(r3SaltosPorVp).every((v) => v.ok),
				maxSaltoForaDissolvePx: maxSaltoGlobal,
				maxSaltoHeaderSweepPx: maxSaltoHeaderGlobal,
				porViewport: r3SaltosPorVp,
			};
			relatorio.checks.r3Item4SimplesSoQuarto = {
				ok: Object.values(r3SimplesRotas).every((v) => v.ok),
				porViewport: r3SimplesRotas,
			};
			relatorio.checks.r3Item6ArrastoRapido = r3ArrastoRapido;
		}

		// =====================================================================
		// 3d. RODADA 4/5 — DOIS MODOS (CABEÇALHO FIXO ±1px / SALTO 0px, HOME NA PAREDE 3D, COLUNAS FIXAS SÓ DENTRO DAS OBRAS, VERSÃO SIMPLES INTEIRA COM RECUO SEGURO)
		// =====================================================================
		if (!SOMENTE_CONTROLE && !SOMENTE_R2 && !SOMENTE_R3) {
			console.log('[Navbar Gate] R4/R5 — Dois modos (cabeçalho fixo, parede na Home, 2 colunas só nas obras, Versão simples inteira em 10 telas)...');
			const VPS_R4 = [
				{ id: '1440x900', width: 1440, height: 900, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '1635x664', width: 1635, height: 664, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '1103x848', width: 1103, height: 848, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '1920x1080', width: 1920, height: 1080, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '1280x720', width: 1280, height: 720, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '900x460', width: 900, height: 460, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '2560x1080', width: 2560, height: 1080, dpr: 1, isMobile: false, hasTouch: false },
				{ id: '844x390', width: 844, height: 390, dpr: 3, isMobile: true, hasTouch: true },
				{ id: '390x844', width: 390, height: 844, dpr: 3, isMobile: true, hasTouch: true },
				{ id: '320x568', width: 320, height: 568, dpr: 2, isMobile: true, hasTouch: true },
			];

			const r4CabPorVp = {};
			const r4ColPorVp = {};
			const r4SimPorVp = {};
			const r5ParedePorVp = {};

			const esperarEstabilizarR4 = async (page) => {
				await page.waitForFunction(() => !document.querySelector('[data-wr-dissolve="1"]'), { timeout: 900 }).catch(() => {});
				await raf2(page);
			};

			for (const vp of VPS_R4) {
				const ctx = await browser.newContext({
					viewport: { width: vp.width, height: vp.height },
					deviceScaleFactor: vp.dpr,
					isMobile: vp.isMobile,
					hasTouch: vp.hasTouch,
				});
				const page = await ctx.newPage();
				anexarErros(page, `r4-${vp.id}`);

				const ehColuna = vp.width >= 600;
				const cabPos = { logo: [], obras: [], contato: [], voltar: [] };
				const cabFalhas = [];
				let maxSaltoCabPx = 0;
				let prevCab = null;

				const simPos = [];
				const simFalhas = [];

				const colEstados = [];
				const colFalhas = [];
				const transicoesTrocas = [];
				let paredeHomeRes = null;

				const registrarEstadoComum = (tag, dom, { ehObra = false } = {}) => {
					// 1) Cabeçalho
					const ord = verificarOrdemCabecalho(dom, vp);
					if (!ord.ok) cabFalhas.push(`${tag}:${ord.motivos.join(';')}`);
					const cur = {
						logo: dom.logo ? { l: dom.logo.left, t: dom.logo.top } : null,
						obras: dom.obras ? { l: dom.obras.left, t: dom.obras.top } : null,
						contato: dom.contato ? { l: dom.contato.left, t: dom.contato.top } : null,
						voltar: dom.voltarBox ? { l: dom.voltarBox.left, t: dom.voltarBox.top } : null,
					};
					for (const k of ['logo', 'obras', 'contato', 'voltar']) {
						if (cur[k]) cabPos[k].push({ tag, ...cur[k] });
						if (prevCab?.[k] && cur[k]) {
							const d = Math.hypot(cur[k].l - prevCab[k].l, cur[k].t - prevCab[k].t);
							if (d > maxSaltoCabPx) maxSaltoCabPx = d;
						}
					}
					prevCab = cur;

					// 2) Versão simples
					const sv = verificarVersaoSimplesRecuo(dom, vp);
					if (!sv.ok) simFalhas.push(`${tag}:${sv.motivos.join(';')}`);
					if (dom.simples) simPos.push({ tag, l: dom.simples.left, t: dom.simples.top });

					// 3) Coluna (R5: exclusivamente DENTRO das obras em telas >= 600 px)
					if (ehColuna && ehObra && dom.aberto) {
						const cv = verificarColunaEstado(dom, vp);
						colEstados.push({ tag, ...cv });
						if (!cv.ok) colFalhas.push(`${tag}:${cv.motivos.join(';')}`);
					}
				};

				try {
					await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
					await aguardarQuarto(page);

					// Home repouso (sem lista no canto nem na parede)
					const domHomeF = await coletarEstadoDom(page);
					registrarEstadoComum('home-fechado', domHomeF, { ehObra: false });

					// Home aberto (pose única da Home: modo parede 3D + medição por pixel)
					await abrirMenu(page);
					await esperarEstabilizarR4(page);
					const domHomeA = await coletarEstadoDom(page);
					registrarEstadoComum('home-aberto', domHomeA, { ehObra: false });
					if (ehColuna) {
						const caixasParede = domHomeA.itens
							.filter((it) => it.textRect)
							.map((it) => ({ label: `item:${it.id}`, fixoTransparente: false, minCr: 7.0, ...it.textRect }));
						let pixParede = [];
						if (caixasParede.length) {
							const fgBuf = await page.screenshot();
							await esconderNavbar(page, true);
							const bgBuf = await page.screenshot();
							await esconderNavbar(page, false);
							pixParede = medirPixelsCaixas(await decodificar(fgBuf), await decodificar(bgBuf), caixasParede, vp.dpr);
						}
						paredeHomeRes = verificarParedeHomeEstado(domHomeA, vp, pixParede);
						if (domHomeF.itens.length > 0) {
							paredeHomeRes.ok = false;
							paredeHomeRes.motivos.push(`home-fechado-com-itens(${domHomeF.itens.length})`);
						}
					}

					for (const yaw of [-30, -20, -10, 0, 10, 20, 30]) {
						await page.evaluate((y) => window.__wrPonte?.a?.[4](y, false), yaw);
						await page.waitForTimeout(360);
						await esperarEstabilizarR4(page);
						registrarEstadoComum(`yaw${yaw}`, await coletarEstadoDom(page), { ehObra: false });
					}
					await fecharMenuEsc(page);
					await page.evaluate(() => window.__wrPonte?.a?.[4](0, false));
					await page.waitForTimeout(320);

					// 4 Obras + Porta (fechado e aberto -> dentro das obras vigora modo coluna!)
					for (const alvo of [...OBRAS, 'porta']) {
						if (alvo === 'porta') {
							await page.evaluate(() => window.__wrPonte?.a?.[1]());
							await page.waitForTimeout(1300);
						} else {
							await page.evaluate((id) => window.__wrNavegacao?.aproximarObra(id, true), alvo);
							await page.waitForTimeout(180);
						}
						await esperarEstabilizarR4(page);
						registrarEstadoComum(`obra-${alvo}-f`, await coletarEstadoDom(page), { ehObra: true });

						await abrirMenu(page);
						await esperarEstabilizarR4(page);
						registrarEstadoComum(`obra-${alvo}-a`, await coletarEstadoDom(page), { ehObra: true });
						await fecharMenuEsc(page);
					}

					// Transições animadas entre obras com menu aberto (<= 1 troca de lado por mudança de obra)
					if (ehColuna) {
						await page.evaluate(() => window.__wrNavegacao?.voltarAoQuarto(true));
						await page.waitForTimeout(200);
						await abrirMenu(page);
						await esperarEstabilizarR4(page);

						const seq = ['tracefarm', 'clipes', 'pde', 'setac2', 'home'];
						let origem = 'home';
						for (const dest of seq) {
							const resTr = await page.evaluate(async (target) => {
								const sides = [];
								let ativo = true;
								const getSide = () => {
									const el = document.querySelector('.wi[data-modo="coluna"][data-vis="1"]');
									if (!el) return null;
									const r = el.getBoundingClientRect();
									if (r.width < 1) return null;
									return r.left + r.width * 0.5 < window.innerWidth * 0.5 ? 'L' : 'R';
								};
								const ini = getSide();
								if (ini) sides.push(ini);
								const loop = () => {
									const s = getSide();
									if (s && sides[sides.length - 1] !== s) sides.push(s);
									if (ativo) requestAnimationFrame(loop);
								};
								requestAnimationFrame(loop);
								if (target === 'home') await window.__wrNavegacao?.voltarAoQuarto(false);
								else await window.__wrNavegacao?.aproximarObra(target, false);
								await new Promise((r) => setTimeout(r, 380));
								ativo = false;
								const fim = getSide();
								if (fim && sides[sides.length - 1] !== fim) sides.push(fim);
								return { sides, trocas: Math.max(0, sides.length - 1) };
							}, dest);
							transicoesTrocas.push({ de: origem, para: dest, ...resTr });
							if (resTr.trocas > 1) {
								colFalhas.push(`transicao-${origem}->${dest}:trocas=${resTr.trocas}(${resTr.sides.join('->')})`);
							}
							origem = dest;
						}
						await fecharMenuEsc(page);
					}
				} catch (err) {
					cabFalhas.push(`erro:${String(err?.message || err).slice(0, 140)}`);
				} finally {
					await ctx.close();
				}

				// Consolida Cabeçalho (±1 px + salto 0 px)
				const deltasCab = {};
				for (const [k, arr] of Object.entries(cabPos)) {
					if (arr.length < 2) {
						deltasCab[k] = { dx: 0, dy: 0, n: arr.length };
						continue;
					}
					const dx = Math.max(...arr.map((p) => p.l)) - Math.min(...arr.map((p) => p.l));
					const dy = Math.max(...arr.map((p) => p.t)) - Math.min(...arr.map((p) => p.t));
					deltasCab[k] = { dx: Number(dx.toFixed(2)), dy: Number(dy.toFixed(2)), n: arr.length };
					if (dx > 1.0 || dy > 1.0) cabFalhas.push(`${k}:moveu(dx=${dx.toFixed(2)},dy=${dy.toFixed(2)})`);
				}
				if (maxSaltoCabPx > 0.05) cabFalhas.push(`salto-cabecalho=${maxSaltoCabPx.toFixed(2)}px>0`);
				r4CabPorVp[vp.id] = {
					ok: cabFalhas.length === 0,
					maxSaltoCabPx: Number(maxSaltoCabPx.toFixed(2)),
					deltas: deltasCab,
					falhas: cabFalhas.slice(0, 12),
				};

				// Consolida Versão simples (inteira + recuo seguro + fixa em >= 600 px)
				let simDx = 0, simDy = 0;
				if (simPos.length >= 2) {
					simDx = Math.max(...simPos.map((p) => p.l)) - Math.min(...simPos.map((p) => p.l));
					simDy = Math.max(...simPos.map((p) => p.t)) - Math.min(...simPos.map((p) => p.t));
					if (ehColuna && (simDx > 1.0 || simDy > 1.0)) {
						simFalhas.push(`moveu-desktop(dx=${simDx.toFixed(1)},dy=${simDy.toFixed(1)})`);
					}
				}
				r4SimPorVp[vp.id] = {
					ok: simFalhas.length === 0,
					dx: Number(simDx.toFixed(1)),
					dy: Number(simDy.toFixed(1)),
					amostras: simPos.length,
					falhas: simFalhas.slice(0, 12),
				};

				// Consolida Modo Parede na Home + 2 Colunas nas Obras (apenas >= 600 px)
				if (ehColuna) {
					r5ParedePorVp[vp.id] = paredeHomeRes ?? { ok: false, motivos: ['sem-medicao-home-parede'] };
					const xs = colEstados.map((e) => e.xCol).filter((v) => typeof v === 'number');
					const clusters = [];
					for (const x of xs) {
						const cl = clusters.find((c) => Math.abs(c.ref - x) <= 1.0);
						if (cl) cl.vals.push(x);
						else clusters.push({ ref: x, vals: [x] });
					}
					if (clusters.length === 0 || clusters.length > 2) {
						colFalhas.push(`qtd-colunas-x=${clusters.length}(xs=${clusters.map((c) => c.ref).join(',')})`);
					}
					if (clusters.length === 2) {
						const [c0, c1] = clusters.map((c) => c.ref).sort((a, b) => a - b);
						if (!(c0 < vp.width * 0.5 && c1 > vp.width * 0.45 && c1 - c0 >= 40)) {
							colFalhas.push(`colunas-nao-opostas(x0=${c0},x1=${c1})`);
						}
					}
					const yTops = colEstados.map((e) => e.yTop).filter((v) => typeof v === 'number');
					const yBots = colEstados.map((e) => e.yBot).filter((v) => typeof v === 'number');
					const aligns = colEstados.map((e) => e.alignOff).filter((v) => typeof v === 'number');
					const dyTop = yTops.length >= 2 ? Math.max(...yTops) - Math.min(...yTops) : 0;
					const dyBot = yBots.length >= 2 ? Math.max(...yBots) - Math.min(...yBots) : 0;
					const dAlign = aligns.length >= 2 ? Math.max(...aligns) - Math.min(...aligns) : 0;
					if (dyTop > 1.0) colFalhas.push(`altura-top-variou(${dyTop.toFixed(1)}px)`);
					if (dyBot > 1.0) colFalhas.push(`altura-bot-variou(${dyBot.toFixed(1)}px)`);
					if (dAlign > 1.0) colFalhas.push(`alinhamento-variou-entre-lados(${dAlign.toFixed(1)}px)`);
					const maxTrocas = Math.max(0, ...transicoesTrocas.map((t) => t.trocas));
					r4ColPorVp[vp.id] = {
						ok: colFalhas.length === 0,
						colunasX: clusters.map((c) => Number(c.ref.toFixed(1))).sort((a, b) => a - b),
						dyTopPx: Number(dyTop.toFixed(1)),
						dyBotPx: Number(dyBot.toFixed(1)),
						dAlignPx: Number(dAlign.toFixed(1)),
						maxTrocasPorMudanca: maxTrocas,
						transicoes: transicoesTrocas,
						falhas: colFalhas.slice(0, 12),
					};
				}

				console.log(
					`  [R4/R5 ${vp.id}] cab=${r4CabPorVp[vp.id].ok ? 'PASS' : 'FAIL'}(salto=${r4CabPorVp[vp.id].maxSaltoCabPx}px)` +
					(ehColuna
						? ` · paredeHome=${r5ParedePorVp[vp.id].ok ? 'PASS' : 'FAIL'}(n=${r5ParedePorVp[vp.id].qtdItens ?? 0},cr=${r5ParedePorVp[vp.id].piorContraste ?? 0})` +
						  ` · colObras=${r4ColPorVp[vp.id].ok ? 'PASS' : 'FAIL'}(xs=${JSON.stringify(r4ColPorVp[vp.id].colunasX)},maxTrocas=${r4ColPorVp[vp.id].maxTrocasPorMudanca})`
						: '') +
					` · simples=${r4SimPorVp[vp.id].ok ? 'PASS' : 'FAIL'}`,
				);
			}

			relatorio.checks.r4CabecalhoFixo = {
				ok: Object.values(r4CabPorVp).every((v) => v.ok),
				porViewport: r4CabPorVp,
			};
			relatorio.checks.r5HomeParede = {
				ok: Object.values(r5ParedePorVp).every((v) => v.ok),
				porViewport: r5ParedePorVp,
			};
			relatorio.checks.r4ListaColunas = {
				ok: Object.values(r4ColPorVp).every((v) => v.ok),
				escopo: 'dentro-das-obras',
				porViewport: r4ColPorVp,
			};
			relatorio.checks.r4VersaoSimples = {
				ok: Object.values(r4SimPorVp).every((v) => v.ok),
				porViewport: r4SimPorVp,
			};
		}

		// =====================================================================
		// 4. SEM JS + SEM WEBGL + DESEMPENHO CPU 4x (<= 1 ms/quadro)
		// =====================================================================
		if (!SOMENTE_CONTROLE && !SOMENTE_R2 && !SOMENTE_R3 && !SOMENTE_R4) {
			console.log('[Navbar Gate] 5/6 Sem JS, Sem WebGL, 404 e Desempenho CPU 4x (<= 1 ms/q)...');
			// Sem JS
			const ctxNoJs = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
			const pNoJs = await ctxNoJs.newPage();
			await pNoJs.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			const gatNoJs = (await pNoJs.$('[data-wr-gatilho]')) ? '[data-wr-gatilho]' : '[data-menu-obras-gatilho]';
			await pNoJs.click(gatNoJs);
			await pNoJs.click('a[href="/obras/pde/"]');
			const noJsObraOk = new URL(pNoJs.url()).pathname === '/obras/pde/';
			const contNoJs = (await pNoJs.$('[data-wr-contato]')) ? '[data-wr-contato]' : '[data-navbar-contato]';
			await pNoJs.click(contNoJs);
			const noJsContOk = new URL(pNoJs.url()).pathname === '/contato/';
			await ctxNoJs.close();

			// Sem WebGL
			const ctxNoGl = await browser.newContext({ viewport: { width: 1440, height: 900 } });
			await ctxNoGl.addInitScript(() => {
				const orig = HTMLCanvasElement.prototype.getContext;
				HTMLCanvasElement.prototype.getContext = function (tipo, ...rest) {
					if (/webgl/i.test(String(tipo))) return null;
					return orig.call(this, tipo, ...rest);
				};
			});
			const pNoGl = await ctxNoGl.newPage();
			await pNoGl.goto(`${URL_BASE}/`, { waitUntil: 'load' });
			await pNoGl.waitForTimeout(400);
			await abrirMenu(pNoGl);
			await pNoGl.click('a[href="/obras/tracefarm/"]');
			await pNoGl.waitForFunction(() => location.pathname === '/obras/tracefarm/', { timeout: 8000 });
			const noGlOk = true;
			await ctxNoGl.close();

			// Desempenho CPU 4x (simulação Redmi Note 9S)
			const ctxPerf = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
			const pPerf = await ctxPerf.newPage();
			const cdp = await ctxPerf.newCDPSession(pPerf);
			await pPerf.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
			await aguardarQuarto(pPerf);
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
			await pPerf.evaluate(() => {
				if (!Array.isArray(window.__wrNavbarPerf) && window.__wrPonte?.o) {
					const arr = (window.__wrNavbarPerf = []);
					const origs = [...window.__wrPonte.o];
					window.__wrPonte.o.clear();
					for (const fn of origs) {
						window.__wrPonte.o.add((s) => { const t0 = performance.now(); fn(s); arr.push(performance.now() - t0); });
					}
				}
			});
			const lerPerf = () => pPerf.evaluate(() => {
				const a = Array.isArray(window.__wrNavbarPerf) ? [...window.__wrNavbarPerf] : [];
				a.sort((x, y) => x - y);
				const n = a.length, g = (p) => (n ? Number(a[Math.min(n - 1, Math.floor(n * p))].toFixed(3)) : 0);
				return { quadros: n, medMs: g(0.5), p95Ms: g(0.95), maxMs: g(1) };
			});
			await pPerf.evaluate(() => { if (Array.isArray(window.__wrNavbarPerf)) window.__wrNavbarPerf.length = 0; });
			await pPerf.evaluate(() => window.__wrNavegacao?.aproximarObra('setac2', false));
			await pPerf.waitForTimeout(100);
			await pPerf.evaluate(() => window.__wrNavegacao?.voltarAoQuarto(false));
			const perfVoo = await lerPerf();
			// Parado: 0 chamadas em 1000 ms
			await pPerf.evaluate(() => { if (Array.isArray(window.__wrNavbarPerf)) window.__wrNavbarPerf.length = 0; });
			await pPerf.waitForTimeout(1000);
			const perfParado = await lerPerf();
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
			await ctxPerf.close();

			const perfOk =
				perfVoo &&
				perfVoo.quadros > 0 &&
				perfVoo.p95Ms <= 1.0 &&
				perfParado &&
				perfParado.quadros === 0;

			relatorio.checks.semJsWebglPerf = {
				ok: noJsObraOk && noJsContOk && noGlOk && Boolean(perfOk),
				noJsObraOk,
				noJsContOk,
				noGlOk,
				perfVoo,
				perfParado,
			};
			console.log(`  [SemJS/SemWebGL/Perf4x] ${relatorio.checks.semJsWebglPerf.ok ? 'PASS' : 'FAIL'}`, JSON.stringify(relatorio.checks.semJsWebglPerf));
		}

		// =====================================================================
		// 5. SABOTAGENS REAIS (15/15 DEVEM SER REPROVADAS PELO GATE)
		// =====================================================================
		if (!SEM_SABOTAGENS && !SOMENTE_CONTROLE && !SOMENTE_R2 && !SOMENTE_R3) {
			console.log('[Navbar Gate] 6/6 Sabotagens reais (15/15 devem reprovar)...');
			const vp = VIEWPORTS_DESK[0];
			const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
			const page = await ctx.newPage();
			try {
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);

				// Sab 1: régua deslocada +6px -> DEVE reprovar
				await page.evaluate(() => {
					for (const p of document.querySelectorAll('[data-wr-regua-cheia],[data-wr-regua-repouso]')) {
						const d = p.getAttribute('d');
						if (d) {
							p.setAttribute('d', d.replace(/([ML])(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, cmd, x, y) => `${cmd}${x},${(Number(y) + 6).toFixed(1)}`));
						}
					}
				});
				const domS1 = await coletarEstadoDom(page);
				const rS1 = medirDistanciaReguaQuina({ temRegua: domS1.temRegua, visivel: domS1.reguaVis, pontos: parseSvgPathPontos(domS1.dAtivo), modoRetrato: false }, domS1.pose, vp.width, vp.height);
				const sab1Pegou = !rS1.ok;

				// Sab 2: VOLTAR encostado na logo -> DEVE reprovar
				await page.evaluate(() => window.__wrNavegacao?.aproximarObra('setac2', true));
				await page.waitForTimeout(220);
				await raf2(page);
				await page.evaluate(() => {
					const v = document.querySelector('[data-nav-voltar]');
					const l = document.querySelector('header > div > a')?.getBoundingClientRect();
					if (v && l) {
						v.style.position = 'fixed';
						v.style.left = `${Math.round(l.right + 4)}px`;
						v.style.top = `${Math.round(l.top)}px`;
					}
				});
				const rS2 = await auditarEstado(page, vp, 'sab2-voltar-logo', { medirPixel: false });
				const sab2Pegou = !rS2.ok && rS2.distVoltarLogo < 24;

				// Sab 3: VOLTAR com caixa branca e borda -> DEVE reprovar
				await page.evaluate(() => {
					const v = document.querySelector('[data-nav-voltar]');
					if (v) {
						v.style.background = '#fafaf8';
						v.style.border = '1px solid #171717';
					}
				});
				const rS3 = await auditarEstado(page, vp, 'sab3-voltar-caixa', { medirPixel: false });
				const sab3Pegou = !rS3.ok && rS3.caixasProibidas.length > 0;

				// Sab 4: clique no nome abre página direto (viola regra nova) -> DEVE reprovar
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);
				await abrirMenu(page);
				await page.evaluate(() => {
					const a = document.querySelector('[data-alvo-id="pde"], [data-menu-obra="pde"]');
					if (a) a.addEventListener('click', (e) => { e.stopImmediatePropagation(); }, true);
				});
				await page.click('[data-alvo-id="pde"], [data-menu-obra="pde"]');
				await page.waitForTimeout(800);
				const pathSab4 = await page.evaluate(() => location.pathname);
				const sab4Pegou = pathSab4 !== '/';

				// Sab 5 (Item 1): mira com opacity:0 forçada -> DEVE reprovar
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);
				await abrirMenu(page);
				await page.hover('[data-menu-obra="tracefarm"]');
				await page.waitForTimeout(200);
				await page.evaluate(() => { const g = document.querySelector('.wm'); if (g) { g.style.transition = 'none'; g.style.opacity = '0'; } });
				const domS5 = await coletarEstadoDom(page);
				const sab5MiraPegou = !(domS5.miraAtiva && domS5.miraOp >= 0.9);

				// Sab 6 (Item 2 / R5): (a) baixa contraste de CONTATO fixo transparente (< 7:1) E (b) empurra item:tracefarm sobre a moldura/aresta 3D -> ambos DEVEM reprovar pixel.ok
				await page.evaluate(() => {
					const c = document.querySelector('[data-navbar-contato]');
					if (c) c.style.color = '#9e9e9e';
					const a = document.querySelector('.wi[data-menu-obra="tracefarm"]');
					if (a) a.style.transform = 'translate3d(900px, 140px, 0)';
				});
				await raf2(page);
				const rS6 = await auditarEstado(page, vp, 'sab6-contraste-e-cruzamento', { medirPixel: true });
				const sab6CruzPegou =
					!rS6.pixel.ok &&
					rS6.pixel.baixoContraste.some((s) => s.startsWith('CONTATO(')) &&
					rS6.pixel.cruzamentos.some((s) => s.startsWith('item:tracefarm('));

				// Sab 7 (Item 3 / R5): encolhe TraceFarm na parede (Home) para 8px -> tamanho mínimo na parede (fs >= 16, w >= 68, h >= 30) DEVE reprovar
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);
				await abrirMenu(page);
				await page.evaluate(() => {
					const a = document.querySelector('[data-menu-obra="tracefarm"]');
					if (a) a.style.fontSize = '8px';
				});
				await raf2(page);
				const domS7 = await coletarEstadoDom(page);
				const parS7 = verificarParedeHomeEstado(domS7, vp, null);
				const sab7TamPegou = !parS7.ok && !parS7.tamanhoV2Ok;

				// Sab 8 (Item 3): duplica CONTATO visível -> detector de duplicata DEVE reprovar
				await page.evaluate(() => {
					const c = document.querySelector('[data-navbar-contato]');
					if (c) { const cl = c.cloneNode(true); c.parentElement?.appendChild(cl); }
				});
				const domS8 = await coletarEstadoDom(page);
				const sab8DupPegou = domS8.contatosVis > 1;

				// Sab 9 (Item 5): reduz fonte de Versão simples para 10px -> slot simples DEVE reprovar
				await page.evaluate(() => {
					const s = document.querySelector('[data-wr-slot-simples]');
					if (s) s.style.fontSize = '10px';
				});
				const domS9 = await coletarEstadoDom(page);
				const sab9SimplesPegou = !(domS9.simples && domS9.simplesFs >= 12);

				// Sab 10 (R3 Item 7): desloca OBRAS 24px em 1 quadro sem dissolve -> detector > 8px DEVE reprovar
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);
				const sab10SaltoPegou = await page.evaluate(() => {
					const o = document.querySelector('[data-menu-obras-gatilho]');
					if (!o) return false;
					const r0 = o.getBoundingClientRect();
					o.style.transform = 'translate3d(-24px,0,0)';
					const r1 = o.getBoundingClientRect();
					return Math.hypot(r1.left - r0.left, r1.top - r0.top) > 8.0 && o.getAttribute('data-wr-dissolve') !== '1';
				});

				// Sab 11 (R3 Item 7): puxa .wo do VOLTAR (expande textRect) E puxa losango .wd de item:tracefarm sobre a aresta da janela -> textRect com .wd/.wo DEVE pegar cruzamento
				await page.evaluate(() => window.__wrNavegacao?.aproximarObra('setac2', true));
				await page.waitForTimeout(180);
				await raf2(page);
				const domS11Antes = await coletarEstadoDom(page);
				await page.evaluate(() => {
					const wo = document.querySelector('[data-nav-voltar] .wo');
					if (wo) wo.style.transform = 'translate3d(-120px, 140px, 0)';
				});
				await raf2(page);
				const domS11Wo = await coletarEstadoDom(page);
				const woExpandiu = Boolean(domS11Antes.voltarTxt && domS11Wo.voltarTxt && domS11Wo.voltarTxt.height > domS11Antes.voltarTxt.height + 80);

				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);
				await abrirMenu(page);
				await page.evaluate(() => {
					const wd = document.querySelector('.wi[data-menu-obra="tracefarm"] .wd');
					if (wd) wd.style.transform = 'translate3d(200px, 0px, 0) rotate(45deg)';
				});
				await raf2(page);
				const rS11 = await auditarEstado(page, vp, 'sab11-wd-aresta', { medirPixel: true });
				const sab11WoPegou = woExpandiu && !rS11.pixel.ok && rS11.pixel.cruzamentos.some((s) => s.startsWith('item:tracefarm('));

				// Sab 12 (R4 Cabeçalho fixo): desloca OBRAS 3px ou inverte ordem com CONTATO -> r4CabecalhoFixo DEVE reprovar
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);
				const domS12Antes = await coletarEstadoDom(page);
				await page.evaluate(() => {
					const o = document.querySelector('[data-menu-obras-gatilho]');
					if (o) o.style.transform = 'translate3d(3px, 0, 0)';
				});
				await raf2(page);
				const domS12Depois = await coletarEstadoDom(page);
				const sab12CabPegou = Boolean(domS12Antes.obras && domS12Depois.obras && Math.abs(domS12Depois.obras.left - domS12Antes.obras.left) > 1.0);

				// Sab 13 (R4 Coluna nas obras): em obra-tracefarm aberto, joga coluna sobre a vitrine em foco -> verificarColunaEstado DEVE reprovar
				await page.evaluate(() => {
					const o = document.querySelector('[data-menu-obras-gatilho]');
					if (o) o.style.transform = '';
				});
				await page.evaluate(() => window.__wrNavegacao?.aproximarObra('tracefarm', true));
				await page.waitForTimeout(180);
				await abrirMenu(page);
				const domS13Ref = await coletarEstadoDom(page);
				const tfVit = domS13Ref.vitrines.find((v) => v.id === 'tracefarm')?.bbox;
				await page.evaluate((vb) => {
					const a = document.querySelector('.wi[data-menu-obra="tracefarm"]');
					if (a && vb) a.style.transform = `translate3d(${Math.round((vb.minX + vb.maxX) * 0.5 - 40)}px, ${Math.round((vb.minY + vb.maxY) * 0.5)}px, 0)`;
				}, tfVit);
				await raf2(page);
				const colS13 = verificarColunaEstado(await coletarEstadoDom(page), vp);
				const sab13ColPegou = !colS13.ok && colS13.cobreVitrine;

				// Sab 14 (R4 Versão simples): encosta Versão simples na borda (left: 2px, < 12px) -> verificarVersaoSimplesRecuo DEVE reprovar
				await page.evaluate(() => {
					const s = document.querySelector('[data-wr-slot-simples]');
					if (s) s.style.left = '2px';
				});
				await raf2(page);
				const simS14 = verificarVersaoSimplesRecuo(await coletarEstadoDom(page), vp);
				const sab14SimRecuoPegou = !simS14.ok;

				// Sab 15 (R5 Modo Parede na Home): na Home aberta, move item na parede sobre a vitrine -> verificarParedeHomeEstado DEVE reprovar (cobreVitrine)
				await page.goto(`${URL_BASE}/?quarto=parado&gate=1`, { waitUntil: 'load' });
				await aguardarQuarto(page);
				await abrirMenu(page);
				const domS15Ref = await coletarEstadoDom(page);
				const tfVitHome = domS15Ref.vitrines.find((v) => v.id === 'tracefarm')?.bbox;
				await page.evaluate((vb) => {
					const a = document.querySelector('.wi[data-menu-obra="tracefarm"]');
					if (a && vb) a.style.transform = `translate3d(${Math.round((vb.minX + vb.maxX) * 0.5 - 40)}px, ${Math.round((vb.minY + vb.maxY) * 0.5)}px, 0)`;
				}, tfVitHome);
				await raf2(page);
				const parS15 = verificarParedeHomeEstado(await coletarEstadoDom(page), vp, null);
				const sab15ParedeVitPegou = !parS15.ok && parS15.cobreVitrine;

				relatorio.checks.sabotagens = {
					ok: sab1Pegou && sab2Pegou && sab3Pegou && sab4Pegou && sab5MiraPegou && sab6CruzPegou && sab7TamPegou && sab8DupPegou && sab9SimplesPegou && sab10SaltoPegou && sab11WoPegou && sab12CabPegou && sab13ColPegou && sab14SimRecuoPegou && sab15ParedeVitPegou,
					sab1Pegou, sab2Pegou, sab3Pegou, sab4Pegou, sab5MiraPegou, sab6CruzPegou, sab7TamPegou, sab8DupPegou, sab9SimplesPegou, sab10SaltoPegou, sab11WoPegou, sab12CabPegou, sab13ColPegou, sab14SimRecuoPegou, sab15ParedeVitPegou,
				};
				console.log(`  [Sabotagens] ${relatorio.checks.sabotagens.ok ? '15/15 PASS' : 'FAIL'}`, JSON.stringify(relatorio.checks.sabotagens));
			} finally {
				await ctx.close();
			}
		}

		relatorio.checks.consoleLimpo = { ok: relatorio.consoleErros.length === 0, erros: relatorio.consoleErros };
		const tudoOk = Object.values(relatorio.checks).every((c) => c && c.ok);
		relatorio.ok = tudoOk;
		relatorio.duracaoMs = Date.now() - inicioGlobal;

		if (!URL_EXTERNA && !SOMENTE_CONTROLE) {
			fs.mkdirSync(OUT_DOCS, { recursive: true });
			fs.writeFileSync(OUT_REL || path.join(OUT_DOCS, 'relatorio.json'), JSON.stringify(relatorio, null, 2));
			if (SALVAR_CAPTURAS) {
				const tiles = [
					'01-chegada-1440x900.png', '02-aberto-1440x900.png', '03-apontado-1440x900.png',
					'04-obra-tracefarm-1440x900.png', '04-obra-clipes-1440x900.png', '04-obra-pde-1440x900.png',
					'04-obra-setac2-1440x900.png', '05-print5-setac2-1635x664.png', '06-print8-pde-1103x848.png',
					'07-mob-390x844-repouso.png', '08-mob-390x844-aberto.png', '09-mob-390x844-obra.png',
				].map((n) => path.join(OUT_IDEIAS, n)).filter((p) => fs.existsSync(p));
				if (tiles.length) {
					const cols = 3, tw = 520, th = 325, gap = 16;
					const rows = Math.ceil(tiles.length / cols);
					const comp = await Promise.all(
						tiles.map(async (p, idx) => ({
							input: await sharp(p).resize(tw, th, { fit: 'contain', background: '#f2f2ee' }).png().toBuffer(),
							left: gap + (idx % cols) * (tw + gap),
							top: gap + Math.floor(idx / cols) * (th + gap),
						})),
					);
					await sharp({
						create: { width: cols * (tw + gap) + gap, height: rows * (th + gap) + gap, channels: 4, background: '#e8e7e2' },
					}).composite(comp).png().toFile(path.join(OUT_IDEIAS, 'folha-navbar-r3.png'));
				}
			}
		}

		console.log(`\n=== NAVBAR GATE: ${tudoOk ? 'PASS' : 'FAIL'} (${(relatorio.duracaoMs / 1000).toFixed(1)}s) ===`);
		if (!tudoOk) {
			for (const [k, v] of Object.entries(relatorio.checks)) {
				if (!v?.ok) console.log(`  FAIL ${k}:`, JSON.stringify(v).slice(0, 500));
			}
			process.exitCode = 1;
		}
	} finally {
		clearTimeout(timerGlobal);
		if (browser) await browser.close().catch(() => {});
		if (srv) await new Promise((r) => srv.close(r));
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
