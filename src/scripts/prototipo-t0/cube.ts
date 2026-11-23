import * as THREE from 'three';

export const WALL_THICKNESS = 0.13;

export const COLORS = {
	wOuter: 0x171717,
	rOuter: 0xcd9016,
	roomFace: 0xebeae6,
	white: 0xffffff,
	edge: 0x171717,
	background: 0xfafaf8,
} as const;

interface Point2D {
	x: number;
	z: number;
}

interface WallMaterials {
	outer: THREE.MeshBasicMaterial;
	inner: THREE.MeshBasicMaterial;
	top: THREE.MeshBasicMaterial;
	bottom: THREE.MeshBasicMaterial;
	end: THREE.MeshBasicMaterial;
}

function makeFlatMaterial(color: number): THREE.MeshBasicMaterial {
	return new THREE.MeshBasicMaterial({
		color,
		polygonOffset: true,
		polygonOffsetFactor: 1,
		polygonOffsetUnits: 1,
	});
}

/**
 * Builds a 1-unit-tall mitered wall prism from 4 XZ points ordered CCW when viewed from +Y.
 * Face groups: 0=outer (p0->p1), 1=rightEnd (p1->p2), 2=inner (p2->p3),
 *              3=leftEnd (p3->p0), 4=top (+Y), 5=bottom (-Y).
 */
function createMiteredWall(
	pts: readonly [Point2D, Point2D, Point2D, Point2D],
	mats: WallMaterials,
	edgeMaterial: THREE.LineBasicMaterial,
): THREE.Group {
	const [p0, p1, p2, p3] = pts;
	const y0 = -0.5;
	const y1 = 0.5;

	const positions: number[] = [];
	const pushQuad = (
		ax: number, ay: number, az: number,
		bx: number, by: number, bz: number,
		cx: number, cy: number, cz: number,
		dx: number, dy: number, dz: number,
	): void => {
		positions.push(
			ax, ay, az, bx, by, bz, cx, cy, cz,
			ax, ay, az, cx, cy, cz, dx, dy, dz,
		);
	};

	const pushSide = (a: Point2D, b: Point2D): void => {
		pushQuad(
			a.x, y0, a.z,
			b.x, y0, b.z,
			b.x, y1, b.z,
			a.x, y1, a.z,
		);
	};

	// 0: outer, 1: rightEnd, 2: inner, 3: leftEnd
	pushSide(p0, p1);
	pushSide(p1, p2);
	pushSide(p2, p3);
	pushSide(p3, p0);

	// 4: top (+Y)
	pushQuad(
		p0.x, y1, p0.z,
		p1.x, y1, p1.z,
		p2.x, y1, p2.z,
		p3.x, y1, p3.z,
	);

	// 5: bottom (-Y)
	pushQuad(
		p0.x, y0, p0.z,
		p3.x, y0, p3.z,
		p2.x, y0, p2.z,
		p1.x, y0, p1.z,
	);

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
	geometry.computeVertexNormals();

	for (let i = 0; i < 6; i++) {
		geometry.addGroup(i * 6, 6, i);
	}

	const materialList: THREE.MeshBasicMaterial[] = [
		mats.outer,
		mats.end,
		mats.inner,
		mats.end,
		mats.top,
		mats.bottom,
	];

	const mesh = new THREE.Mesh(geometry, materialList);
	const edges = new THREE.EdgesGeometry(geometry, 1);
	const outline = new THREE.LineSegments(edges, edgeMaterial);

	const group = new THREE.Group();
	group.add(mesh);
	group.add(outline);
	return group;
}

export interface CubeRig {
	root: THREE.Group;
	squashPivot: THREE.Group;
	pieceW: THREE.Group;
	pieceR: THREE.Group;
	pieceWhiteRoom: THREE.Group;
}

export function createCubeRig(): CubeRig {
	const t = WALL_THICKNESS;
	const half = 0.5;
	const inner = half - t;

	const matWOuter = makeFlatMaterial(COLORS.wOuter);
	const matROuter = makeFlatMaterial(COLORS.rOuter);
	const matRoom = makeFlatMaterial(COLORS.roomFace);
	const matWhite = makeFlatMaterial(COLORS.white);
	const edgeMat = new THREE.LineBasicMaterial({ color: COLORS.edge });

	// W: front-left wall (outer face at z = +0.5)
	const pieceW = createMiteredWall(
		[
			{ x: -half, z: half },
			{ x: half, z: half },
			{ x: inner, z: inner },
			{ x: -inner, z: inner },
		],
		{
			outer: matWOuter,
			inner: matRoom,
			top: matWhite,
			bottom: matWhite,
			end: matWhite,
		},
		edgeMat,
	);
	pieceW.name = 'piece-W';

	// R: front-right wall (outer face at x = +0.5)
	const pieceR = createMiteredWall(
		[
			{ x: half, z: half },
			{ x: half, z: -half },
			{ x: inner, z: -inner },
			{ x: inner, z: inner },
		],
		{
			outer: matROuter,
			inner: matRoom,
			top: matWhite,
			bottom: matWhite,
			end: matWhite,
		},
		edgeMat,
	);
	pieceR.name = 'piece-R';

	// Quarto branco: back-right wall (z = -0.5) + back-left wall (x = -0.5)
	const backRight = createMiteredWall(
		[
			{ x: half, z: -half },
			{ x: -half, z: -half },
			{ x: -inner, z: -inner },
			{ x: inner, z: -inner },
		],
		{
			outer: matRoom,
			inner: matRoom,
			top: matWhite,
			bottom: matWhite,
			end: matWhite,
		},
		edgeMat,
	);

	const backLeft = createMiteredWall(
		[
			{ x: -half, z: -half },
			{ x: -half, z: half },
			{ x: -inner, z: inner },
			{ x: -inner, z: -inner },
		],
		{
			outer: matRoom,
			inner: matRoom,
			top: matWhite,
			bottom: matWhite,
			end: matWhite,
		},
		edgeMat,
	);

	const pieceWhiteRoom = new THREE.Group();
	pieceWhiteRoom.name = 'piece-white-room';
	pieceWhiteRoom.add(backRight);
	pieceWhiteRoom.add(backLeft);

	// Anchor squash at the bottom of the cube (y = -0.5) so impact compresses downward cleanly.
	const squashPivot = new THREE.Group();
	squashPivot.position.y = -half;

	const piecesHolder = new THREE.Group();
	piecesHolder.position.y = half;
	piecesHolder.add(pieceW);
	piecesHolder.add(pieceR);
	piecesHolder.add(pieceWhiteRoom);

	squashPivot.add(piecesHolder);

	const root = new THREE.Group();
	root.add(squashPivot);

	return {
		root,
		squashPivot,
		pieceW,
		pieceR,
		pieceWhiteRoom,
	};
}
