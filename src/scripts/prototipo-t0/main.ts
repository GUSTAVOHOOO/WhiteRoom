import gsap from 'gsap';
import * as THREE from 'three';
import { createConstructionLinesSvg } from './construction-lines';
import { createCubeRig } from './cube';

const TOTAL_DURATION = 3.1;
const SHRINK_START = 2.6;
const SKIP_SHRINK_DURATION = 0.3;

const AZIMUTH_RAD = THREE.MathUtils.degToRad(45);
const ELEVATION_RAD = THREE.MathUtils.degToRad(33);
const CAMERA_DISTANCE = 10;

// Projected vertical span of a unit cube [-0.5, 0.5]^3 at az=45deg, el=33deg
const CUBE_PROJ_HEIGHT = Math.cos(ELEVATION_RAD) + Math.SQRT2 * Math.sin(ELEVATION_RAD);
const CUBE_VIEWPORT_RATIO = 0.55;

interface LayoutMetrics {
	vw: number;
	vh: number;
	pixelsPerUnit: number;
	wStart: THREE.Vector3;
	wOvershoot: THREE.Vector3;
	rStart: THREE.Vector3;
	rOvershoot: THREE.Vector3;
	roomStartY: number;
	dockPosition: THREE.Vector3;
	dockScale: number;
}

function getRequiredElement<T extends Element>(id: string): T {
	const el = document.getElementById(id);
	if (!el) {
		throw new Error(`Elemento #${id} não encontrado.`);
	}
	return el as unknown as T;
}

function init(): void {
	const canvas = getRequiredElement<HTMLCanvasElement>('splash-canvas');
	const constructionSvgEl = getRequiredElement<SVGSVGElement>('construction-svg');
	const splashBg = getRequiredElement<HTMLDivElement>('splash-bg');
	const logoPlaceholder = getRequiredElement<HTMLDivElement>('logo-placeholder');
	const controlsPanel = getRequiredElement<HTMLDivElement>('proto-controls');
	const btnReplay = getRequiredElement<HTMLButtonElement>('btn-replay');
	const btnToggle = getRequiredElement<HTMLButtonElement>('btn-toggle');
	const timeSlider = getRequiredElement<HTMLInputElement>('time-slider');
	const timeReadout = getRequiredElement<HTMLSpanElement>('time-readout');
	const speedButtons = Array.from(
		controlsPanel.querySelectorAll<HTMLButtonElement>('[data-speed]'),
	);

	// Renderer with antialiasing and capped HiDPI pixel ratio
	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		alpha: true,
		powerPreference: 'high-performance',
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.setClearColor(0x000000, 0);

	// Scene & fixed orthographic camera (never moves)
	const scene = new THREE.Scene();
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
	camera.position.set(
		CAMERA_DISTANCE * Math.cos(ELEVATION_RAD) * Math.sin(AZIMUTH_RAD),
		CAMERA_DISTANCE * Math.sin(ELEVATION_RAD),
		CAMERA_DISTANCE * Math.cos(ELEVATION_RAD) * Math.cos(AZIMUTH_RAD),
	);
	camera.lookAt(0, 0, 0);
	camera.updateMatrixWorld(true);

	// Camera screen-space basis vectors in world coordinates
	const camRight = new THREE.Vector3();
	const camUp = new THREE.Vector3();
	const camForward = new THREE.Vector3();
	camera.matrixWorld.extractBasis(camRight, camUp, camForward);

	// 3D Cube rig + SVG construction lines overlay
	const cube = createCubeRig();
	scene.add(cube.root);
	const linesSvg = createConstructionLinesSvg(constructionSvgEl);

	const animState = {
		linesProgress: 0,
		linesOpacity: 1,
		linesPulse: 1,
		bgOpacity: 1,
		canvasOpacity: 1,
		shakeX: 0,
		shakeY: 0,
		dockX: 0,
		dockY: 0,
		dockZ: 0,
	};

	let currentSpeed = 1;
	let isSkipping = false;
	let isScrubbing = false;
	let timeline: gsap.core.Timeline | null = null;
	let currentPixelsPerUnit = 250;

	const computeLayout = (): LayoutMetrics => {
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const minDim = Math.min(vw, vh);

		const pixelsPerUnit = (CUBE_VIEWPORT_RATIO * minDim) / CUBE_PROJ_HEIGHT;
		currentPixelsPerUnit = pixelsPerUnit;

		const halfW = vw / 2 / pixelsPerUnit;
		const halfH = vh / 2 / pixelsPerUnit;

		camera.left = -halfW;
		camera.right = halfW;
		camera.top = halfH;
		camera.bottom = -halfH;
		camera.updateProjectionMatrix();

		renderer.setSize(vw, vh, false);
		linesSvg.updateProjection(camera, vw, vh);

		// Off-screen start positions (guaranteed outside viewport in portrait & landscape)
		const wStart = new THREE.Vector3()
			.addScaledVector(camRight, -(halfW * 0.85 + 1.15))
			.addScaledVector(camUp, -(halfH + 1.15));

		const rStart = new THREE.Vector3()
			.addScaledVector(camRight, halfW * 0.85 + 1.15)
			.addScaledVector(camUp, -(halfH + 1.15));

		// ~5% aggressive overshoot past dock along each piece's entry direction
		const wOvershoot = wStart.clone().negate().normalize().multiplyScalar(0.055);
		const rOvershoot = rStart.clone().negate().normalize().multiplyScalar(0.055);

		// White room starts strictly above the top of the frustum along world +Y
		const roomStartY = (halfH + 0.95) / Math.cos(ELEVATION_RAD);

		// Header placeholder target position & scale
		const rect = logoPlaceholder.getBoundingClientRect();
		const targetCenterX = rect.left + rect.width / 2;
		const targetCenterY = rect.top + rect.height / 2;
		const dxPx = targetCenterX - vw / 2;
		const dyPx = -(targetCenterY - vh / 2);

		const dockPosition = new THREE.Vector3()
			.addScaledVector(camRight, dxPx / pixelsPerUnit)
			.addScaledVector(camUp, dyPx / pixelsPerUnit);

		const dockScale = rect.height / (CUBE_PROJ_HEIGHT * pixelsPerUnit);

		return {
			vw,
			vh,
			pixelsPerUnit,
			wStart,
			wOvershoot,
			rStart,
			rOvershoot,
			roomStartY,
			dockPosition,
			dockScale,
		};
	};

	const syncVisuals = (): void => {
		linesSvg.setProgress(animState.linesProgress);
		linesSvg.setOpacity(animState.linesOpacity);
		linesSvg.setPulseScale(animState.linesPulse);

		// Combine dock translation + short damped screen-space shake (cube only, camera never moves)
		const shakeWorldX = animState.shakeX / currentPixelsPerUnit;
		const shakeWorldY = animState.shakeY / currentPixelsPerUnit;
		cube.root.position
			.set(animState.dockX, animState.dockY, animState.dockZ)
			.addScaledVector(camRight, shakeWorldX)
			.addScaledVector(camUp, shakeWorldY);

		splashBg.style.opacity = String(animState.bgOpacity);
		splashBg.style.pointerEvents = animState.bgOpacity > 0.01 ? 'auto' : 'none';

		canvas.style.opacity = String(animState.canvasOpacity);
		canvas.style.visibility = animState.canvasOpacity > 0.005 ? 'visible' : 'hidden';

		renderer.render(scene, camera);
	};

	const syncUI = (): void => {
		if (!timeline) return;
		const t = timeline.time();
		if (!isScrubbing) {
			timeSlider.value = t.toFixed(2);
		}
		timeReadout.textContent = `${t.toFixed(2).replace('.', ',')} s`;
		btnToggle.textContent = timeline.paused() ? 'Continuar' : 'Pausar';
	};

	const buildTimeline = (preserveTime = 0, preservePaused = false): void => {
		if (timeline) {
			timeline.kill();
		}

		const m = computeLayout();

		// Reset initial pose before building timeline
		animState.linesProgress = 0;
		animState.linesOpacity = 1;
		animState.linesPulse = 1;
		animState.bgOpacity = 1;
		animState.canvasOpacity = 1;
		animState.shakeX = 0;
		animState.shakeY = 0;
		animState.dockX = 0;
		animState.dockY = 0;
		animState.dockZ = 0;

		cube.root.position.set(0, 0, 0);
		cube.root.scale.set(1, 1, 1);
		cube.squashPivot.scale.set(1, 1, 1);

		cube.pieceW.position.copy(m.wStart);
		cube.pieceW.scale.set(1, 1, 1);

		cube.pieceR.position.copy(m.rStart);
		cube.pieceR.scale.set(1, 1, 1);

		cube.pieceWhiteRoom.position.set(0, m.roomStartY, 0);

		const tl = gsap.timeline({
			paused: true,
			onUpdate: () => {
				syncVisuals();
				syncUI();
			},
			onComplete: () => {
				if (isSkipping) {
					isSkipping = false;
					tl.timeScale(currentSpeed);
				}
				syncVisuals();
				syncUI();
			},
		});

		// 0.00 - 0.30 s: Construction lines & asterisks draw in via stroke-dashoffset
		tl.to(
			animState,
			{
				linesProgress: 1,
				duration: 0.3,
				ease: 'power2.out',
			},
			0,
		);

		// 0.30 - 0.70 s: W accelerates hard from bottom-left and slams into the front corner
		tl.to(
			cube.pieceW.position,
			{
				x: m.wOvershoot.x,
				y: m.wOvershoot.y,
				z: m.wOvershoot.z,
				duration: 0.4,
				ease: 'power4.in',
			},
			0.3,
		);
		// W impact rebound (~180 ms) + ~6% impact squash
		tl.to(
			cube.pieceW.position,
			{
				x: 0,
				y: 0,
				z: 0,
				duration: 0.18,
				ease: 'back.out(2.8)',
			},
			0.7,
		);
		tl.to(
			cube.pieceW.scale,
			{
				x: 0.94,
				y: 0.96,
				z: 1.04,
				duration: 0.035,
				ease: 'power2.out',
			},
			0.7,
		);
		tl.to(
			cube.pieceW.scale,
			{
				x: 1,
				y: 1,
				z: 1,
				duration: 0.145,
				ease: 'back.out(2.4)',
			},
			0.735,
		);

		// 0.85 - 1.25 s: R accelerates hard from bottom-right AFTER W has settled
		tl.to(
			cube.pieceR.position,
			{
				x: m.rOvershoot.x,
				y: m.rOvershoot.y,
				z: m.rOvershoot.z,
				duration: 0.4,
				ease: 'power4.in',
			},
			0.85,
		);
		// R impact rebound (~180 ms) + ~6% impact squash
		tl.to(
			cube.pieceR.position,
			{
				x: 0,
				y: 0,
				z: 0,
				duration: 0.18,
				ease: 'back.out(2.8)',
			},
			1.25,
		);
		tl.to(
			cube.pieceR.scale,
			{
				x: 1.04,
				y: 0.96,
				z: 0.94,
				duration: 0.035,
				ease: 'power2.out',
			},
			1.25,
		);
		tl.to(
			cube.pieceR.scale,
			{
				x: 1,
				y: 1,
				z: 1,
				duration: 0.145,
				ease: 'back.out(2.4)',
			},
			1.285,
		);

		// 1.60 - 1.90 s: White room drops like a heavy weight (power4.in, 0.30 s)
		tl.to(
			cube.pieceWhiteRoom.position,
			{
				y: 0,
				duration: 0.3,
				ease: 'power4.in',
			},
			1.6,
		);

		// 1.90 s impact: 7% vertical squash anchored at base + elastic rebound (~250 ms)
		tl.to(
			cube.squashPivot.scale,
			{
				x: 1.03,
				y: 0.93,
				z: 1.03,
				duration: 0.04,
				ease: 'power2.out',
			},
			1.9,
		);
		tl.to(
			cube.squashPivot.scale,
			{
				x: 1,
				y: 1,
				z: 1,
				duration: 0.25,
				ease: 'elastic.out(1, 0.4)',
			},
			1.94,
		);

		// 1.90 - 2.05 s: Short damped cube shake (2-3 px, ~150 ms, camera stays fixed)
		tl.to(animState, { shakeX: 2.5, shakeY: -3.0, duration: 0.025, ease: 'none' }, 1.9);
		tl.to(animState, { shakeX: -2.2, shakeY: 2.0, duration: 0.03, ease: 'none' }, 1.925);
		tl.to(animState, { shakeX: 1.4, shakeY: -1.3, duration: 0.03, ease: 'none' }, 1.955);
		tl.to(animState, { shakeX: -0.7, shakeY: 0.6, duration: 0.03, ease: 'none' }, 1.985);
		tl.to(animState, { shakeX: 0, shakeY: 0, duration: 0.035, ease: 'power2.out' }, 2.015);

		// 1.90 - 2.12 s: Subtle pulse of the SVG construction lines on impact
		tl.to(animState, { linesPulse: 1.032, duration: 0.045, ease: 'power2.out' }, 1.9);
		tl.to(animState, { linesPulse: 1, duration: 0.175, ease: 'power2.out' }, 1.945);

		// 2.20 - 2.60 s: Complete cube holds still

		// 2.60 - 3.10 s: Straight-line shrink to 40px header placeholder, fade lines & splash bg
		tl.to(
			animState,
			{
				dockX: m.dockPosition.x,
				dockY: m.dockPosition.y,
				dockZ: m.dockPosition.z,
				duration: 0.5,
				ease: 'power3.inOut',
			},
			SHRINK_START,
		);
		tl.to(
			cube.root.scale,
			{
				x: m.dockScale,
				y: m.dockScale,
				z: m.dockScale,
				duration: 0.5,
				ease: 'power3.inOut',
			},
			SHRINK_START,
		);
		tl.to(
			animState,
			{
				linesOpacity: 0,
				duration: 0.28,
				ease: 'power2.out',
			},
			SHRINK_START,
		);
		tl.to(
			animState,
			{
				bgOpacity: 0,
				duration: 0.38,
				ease: 'power2.inOut',
			},
			SHRINK_START + 0.05,
		);
		tl.to(
			animState,
			{
				canvasOpacity: 0,
				duration: 0.08,
				ease: 'none',
			},
			TOTAL_DURATION - 0.08,
		);

		// Guarantee exact 3.10 s total duration
		tl.set({}, {}, TOTAL_DURATION);

		timeline = tl;
		tl.timeScale(isSkipping ? (TOTAL_DURATION - SHRINK_START) / SKIP_SHRINK_DURATION : currentSpeed);
		tl.time(preserveTime);
		if (!preservePaused && preserveTime < TOTAL_DURATION) {
			tl.play();
		}
		syncVisuals();
		syncUI();
	};

	const skipToShrink = (): void => {
		if (!timeline) return;
		if (timeline.time() >= TOTAL_DURATION - 0.01) return;

		isSkipping = true;
		const fastScale = (TOTAL_DURATION - SHRINK_START) / SKIP_SHRINK_DURATION;
		timeline.timeScale(fastScale);
		if (timeline.time() < SHRINK_START) {
			timeline.time(SHRINK_START);
		}
		timeline.play();
		syncUI();
	};

	const updateSpeedButtons = (): void => {
		for (const btn of speedButtons) {
			const val = Number(btn.dataset.speed);
			const active = Math.abs(val - currentSpeed) < 0.001;
			btn.setAttribute('aria-pressed', String(active));
			btn.classList.toggle('bg-[#171717]', active);
			btn.classList.toggle('text-[#FAFAF8]', active);
			btn.classList.toggle('bg-[#EBEAE6]', !active);
			btn.classList.toggle('text-[#171717]', !active);
		}
	};

	// Controls events
	btnReplay.addEventListener('click', () => {
		if (!timeline) return;
		isSkipping = false;
		timeline.timeScale(currentSpeed);
		timeline.restart();
		syncUI();
	});

	btnToggle.addEventListener('click', () => {
		if (!timeline) return;
		if (timeline.time() >= TOTAL_DURATION - 0.005) {
			isSkipping = false;
			timeline.timeScale(currentSpeed);
			timeline.restart();
		} else if (timeline.paused()) {
			timeline.play();
		} else {
			timeline.pause();
		}
		syncUI();
	});

	timeSlider.addEventListener('pointerdown', () => {
		isScrubbing = true;
		if (timeline) {
			isSkipping = false;
			timeline.timeScale(currentSpeed);
			timeline.pause();
		}
	});

	timeSlider.addEventListener('input', () => {
		if (!timeline) return;
		isSkipping = false;
		timeline.timeScale(currentSpeed);
		timeline.pause();
		timeline.time(Number(timeSlider.value));
		syncVisuals();
		syncUI();
	});

	timeSlider.addEventListener('pointerup', () => {
		isScrubbing = false;
	});

	for (const btn of speedButtons) {
		btn.addEventListener('click', () => {
			const val = Number(btn.dataset.speed);
			if (!Number.isFinite(val) || val <= 0) return;
			currentSpeed = val;
			isSkipping = false;
			if (timeline) {
				timeline.timeScale(currentSpeed);
			}
			updateSpeedButtons();
		});
	}

	// Skip on click/tap outside the controls panel
	window.addEventListener('pointerdown', (event: PointerEvent) => {
		const target = event.target;
		if (target instanceof Node && controlsPanel.contains(target)) {
			return;
		}
		skipToShrink();
	});

	// Skip on Escape / Enter / Space
	window.addEventListener('keydown', (event: KeyboardEvent) => {
		if (event.key !== 'Escape' && event.key !== 'Enter' && event.key !== ' ') {
			return;
		}
		const active = document.activeElement;
		if (
			event.key !== 'Escape' &&
			active instanceof HTMLElement &&
			controlsPanel.contains(active)
		) {
			return;
		}
		event.preventDefault();
		skipToShrink();
	});

	// Responsive resize without breaking animation state
	let resizeRaf = 0;
	window.addEventListener('resize', () => {
		cancelAnimationFrame(resizeRaf);
		resizeRaf = requestAnimationFrame(() => {
			const t = timeline ? timeline.time() : 0;
			const paused = timeline ? timeline.paused() : false;
			buildTimeline(t, paused);
		});
	});

	updateSpeedButtons();
	buildTimeline(0, false);
}

init();
