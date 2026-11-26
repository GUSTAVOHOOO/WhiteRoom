import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { avaliarModuloPeca } from '../gate.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { LIMITES } from '../limites.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const DIR_CONGELADO = path.join(DIR_ATUAL, 'conjunto-congelado');

/**
 * Mede a profundidade de interpenetração (SAT exato para cascas convexas / envoltórias)
 * entre todos os pares de cascas conexas distintas da geometria.
 */
export function medirInterpenetracoesCascas(geom, alturaH = 1.0) {
  const cascasDados = geom.cascas.map((c) => {
    const verts = [];
    const vistos = new Set();
    const normais = [];
    const arestas = [];
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const fi of c.facetas) {
      const f = geom.facetas[fi];
      normais.push(f.normal);
      for (let i = 0; i < f.vertices.length; i++) {
        const p = f.vertices[i];
        const ch = `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)},${Math.round(p[2] * 1e5)}`;
        if (!vistos.has(ch)) {
          vistos.add(ch);
          verts.push(p);
          for (let d = 0; d < 3; d++) {
            if (p[d] < min[d]) min[d] = p[d];
            if (p[d] > max[d]) max[d] = p[d];
          }
        }
        const q = f.vertices[(i + 1) % f.vertices.length];
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const dz = q[2] - p[2];
        const len = Math.hypot(dx, dy, dz);
        if (len > 1e-6) arestas.push([dx / len, dy / len, dz / len]);
      }
    }
    const dedup = (arr) => {
      const out = [];
      for (const v of arr) {
        if (!out.some((u) => Math.abs(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) > 0.9995)) {
          out.push(v);
        }
      }
      return out;
    };
    return {
      cascaId: c.cascaId,
      nomeMalha: c.nomeMalha,
      min,
      max,
      verts,
      normais: dedup(normais),
      arestas: dedup(arestas),
    };
  });

  const penSat = (A, B) => {
    for (let d = 0; d < 3; d++) {
      if (Math.min(A.max[d], B.max[d]) - Math.max(A.min[d], B.min[d]) <= 1e-6) return 0;
    }
    const eixos = [...A.normais, ...B.normais];
    for (const ea of A.arestas) {
      for (const eb of B.arestas) {
        const cx = ea[1] * eb[2] - ea[2] * eb[1];
        const cy = ea[2] * eb[0] - ea[0] * eb[2];
        const cz = ea[0] * eb[1] - ea[1] * eb[0];
        const len = Math.hypot(cx, cy, cz);
        if (len > 1e-4) eixos.push([cx / len, cy / len, cz / len]);
      }
    }
    let minOv = Infinity;
    for (const u of eixos) {
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const p of A.verts) {
        const proj = p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }
      for (const p of B.verts) {
        const proj = p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }
      const ov = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (ov <= 0) return 0;
      if (ov < minOv) minOv = ov;
    }
    return Number.isFinite(minOv) ? minOv / alturaH : 0;
  };

  const violacoes = [];
  for (let i = 0; i < cascasDados.length; i++) {
    for (let j = i + 1; j < cascasDados.length; j++) {
      const penFracaoH = penSat(cascasDados[i], cascasDados[j]);
      if (penFracaoH > 0) {
        violacoes.push({
          cascaA: cascasDados[i].cascaId,
          cascaB: cascasDados[j].cascaId,
          malhaA: cascasDados[i].nomeMalha,
          malhaB: cascasDados[j].nomeMalha,
          penFracaoH: Number(penFracaoH.toFixed(5)),
        });
      }
    }
  }
  return violacoes;
}

const BOAS_R5 = [
  'boa-01-caminhao-simples.mjs',
  'boa-02-placa-com-texto.mjs',
  'boa-03-cerca-de-madeira.mjs',
  'boa-04-silo-graos.mjs',
];

const MAX_PEN_FRAC_H = 0.003; // 0,30% H

test('item 1 (R5) — controle de interpenetração: geometria R4 (roda no estribo 2,6% H e casinha invadindo silo 2,0% H) reprova', () => {
  // 1) Roda dianteira R4 atravessando estribo
  const gCam = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#8fa255', flatShading: false });
  const estribo = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.020, 0.156).toNonIndexed(), mat);
  estribo.position.set(0.092, 0.050, 0);
  const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.028, 8).rotateX(Math.PI / 2).toNonIndexed(), mat);
  roda.position.set(0.150, 0.037, 0.068);
  gCam.add(estribo, roda);
  const pensCam = medirInterpenetracoesCascas(analisarGeometria(gCam, { alturaH: 1.0 }), 1.0).filter(
    (p) => p.penFracaoH > MAX_PEN_FRAC_H,
  );
  assert.ok(
    pensCam.length >= 1 && pensCam[0].penFracaoH >= 0.015,
    `deveria detectar invasão da roda no estribo; obtido ${JSON.stringify(pensCam)}`,
  );

  // 2) Casinha R4 invadindo base de pedra e cilindro do silo
  const gSilo = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.048, 10).toNonIndexed(), mat);
  base.position.set(0, 0.024, 0);
  const casinha = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.118, 0.090).toNonIndexed(), mat);
  casinha.position.set(0.125, 0.059, 0);
  gSilo.add(base, casinha);
  const pensSilo = medirInterpenetracoesCascas(analisarGeometria(gSilo, { alturaH: 1.0 }), 1.0).filter(
    (p) => p.penFracaoH > MAX_PEN_FRAC_H,
  );
  assert.ok(
    pensSilo.length >= 1 && pensSilo[0].penFracaoH >= 0.015,
    `deveria detectar casinha invadindo base do silo; obtido ${JSON.stringify(pensSilo)}`,
  );
});

function verificarConectividadeFolga(geom, maxFolgaFracaoH = 0.003, alturaH = 1.0) {
  const caixas = geom.cascas.map((c) => {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const fi of c.facetas) {
      for (const p of geom.facetas[fi].vertices) {
        for (let d = 0; d < 3; d++) {
          if (p[d] < min[d]) min[d] = p[d];
          if (p[d] > max[d]) max[d] = p[d];
        }
      }
    }
    return { min, max };
  });
  const distCaixas = (a, b) => {
    let s = 0;
    for (let d = 0; d < 3; d++) {
      const gap = Math.max(0, a.min[d] - b.max[d], b.min[d] - a.max[d]);
      s += gap * gap;
    }
    return Math.sqrt(s) / alturaH;
  };
  const vis = new Uint8Array(caixas.length);
  const fila = [];
  for (let i = 0; i < caixas.length; i++) {
    if (caixas[i].min[1] / alturaH <= maxFolgaFracaoH + 1e-6) {
      vis[i] = 1;
      fila.push(i);
    }
  }
  while (fila.length > 0) {
    const u = fila.shift();
    for (let v = 0; v < caixas.length; v++) {
      if (vis[v]) continue;
      if (distCaixas(caixas[u], caixas[v]) <= maxFolgaFracaoH + 1e-6) {
        vis[v] = 1;
        fila.push(v);
      }
    }
  }
  const desconectadas = [];
  for (let i = 0; i < caixas.length; i++) {
    if (!vis[i]) desconectadas.push(i);
  }
  return desconectadas;
}

for (const arq of BOAS_R5) {
  test(`item 1 (R5) — ${arq}: 0 interpenetrações > 0,3% H, 0 partes soltas > 0,3% H, chanfro seletivo 60–75% e PASS em R6=0,50% H`, async () => {
    const modPath = path.join(DIR_CONGELADO, arq);
    const mod = await import(`./conjunto-congelado/${arq}`);
    const obj = mod.criarPeca();
    const alturaH = mod.ficha.alturaH ?? 1.0;
    const geom = analisarGeometria(obj, { alturaH });

    const pensExcedidas = medirInterpenetracoesCascas(geom, alturaH).filter(
      (p) => p.penFracaoH > MAX_PEN_FRAC_H + 1e-6,
    );
    assert.deepEqual(
      pensExcedidas,
      [],
      `${arq} tem interpenetração > 0,3% H entre partes: ${JSON.stringify(pensExcedidas)}`,
    );

    const soltas = verificarConectividadeFolga(geom, MAX_PEN_FRAC_H, alturaH);
    assert.deepEqual(
      soltas,
      [],
      `${arq} tem casca(s) com folga > 0,3% H desconectada(s) do apoio no chão: ${JSON.stringify(soltas)}`,
    );

    const fracArea = geom.chanfros.fracaoAreaCascasComChanfro;
    assert.ok(
      fracArea >= 0.60 - 1e-4 && fracArea <= 0.75 + 1e-4,
      `${arq} deve ter chanfro seletivo em 60–75% da área das cascas principais (como as reais); medido ${(fracArea * 100).toFixed(1)}%`,
    );

    const rel = await avaliarModuloPeca(modPath, { gerarPngs: false, limites: LIMITES });
    assert.equal(
      rel.veredito,
      'PASS',
      `${arq} deveria passar no gate; falhas: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`,
    );
  });
}
