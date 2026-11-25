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
const OUT_IDEIAS = argVal('--ideias') || 'C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar-r1';
const OUT_DOCS = path.join(ROOT_DIR, 'docs', 'gauntlet', 'navbar', 'rodada-1');

const BASE_TOTAL_3D_GZ = 279_986; // 6a9af92 (Parte 4, já incluindo o menu antigo)
const LIMITE_DELTA_GZ = 4096; // +4,0 KB gz líquido sobre a base
const MIN_RAM_BYTES = 1.5 * 1024 * 1024 * 1024;
const MAX_ESPERA_RAM_MS = 20 * 60 * 1000;
const TIMEOUT_GLOBAL_MS = 15 * 60 * 1000;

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
				const iR = (y * W + (x + 1)) * 4;
				const iD = ((y + 1) * W + x) * 4;
				const gR = 0.299 * bg.data[iR] + 0.587 * bg.data[iR + 1] + 0.114 * bg.data[iR + 2];
				const gD = 0.299 * bg.data[iD] + 0.587 * bg.data[iD + 1] + 0.114 * bg.data[iD + 2];
				const grad = Math.hypot(gR - g0, gD - g0);
				if (grad > maxGrad) maxGrad = grad;
				if (diff > 35) {
					fgLums.push(lum(fg.data[i], fg.data[i + 1], fg.data[i + 2]));
					bgLums.push(lum(bg.data[i], bg.data[i + 1], bg.data[i + 2]));
				}
			}
		}
		if (fgLums.length < 4) continue;
		fgLums.sort((a, b) => a - b);
		bgLums.sort((a, b) => a - b);
		bgGrays.sort((a, b) => a - b);
		const lInk = fgLums[Math.floor(fgLums.length * 0.02)];
		const lBg = bgLums[Math.floor(bgLums.length * 0.15)];
		const cr = contraste(lInk, lBg);
		const p01 = bgGrays[Math.floor(bgGrays.length * 0.01)];
		const p99 = bgGrays[Math.floor(bgGrays.length * 0.99)];
		const span = p99 - p01;
		// Gradiente > 16 sRGB/px = aresta de sala/vidro/janela/porta; span > 22 com grad > 4 = borda de sombra dura
		const cruzaAresta = maxGrad > 16 || (span > 22 && maxGrad > 4.0);
		resultados.push({
			label: c.label,
			contraste: Number(cr.toFixed(2)),
			maxGrad: Number(maxGrad.toFixed(1)),
			span: Number(span.toFixed(1)),
			cruzaAresta,
			contrasteOk: cr >= 7.0,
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
			let n;
			while ((n = walker.nextNode())) {
				if (!n.textContent || !n.textContent.trim()) continue;
				range.selectNodeContents(n);
				const r = range.getBoundingClientRect();
				if (r.width < 0.5 || r.height < 0.5) continue;
				if (r.left < minL) minL = r.left;
				if (r.top < minT) minT = r.top;
				if (r.right > maxR) maxR = r.right;
				if (r.bottom > maxB) maxB = r.bottom;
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
			itens.push({
				id: el.getAttribute('data-alvo-id') || el.getAttribute('data-menu-obra') || (el.hasAttribute('data-menu-contato') ? 'porta' : el.textContent?.trim()),
				modo: el.getAttribute('data-modo') || 'lista',
				ativa: el.getAttribute('data-ativa') === '1',
				rect: r,
				textRect: tr,
				alturaMundo: el.getAttribute('data-altura-mundo') ? Number(el.getAttribute('data-altura-mundo')) : null,
				yMundo: el.getAttribute('data-y-mundo') ? Number(el.getAttribute('data-y-mundo')) : null,
			});
		}

		const mobBarra = document.querySelector('[data-wr-mob-regua], [data-nav-barra-movel]');
		const mobBarraRect = norm(mobBarra);
		const mobNome = document.querySelector('[data-wr-mob-nome], [data-nav-nome-movel]');
		const mobAnt = document.querySelector('[data-wr-mob-ant], [data-nav-ant]');
		const mobProx = document.querySelector('[data-wr-mob-prox], [data-nav-prox]');

		const pose = window.__wrNavegacao?.obterPoseAtual?.() ?? null;
		const navSt = window.__wrNavegacao?.obterEstado?.() ?? null;
		const vitrines = window.__wrVitrines?.medirChegada?.()?.obras?.map((o) => ({ id: o.id, bbox: o.bboxTela })) ?? [];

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
			voltarTxt: voltarVis ? textRect(voltarBtn) : null,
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

	// Sobreposições entre textos e logo / entre textos
	const caixasTexto = [];
	if (dom.obrasTxt) caixasTexto.push({ label: 'OBRAS', ...dom.obrasTxt });
	if (dom.contatoTxt) caixasTexto.push({ label: 'CONTATO', ...dom.contatoTxt });
	if (dom.voltarTxt) caixasTexto.push({ label: 'VOLTAR', ...dom.voltarTxt });
	for (const it of dom.itens) {
		if (it.textRect) caixasTexto.push({ label: `item:${it.id}`, ...it.textRect });
	}
	if (dom.mobNome) caixasTexto.push({ label: 'mobNome', ...dom.mobNome });

	const colisoes = [];
	for (const c of caixasTexto) {
		if (dom.logo && areaInter(c, dom.logo) > 1) colisoes.push(`${c.label} x LOGO`);
	}
	for (let i = 0; i < caixasTexto.length; i++) {
		for (let j = i + 1; j < caixasTexto.length; j++) {
			if (areaInter(caixasTexto[i], caixasTexto[j]) > 1) {
				colisoes.push(`${caixasTexto[i].label} x ${caixasTexto[j].label}`);
			}
		}
	}

	// Alvos de 44 px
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

	// Altura uniforme na parede (quando modo === 'parede')
	const itensParede = dom.itens.filter((it) => it.modo === 'parede');
	let paredeUniformeOk = true;
	if (itensParede.length >= 2) {
		const alts = itensParede.map((i) => i.alturaMundo).filter((v) => typeof v === 'number' && v > 0);
		const ys = itensParede.map((i) => i.yMundo).filter((v) => typeof v === 'number');
		if (alts.length >= 2) {
			const mn = Math.min(...alts), mx = Math.max(...alts);
			if ((mx - mn) / mn > 0.05) paredeUniformeOk = false;
		}
		if (ys.length >= 2) {
			const mn = Math.min(...ys), mx = Math.max(...ys);
			if (mx - mn > 0.01) paredeUniformeOk = false;
		}
	}

	// Medição por pixel (contraste 7:1 e 0 cruzamentos com aresta/vidro/sombra)
	let pixelResumo = { piorContraste: 99, cruzamentos: [], ok: true };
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
		const pior = medidas.length ? Math.min(...medidas.map((m) => m.contraste)) : 99;
		const cruz = medidas.filter((m) => m.cruzaAresta).map((m) => `${m.label}(g=${m.maxGrad},s=${m.span})`);
		pixelResumo = {
			piorContraste: Number(pior.toFixed(2)),
			cruzamentos: cruz,
			ok: pior >= 7.0 && cruz.length === 0,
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
		overflowX: dom.overflowX,
		pixel: pixelResumo,
	};
}

async function abrirMenu(page) {
	const sel = (await page.$('[data-wr-gatilho]')) ? '[data-wr-gatilho]' : '[data-menu-obras-gatilho]';
	await page.click(sel);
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
		console.log('[Navbar Gate] 1/5 Desktop (7 janelas, chegada, aberto, apontado, 4 Obras, extremos, voo 50ms)...');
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
						medirPixel: vp.full && (obraId === 'setac2' || obraId === 'pde' || vp.id === '1440x900'),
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
			console.log(`    FAIL ${f.label}: regua=${f.regua?.motivo}, distV=${f.distVoltarLogo}, base=${f.baselineDiffPx}, col=${JSON.stringify(f.colisoes)}, alv=${JSON.stringify(f.alvosPequenos)}, cx=${JSON.stringify(f.caixasProibidas)}, cruz=${JSON.stringify(f.pixel?.cruzamentos)}, cr=${f.pixel?.piorContraste}`);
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

		// =====================================================================
		// 4. SEM JS + SEM WEBGL + DESEMPENHO CPU 4x (<= 1 ms/quadro)
		// =====================================================================
		if (!SOMENTE_CONTROLE) {
			console.log('[Navbar Gate] 4/5 Sem JS, Sem WebGL, 404 e Desempenho CPU 4x (<= 1 ms/q)...');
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
		// 5. SABOTAGENS REAIS (4/4 DEVEM SER REPROVADAS PELO GATE)
		// =====================================================================
		if (!SEM_SABOTAGENS && !SOMENTE_CONTROLE) {
			console.log('[Navbar Gate] 5/5 Sabotagens reais (4/4 devem reprovar)...');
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

				relatorio.checks.sabotagens = {
					ok: sab1Pegou && sab2Pegou && sab3Pegou && sab4Pegou,
					sab1Pegou, sab2Pegou, sab3Pegou, sab4Pegou,
				};
				console.log(`  [Sabotagens] ${relatorio.checks.sabotagens.ok ? '4/4 PASS' : 'FAIL'}`, JSON.stringify(relatorio.checks.sabotagens));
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
			fs.writeFileSync(path.join(OUT_DOCS, 'relatorio.json'), JSON.stringify(relatorio, null, 2));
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
					}).composite(comp).png().toFile(path.join(OUT_IDEIAS, 'folha-navbar-r1.png'));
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
