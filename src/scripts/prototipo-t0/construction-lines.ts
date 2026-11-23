import * as THREE from 'three';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LINE_COLOR = '#B9B8B4';
const EXT = 0.24;
const TICK_IN = 0.06;

interface Line3DDef {
	a: THREE.Vector3;
	b: THREE.Vector3;
}

/**
 * 12 non-overlapping continuous lines:
 * - 6 silhouette edges prolonged past both outer vertices
 * - 6 third-axis strokes passing through each of the 6 outer vertices
 * No two lines are collinear, so every stroke is a single <line> with zero overlap.
 */
const LINE_DEFS: readonly Line3DDef[] = [
	// 6 prolonged silhouette edges
	{
		// Top-left-back (Z axis)
		a: new THREE.Vector3(-0.5, 0.5, -0.5 - EXT),
		b: new THREE.Vector3(-0.5, 0.5, 0.5 + EXT),
	},
	{
		// Top-right-back (X axis)
		a: new THREE.Vector3(-0.5 - EXT, 0.5, -0.5),
		b: new THREE.Vector3(0.5 + EXT, 0.5, -0.5),
	},
	{
		// Left vertical (Y axis)
		a: new THREE.Vector3(-0.5, -0.5 - EXT, 0.5),
		b: new THREE.Vector3(-0.5, 0.5 + EXT, 0.5),
	},
	{
		// Right vertical (Y axis)
		a: new THREE.Vector3(0.5, -0.5 - EXT, -0.5),
		b: new THREE.Vector3(0.5, 0.5 + EXT, -0.5),
	},
	{
		// Bottom-left floor (X axis)
		a: new THREE.Vector3(-0.5 - EXT, -0.5, 0.5),
		b: new THREE.Vector3(0.5 + EXT, -0.5, 0.5),
	},
	{
		// Bottom-right floor (Z axis)
		a: new THREE.Vector3(0.5, -0.5, -0.5 - EXT),
		b: new THREE.Vector3(0.5, -0.5, 0.5 + EXT),
	},

	// 6 third-axis asterisk strokes (one per outer vertex, growing outward from vertex)
	{
		// Top-back vertex (-0.5, 0.5, -0.5): +Y axis
		a: new THREE.Vector3(-0.5, 0.5 - TICK_IN, -0.5),
		b: new THREE.Vector3(-0.5, 0.5 + EXT, -0.5),
	},
	{
		// Bottom-front vertex (0.5, -0.5, 0.5): -Y axis
		a: new THREE.Vector3(0.5, -0.5 + TICK_IN, 0.5),
		b: new THREE.Vector3(0.5, -0.5 - EXT, 0.5),
	},
	{
		// Top-left vertex (-0.5, 0.5, 0.5): -X axis
		a: new THREE.Vector3(-0.5 + TICK_IN, 0.5, 0.5),
		b: new THREE.Vector3(-0.5 - EXT, 0.5, 0.5),
	},
	{
		// Top-right vertex (0.5, 0.5, -0.5): -Z axis
		a: new THREE.Vector3(0.5, 0.5, -0.5 + TICK_IN),
		b: new THREE.Vector3(0.5, 0.5, -0.5 - EXT),
	},
	{
		// Bottom-left vertex (-0.5, -0.5, 0.5): +Z axis
		a: new THREE.Vector3(-0.5, -0.5, 0.5 - TICK_IN),
		b: new THREE.Vector3(-0.5, -0.5, 0.5 + EXT),
	},
	{
		// Bottom-right vertex (0.5, -0.5, -0.5): +X axis
		a: new THREE.Vector3(0.5 - TICK_IN, -0.5, -0.5),
		b: new THREE.Vector3(0.5 + EXT, -0.5, -0.5),
	},
];

export interface ConstructionLinesSvg {
	updateProjection: (camera: THREE.Camera, width: number, height: number) => void;
	setProgress: (progress: number) => void;
	setOpacity: (alpha: number) => void;
	setPulseScale: (scale: number) => void;
}

export function createConstructionLinesSvg(svg: SVGSVGElement): ConstructionLinesSvg {
	svg.replaceChildren();
	svg.setAttribute('shape-rendering', 'geometricPrecision');

	const lines: SVGLineElement[] = [];
	const lengths: number[] = [];

	for (let i = 0; i < LINE_DEFS.length; i++) {
		const line = document.createElementNS(SVG_NS, 'line');
		line.setAttribute('stroke', LINE_COLOR);
		line.setAttribute('stroke-width', '1');
		line.setAttribute('vector-effect', 'non-scaling-stroke');
		line.setAttribute('stroke-linecap', 'butt');
		line.setAttribute('fill', 'none');
		svg.appendChild(line);
		lines.push(line);
		lengths.push(0);
	}

	const tmpA = new THREE.Vector3();
	const tmpB = new THREE.Vector3();
	let currentProgress = 0;

	const applyDash = (): void => {
		const p = Math.max(0, Math.min(1, currentProgress));
		const visible = p > 0.001;
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const len = lengths[i];
			line.style.visibility = visible ? 'visible' : 'hidden';
			line.setAttribute('stroke-dasharray', `${len.toFixed(2)}`);
			line.setAttribute('stroke-dashoffset', `${(len * (1 - p)).toFixed(2)}`);
		}
	};

	const updateProjection = (camera: THREE.Camera, width: number, height: number): void => {
		svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
		svg.setAttribute('width', String(width));
		svg.setAttribute('height', String(height));

		for (let i = 0; i < LINE_DEFS.length; i++) {
			const def = LINE_DEFS[i];
			tmpA.copy(def.a).project(camera);
			tmpB.copy(def.b).project(camera);

			const x1 = (tmpA.x * 0.5 + 0.5) * width;
			const y1 = (-tmpA.y * 0.5 + 0.5) * height;
			const x2 = (tmpB.x * 0.5 + 0.5) * width;
			const y2 = (-tmpB.y * 0.5 + 0.5) * height;

			const line = lines[i];
			line.setAttribute('x1', x1.toFixed(2));
			line.setAttribute('y1', y1.toFixed(2));
			line.setAttribute('x2', x2.toFixed(2));
			line.setAttribute('y2', y2.toFixed(2));

			lengths[i] = Math.hypot(x2 - x1, y2 - y1);
		}

		applyDash();
	};

	const setProgress = (progress: number): void => {
		currentProgress = progress;
		applyDash();
	};

	const setOpacity = (alpha: number): void => {
		const clamped = Math.max(0, Math.min(1, alpha));
		svg.style.opacity = String(clamped);
		svg.style.visibility = clamped > 0.005 ? 'visible' : 'hidden';
	};

	const setPulseScale = (scale: number): void => {
		svg.style.transform = Math.abs(scale - 1) < 0.0001 ? '' : `scale(${scale.toFixed(4)})`;
	};

	setProgress(0);
	setOpacity(1);

	return {
		updateProjection,
		setProgress,
		setOpacity,
		setPulseScale,
	};
}
