import * as THREE from 'three';

interface SegmentDef {
	origin: THREE.Vector3;
	delta: THREE.Vector3;
}

export interface ConstructionLinesRig {
	group: THREE.Group;
	setAsteriskProgress: (progress: number) => void;
	setRaysProgress: (progress: number) => void;
	setOpacity: (alpha: number) => void;
}

const OUTER_VERTICES: readonly [number, number, number][] = [
	[-0.5, 0.5, -0.5], // top-back
	[-0.5, 0.5, 0.5],  // top-left
	[0.5, 0.5, -0.5],  // top-right
	[-0.5, -0.5, 0.5], // bottom-left
	[0.5, -0.5, -0.5], // bottom-right
	[0.5, -0.5, 0.5],  // bottom-front
];

const ASTERISK_HALF_LEN = 0.055;
const OUTWARD_RAY_LEN = 0.24;
const BASE_OPACITY = 0.36;

export function createConstructionLines(): ConstructionLinesRig {
	const group = new THREE.Group();
	group.name = 'construction-lines';

	const material = new THREE.LineBasicMaterial({
		color: 0x171717,
		transparent: true,
		opacity: BASE_OPACITY,
		depthWrite: false,
	});

	// 1. Asterisks (3 crossed axis strokes at each visible outer vertex)
	const asteriskCenters: THREE.Vector3[] = [];
	const asteriskAxes: THREE.Vector3[] = [];

	for (const [vx, vy, vz] of OUTER_VERTICES) {
		const center = new THREE.Vector3(vx, vy, vz);
		asteriskCenters.push(center, center, center);
		asteriskAxes.push(
			new THREE.Vector3(ASTERISK_HALF_LEN, 0, 0),
			new THREE.Vector3(0, ASTERISK_HALF_LEN, 0),
			new THREE.Vector3(0, 0, ASTERISK_HALF_LEN),
		);
	}

	const asteriskPositions = new Float32Array(asteriskCenters.length * 6);
	const asteriskGeo = new THREE.BufferGeometry();
	const asteriskAttr = new THREE.BufferAttribute(asteriskPositions, 3);
	asteriskGeo.setAttribute('position', asteriskAttr);
	const asteriskMesh = new THREE.LineSegments(asteriskGeo, material);
	group.add(asteriskMesh);

	// 2. Growing construction lines: outward ticks from each outer vertex + floor edge lines
	const rayDefs: SegmentDef[] = [];

	for (const [vx, vy, vz] of OUTER_VERTICES) {
		const sx = Math.sign(vx);
		const sy = Math.sign(vy);
		const sz = Math.sign(vz);
		const origin = new THREE.Vector3(vx, vy, vz);

		rayDefs.push(
			{ origin, delta: new THREE.Vector3(sx * OUTWARD_RAY_LEN, 0, 0) },
			{ origin, delta: new THREE.Vector3(0, sy * OUTWARD_RAY_LEN, 0) },
			{ origin, delta: new THREE.Vector3(0, 0, sz * OUTWARD_RAY_LEN) },
		);
	}

	// Floor edges growing out from the bottom-front corner and bottom-left/right corners
	// so the floor guide lines meet cleanly along the cube base and extend outward.
	const floorBottomFront = new THREE.Vector3(0.5, -0.5, 0.5);
	const floorBottomLeft = new THREE.Vector3(-0.5, -0.5, 0.5);
	const floorBottomRight = new THREE.Vector3(0.5, -0.5, -0.5);

	rayDefs.push(
		// Front-left floor edge (grows from both ends to meet in the middle)
		{ origin: floorBottomFront, delta: new THREE.Vector3(-0.5, 0, 0) },
		{ origin: floorBottomLeft, delta: new THREE.Vector3(0.5, 0, 0) },
		// Front-right floor edge (grows from both ends to meet in the middle)
		{ origin: floorBottomFront, delta: new THREE.Vector3(0, 0, -0.5) },
		{ origin: floorBottomRight, delta: new THREE.Vector3(0, 0, 0.5) },
		// Subtle vertical silhouette guides growing from bottom-left and bottom-right
		{ origin: floorBottomLeft, delta: new THREE.Vector3(0, 0.5, 0) },
		{ origin: new THREE.Vector3(-0.5, 0.5, 0.5), delta: new THREE.Vector3(0, -0.5, 0) },
		{ origin: floorBottomRight, delta: new THREE.Vector3(0, 0.5, 0) },
		{ origin: new THREE.Vector3(0.5, 0.5, -0.5), delta: new THREE.Vector3(0, -0.5, 0) },
	);

	const rayPositions = new Float32Array(rayDefs.length * 6);
	const rayGeo = new THREE.BufferGeometry();
	const rayAttr = new THREE.BufferAttribute(rayPositions, 3);
	rayGeo.setAttribute('position', rayAttr);
	const rayMesh = new THREE.LineSegments(rayGeo, material);
	group.add(rayMesh);

	const setAsteriskProgress = (progress: number): void => {
		const p = Math.max(0, Math.min(1, progress));
		// Tiny dot (0.08) expanding into full asterisk (1.0)
		const scale = p <= 0 ? 0 : 0.08 + 0.92 * p;
		for (let i = 0; i < asteriskCenters.length; i++) {
			const c = asteriskCenters[i];
			const a = asteriskAxes[i];
			const base = i * 6;
			asteriskPositions[base] = c.x - a.x * scale;
			asteriskPositions[base + 1] = c.y - a.y * scale;
			asteriskPositions[base + 2] = c.z - a.z * scale;
			asteriskPositions[base + 3] = c.x + a.x * scale;
			asteriskPositions[base + 4] = c.y + a.y * scale;
			asteriskPositions[base + 5] = c.z + a.z * scale;
		}
		asteriskAttr.needsUpdate = true;
		asteriskMesh.visible = p > 0.001;
	};

	const setRaysProgress = (progress: number): void => {
		const p = Math.max(0, Math.min(1, progress));
		for (let i = 0; i < rayDefs.length; i++) {
			const { origin, delta } = rayDefs[i];
			const base = i * 6;
			rayPositions[base] = origin.x;
			rayPositions[base + 1] = origin.y;
			rayPositions[base + 2] = origin.z;
			rayPositions[base + 3] = origin.x + delta.x * p;
			rayPositions[base + 4] = origin.y + delta.y * p;
			rayPositions[base + 5] = origin.z + delta.z * p;
		}
		rayAttr.needsUpdate = true;
		rayMesh.visible = p > 0.001;
	};

	const setOpacity = (alpha: number): void => {
		const clamped = Math.max(0, Math.min(1, alpha));
		material.opacity = BASE_OPACITY * clamped;
		group.visible = clamped > 0.001;
	};

	setAsteriskProgress(0);
	setRaysProgress(0);

	return {
		group,
		setAsteriskProgress,
		setRaysProgress,
		setOpacity,
	};
}
