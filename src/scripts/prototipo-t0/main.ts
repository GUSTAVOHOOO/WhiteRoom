import gsap from 'gsap';
import * as THREE from 'three';
import { createConstructionLines } from './construction-lines';
import { createCubeRig } from './cube';

const TOTAL_DURATION = 2.8;
const SHRINK_START = 2.3;
const SKIP_SHRINK_DURATION = 0.3;

const AZIMUTH_RAD = THREE.MathUtils.degToRad(45);
const ELEVATION_RAD = THREE.MathUtils.degToRad(33);
const CAMERA_DISTANCE = 10;

// Projected vertical span of a unit cube [-0.5, 0.5]^3 at az=45deg, el=33deg
const CUBE_PROJ_HEIGHT = Math.cos(ELEVATION_RAD) + Math.SQRT2 * Math.sin(ELEVATION_RAD);
const CUBE_VIEWPORT_RATIO = 0.55;

interface LayoutMetrics {
	halfW: number;
	halfH: number;
	wStart: THREE.Vector3;
	wOvershoot: THREE.Vector3;
	rStart: THREE.Vector3;
	rOvershoot: THREE.Vector3;
	roomStartY: number;
	dockPosition: THREE.Vector3;
	dockScale: number;
}

function getRequiredElement<T extends HTMLElement>(id: string): T {
	const el = document.getElementById(id);
	if (!el) {
		throw new Error(`Elemento #${id} não encontrado.`);
	}
	return el as T;
}

function init(): void {
	const canvas = getRequiredElement<HTMLCanvasElement>('splash-canvas');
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

	// Renderer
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

	// Rig
	const cube = createCubeRig();
	const lines = createConstructionLines();
	scene.add(lines.group);
	scene.add(cube.root);

	const animState = {
		asterisk: 0,
		rays: 0,
		linesOpacity: 1,
		bgOpacity: 1,
		canvasOpacity: 1,
	};

	let currentSpeed = 1;
	let isSkipping = false;
	let isScrubbing = false;
	let timeline: gsap.core.Timeline | null = null;

	const computeLayout = (): LayoutMetrics => {
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const minDim = Math.min(vw, vh);

		const pixelsPerUnit = (CUBE_VIEWPORT_RATIO * minDim) / CUBE_PROJ_HEIGHT;
		const halfW = vw / 2 / pixelsPerUnit;
		const halfH = vh / 2 / pixelsPerUnit;

		camera.left = -halfW;
		camera.right = halfW;
		camera.top = halfH;
		camera.bottom = -halfH;
		camera.updateProjectionMatrix();

		renderer.setSize(vw, vh, false);

		// Off-screen start positions (guaranteed outside viewport in portrait & landscape)
		const wStart = new THREE.Vector3()
			.addScaledVector(camRight, -(halfW * 0.85 + 1.15))
			.addScaledVector(camUp, -(halfH + 1.15));

		const rStart = new THREE.Vector3()
			.addScaledVector(camRight, halfW * 0.85 + 1.15)
			.addScaledVector(camUp, -(halfH + 1.15));

		// ~2% overshoot along each piece's entry direction
		const wOvershoot = wStart.clone().negate().normalize().multiplyScalar(0.025);
		const rOvershoot = rStart.clone().negate().normalize().multiplyScalar(0.025);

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
			halfW,
			halfH,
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
		lines.setAsteriskProgress(animState.asterisk);
		lines.setRaysProgress(animState.rays);
		lines.setOpacity(animState.linesOpacity);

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
		animState.asterisk = 0;
		animState.rays = 0;
		animState.linesOpacity = 1;
		animState.bgOpacity = 1;
		animState.canvasOpacity = 1;

		cube.root.position.set(0, 0, 0);
		cube.root.scale.set(1, 1, 1);
		cube.squashPivot.scale.set(1, 1, 1);

		cube.pieceW.position.copy(m.wStart);
		cube.pieceR.position.copy(m.rStart);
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

		// 0.0 - 0.3 s: Vertex asterisks appear and construction lines grow outward
		tl.to(
			animState,
			{
				asterisk: 1,
				duration: 0.14,
				ease: 'power2.out',
			},
			0,
		);
		tl.to(
			animState,
			{
				rays: 1,
				duration: 0.3,
				ease: 'power2.out',
			},
			0,
		);

		// 0.3 - 0.9 s: W enters from bottom-left on a slight diagonal + short ~2% settle
		tl.to(
			cube.pieceW.position,
			{
				x: m.wOvershoot.x,
				y: m.wOvershoot.y,
				z: m.wOvershoot.z,
				duration: 0.48,
				ease: 'power2.out',
			},
			0.3,
		);
		tl.to(
			cube.pieceW.position,
			{
				x: 0,
				y: 0,
				z: 0,
				duration: 0.12,
				ease: 'power1.inOut',
			},
			0.78,
		);

		// R enters from bottom-right, arriving ~0.15 s after W + short ~2% settle
		tl.to(
			cube.pieceR.position,
			{
				x: m.rOvershoot.x,
				y: m.rOvershoot.y,
				z: m.rOvershoot.z,
				duration: 0.48,
				ease: 'power2.out',
			},
			0.45,
		);
		tl.to(
			cube.pieceR.position,
			{
				x: 0,
				y: 0,
				z: 0,
				duration: 0.12,
				ease: 'power1.inOut',
			},
			0.93,
		);

		// 1.5 - 2.0 s: White room descends straight from above + 3% vertical squash & 120 ms rebound
		tl.to(
			cube.pieceWhiteRoom.position,
			{
				y: 0,
				duration: 0.38,
				ease: 'power1.inOut',
			},
			1.5,
		);
		tl.to(
			cube.squashPivot.scale,
			{
				y: 0.97,
				duration: 0.05,
				ease: 'power2.out',
			},
			1.88,
		);
		tl.to(
			cube.squashPivot.scale,
			{
				y: 1,
				duration: 0.12,
				ease: 'power2.out',
			},
			1.93,
		);

		// 2.0 - 2.3 s: Complete cube holds still

		// 2.3 - 2.8 s: Straight-line shrink to 40px header placeholder, fade lines & splash bg
		tl.to(
			cube.root.position,
			{
				x: m.dockPosition.x,
				y: m.dockPosition.y,
				z: m.dockPosition.z,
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
			2.35,
		);
		tl.to(
			animState,
			{
				canvasOpacity: 0,
				duration: 0.08,
				ease: 'none',
			},
			2.72,
		);

		// Guarantee exact 2.8 s total duration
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
