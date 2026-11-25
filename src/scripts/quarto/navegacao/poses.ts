import type * as THREE from 'three';
import type { PortaInterativa } from '../porta';
import type { ParametrosNavegacaoQuarto } from '../quarto';
import type { IdObra } from '../vitrines/medidas';
import type { InstanciaVitrine } from '../vitrines/vitrine';
import type { AlvoQuarto, AreaUtilQuarto, PoseCameraNavegacao } from './tipos';

export const Y_PISO = -0.5;
export const LIM_YAW = 35;
export const LIM_PITCH = 10;
export const FOLGA_GATE_METROS = 0.25;
export const MARGEM_PAREDE = 0.42;

export let cfg!: ParametrosNavegacaoQuarto;
export let V3!: typeof THREE.Vector3;
export let MU!: typeof THREE.MathUtils;

let _eu!: THREE.Euler;
let _q!: THREE.Quaternion;
let _fr!: THREE.Vector3;
let _pr!: THREE.Vector3;
let _ray!: THREE.Raycaster;
let _ndc!: THREE.Vector2;
let _cam!: THREE.PerspectiveCamera;
let _pT!: THREE.Vector3;

export function configurarParametrosNavegacao(p: ParametrosNavegacaoQuarto): void {
	cfg = p;
	if (!_eu) {
		const [V2, Vec3, Q, Eu, Cam, Ray, MathU] = p[9];
		V3 = Vec3;
		MU = MathU;
		_eu = new Eu(0, 0, 0, 'YXZ');
		_q = new Q();
		_fr = new Vec3();
		_pr = new Vec3();
		_ray = new Ray();
		_ndc = new V2();
		_cam = new Cam(64, 1, 0.015, 40);
		_pT = new Vec3();
	}
}

const _anc: [number, number, boolean] = [0, 0, false];
const _bb = [0, 0, 0, 0];
const _folga: [number, InstanciaVitrine | null] = [0, null];
const _cache = new WeakMap<
	InstanciaVitrine,
	readonly [number, number, number, number, number, readonly THREE.Vector3[]]
>();

export function obterCantosTotalEmCache(inst: InstanciaVitrine): readonly THREE.Vector3[] {
	const o = inst.obbMundo;
	const h = _cache.get(inst);
	if (h && h[0] === o.cx && h[1] === o.cz && h[2] === o.cosR && h[3] === o.sinR && h[4] === inst.alturaTotalM) {
		return h[5];
	}
	const c = inst.obterCantosTotalMundo();
	_cache.set(inst, [o.cx, o.cz, o.cosR, o.sinR, inst.alturaTotalM, c]);
	return c;
}

function projetarCantos(
	cantos: readonly THREE.Vector3[],
	cam: THREE.PerspectiveCamera,
	w: number,
	h: number,
	todos: boolean,
): boolean {
	let x0 = Infinity;
	let x1 = -Infinity;
	let y0 = Infinity;
	let y1 = -Infinity;
	let algum = false;
	for (let i = 0; i < cantos.length; i++) {
		_pr.copy(cantos[i]).project(cam);
		if (_pr.z < -1 || _pr.z > 1) {
			if (todos) return false;
			continue;
		}
		algum = true;
		const sx = (_pr.x * 0.5 + 0.5) * w;
		const sy = (0.5 - _pr.y * 0.5) * h;
		if (sx < x0) x0 = sx;
		if (sx > x1) x1 = sx;
		if (sy < y0) y0 = sy;
		if (sy > y1) y1 = sy;
	}
	_bb[0] = x0;
	_bb[1] = x1;
	_bb[2] = y0;
	_bb[3] = y1;
	return algum && Number.isFinite(x0);
}

function poseComQ(
	pos: THREE.Vector3,
	q: THREE.Quaternion,
	fov: number,
	saida?: PoseCameraNavegacao,
): PoseCameraNavegacao {
	_fr.set(0, 0, -1).applyQuaternion(q).normalize();
	const o = saida ?? { p: new V3(), a: new V3(), f: fov };
	o.p.copy(pos);
	o.a.copy(pos).addScaledVector(_fr, cfg[3]);
	o.f = fov;
	return o;
}

export function obterPoseChegada(
	w: number,
	h: number,
	dpr = 1,
	saida?: PoseCameraNavegacao,
): PoseCameraNavegacao {
	const st = cfg[10](w, h, dpr);
	return poseComQ(st.posicao, st.quaternion, st.fovGraus, saida);
}

export function aplicarLimiteMacio(v: number, lim: number): number {
	const k = 0.72 * lim;
	const a = Math.abs(v);
	if (a <= k) return v;
	const r = lim - k;
	return Math.sign(v) * Math.min(lim, k + r * Math.tanh((a - k) / r));
}

export function aplicarOlharNaChegadaEm(
	base: PoseCameraNavegacao,
	yaw: number,
	pitch: number,
	out: PoseCameraNavegacao,
): PoseCameraNavegacao {
	const d2r = MU.degToRad;
	_eu.set(-(d2r(cfg[4]) - d2r(pitch)), cfg[8] + d2r(yaw), 0, 'YXZ');
	return poseComQ(base.p, _q.setFromEuler(_eu), base.f, out);
}

export function calcularFolgaCameraMetros(
	pos: THREE.Vector3,
	ativas: readonly InstanciaVitrine[],
	ignorarId?: IdObra,
): readonly [number, InstanciaVitrine | null] {
	const uM = cfg[2];
	const inv = 1 / uM;
	let menor = ignorarId
		? Infinity
		: Math.min(pos.x - cfg[0], cfg[1] - pos.x, pos.z - cfg[0], cfg[1] - pos.z, pos.y - Y_PISO) * inv;
	let prox: InstanciaVitrine | null = null;
	for (let i = 0; i < ativas.length; i++) {
		const inst = ativas[i];
		if (ignorarId && inst.spec.id === ignorarId) continue;
		const o = inst.obbMundo;
		const dx = pos.x - o.cx;
		const dz = pos.z - o.cz;
		const ex = Math.abs(dx * o.cosR - dz * o.sinR) - o.meiaLargura;
		const ez = Math.abs(dx * o.sinR + dz * o.cosR) - o.meiaProfundidade;
		const ey = Math.max(Y_PISO - pos.y, pos.y - (Y_PISO + inst.alturaTotalM * uM));
		const d =
			(ex <= 0 && ez <= 0 && ey <= 0
				? Math.max(ex, ez, ey)
				: Math.hypot(Math.max(ex, 0), Math.max(ez, 0), Math.max(ey, 0))) * inv;
		if (d < menor) {
			menor = d;
			prox = inst;
		}
	}
	_folga[0] = menor;
	_folga[1] = prox;
	return _folga;
}

export function calcularAreaUtil(w: number, h: number, topo: number, base: number): AreaUtilQuarto {
	const lw = Math.max(1, w);
	const lh = Math.max(1, h);
	const t = Math.max(0, Math.min(lh * 0.35, topo));
	const b = Math.max(0, Math.min(lh * 0.35, base));
	return [0, t, lw, Math.max(80, lh - t - b), lw, lh];
}

export function calcularPoseAproximacaoObra(
	inst: InstanciaVitrine,
	au: AreaUtilQuarto,
	ativas: readonly InstanciaVitrine[],
): PoseCameraNavegacao {
	const [ae, at, aw, ah, w, h] = au;
	const fov = h > w ? cfg[6] : cfg[5];
	const cantos = obterCantosTotalEmCache(inst);
	const { cx, cz } = inst.obbMundo;
	const { x: nx, z: nz } = inst.normalFrente;
	const uM = cfg[2];
	const yC = Y_PISO + inst.alturaTotalM * 0.5 * uM;
	const yMin = Y_PISO + 0.44 * uM;
	const yMax = 0.5 - 0.52 * uM;
	const yMid = at + ah * 0.5;
	const cl = MU.clamp;
	const tanM = Math.tan(MU.degToRad(fov * 0.5));

	_cam.fov = fov;
	_cam.aspect = Math.max(0.25, w / Math.max(1, h));
	_cam.updateProjectionMatrix();

	let yA = yC;
	let yP = cl(yC + 0.01, yMin, yMax);

	const evalD = (d: number): number => {
		let sh = 0;
		for (let i = 0; i < 4; i++) {
			yA = yC + sh;
			yP = cl(yA + 0.01, yMin, yMax);
			_cam.position.set(cx + nx * d, yP, cz + nz * d);
			_cam.lookAt(cx, yA, cz);
			_cam.updateMatrixWorld(true);
			if (!projetarCantos(cantos, _cam, w, h, true)) return -1;
			const err = (_bb[2] + _bb[3]) * 0.5 - yMid;
			if (Math.abs(err) < 0.2) break;
			sh = cl(sh - (err / h) * 2 * d * tanM, -0.35, 0.35);
		}
		return Math.min((_bb[0] - ae) / aw, (ae + aw - _bb[1]) / aw, (_bb[2] - at) / ah, (at + ah - _bb[3]) / ah);
	};

	const dMin = (inst.spec.profundidadeVidroM * 0.5 + 0.34) * uM;
	let lo = dMin;
	let hi = 1.65;
	for (let i = 0; i < 16; i++) {
		const mid = 0.5 * (lo + hi);
		if (evalD(mid) < 0.065) lo = mid;
		else hi = mid;
	}
	let dist = 0.5 * (lo + hi);

	const mU = MARGEM_PAREDE * uM;
	const minL = cfg[0] + mU;
	const maxL = cfg[1] - mU;
	const lim = (c: number, n: number): number => (n < -1e-6 ? (minL - c) / n : n > 1e-6 ? (maxL - c) / n : Infinity);
	const dMax = Math.min(dist, lim(cx, nx), lim(cz, nz));
	if (dMax < dist) dist = Math.max(dMin, dMax);

	evalD(dist);
	const posF = new V3(cx + nx * dist, yP, cz + nz * dist);
	const alvF = new V3(cx, yA, cz);
	const fOut = (p: THREE.Vector3): number => calcularFolgaCameraMetros(p, ativas, inst.spec.id)[0];

	if (fOut(posF) < 0.34) {
		let mD = dist;
		let mF = fOut(posF);
		for (const dm of [-0.08, -0.14, 0.08, 0.14, -0.2, 0.2]) {
			const cd = cl(dist + dm * uM, dMin, dMax);
			if (evalD(cd) < 0.05) continue;
			_pT.set(cx + nx * cd, yP, cz + nz * cd);
			const f = fOut(_pT);
			if (f > mF) {
				mF = f;
				mD = cd;
			}
		}
		if (mD !== dist) {
			evalD(mD);
			posF.set(cx + nx * mD, yP, cz + nz * mD);
			alvF.set(cx, yA, cz);
		}
	}

	return { p: posF, a: alvF, f: fov };
}

/**
 * Calcula pose limpa à frente da porta "Contato" (parede X = bMin, normal +X),
 * mantendo folga >= 0,32 m de todas as Vitrines (em especial SETAC²).
 */
export function calcularPoseAproximacaoPorta(
	porta: PortaInterativa,
	au: AreaUtilQuarto,
	ativas: readonly InstanciaVitrine[],
): PoseCameraNavegacao {
	const [, , , , w, h] = au;
	const fov = h > w ? cfg[6] : cfg[5];
	const uM = cfg[2];
	const px = porta.grupo.position.x;
	const pz = porta.grupo.position.z;
	const yAlvo = Y_PISO + 0.34;
	const yCam = Y_PISO + 0.28;
	const alvo = new V3(px, yAlvo, pz);
	let melhorD = h > w ? 0.44 : 0.41;
	let melhorZ = pz;
	let melhorFolga = -Infinity;
	for (const d of [0.41, 0.44, 0.38, 0.47, 0.35]) {
		for (const dz of [0, 0.04, -0.04, 0.08, -0.08]) {
			_pT.set(px + d, yCam, pz + dz);
			const folga = calcularFolgaCameraMetros(_pT, ativas)[0];
			if (folga > melhorFolga) {
				melhorFolga = folga;
				melhorD = d;
				melhorZ = pz + dz;
			}
			if (folga >= 0.36 && dz === 0 && d === (h > w ? 0.44 : 0.41)) break;
		}
		if (melhorFolga >= 0.36 && melhorZ === pz) break;
	}
	const dist = Math.max(0.32, Math.min(cfg[1] - MARGEM_PAREDE * uM - px, melhorD));
	return { p: new V3(px + dist, yCam, melhorZ), a: alvo, f: fov };
}

/**
 * Raycast único do Quarto: testa as Vitrines (OBB) e, opcionalmente, a porta "Contato"
 * pelo mesmo raio e mesma ordem de profundidade (Vitrine na frente oclui a porta).
 */
export function escolherAlvoQuartoPorRaio(
	x: number,
	y: number,
	rect: DOMRect,
	cam: THREE.PerspectiveCamera,
	ativas: readonly InstanciaVitrine[],
	porta?: PortaInterativa | null,
): AlvoQuarto | null {
	if (rect.width <= 0 || rect.height <= 0) return null;
	_ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
	_ray.setFromCamera(_ndc, cam);
	const { origin: orig, direction: dir } = _ray.ray;
	const uM = cfg[2];
	const fU = 0.03 * uM;
	let mT = Infinity;
	let mId: IdObra | null = null;

	for (let i = 0; i < ativas.length; i++) {
		const inst = ativas[i];
		const o = inst.obbMundo;
		const dx = orig.x - o.cx;
		const dz = orig.z - o.cz;
		let t0 = 0.001;
		let t1 = mT;
		const slab = (ov: number, dv: number, mn: number, mx: number): boolean => {
			if (Math.abs(dv) < 1e-8) return ov >= mn && ov <= mx;
			let a = (mn - ov) / dv;
			let b = (mx - ov) / dv;
			if (a > b) [a, b] = [b, a];
			if (a > t0) t0 = a;
			if (b < t1) t1 = b;
			return t0 <= t1;
		};
		if (
			slab(dx * o.cosR - dz * o.sinR, dir.x * o.cosR - dir.z * o.sinR, -(o.meiaLargura + fU), o.meiaLargura + fU) &&
			slab(orig.y, dir.y, Y_PISO, Y_PISO + inst.alturaTotalM * uM + fU) &&
			slab(dx * o.sinR + dz * o.cosR, dir.x * o.sinR + dir.z * o.cosR, -(o.meiaProfundidade + fU), o.meiaProfundidade + fU) &&
			t0 < mT
		) {
			mT = t0;
			mId = inst.spec.id;
		}
	}
	if (porta && porta.estaVisivel()) {
		const hits = _ray.intersectObject(porta.hitbox, false);
		if (hits.length > 0 && hits[0].distance < mT) {
			return 'porta';
		}
	}
	return mId;
}

export function calcularObraMaisCentralNoQuadro(
	cam: THREE.PerspectiveCamera,
	ativas: readonly InstanciaVitrine[],
): IdObra | null {
	if (!ativas.length) return null;
	let mId: IdObra = ativas[0].spec.id;
	let mS = Infinity;
	for (let i = 0; i < ativas.length; i++) {
		const inst = ativas[i];
		_pr.copy(inst.centroMundo).project(cam);
		if (_pr.z < -1 || _pr.z > 1) continue;
		const s = Math.hypot(_pr.x, _pr.y * 0.45) + cam.position.distanceTo(inst.centroMundo) * 0.14;
		if (s < mS) {
			mS = s;
			mId = inst.spec.id;
		}
	}
	return mId;
}

export function projetarAncoraEtiquetaTela(
	inst: InstanciaVitrine,
	cam: THREE.PerspectiveCamera,
	au: AreaUtilQuarto,
): readonly [number, number, boolean] {
	const [, at, , ah, w, h] = au;
	if (!projetarCantos(obterCantosTotalEmCache(inst), cam, w, h, false)) {
		_anc[0] = w * 0.5;
		_anc[1] = at + 24;
		_anc[2] = false;
		return _anc;
	}
	const yA = _bb[2] - 12;
	_anc[0] = Math.max(88, Math.min(w - 88, (_bb[0] + _bb[1]) * 0.5));
	_anc[1] = yA >= at + 28 ? yA : Math.min(at + ah - 14, _bb[3] + 32);
	_anc[2] = true;
	return _anc;
}
