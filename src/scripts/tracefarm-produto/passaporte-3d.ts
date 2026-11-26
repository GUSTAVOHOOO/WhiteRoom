import * as THREE from 'three';
import { obterModoQuartoAtivo } from '../quarto/modo-quarto';

const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);

export interface ControladorPassaporte3D {
	atualizar: (heroP: number, designP: number, openDeg: number) => void;
	desmontar: () => void;
}

function criarTexturaDossie3D(): THREE.CanvasTexture {
	const w = 512;
	const h = 720;
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	const ctx = c.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, w, h);

		// Borda técnica 0 px
		ctx.strokeStyle = '#243535';
		ctx.lineWidth = 4;
		ctx.strokeRect(2, 2, w - 4, h - 4);

		// Cabeçalho: Dossiê ilustrativo + badge TF-0426
		ctx.fillStyle = '#243535';
		ctx.font = '700 18px Archivo, Arial, sans-serif';
		ctx.fillText('DOSSIÊ ILUSTRATIVO', 34, 62);
		ctx.fillStyle = '#ffe100';
		ctx.fillRect(368, 36, 110, 34);
		ctx.fillStyle = '#243535';
		ctx.font = '700 18px Archivo, Arial, sans-serif';
		ctx.fillText('TF-0426', 385, 60);

		ctx.strokeStyle = 'rgba(50, 70, 70, 0.25)';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(34, 86);
		ctx.lineTo(w - 34, 86);
		ctx.stroke();

		// Título e subtítulo
		ctx.fillStyle = '#243535';
		ctx.font = '600 40px Bitter, Georgia, serif';
		ctx.fillText('Passaporte de origem', 34, 148);
		ctx.fillStyle = '#506161';
		ctx.font = '500 20px Archivo, Arial, sans-serif';
		ctx.fillText('Lote fictício de demonstração · Cadeia agrícola', 34, 184);

		// Campos do dossiê (rastreabilidade agrícola geral)
		const campos: Array<[string, string]> = [
			['Território', 'Oeste do Paraná'],
			['Cultura', 'Ex.: frutas, café ou mel'],
			['Cadeia', '6 eventos registrados'],
			['Situação', 'Demonstração rotulada'],
		];
		let y = 248;
		ctx.strokeStyle = 'rgba(50, 70, 70, 0.22)';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(34, 212);
		ctx.lineTo(w - 34, 212);
		ctx.stroke();

		for (const [k, v] of campos) {
			ctx.fillStyle = '#506161';
			ctx.font = '600 21px Archivo, Arial, sans-serif';
			ctx.textAlign = 'left';
			ctx.fillText(k, 34, y);
			ctx.fillStyle = '#243535';
			ctx.font = '700 21px Archivo, Arial, sans-serif';
			ctx.textAlign = 'right';
			ctx.fillText(v, w - 34, y);
			ctx.strokeStyle = 'rgba(50, 70, 70, 0.14)';
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.moveTo(34, y + 22);
			ctx.lineTo(w - 34, y + 22);
			ctx.stroke();
			y += 66;
		}
		ctx.textAlign = 'left';

		// QR code vetorial + nota de demonstração
		const qx = 34;
		const qy = 548;
		const qs = 112;
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(qx, qy, qs, qs);
		ctx.strokeStyle = '#243535';
		ctx.lineWidth = 3;
		ctx.strokeRect(qx, qy, qs, qs);
		const u = qs / 36;
		const drawFinder = (fx: number, fy: number) => {
			ctx.strokeStyle = '#243535';
			ctx.lineWidth = 2 * u;
			ctx.strokeRect(qx + fx * u, qy + fy * u, 10 * u, 10 * u);
			ctx.fillStyle = '#243535';
			ctx.fillRect(qx + (fx + 3) * u, qy + (fy + 3) * u, 4 * u, 4 * u);
		};
		drawFinder(2, 2);
		drawFinder(24, 2);
		drawFinder(2, 24);
		ctx.fillStyle = '#243535';
		for (const [rx, ry, rw, rh] of [
			[15, 4, 3, 3],
			[19, 8, 3, 3],
			[24, 16, 4, 3],
			[30, 19, 4, 5],
			[15, 25, 5, 3],
			[23, 24, 4, 4],
			[29, 28, 5, 5],
			[15, 31, 6, 3],
		]) {
			ctx.fillRect(qx + rx * u, qy + ry * u, rw * u, rh * u);
		}
		ctx.fillStyle = '#ffe100';
		ctx.fillRect(qx + 15 * u, qy + 15 * u, 6 * u, 6 * u);
		ctx.strokeStyle = '#243535';
		ctx.lineWidth = 1.5 * u;
		ctx.strokeRect(qx + 15 * u, qy + 15 * u, 6 * u, 6 * u);

		ctx.fillStyle = '#506161';
		ctx.font = '500 18px Archivo, Arial, sans-serif';
		ctx.fillText('Amostra demonstrativa.', 166, 588);
		ctx.fillText('Dados reais entram só', 166, 616);
		ctx.fillText('após autorização.', 166, 644);
	}
	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.magFilter = THREE.LinearFilter;
	tex.anisotropy = 4;
	tex.needsUpdate = true;
	return tex;
}

function criarTexturaVersoCapa3D(): THREE.CanvasTexture {
	const w = 512;
	const h = 720;
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	const ctx = c.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#1e422e';
		ctx.fillRect(0, 0, w, h);

		ctx.strokeStyle = 'rgba(219, 227, 225, 0.28)';
		ctx.lineWidth = 3;
		ctx.strokeRect(32, 32, w - 64, h - 64);

		ctx.fillStyle = '#ffe100';
		ctx.font = '700 18px Archivo, Arial, sans-serif';
		ctx.fillText('REGISTRO TERRITORIAL', 60, 88);

		ctx.fillStyle = '#ffffff';
		ctx.font = '500 32px Bitter, Georgia, serif';
		const linhas = ['“Cada lote ganha', 'endereço, percurso e', 'provas reunidas em', 'um só lugar.”'];
		linhas.forEach((l, i) => ctx.fillText(l, 60, 260 + i * 48));

		ctx.strokeStyle = 'rgba(219, 227, 225, 0.28)';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(60, 604);
		ctx.lineTo(w - 60, 604);
		ctx.stroke();

		ctx.fillStyle = '#dbe3e1';
		ctx.font = '700 18px Archivo, Arial, sans-serif';
		ctx.fillText('TF-0426', 60, 646);
		ctx.textAlign = 'right';
		ctx.fillText('DEMONSTRAÇÃO', w - 60, 646);
		ctx.textAlign = 'left';
	}
	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.magFilter = THREE.LinearFilter;
	tex.anisotropy = 4;
	tex.needsUpdate = true;
	return tex;
}

export function montarPassaporte3DNaPagina(mainEl: HTMLElement): ControladorPassaporte3D | null {
	const modoQuarto = obterModoQuartoAtivo();
	const quarto = modoQuarto?.quarto ?? null;
	if (!quarto) return null;

	const vitTF = quarto.vitrines?.instancias.tracefarm ?? null;
	const passExterno = vitTF?.grupo.getObjectByName('vitrine-tracefarm-passaporte-externo') ?? null;
	const slotEl = mainEl.querySelector<HTMLElement>('#tf-hero-passport');
	const heroSticky = mainEl.querySelector<HTMLElement>('.tf-hero-sticky');
	const headerTf = mainEl.querySelector<HTMLElement>('#tf-header');
	if (!passExterno || !slotEl) return null;

	const palco = quarto.palco;
	const canvasWebgl = palco.canvas;
	const cam = quarto.camera;
	const root = document.documentElement;

	const meshSimbolo = (vitTF?.miniMundo.objetoSimbolo?.userData.meshSimbolo as THREE.Object3D | undefined) ?? null;
	const dobradica = (vitTF?.miniMundo.objetoSimbolo?.userData.dobradicaCapa as THREE.Object3D | undefined) ?? null;
	const dimsM = vitTF?.miniMundo.objetoSimbolo?.userData.dimensoesPassaporteM as
		| { largura: number; altura: number; espessura: number }
		| undefined;

	const pLarg = dimsM?.largura ?? 0.2541;
	const pAlt = dimsM?.altura ?? 0.357;
	const pEsp = dimsM?.espessura ?? 0.0462;
	const hwP = pLarg * 0.5;
	const wLomb = pLarg * 0.095;
	const xDob = -hwP + wLomb;
	const wPainel = pLarg - wLomb;
	const espCapa = pEsp * 0.26;

	// Salva estado original do Quarto para devolução 0,0% diff na volta
	const parentOrig = passExterno.parent;
	const posOrig = passExterno.position.clone();
	const quatOrig = passExterno.quaternion.clone();
	const scaleOrig = passExterno.scale.clone();
	const meshSimbPosOrig = meshSimbolo ? meshSimbolo.position.clone() : new THREE.Vector3();
	const meshSimbRotOrig = meshSimbolo ? meshSimbolo.rotation.clone() : new THREE.Euler();
	const dobradicaRotYOrig = dobradica ? dobradica.rotation.y : -0.18;
	const prevCanvasZ = canvasWebgl.style.zIndex;

	const visSalvas: Array<[THREE.Object3D, boolean]> = [];
	for (const child of quarto.scene.children) {
		if (child === quarto.luz.direcional || child === quarto.luz.direcional.target) continue;
		visSalvas.push([child, child.visible]);
		child.visible = false;
	}

	// Anexa passExterno na raiz da cena do Quarto (reaproveita luz + shaders já compilados -> 0 compilações!)
	quarto.scene.attach(passExterno);
	passExterno.visible = true;

	interface InternosPassaporte3D {
		texDossie: THREE.CanvasTexture;
		matDossie: THREE.MeshBasicMaterial;
		geomDossie: THREE.PlaneGeometry;
		meshDossie: THREE.Mesh;
		texVerso: THREE.CanvasTexture;
		matVerso: THREE.MeshBasicMaterial;
		geomVerso: THREE.PlaneGeometry;
		meshVerso: THREE.Mesh;
	}

	const criarInternos = (): InternosPassaporte3D => {
		// Cria páginas internas (dossiê direito + verso da capa esquerda) com o MESMO MeshBasicMaterial+map já compilado!
		const texDossie = criarTexturaDossie3D();
		const matDossie = new THREE.MeshBasicMaterial({
			map: texDossie,
			polygonOffset: true,
			polygonOffsetFactor: -1,
			polygonOffsetUnits: -1,
		});
		const geomDossie = new THREE.PlaneGeometry(wPainel * 0.91, pAlt * 0.91);
		const meshDossie = new THREE.Mesh(geomDossie, matDossie);
		meshDossie.name = 'passaporte-dossie-pagina';
		// Z=+0.41*pEsp com rotY=-0.045: borda esquerda (+0.31*pEsp) fica à frente do miolo (+0.17)
		// e borda direita (+0.51*pEsp) fica à frente da folha amarela (+0.475) -> 100% legível com moldura #ffe100!
		meshDossie.position.set(xDob + wPainel * 0.49, 0, pEsp * 0.41);
		meshDossie.rotation.y = -0.045;
		meshDossie.visible = false;

		const texVerso = criarTexturaVersoCapa3D();
		const matVerso = new THREE.MeshBasicMaterial({
			map: texVerso,
			polygonOffset: true,
			polygonOffsetFactor: -1,
			polygonOffsetUnits: -1,
		});
		const geomVerso = new THREE.PlaneGeometry(wPainel * 0.94, pAlt * 0.94);
		const meshVerso = new THREE.Mesh(geomVerso, matVerso);
		meshVerso.name = 'passaporte-capa-verso';
		meshVerso.position.set(wPainel * 0.5, 0, -espCapa * 0.5 - 0.0014);
		meshVerso.rotation.y = Math.PI;

		meshSimbolo?.add(meshDossie);
		dobradica?.add(meshVerso);
		return { texDossie, matDossie, geomDossie, meshDossie, texVerso, matVerso, geomVerso, meshVerso };
	};

	const descartarInternos = (inst: InternosPassaporte3D, liberarGl: boolean): void => {
		inst.meshDossie.removeFromParent();
		inst.meshVerso.removeFromParent();
		if (!liberarGl) return;
		inst.geomDossie.dispose();
		inst.matDossie.dispose();
		inst.texDossie.dispose();
		inst.geomVerso.dispose();
		inst.matVerso.dispose();
		inst.texVerso.dispose();
	};

	// Mantém o palco pausado (0 draws em repouso) e aplica pixelRatio seguro em celular (CPU 4x >= 30 fps)
	if (!palco.estaPausado()) palco.pausar();

	let contextoPerdido = palco.estaContextoPerdido();
	let internos: InternosPassaporte3D | null = contextoPerdido ? null : criarInternos();
	if (!contextoPerdido) {
		root.dataset.tfPassport3d = '1';
	} else {
		delete root.dataset.tfPassport3d;
	}

	const camForward = new THREE.Vector3();
	const camRight = new THREE.Vector3();
	const camUp = new THREE.Vector3();
	const frontCenterPos = new THREE.Vector3();
	const alvoPos = new THREE.Vector3();
	const alvoScale = new THREE.Vector3();
	const zeroVec = new THREE.Vector3(0, 0, 0);

	let desmontado = false;
	let visivelAgora = false;
	let lastW = 0;
	let lastH = 0;
	let lastHeroP = 0;
	let lastDesignP = 0;
	let lastOpenDeg = 0;

	const sincronizarViewport = (w: number, h: number): void => {
		const isMobile = w <= 520;
		const alvoPr = isMobile ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2);
		if (w !== lastW || h !== lastH || Math.abs(palco.renderer.getPixelRatio() - alvoPr) > 1e-4) {
			lastW = w;
			lastH = h;
			palco.renderer.setPixelRatio(alvoPr);
			palco.renderer.setSize(w, h, false);
			const fw = Math.floor(w * alvoPr);
			const fh = Math.floor(h * alvoPr);
			palco.renderer.setViewport(0, 0, (fw + 1e-3) / alvoPr, (fh + 1e-3) / alvoPr);
			palco.renderer.setScissor(0, 0, (fw + 1e-3) / alvoPr, (fh + 1e-3) / alvoPr);
			cam.aspect = Math.max(0.25, w / Math.max(1, h));
			cam.updateProjectionMatrix();
		}
		cam.updateMatrixWorld(true);
	};

	const ocultarCanvas = (forcar = false): void => {
		if (!visivelAgora && !forcar) return;
		visivelAgora = false;
		canvasWebgl.style.opacity = '0';
		canvasWebgl.style.visibility = 'hidden';
		canvasWebgl.style.clipPath = '';
	};

	const entrarFallbackHtml = (): void => {
		contextoPerdido = true;
		delete root.dataset.tfPassport3d;
		ocultarCanvas(true);
		if (internos) {
			// Contexto perdido: nunca chama .dispose() em recursos de gerações antigas (evita 12 INVALID_OPERATION do Three)
			descartarInternos(internos, false);
			internos = null;
		}
	};

	const atualizar = (heroP: number, designP: number, openDeg: number): void => {
		if (desmontado || root.classList.contains('tf-em-passagem')) return;
		lastHeroP = heroP;
		lastDesignP = designP;
		lastOpenDeg = openDeg;

		if (contextoPerdido || palco.estaContextoPerdido()) {
			entrarFallbackHtml();
			return;
		}

		const w = Math.max(1, window.innerWidth);
		const h = Math.max(1, window.innerHeight);
		const slotR = slotEl.getBoundingClientRect();
		const hdrBot = headerTf ? Math.max(0, headerTf.getBoundingClientRect().bottom) : 0;
		const stickyR = heroSticky ? heroSticky.getBoundingClientRect() : null;

		// Fora do Capítulo 1 -> oculta canvas e gasta 0 GPU nos Capítulos 2..5
		if (slotR.width < 20 || slotR.height < 20 || slotR.bottom < hdrBot + 8 || slotR.top > h + 30) {
			ocultarCanvas();
			return;
		}
		if (stickyR && stickyR.bottom <= hdrBot + 8) {
			ocultarCanvas();
			return;
		}

		if (!internos) {
			internos = criarInternos();
		}
		root.dataset.tfPassport3d = '1';

		sincronizarViewport(w, h);

		const openFrac = clamp(openDeg / 158, 0, 1);
		const isNarrow = w < 768;
		const isCompactLand = w > h && h <= 544;

		// Quando abre a capa para a esquerda, desloca suavemente para a direita sem cortar borda nem invadir texto
		const maxRightShift = Math.max(0, w - 16 - slotR.right);
		const desiredShift = slotR.width * (isNarrow || isCompactLand ? 0.36 : 0.44) * openFrac;
		const shiftX = Math.min(desiredShift, maxRightShift);
		const scaleFactor = isNarrow
			? 1 - 0.16 * openFrac
			: isCompactLand
				? 1 - 0.12 * openFrac - 0.04 * designP
				: 1 - 0.04 * designP;

		const cx = slotR.left + slotR.width * 0.5 + shiftX;
		const cy = slotR.top + slotR.height * 0.5;
		const alvoH = slotR.height * scaleFactor;

		camForward.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
		camRight.set(1, 0, 0).applyQuaternion(cam.quaternion).normalize();
		camUp.set(0, 1, 0).applyQuaternion(cam.quaternion).normalize();

		// Em retrato mobile, aproxima dAlvo para 0.26 m mantendo toda a malha bem acima de Y_PISO_MUNDO (-0.50)
		// e livre do recorte de piso do material do Quarto!
		const dAlvo = isNarrow ? 0.26 : 0.50;
		const ndcX = (cx / w) * 2 - 1;
		const ndcY = 1 - (cy / h) * 2;
		const effFovRad = THREE.MathUtils.degToRad(cam.getEffectiveFOV());
		const halfTan = Math.tan(effFovRad * 0.5);
		const kH = (alvoH / h) * 2 * halfTan;
		const halfEsp = pEsp * 0.5;
		const scaleScalar = (kH * dAlvo) / Math.max(1e-4, pAlt + kH * halfEsp);
		const dFront = dAlvo - halfEsp * scaleScalar;
		const visHFront = 2 * dFront * halfTan;
		const visWFront = visHFront * (w / h);

		frontCenterPos
			.copy(cam.position)
			.addScaledVector(camForward, dFront)
			.addScaledVector(camRight, ndcX * visWFront * 0.5)
			.addScaledVector(camUp, ndcY * visHFront * 0.5);
		alvoPos.copy(frontCenterPos).addScaledVector(camForward, halfEsp * scaleScalar);
		alvoScale.set(scaleScalar, scaleScalar, scaleScalar);

		passExterno.position.copy(alvoPos);
		passExterno.quaternion.copy(cam.quaternion);
		passExterno.scale.copy(alvoScale);

		// Giro escultórico 3D com a rolagem + inclinação arquitetônica limpa no Design (nunca tapa o dossiê!)
		if (meshSimbolo) {
			meshSimbolo.position.copy(zeroVec);
			const scrollYaw = Math.sin(openFrac * Math.PI) * 0.24 - openFrac * 0.07;
			const scrollPitch = Math.sin(openFrac * Math.PI) * 0.06;
			const yaw = scrollYaw * (1 - designP) - 0.30 * designP;
			const pitch = scrollPitch * (1 - designP) + 0.14 * designP;
			const roll = -0.035 * designP;
			meshSimbolo.rotation.set(pitch, yaw, roll, 'YXZ');
		}

		// Abertura real da capa 3D na dobradiça (0° -> -156°; no Design fica bem aberta em ~138° para leitura total!)
		if (dobradica) {
			dobradica.rotation.y = -THREE.MathUtils.degToRad(openDeg);
		}
		internos.meshDossie.visible = openDeg >= 8;

		// Clipa o canvas abaixo do header da TraceFarm e dentro do sticky do Capítulo 1
		const clipTop = Math.max(0, Math.round(hdrBot));
		const clipBot = stickyR ? Math.max(0, Math.round(h - stickyR.bottom)) : 0;
		canvasWebgl.style.zIndex = '25';
		canvasWebgl.style.visibility = 'visible';
		canvasWebgl.style.opacity = '1';
		canvasWebgl.style.clipPath = `inset(${clipTop}px 0px ${clipBot}px 0px)`;
		visivelAgora = true;

		palco.renderer.render(quarto.scene, cam);
	};

	const onContextLost = (): void => {
		if (desmontado) return;
		entrarFallbackHtml();
	};

	const onContextRestored = (): void => {
		if (desmontado) return;
		contextoPerdido = false;
		lastW = 0;
		lastH = 0;
		if (!internos) {
			internos = criarInternos();
		}
		root.dataset.tfPassport3d = '1';
		atualizar(lastHeroP, lastDesignP, lastOpenDeg);
	};

	canvasWebgl.addEventListener('webglcontextlost', onContextLost, false);
	canvasWebgl.addEventListener('webglcontextrestored', onContextRestored, false);

	const desmontar = (): void => {
		if (desmontado) return;
		desmontado = true;
		canvasWebgl.removeEventListener('webglcontextlost', onContextLost, false);
		canvasWebgl.removeEventListener('webglcontextrestored', onContextRestored, false);
		delete root.dataset.tfPassport3d;

		if (internos) {
			descartarInternos(internos, !(contextoPerdido || palco.estaContextoPerdido()));
			internos = null;
		}

		if (parentOrig) parentOrig.add(passExterno);
		passExterno.position.copy(posOrig);
		passExterno.quaternion.copy(quatOrig);
		passExterno.scale.copy(scaleOrig);
		if (meshSimbolo) {
			meshSimbolo.position.copy(meshSimbPosOrig);
			meshSimbolo.rotation.copy(meshSimbRotOrig);
		}
		if (dobradica) {
			dobradica.rotation.y = dobradicaRotYOrig;
		}
		for (const [obj, vis] of visSalvas) {
			obj.visible = vis;
		}

		canvasWebgl.style.clipPath = '';
		canvasWebgl.style.zIndex = prevCanvasZ;
		if (!root.classList.contains('quarto-ativo') && !root.classList.contains('tf-em-passagem')) {
			canvasWebgl.style.opacity = '0';
		}
		const dprPalco =
			quarto.obterQualidade().dprAlvo || Math.min(Math.max(1, window.devicePixelRatio || 1), 3);
		const w = Math.max(1, window.innerWidth);
		const h = Math.max(1, window.innerHeight);
		const fw = Math.floor(w * dprPalco);
		const fh = Math.floor(h * dprPalco);
		palco.renderer.setPixelRatio(dprPalco);
		palco.renderer.setSize(w, h, false);
		palco.renderer.setViewport(0, 0, (fw + 1e-3) / dprPalco, (fh + 1e-3) / dprPalco);
		palco.renderer.setScissor(0, 0, (fw + 1e-3) / dprPalco, (fh + 1e-3) / dprPalco);
		cam.aspect = Math.max(0.25, w / h);
		cam.updateProjectionMatrix();
	};

	return { atualizar, desmontar };
}
