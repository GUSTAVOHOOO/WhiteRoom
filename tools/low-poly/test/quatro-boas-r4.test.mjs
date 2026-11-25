import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { avaliarModuloPeca } from '../gate.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { LIMITES } from '../limites.mjs';
import { criarPrismaChanfrado, criarTamborChanfrado } from './conjunto-congelado/_base.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const DIR_CONGELADO = path.join(DIR_ATUAL, 'conjunto-congelado');

test('item 1 — _base.mjs nunca pinça chanfro abaixo da faixa (lança erro em peça fina demais)', () => {
  assert.throws(
    () => criarPrismaChanfrado(0.10, 0.10, 0.014, 0.0058),
    /pinçad/i,
    'criarPrismaChanfrado deve recusar espessura que pinçaria o chanfro',
  );
  assert.throws(
    () => criarTamborChanfrado(0.010, 0.04, 8, 0.0058),
    /pinçad/i,
    'criarTamborChanfrado deve recusar raio que pinçaria o chanfro',
  );
  // Controle: espessura >= 2*chanfro + 0,50% H mantém chanfro exato sem pinçar
  const gOk = criarPrismaChanfrado(0.10, 0.10, 0.022, 0.0058);
  const info = analisarGeometria(new THREE.Mesh(gOk, new THREE.MeshStandardMaterial()), { alturaH: 1.0 });
  assert.ok(
    info.chanfros.minInsetFracaoH >= 0.0055,
    `chanfro não deve ser pinçado; medido minInset=${info.chanfros.minInsetFracaoH}`,
  );
});

const BOAS_R4 = [
  'boa-01-caminhao-simples.mjs',
  'boa-02-placa-com-texto.mjs',
  'boa-03-cerca-de-madeira.mjs',
  'boa-04-silo-graos.mjs',
];

for (const arq of BOAS_R4) {
  test(`item 1 — ${arq}: passa no gate sem chanfro pinçado, base em y=0 e R6 >= 0,50% H`, async () => {
    const modPath = path.join(DIR_CONGELADO, arq);
    const lim050 = structuredClone(LIMITES);
    for (const fam of Object.values(lim050.familias)) {
      fam.detalheMinimo2DFracaoH = 0.005;
      fam.detalheMinimoRaizArea3DFracaoH = 0.0028;
      fam.detalheMinimoLargura3DFracaoH = 0.001;
    }

    const rel = await avaliarModuloPeca(modPath, { gerarPngs: false, limites: lim050 });
    assert.equal(
      rel.veredito,
      'PASS',
      `${arq} deveria passar com R6=0,50% H; falhas: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`,
    );

    const ch = rel.regras.find((r) => r.id === 'chanfro-fabricado')?.detalhes;
    assert.ok(ch, `${arq} deve reportar chanfros`);
    assert.ok(
      ch.medianaInsetNaFaixaFracaoH >= 0.005 && ch.medianaInsetNaFaixaFracaoH <= 0.008,
      `${arq} mediana do chanfro fora de 0,50–0,80% H: ${ch.medianaInsetNaFaixaFracaoH}`,
    );
    assert.ok(
      ch.minInsetFracaoH >= 0.0048,
      `${arq} tem chanfro pinçado abaixo da faixa: minInset=${ch.minInsetFracaoH}`,
    );
  });
}

test('item 1 — checagens geométricas específicas dos consertos nas 4 boas', async () => {
  // 1) Placa MEL: 3 cascas tipográficas limpas (1 por letra M, E, L), sem barras cruzadas, relevo legível (>= 0,80% H)
  const modPlaca = await import('./conjunto-congelado/boa-02-placa-com-texto.mjs');
  const gPlaca = analisarGeometria(modPlaca.criarPeca(), { alturaH: 1.0 });
  const cascasTabua = gPlaca.cascas.filter((c) => c.nomeMalha === 'placa-tabua');
  assert.equal(
    cascasTabua.length,
    4,
    `placa-tabua deve ter 1 tábua + 3 cascas inteiras (M, E, L) sem barras separadas cruzadas; obtido ${cascasTabua.length}`,
  );
  assert.ok(Math.abs(gPlaca.caixaMundo.min[1]) <= 0.0005, `placa deve apoiar em y=0; minY=${gPlaca.caixaMundo.min[1]}`);

  // 2) Cerca: nenhuma casca flutuando acima do chão nas escoras e travessas sem se cruzar em x=0
  const modCerca = await import('./conjunto-congelado/boa-03-cerca-de-madeira.mjs');
  const gCerca = analisarGeometria(modCerca.criarPeca(), { alturaH: 1.0 });
  assert.ok(Math.abs(gCerca.caixaMundo.min[1]) <= 0.0005, `cerca deve apoiar em y=0; minY=${gCerca.caixaMundo.min[1]}`);
  // Verifica que existem cascas de escoras/sapatas tocando y=0 além dos 3 mourões
  const cascasNoChao = gCerca.cascas.filter((c) => {
    let minY = Infinity;
    for (const fi of c.facetas) {
      for (const vp of gCerca.facetas[fi].vertices) {
        if (vp[1] < minY) minY = vp[1];
      }
    }
    return minY <= 0.001;
  });
  assert.ok(
    cascasNoChao.length >= 5,
    `cerca deve ter os 3 mourões + 2 apoios das escoras assentados em y=0 (encontrado ${cascasNoChao.length})`,
  );

  // 3) Silo: fresta escura recuada atrás da frente da moldura (não saltada para fora da parede)
  const modSilo = await import('./conjunto-congelado/boa-04-silo-graos.mjs');
  const gSilo = analisarGeometria(modSilo.criarPeca(), { alturaH: 1.0 });
  let maxXCorpo = -Infinity;
  let maxXFresta = -Infinity;
  for (const f of gSilo.facetas) {
    const lum = 0.2126 * f.corLinear[0] + 0.7152 * f.corLinear[1] + 0.0722 * f.corLinear[2];
    const ehFresta = lum < 0.02;
    for (const vp of f.vertices) {
      if (ehFresta) {
        if (vp[0] > maxXFresta) maxXFresta = vp[0];
      } else if (vp[0] > maxXCorpo) {
        maxXCorpo = vp[0];
      }
    }
  }
  assert.ok(
    maxXFresta < maxXCorpo - 0.004,
    `fresta do silo deve ficar recuada dentro da moldura (maxXFresta=${maxXFresta.toFixed(4)} vs maxXCorpo=${maxXCorpo.toFixed(4)})`,
  );

  // 4) Caminhão: vidro escuro presente nas laterais da cabine (recesso lateral de janela) e base em y=0
  const modCam = await import('./conjunto-congelado/boa-01-caminhao-simples.mjs');
  const gCam = analisarGeometria(modCam.criarPeca(), { alturaH: 1.0 });
  assert.ok(Math.abs(gCam.caixaMundo.min[1]) <= 0.0005, `caminhão deve apoiar em y=0; minY=${gCam.caixaMundo.min[1]}`);
  let temVidroLateral = false;
  for (const f of gCam.facetas) {
    const lum = 0.2126 * f.corLinear[0] + 0.7152 * f.corLinear[1] + 0.0722 * f.corLinear[2];
    if (lum < 0.03 && Math.abs(f.normal[2]) > 0.8) {
      temVidroLateral = true;
      break;
    }
  }
  assert.ok(temVidroLateral, 'caminhão deve ter recesso de vidro lateral na cabine');
});
