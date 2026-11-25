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

export interface AmostraGeometriaPorta {
	readonly progresso: number;
	readonly xMinFolha: number;
	readonly xMaxFolha: number;
	readonly zMinFolha: number;
	readonly zMaxFolha: number;
	readonly atravessa: boolean;
	readonly conflitos: readonly string[];
}

export interface RelatorioGeometriaPorta {
	readonly ok: boolean;
	readonly amostras: readonly AmostraGeometriaPorta[];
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

	const inspecionarFolhaEFresta = (): RelatorioGeometriaPorta | null => {
		const q = obterQuarto();
		const portaInst = q?.obterPorta();
		if (!q || !portaInst) return null;

		const grupo = portaInst.grupo;
		const pivo = grupo.children.find((c) => c.type === 'Group') ?? null;
		const meshFolha = pivo?.children.find((c) => c.type === 'Mesh' && (c as import('three').Mesh).geometry?.type === 'BoxGeometry') as
			| import('three').Mesh
			| undefined;
		const planosLuz = grupo.children.filter(
			(c): c is import('three').Mesh => c.type === 'Mesh' && c !== portaInst.hitbox,
		);
		if (!pivo || !meshFolha) return null;

		const prevRotY = pivo.rotation.y;
		const prevHover = portaInst.estaAtiva();
		const prevProg = portaInst.obterProgresso();
		const vTmp = q.camera.position.clone();
		const invGrupo = grupo.matrixWorld.clone();

		const medirBoundsNoGrupo = (mesh: import('three').Mesh): { minX: number; maxX: number; minZ: number; maxZ: number } => {
			mesh.geometry.computeBoundingBox();
			const bb = mesh.geometry.boundingBox!;
			let minX = Infinity;
			let maxX = -Infinity;
			let minZ = Infinity;
			let maxZ = -Infinity;
			for (const x of [bb.min.x, bb.max.x]) {
				for (const y of [bb.min.y, bb.max.y]) {
					for (const z of [bb.min.z, bb.max.z]) {
						vTmp.set(x, y, z).applyMatrix4(mesh.matrixWorld).applyMatrix4(invGrupo);
						if (vTmp.x < minX) minX = vTmp.x;
						if (vTmp.x > maxX) maxX = vTmp.x;
						if (vTmp.z < minZ) minZ = vTmp.z;
						if (vTmp.z > maxZ) maxZ = vTmp.z;
					}
				}
			}
			return { minX, maxX, minZ, maxZ };
		};

		// Determina o ângulo máximo de abertura aplicando progresso=1 temporariamente
		portaInst.definirHover(true);
		portaInst.atualizarAnimacao(0, true);
		const rotMax = pivo.rotation.y;

		const amostras: AmostraGeometriaPorta[] = [];
		const passos = [0, 0.25, 0.5, 0.75, 1];
		for (const p of passos) {
			pivo.rotation.y = rotMax * p;
			grupo.updateMatrixWorld(true);
			invGrupo.copy(grupo.matrixWorld).invert();
			const bf = medirBoundsNoGrupo(meshFolha);
			const conflitos: string[] = [];

			for (let idx = 0; idx < planosLuz.length; idx++) {
				const luz = planosLuz[idx];
				const bl = medirBoundsNoGrupo(luz);
				const nome = luz.name || `luz-${idx}`;
				const ehPlanoFundoX = bl.maxX - bl.minX < 0.004;
				const ehPlanoLateralZ = bl.maxZ - bl.minZ < 0.004;

				if (ehPlanoFundoX) {
					// Plano de luz de fundo (paralelo à parede YZ) deve ficar estritamente atrás da folha (-X)
					if (bl.maxX > bf.minX - 0.002) {
						conflitos.push(`${nome}:xLuz=${bl.maxX.toFixed(4)}>=xMinFolha=${bf.minX.toFixed(4)}`);
					}
				} else if (ehPlanoLateralZ) {
					// Rebatimento lateral no batente (+Z ou -Z) não pode invadir a faixa Z da folha
					if (bl.minZ < bf.maxZ + 0.001 && bl.maxZ > bf.minZ - 0.001) {
						conflitos.push(`${nome}:zLuz=[${bl.minZ.toFixed(4)},${bl.maxZ.toFixed(4)}]invadeFolha`);
					}
				} else {
					const overlapX = bl.minX < bf.maxX + 0.001 && bl.maxX > bf.minX - 0.001;
					const overlapZ = bl.minZ < bf.maxZ + 0.001 && bl.maxZ > bf.minZ - 0.001;
					if (overlapX && overlapZ) {
						conflitos.push(`${nome}:overlapXZ`);
					}
				}
			}

			amostras.push({
				progresso: p,
				xMinFolha: Number(bf.minX.toFixed(4)),
				xMaxFolha: Number(bf.maxX.toFixed(4)),
				zMinFolha: Number(bf.minZ.toFixed(4)),
				zMaxFolha: Number(bf.maxZ.toFixed(4)),
				atravessa: conflitos.length > 0,
				conflitos,
			});
		}

		// Restaura estado original sem efeitos colaterais
		portaInst.definirHover(prevHover);
		portaInst.atualizarAnimacao(0, true);
		pivo.rotation.y = prevRotY;
		if (Math.abs(portaInst.obterProgresso() - prevProg) > 1e-4) {
			portaInst.definirHover(prevProg > 0.5);
			portaInst.atualizarAnimacao(0, true);
			portaInst.definirHover(prevHover);
		}
		grupo.updateMatrixWorld(true);

		return {
			ok: amostras.every((a) => !a.atravessa),
			amostras,
		};
	};

	const medirPecaEPlaqueta = (
		idObra: string,
	): {
		bboxPeca: RetanguloTelaPorta | null;
		bboxPlaqueta: RetanguloTelaPorta | null;
		bboxBase: RetanguloTelaPorta | null;
	} | null => {
		const q = obterQuarto();
		const inst = q?.vitrines?.instancias[idObra as keyof typeof q.vitrines.instancias] ?? null;
		if (!q || !inst) return null;
		const { largura, altura } = q.obterEstado();
		q.scene.updateMatrixWorld(true);
		q.camera.updateMatrixWorld(true);
		q.camera.updateProjectionMatrix();
		const vTmp = q.camera.position.clone();

		const projetarMalhas = (malhas: readonly import('three').Mesh[]): RetanguloTelaPorta | null => {
			let minX = Infinity;
			let maxX = -Infinity;
			let minY = Infinity;
			let maxY = -Infinity;
			let ok = false;
			for (const mesh of malhas) {
				if (!mesh.visible) continue;
				const pos = mesh.geometry.getAttribute('position');
				if (!pos) continue;
				const passo = pos.count > 1200 ? Math.ceil(pos.count / 1200) : 1;
				for (let i = 0; i < pos.count; i += passo) {
					vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld).project(q.camera);
					if (vTmp.z < -1 || vTmp.z > 1) continue;
					ok = true;
					const sx = (vTmp.x * 0.5 + 0.5) * largura;
					const sy = (0.5 - vTmp.y * 0.5) * altura;
					if (sx < minX) minX = sx;
					if (sx > maxX) maxX = sx;
					if (sy < minY) minY = sy;
					if (sy > maxY) maxY = sy;
				}
			}
			if (!ok || !Number.isFinite(minX)) return null;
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
				visivel: cMaxX > cMinX && cMaxY > cMinY,
			};
		};

		const malhasBase: import('three').Mesh[] = [];
		const malhasPlaq: import('three').Mesh[] = [];
		const malhasPeca: import('three').Mesh[] = [];
		for (const m of inst.malhasOpacas) {
			if (m.name.endsWith('-plaqueta')) malhasPlaq.push(m);
			else if (m.name.endsWith('-base')) malhasBase.push(m);
			else malhasPeca.push(m);
		}
		return {
			bboxPeca: projetarMalhas(malhasPeca),
			bboxPlaqueta: projetarMalhas(malhasPlaq),
			bboxBase: projetarMalhas(malhasBase),
		};
	};

	(
		window as Window & {
			__wrPorta?: {
				medirAlvos: () => AlvosTelaQuartoPorta | null;
				obterEstado: () => { ativa: boolean; visivel: boolean; progresso: number };
				inspecionarFolhaEFresta: () => RelatorioGeometriaPorta | null;
				medirPecaEPlaqueta?: (idObra: string) => {
					bboxPeca: RetanguloTelaPorta | null;
					bboxPlaqueta: RetanguloTelaPorta | null;
					bboxBase: RetanguloTelaPorta | null;
				} | null;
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
		inspecionarFolhaEFresta,
		medirPecaEPlaqueta,
	};
}
