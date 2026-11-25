import type * as THREE from 'three';
import type { InstanciaVitrine } from '../vitrines/vitrine';
import { calcularFolgaCameraMetros, cfg, MARGEM_PAREDE, MU, V3, Y_PISO } from './poses';
import type {
	CurvaViagemCamera,
	EstadoAvaliadoViagem,
	ModoSabotagemNavegacao,
	PoseCameraNavegacao,
} from './tipos';

const FOLGA_PLAN = 0.44;
let Z!: THREE.Vector3;
let _av!: EstadoAvaliadoViagem;
let _pp!: THREE.Vector3;

function hermite(
	p0: THREE.Vector3,
	v0: THREE.Vector3,
	p1: THREE.Vector3,
	v1: THREE.Vector3,
	u: number,
	dur: number,
	oP: THREE.Vector3,
	oV: THREE.Vector3,
): void {
	const u2 = u * u;
	const u3 = u2 * u;
	const h00 = 2 * u3 - 3 * u2 + 1;
	const h10 = (u3 - 2 * u2 + u) * dur;
	const h01 = 1 - h00;
	const h11 = (u3 - u2) * dur;
	const d00 = (6 * u2 - 6 * u) / Math.max(1e-5, dur);
	const d10 = 3 * u2 - 4 * u + 1;
	const d11 = 3 * u2 - 2 * u;
	oP.set(
		h00 * p0.x + h10 * v0.x + h01 * p1.x + h11 * v1.x,
		h00 * p0.y + h10 * v0.y + h01 * p1.y + h11 * v1.y,
		h00 * p0.z + h10 * v0.z + h01 * p1.z + h11 * v1.z,
	);
	oV.set(
		d00 * (p0.x - p1.x) + d10 * v0.x + d11 * v1.x,
		d00 * (p0.y - p1.y) + d10 * v0.y + d11 * v1.y,
		d00 * (p0.z - p1.z) + d10 * v0.z + d11 * v1.z,
	);
}

export function planejarViagemCamera(
	origIn: PoseCameraNavegacao,
	destIn: PoseCameraNavegacao,
	ativas: readonly InstanciaVitrine[],
	entre: boolean,
	v0PIn?: THREE.Vector3,
	v0AIn?: THREE.Vector3,
	durF?: number,
	sab: ModoSabotagemNavegacao = 'nenhuma',
): CurvaViagemCamera {
	const cl = MU.clamp;
	if (!Z) {
		Z = new V3();
		_pp = new V3();
		_av = { p: new V3(), a: new V3(), vp: new V3(), va: new V3(), f: 64 };
	}

	const uM = cfg[2];
	const mU = MARGEM_PAREDE * uM;
	const clampS = (p: THREE.Vector3): THREE.Vector3 => {
		p.x = cl(p.x, cfg[0] + mU, cfg[1] - mU);
		p.z = cl(p.z, cfg[0] + mU, cfg[1] - mU);
		p.y = cl(p.y, Y_PISO + 0.45 * uM, 0.5 - 0.55 * uM);
		return p;
	};

	const orig: PoseCameraNavegacao = { p: origIn.p.clone(), a: origIn.a.clone(), f: origIn.f };
	const dest: PoseCameraNavegacao = { p: destIn.p.clone(), a: destIn.a.clone(), f: destIn.f };
	const v0P = v0PIn ? v0PIn.clone() : new V3();
	const v0A = v0AIn ? v0AIn.clone() : new V3();

	const distU = orig.p.distanceTo(dest.p);
	const dur = durF
		? cl(durF, 0.35, 1.25)
		: entre
			? cl(0.98 + distU * 0.14, 0.95, 1.22)
			: cl(0.9 + distU * 0.1, 0.88, 1.1);
	const met = dur * 0.5;
	const k = 1.5 / Math.max(0.1, dur);
	const velM = (a: THREE.Vector3, b: THREE.Vector3, v: THREE.Vector3) =>
		new V3(k * (b.x - a.x) - 0.25 * v.x, k * (b.y - a.y) - 0.25 * v.y, k * (b.z - a.z) - 0.25 * v.z);

	const aM = orig.a.clone().lerp(dest.a, 0.5);
	const vMP = velM(orig.p, dest.p, v0P);
	const vMA = velM(orig.a, dest.a, v0A);

	const mkAv =
		(m: THREE.Vector3 | null): CurvaViagemCamera['av'] =>
		(tSeg, out) => {
			const t = cl(tSeg, 0, dur);
			const s = t / Math.max(1e-5, dur);
			out.f = orig.f + (dest.f - orig.f) * s * s * (3 - 2 * s);
			if (!m) {
				hermite(orig.p, v0P, dest.p, Z, s, dur, out.p, out.vp);
				hermite(orig.a, v0A, dest.a, Z, s, dur, out.a, out.va);
			} else {
				const p1 = t <= met;
				const u = (p1 ? t : t - met) / Math.max(1e-5, met);
				hermite(p1 ? orig.p : m, p1 ? v0P : vMP, p1 ? m : dest.p, p1 ? vMP : Z, u, met, out.p, out.vp);
				hermite(p1 ? orig.a : aM, p1 ? v0A : vMA, p1 ? aM : dest.a, p1 ? vMA : Z, u, met, out.a, out.va);
			}
			return out;
		};

	const pack = (av: CurvaViagemCamera['av']): CurvaViagemCamera => ({ o: orig, vp: v0P, dur, av });

	let piorInst: InstanciaVitrine | null = null;
	const minF = (av: CurvaViagemCamera['av'], n: number): number => {
		let mn = Infinity;
		_pp.copy(orig.p);
		piorInst = null;
		for (let i = 1; i < n; i++) {
			av((i / n) * dur, _av);
			const [f, inst] = calcularFolgaCameraMetros(_av.p, ativas);
			if (f < mn) {
				mn = f;
				_pp.copy(_av.p);
				piorInst = inst;
			}
		}
		return mn;
	};

	if (sab === 'vitrine-no-caminho') {
		return pack(mkAv(ativas[0] ? ativas[0].centroMundo.clone() : orig.p.clone().lerp(dest.p, 0.5)));
	}

	const avDir = mkAv(null);
	if (!entre && minF(avDir, 24) >= FOLGA_PLAN) return pack(avDir);

	const L = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);
	const mB = L(orig.p, dest.p, 0.5);
	const mS = (cfg[0] + cfg[1]) * 0.5;
	const cS = new V3(mS, Y_PISO + 1.55 * uM, mS);
	const cV = cfg[1] - cfg[7] - 0.14;
	const canto = new V3(cV, Y_PISO + 1.62 * uM, cV);
	const dx = dest.p.x - orig.p.x;
	const dz = dest.p.z - orig.p.z;
	const ln = Math.hypot(dx, dz);
	const px = ln > 1e-4 ? -dz / ln : 0.707;
	const pz = ln > 1e-4 ? dx / ln : -0.707;
	const desl = (b: THREE.Vector3, f: number) => new V3(b.x + px * f, b.y, b.z + pz * f);
	const mC = L(mB, canto, 0.55);

	let bestF = -Infinity;
	const bestM = mB.clone();

	for (const cand of [
		L(mB, canto, 0.36),
		L(mB, cS, 0.42),
		desl(mB, 0.34),
		desl(mB, -0.34),
		desl(mC, 0.25),
		desl(mC, -0.25),
		canto.clone(),
		cS.clone().setY(Y_PISO + 2.55 * uM),
	]) {
		clampS(cand);
		if (entre) cand.y = cl(Math.max(orig.p.y, dest.p.y) + 0.1 * uM, Y_PISO + 1.15 * uM, 0.5 - 0.65 * uM);
		for (let it = 0; it < 14; it++) {
			const f = minF(mkAv(cand), 20);
			if (f > bestF) {
				bestF = f;
				bestM.copy(cand);
			}
			if (f >= FOLGA_PLAN) break;
			if (piorInst) {
				const o = (piorInst as InstanciaVitrine).obbMundo;
				let rx = _pp.x - o.cx;
				let rz = _pp.z - o.cz;
				const rl = Math.hypot(rx, rz);
				if (rl < 1e-4) {
					rx = px;
					rz = pz;
				} else {
					rx /= rl;
					rz /= rl;
				}
				const step = Math.max(0.04, (FOLGA_PLAN - f) * uM * 1.15);
				cand.x += rx * step;
				cand.z += rz * step;
			} else {
				cand.lerp(cS, 0.22);
			}
			clampS(cand);
		}
		if (bestF >= FOLGA_PLAN) break;
	}

	return pack(mkAv(bestM));
}
