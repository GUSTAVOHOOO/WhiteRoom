import type { InstanciaQuarto } from './quarto';

export interface RetanguloTelaPorta {
	readonly minX: number;
	readonly maxX: number;
	readonly minY: number;
	readonly maxY: number;
	readonly centroX: number;
	readonly centroY: number;
	readonly visivel: boolean;
}

export interface AlvosTelaQuartoPorta {
	readonly porta: RetanguloTelaPorta;
	readonly janela: RetanguloTelaPorta;
	readonly paredeW: { readonly x: number; readonly y: number; readonly visivel: boolean };
	readonly paredeR: { readonly x: number; readonly y: number; readonly visivel: boolean };
}

export interface MedidasAberturas {
	readonly portaLargura: number;
	readonly portaAltura: number;
	readonly janelaLargura: number;
	readonly janelaAltura: number;
}

/**
 * Telemetria sob demanda da porta "Contato", carregada apenas em URLs de gate (`?quarto`/`?gate`).
 * Zero imports estáticos de `three` ou `parametros` para nunca induzir chunk split em `pecas.js`.
 */
export function anexarTelemetriaPorta(
	obterQuarto: () => InstanciaQuarto | null,
	medidas: MedidasAberturas,
): void {
	const medirAlvos = (): AlvosTelaQuartoPorta | null => {
		const q = obterQuarto();
		if (!q) return null;
		const { estado, largura, altura } = q.obterEstado();
		const portaInst = q.obterPorta();
		const bMin = estado.bordaMinInterna;
		const bMax = estado.bordaMaxInterna;
		const vTmp = q.camera.position.clone();
		q.camera.updateMatrixWorld(true);

		const proj = (x: number, y: number, z: number): [number, number, number] => {
			vTmp.set(x, y, z).project(q.camera);
			return [(vTmp.x * 0.5 + 0.5) * largura, (0.5 - vTmp.y * 0.5) * altura, vTmp.z];
		};

		const retanguloDe = (
			pts: ReadonlyArray<readonly [number, number, number]>,
			visBase: boolean,
		): RetanguloTelaPorta => {
			let minX = Infinity;
			let maxX = -Infinity;
			let minY = Infinity;
			let maxY = -Infinity;
			let naFrente = false;
			for (const [x, y, z] of pts) {
				const [px, py, pz] = proj(x, y, z);
				if (pz >= -1 && pz <= 1) naFrente = true;
				if (px < minX) minX = px;
				if (px > maxX) maxX = px;
				if (py < minY) minY = py;
				if (py > maxY) maxY = py;
			}
			const cMinX = Math.max(0, Math.min(largura, minX));
			const cMaxX = Math.max(0, Math.min(largura, maxX));
			const cMinY = Math.max(0, Math.min(altura, minY));
			const cMaxY = Math.max(0, Math.min(altura, maxY));
			return {
				minX: Number(cMinX.toFixed(1)),
				maxX: Number(cMaxX.toFixed(1)),
				minY: Number(cMinY.toFixed(1)),
				maxY: Number(cMaxY.toFixed(1)),
				centroX: Number(((cMinX + cMaxX) * 0.5).toFixed(1)),
				centroY: Number(((cMinY + cMaxY) * 0.5).toFixed(1)),
				visivel: visBase && naFrente && cMaxX > cMinX && cMaxY > cMinY,
			};
		};

		const zP = estado.zPortaCentro;
		const mP = medidas.portaLargura * 0.5;
		const porta = retanguloDe(
			[
				[bMin, -0.5, zP - mP],
				[bMin, -0.5, zP + mP],
				[bMin, -0.5 + medidas.portaAltura, zP - mP],
				[bMin, -0.5 + medidas.portaAltura, zP + mP],
			],
			Boolean(portaInst?.estaVisivel()),
		);

		const xJ = estado.xJanelaCentro;
		const mJ = medidas.janelaLargura * 0.5;
		const janela = retanguloDe(
			[
				[xJ - mJ, 0.025, bMin],
				[xJ + mJ, 0.025, bMin],
				[xJ - mJ, 0.025 + medidas.janelaAltura, bMin],
				[xJ + mJ, 0.025 + medidas.janelaAltura, bMin],
			],
			true,
		);

		const [wx, wy, wz] = proj(bMin + 0.02, 0.22, bMax - 0.14);
		const [rx, ry, rz] = proj(bMax - 0.14, 0.22, bMin + 0.02);
		const okW = wz >= -1 && wz <= 1 && wx >= 10 && wx <= largura - 10 && wy >= 72 && wy <= altura - 10;
		const okR = rz >= -1 && rz <= 1 && rx >= 10 && rx <= largura - 10 && ry >= 72 && ry <= altura - 10;

		return {
			porta,
			janela,
			paredeW: {
				x: Number((okW ? wx : Math.min(largura - 24, 36)).toFixed(1)),
				y: Number((okW ? wy : Math.round(altura * 0.34)).toFixed(1)),
				visivel: okW,
			},
			paredeR: {
				x: Number((okR ? rx : Math.max(24, largura - 36)).toFixed(1)),
				y: Number((okR ? ry : Math.round(altura * 0.34)).toFixed(1)),
				visivel: okR,
			},
		};
	};

	(
		window as Window & {
			__wrPorta?: {
				medirAlvos: () => AlvosTelaQuartoPorta | null;
				obterEstado: () => { ativa: boolean; visivel: boolean; progresso: number };
			};
		}
	).__wrPorta = {
		medirAlvos,
		obterEstado: () => {
			const p = obterQuarto()?.obterPorta();
			return {
				ativa: p?.estaAtiva() ?? false,
				visivel: p?.estaVisivel() ?? false,
				progresso: p?.obterProgresso() ?? 0,
			};
		},
	};
}
