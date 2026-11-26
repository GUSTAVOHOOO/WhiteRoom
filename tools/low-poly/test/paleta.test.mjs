import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { oklchParaHex } from '../cor.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { analisarPaletaECores } from '../paleta.mjs';

function criarPaletaValida() {
  // 5 famílias x 3 degraus + acento + luz = 17 cores-base (<= 24)
  // ΔL = 0.09 (em 0.06..0.12), ΔH = 12° (em 6..20°), L em 0.34..0.86
  const defs = [
    { nome: 'oliva', L: 0.56, C: 0.09, h: 120 },
    { nome: 'pedra', L: 0.58, C: 0.03, h: 95 },
    { nome: 'terra', L: 0.48, C: 0.07, h: 55 },
    { nome: 'madeira', L: 0.52, C: 0.08, h: 68 },
    { nome: 'agua', L: 0.60, C: 0.08, h: 215 },
  ];
  return {
    familias: defs.map((d) => ({
      nome: d.nome,
      degraus: [
        oklchParaHex(d.L + 0.09, d.C, d.h - 12),
        oklchParaHex(d.L, d.C, d.h),
        oklchParaHex(d.L - 0.09, d.C, d.h + 12),
      ],
    })),
    acento: oklchParaHex(0.82, 0.14, 88),
    luz: '#fff4dc',
  };
}

test('paleta válida passa em contagem, famílias, degraus e luminosidade', () => {
  const paleta = criarPaletaValida();
  const geo = new THREE.BoxGeometry(0.4, 0.3, 0.2).toNonIndexed();
  const mat = new THREE.MeshStandardMaterial({
    color: paleta.familias[1].degraus[1],
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const geomInfo = analisarGeometria(mesh, { alturaH: 1.0 });
  const r = analisarPaletaECores(paleta, geomInfo, { categoria: 'fabricado' });

  assert.equal(r.contagem.status, 'PASS');
  assert.equal(r.contagem.totalCoresBase, 17);
  assert.equal(r.degraus.status, 'PASS');
  assert.equal(r.luminosidade.status, 'PASS');
  assert.equal(r.variacaoPorFace.status, 'PASS');
});

test('preto puro (#0f1012) sem exceção declarada reprova em luminosidade', () => {
  const paleta = criarPaletaValida();
  const geo = new THREE.BoxGeometry(0.4, 0.3, 0.2).toNonIndexed();
  const mat = new THREE.MeshStandardMaterial({
    color: '#0f1012',
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const geomInfo = analisarGeometria(mesh, { alturaH: 1.0 });
  const r = analisarPaletaECores(paleta, geomInfo, { categoria: 'fabricado' });

  assert.equal(r.luminosidade.status, 'FAIL');
  assert.ok(r.luminosidade.violacoes.length > 0);
});

test('preto puro com exceção declarada (fresta <= 3% em fabricado) passa em luminosidade e na Regra 9, mas 100% reprova', () => {
  const paleta = criarPaletaValida();
  const grupo = new THREE.Group();
  const corpo = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.3, 0.2).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: paleta.familias[1].degraus[1], flatShading: true }),
  );
  const fresta = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.02, 0.01).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: '#0f1012', flatShading: true }),
  );
  fresta.position.set(0, 0, 0.11);
  grupo.add(corpo, fresta);

  const rOk = analisarPaletaECores(paleta, analisarGeometria(grupo, { alturaH: 1.0 }), {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: '#0f1012', motivo: 'fresta' }],
  });
  assert.equal(rOk.luminosidade.status, 'PASS');
  assert.equal(rOk.variacaoPorFace.status, 'PASS');

  // 100% em fresta excede o teto de 3% de área -> FAIL em R11 e R9
  const meshCheio = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.3, 0.2).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: '#0f1012', flatShading: true }),
  );
  const rCheio = analisarPaletaECores(paleta, analisarGeometria(meshCheio, { alturaH: 1.0 }), {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: '#0f1012', motivo: 'fresta' }],
  });
  assert.equal(rCheio.luminosidade.status, 'FAIL');
  assert.equal(rCheio.variacaoPorFace.status, 'FAIL');
});

test('ruído de cor por triângulo isolado reprova na regra 9; grupos de 2–4 faces passam', () => {
  const paleta = criarPaletaValida();
  const baseL = 0.58, baseC = 0.03, baseH = 95;

  // Caso 1: cada triângulo do icosaedro (20 tris) com cor diferente -> ilhas de tamanho 1 -> FAIL
  const geoRuido = new THREE.IcosahedronGeometry(0.25, 0); // 20 tris não indexados
  const coresRuido = new Float32Array(20 * 3 * 3);
  const c = new THREE.Color();
  for (let t = 0; t < 20; t++) {
    const dL = ((t % 5) - 2) * 0.012;
    const dH = ((t * 7) % 11) - 5;
    c.set(oklchParaHex(baseL + dL, baseC, baseH + dH));
    for (let k = 0; k < 3; k++) {
      coresRuido[(t * 3 + k) * 3] = c.r;
      coresRuido[(t * 3 + k) * 3 + 1] = c.g;
      coresRuido[(t * 3 + k) * 3 + 2] = c.b;
    }
  }
  geoRuido.setAttribute('color', new THREE.BufferAttribute(coresRuido, 3));
  const meshRuido = new THREE.Mesh(
    geoRuido,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  );
  const geomRuido = analisarGeometria(meshRuido, { alturaH: 1.0 });
  const resRuido = analisarPaletaECores(paleta, geomRuido, { categoria: 'natureza' });
  assert.equal(resRuido.variacaoPorFace.status, 'FAIL', 'ruído por triângulo isolado deve reprovar');

  // Caso 2: agrupar faces vizinhas do icosaedro em grupos de 2-4 faces -> PASS
  const geoGrupo = new THREE.IcosahedronGeometry(0.25, 0);
  const geomTmp = analisarGeometria(
    new THREE.Mesh(geoGrupo, new THREE.MeshStandardMaterial({ flatShading: true })),
    { alturaH: 1.0 },
  );
  // BFS para formar grupos conexos de 2 a 4 facetas
  const grupoDe = new Array(geomTmp.facetas.length).fill(-1);
  let gid = 0;
  for (let i = 0; i < geomTmp.facetas.length; i++) {
    if (grupoDe[i] !== -1) continue;
    const fila = [i];
    grupoDe[i] = gid;
    let tam = 1;
    while (fila.length > 0 && tam < 3) {
      const atual = fila.shift();
      for (const viz of geomTmp.facetas[atual].vizinhos) {
        if (grupoDe[viz] === -1 && tam < 3) {
          grupoDe[viz] = gid;
          fila.push(viz);
          tam++;
          fila.push(viz);
        }
      }
    }
    // Se sobrou ilha de 1 face, fundir com um vizinho existente de tamanho < 4
    if (tam === 1) {
      const viz = geomTmp.facetas[i].vizinhos[0];
      grupoDe[i] = grupoDe[viz];
    } else {
      gid++;
    }
  }
  const variacoes = [
    { dL: 0.0, dH: 0 },
    { dL: 0.025, dH: -5 },
    { dL: -0.025, dH: 5 },
    { dL: 0.028, dH: 6 },
    { dL: -0.022, dH: -4 },
    { dL: 0.021, dH: -6 },
    { dL: -0.028, dH: 4 },
  ];
  const coresGrupo = new Float32Array(20 * 3 * 3);
  for (let f = 0; f < geomTmp.facetas.length; f++) {
    const v = variacoes[grupoDe[f] % variacoes.length];
    c.set(oklchParaHex(baseL + v.dL, baseC, baseH + v.dH));
    for (const triIdx of geomTmp.facetas[f].triangulos) {
      for (let k = 0; k < 3; k++) {
        coresGrupo[(triIdx * 3 + k) * 3] = c.r;
        coresGrupo[(triIdx * 3 + k) * 3 + 1] = c.g;
        coresGrupo[(triIdx * 3 + k) * 3 + 2] = c.b;
      }
    }
  }
  geoGrupo.setAttribute('color', new THREE.BufferAttribute(coresGrupo, 3));
  const meshGrupo = new THREE.Mesh(
    geoGrupo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  );
  const geomGrupo = analisarGeometria(meshGrupo, { alturaH: 1.0 });
  const resGrupo = analisarPaletaECores(paleta, geomGrupo, { categoria: 'natureza' });
  assert.equal(resGrupo.variacaoPorFace.status, 'PASS', `esperado PASS em grupos 2-4, veio ${JSON.stringify(resGrupo.variacaoPorFace)}`);
});

test('Regra 8 com família neutra (croma ~0, ex.: cinza #c0c0c0): ΔL válido gera AVISO, ΔL inválido gera FAIL, cromática sem Δmatiz gera FAIL', () => {
  const geo = new THREE.BoxGeometry(0.4, 0.3, 0.2).toNonIndexed();
  const basePaleta = criarPaletaValida();

  // 1) Família cinza neutra com ΔL válido (~0.09 por degrau) -> AVISO no Δmatiz (não FAIL)
  const paletaCinzaOk = {
    ...basePaleta,
    familias: [
      ...basePaleta.familias.slice(0, 4),
      { nome: 'cinza-setac', degraus: ['#dedede', '#c0c0c0', '#a3a3a3'] },
    ],
  };
  const meshCinza = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#c0c0c0', flatShading: true }));
  const rCinzaOk = analisarPaletaECores(paletaCinzaOk, analisarGeometria(meshCinza, { alturaH: 1.0 }), { categoria: 'fabricado' });
  assert.equal(rCinzaOk.degraus.status, 'AVISO', `esperado AVISO em cinza neutro com ΔL válido, veio ${JSON.stringify(rCinzaOk.degraus)}`);
  assert.equal(rCinzaOk.degraus.problemas.length, 0);
  assert.ok(rCinzaOk.degraus.avisos.length > 0);

  // 2) Família cinza neutra com ΔL pequeno demais (< 0.06) -> FAIL
  const paletaCinzaRuimL = {
    ...basePaleta,
    familias: [
      ...basePaleta.familias.slice(0, 4),
      { nome: 'cinza-curto', degraus: ['#c6c6c6', '#c0c0c0', '#bababa'] },
    ],
  };
  const rCinzaRuimL = analisarPaletaECores(paletaCinzaRuimL, analisarGeometria(meshCinza, { alturaH: 1.0 }), { categoria: 'fabricado' });
  assert.equal(rCinzaRuimL.degraus.status, 'FAIL', 'cinza neutro com ΔL fora da faixa deve continuar FAIL');

  // 3) Família cromática com ΔL válido mas Δmatiz = 0° -> continua FAIL
  const paletaCromSemMatiz = {
    ...basePaleta,
    familias: [
      ...basePaleta.familias.slice(0, 4),
      {
        nome: 'teal-sem-shift',
        degraus: [
          oklchParaHex(0.65, 0.09, 195),
          oklchParaHex(0.56, 0.09, 195),
          oklchParaHex(0.47, 0.09, 195),
        ],
      },
    ],
  };
  const rCromSemMatiz = analisarPaletaECores(paletaCromSemMatiz, analisarGeometria(meshCinza, { alturaH: 1.0 }), { categoria: 'fabricado' });
  assert.equal(rCromSemMatiz.degraus.status, 'FAIL', 'família cromática sem Δmatiz deve continuar FAIL');
});
