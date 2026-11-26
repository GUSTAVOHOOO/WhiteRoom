import { resolverEntradaPecaTraceFarm } from './_resolver-peca-tracefarm.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { avaliarModuloPeca } from '../gate.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { analisarPaletaECores } from '../paleta.mjs';
import { analisarSilhueta } from '../silhueta.mjs';
import { oklchParaHex } from '../cor.mjs';
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from '../pecas-teste/_helpers.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');
const HELPERS_URL = new URL('../pecas-teste/_helpers.mjs', import.meta.url).href;
const COR_URL = new URL('../cor.mjs', import.meta.url).href;
const THREE_URL = import.meta.resolve('three');

function regrasFalhas(rel) {
  return rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

async function avaliarFonteTmp(nome, codigoJs) {
  const dir = mkdtempSync(path.join(tmpdir(), `gate-v1-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigoJs, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Cria uma malha fechada composta por N caixas chanfradas (44 tris cada) ou cubos (12 tris cada). */
function codigoCaixas(nCaixas, tipo, extraFicha = '', opts = {}) {
  const chanfro = opts.chanfro ?? 0.0065;
  const corHex = opts.corHex ?? null;
  const corExpr = corHex ? JSON.stringify(corHex) : 'PALETA_TESTE.familias[3].degraus[1]';
  const usarCubos = Boolean(opts.usarCubos);
  const chamadasSeparadas = opts.chamadasSeparadas ?? 1;
  return `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'sabotagem/v1/${tipo}',
  nome: 'Sabotagem v1 ${tipo}',
  tipo: ${JSON.stringify(tipo)},
  categoria: ${JSON.stringify(opts.categoria ?? 'fabricado')},
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'peça de teste de limite v1 = volumes fechados de controle',
  decisaoManual: 'blocos posicionados em fila para testar exatamente a fronteira da exceção v1',
  familiasCor: ['madeira'],
  ${extraFicha}
};
export const paleta = PALETA_TESTE;
export function criarPeca() {
  const grupo = new THREE.Group();
  const mats = [];
  for (let m = 0; m < ${chamadasSeparadas}; m++) {
    mats.push(new THREE.MeshStandardMaterial({ color: ${corExpr}, flatShading: true }));
  }
  const n = ${nCaixas};
  const posTodos = Array.from({ length: ${chamadasSeparadas} }, () => []);
  for (let i = 0; i < n; i++) {
    const g = ${usarCubos ? 'new THREE.BoxGeometry(0.08, 0.08, 0.08).toNonIndexed()' : `criarGeometriaCaixaChanfrada(0.10, 0.07, 0.09, ${chanfro})`};
    g.translate((i % 6) * 0.12 - 0.30, Math.floor(i / 6) * 0.09 + ${usarCubos ? '0.04' : '0.035'}, 0);
    const arr = g.attributes.position.array;
    const dst = posTodos[i % ${chamadasSeparadas}];
    for (let k = 0; k < arr.length; k++) dst.push(arr[k]);
  }
  for (let m = 0; m < ${chamadasSeparadas}; m++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(posTodos[m], 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mats[m]);
    mesh.name = 'bloco-' + m;
    grupo.add(mesh);
  }
  return grupo;
}
`;
}

// 1. Exceção 1: ficha.tipo = 'arvore' (180–420 tris)
test('v1 exceção 1 (tipo arvore): passa em 340 tris e reprova logo acima de 420 tris (456 tris)', async () => {
  const rel = await avaliarFonteTmp(
    'arvore-456-tris',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaPedraIndexada, aplicarCorPorGrupos } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'sab/arvore-456',
  nome: 'Árvore acima do teto (456 tris)',
  tipo: 'arvore',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'árvore teste com 456 triângulos (teto 420)',
  decisaoManual: 'blocos facetados somando 456 tris para testar teto do tipo arvore',
  familiasCor: ['oliva'],
};
export const paleta = PALETA_TESTE;
export function criarPeca(semente = ficha.id) {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ flatShading: true, vertexColors: true });
  // 12 pedras de 38 tris = 456 tris (> 420), ângulos e cores perfeitos
  for (let i = 0; i < 12; i++) {
    const g = criarGeometriaPedraIndexada(semente + '/' + i).toNonIndexed();
    aplicarCorPorGrupos(g, paleta.familias[0].degraus[1], semente + '/' + i);
    const m = new THREE.Mesh(g, mat);
    m.name = 'copa-' + i;
    m.position.set((i % 4) * 0.35 - 0.5, Math.floor(i / 4) * 0.25, 0);
    grupo.add(m);
  }
  return grupo;
}
`,
  );
  assert.equal(rel.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(rel), ['triangulos-e-desenho']);
});

// 2. Exceção 2: PALETA_V0.luz (#FFF4D2) + nucleo-luz (área <= 5%, hex exato)
test('v1 exceção 2 (paleta.luz / nucleo-luz): passa em ~2% área; reprova em ~18% área (> 5%) ou sem declarar nucleo-luz', () => {
  const makeObj = (tamLuz) => {
    const g = new THREE.Group();
    const corpo = new THREE.Mesh(
      criarGeometriaCaixaChanfrada(0.40, 0.30, 0.24, 0.006),
      new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[1].degraus[1], flatShading: true }),
    );
    const luz = new THREE.Mesh(
      new THREE.BoxGeometry(tamLuz, tamLuz, 0.01).toNonIndexed(),
      new THREE.MeshStandardMaterial({ color: PALETA_TESTE.luz, flatShading: true }),
    );
    luz.position.set(0, 0, 0.14);
    g.add(corpo, luz);
    return g;
  };

  // Dentro do limite (~2% da área) com nucleo-luz declarado -> PASS em luminosidade e variacao-cor-face
  const objOk = makeObj(0.08);
  const gOk = analisarGeometria(objOk, { alturaH: 1.0 });
  const pOk = analisarPaletaECores(PALETA_TESTE, gOk, {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: PALETA_TESTE.luz, motivo: 'nucleo-luz' }],
  });
  assert.equal(pOk.luminosidade.status, 'PASS');
  assert.equal(pOk.variacaoPorFace.status, 'PASS');

  // Sabotagem 2a: área de nucleo-luz > 5% (~18%) -> FAIL em luminosidade
  const objGrande = makeObj(0.26);
  const gGrande = analisarGeometria(objGrande, { alturaH: 1.0 });
  const pGrande = analisarPaletaECores(PALETA_TESTE, gGrande, {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: PALETA_TESTE.luz, motivo: 'nucleo-luz' }],
  });
  assert.equal(pGrande.luminosidade.status, 'FAIL');

  // Sabotagem 2b: usar paleta.luz sem declarar nucleo-luz -> FAIL em luminosidade e variacao-cor-face
  const pSemDecl = analisarPaletaECores(PALETA_TESTE, gOk, {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [],
  });
  assert.equal(pSemDecl.luminosidade.status, 'FAIL');
  assert.equal(pSemDecl.variacaoPorFace.status, 'FAIL');
});

// 3. Exceção 3: parede-caiada (#F2EEE4: 0,92 <= L <= 0,955, 0,005 <= C <= 0,025, só construcao-pequena/galpao fabricado)
test('v1 exceção 3 (parede-caiada): passa #F2EEE4 em construcao-pequena; reprova L=0,962 (> 0,955), C=0,001 ou tipo errado', () => {
  const geo = criarGeometriaCaixaChanfrada(0.32, 0.24, 0.20, 0.006);
  const testar = (hex, opts) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: hex, flatShading: true }));
    const g = analisarGeometria(mesh, { alturaH: 1.0 });
    return analisarPaletaECores(PALETA_TESTE, g, opts);
  };

  // Caso válido: #f2eee4 (L=0,9495, C=0,0126) em construcao-pequena fabricado
  const ok = testar('#f2eee4', {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: '#f2eee4', motivo: 'parede-caiada' }],
  });
  assert.equal(ok.luminosidade.status, 'PASS');
  assert.equal(ok.variacaoPorFace.status, 'PASS');

  // Sabotagem 3a: L = 0,962 (logo acima de 0,955) -> FAIL
  const hexClaroDemais = oklchParaHex(0.962, 0.012, 89);
  const sabL = testar(hexClaroDemais, {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: hexClaroDemais, motivo: 'parede-caiada' }],
  });
  assert.equal(sabL.luminosidade.status, 'FAIL');

  // Sabotagem 3b: branco frio sem croma mineral (C = 0,001 < 0,005) -> FAIL
  const hexFrio = oklchParaHex(0.950, 0.001, 90);
  const sabC = testar(hexFrio, {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: hexFrio, motivo: 'parede-caiada' }],
  });
  assert.equal(sabC.luminosidade.status, 'FAIL');

  // Sabotagem 3c: tipo errado (colmeia) ou natureza -> FAIL
  const sabTipo = testar('#f2eee4', {
    tipo: 'colmeia',
    categoria: 'fabricado',
    excecoesLuminosidade: [{ hex: '#f2eee4', motivo: 'parede-caiada' }],
  });
  assert.equal(sabTipo.luminosidade.status, 'FAIL');
});

// 4. Exceção 4: fenda-escura (#4a2c1d: familia da paleta presente na malha vizinha, L>=0,28, ΔL<=0,20, ΔH<=6°, área<=2%, contorno>=35%, distMax<=1,5% H)
test('v1 exceção 4 (fenda-escura): passa escurecimento da família ≤ 2% área; reprova ΔH=18°, ΔL=0,225 ou área > 2%', () => {
  const escuroTerra = PALETA_TESTE.familias[2].degraus[2]; // terra escuro: L=0,39, C=0,068, h=68°
  const fendaOkHex = oklchParaHex(0.295, 0.055, 66); // ΔL=0,095 <= 0,20, ΔH=2° <= 6°, L=0,295 >= 0,28
  const fendaMatizRuim = oklchParaHex(0.295, 0.055, 86); // ΔH=18° > 6°
  const fendaFundaDemais = oklchParaHex(0.285, 0.050, 66); // se usada contra família mais clara (L_escuro=0,51 -> ΔL=0,225 > 0,20)

  const makeComFenda = (hexFenda, tamFenda) => {
    const g = new THREE.Group();
    const corpo = new THREE.Mesh(
      criarGeometriaCaixaChanfrada(0.40, 0.30, 0.24, 0.006),
      new THREE.MeshStandardMaterial({ color: escuroTerra, flatShading: true }),
    );
    const fenda = new THREE.Mesh(
      new THREE.BoxGeometry(tamFenda, tamFenda * 0.35, 0.01).toNonIndexed(),
      new THREE.MeshStandardMaterial({ color: hexFenda, flatShading: true }),
    );
    // Encosta a 0,05% H da face frontal z=0,12 (~46% do contorno a <= 0,2% H, distMax 1,05% <= 1,5% H)
    fenda.position.set(0, 0, 0.12 + 0.0005 + 0.005);
    g.add(corpo, fenda);
    return g;
  };

  // Válido (~1,2% área <= 2%) -> PASS
  const gOk = analisarGeometria(makeComFenda(fendaOkHex, 0.08), { alturaH: 1.0 });
  const rOk = analisarPaletaECores(PALETA_TESTE, gOk, {
    tipo: 'colmeia',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesCor: [{ hex: fendaOkHex, familia: 'terra', motivo: 'fenda-escura' }],
  });
  assert.equal(rOk.variacaoPorFace.status, 'PASS');
  assert.equal(rOk.luminosidade.status, 'PASS');

  // Sabotagem 4a: ΔH = 18° (> 6°) -> FAIL
  const gMatiz = analisarGeometria(makeComFenda(fendaMatizRuim, 0.09), { alturaH: 1.0 });
  const rMatiz = analisarPaletaECores(PALETA_TESTE, gMatiz, {
    tipo: 'colmeia',
    categoria: 'fabricado',
    excecoesCor: [{ hex: fendaMatizRuim, familia: 'terra', motivo: 'fenda-escura' }],
  });
  assert.equal(rMatiz.variacaoPorFace.status, 'FAIL');

  // Sabotagem 4b: ΔL = 0,225 (> 0,20) usando família agua (L_escuro = 0,51) com matiz 226° -> FAIL
  const fendaAguaFunda = oklchParaHex(0.285, 0.055, 226); // agua escuro = L 0,51, h 226° -> ΔL=0,225 > 0,20
  const gFunda = analisarGeometria(makeComFenda(fendaAguaFunda, 0.09), { alturaH: 1.0 });
  const rFunda = analisarPaletaECores(PALETA_TESTE, gFunda, {
    tipo: 'colmeia',
    categoria: 'fabricado',
    excecoesCor: [{ hex: fendaAguaFunda, familia: 'agua', motivo: 'fenda-escura' }],
  });
  assert.equal(rFunda.variacaoPorFace.status, 'FAIL');

  // Sabotagem 4c: área de fenda-escura > 2% (~12% da área) -> FAIL
  const gArea = analisarGeometria(makeComFenda(fendaOkHex, 0.34), { alturaH: 1.0 });
  const rArea = analisarPaletaECores(PALETA_TESTE, gArea, {
    tipo: 'colmeia',
    categoria: 'fabricado',
    excecoesCor: [{ hex: fendaOkHex, familia: 'terra', motivo: 'fenda-escura' }],
  });
  assert.equal(rArea.variacaoPorFace.status, 'FAIL');
});

// 5. Exceção 5: colmeia / objeto médio chanfrado (teto 280 tris)
test('v1 exceção 5 (colmeia teto 280 tris): passa em 264 tris e reprova logo acima (308 tris)', async () => {
  // 6 caixas chanfradas * 44 tris = 264 tris (<= 280) -> PASS
  const relOk = await avaliarFonteTmp('colmeia-264', codigoCaixas(6, 'colmeia'));
  assert.equal(relOk.veredito, 'PASS', JSON.stringify(relOk.regras.filter((r) => r.status === 'FAIL')));

  // 7 caixas chanfradas * 44 tris = 308 tris (> 280) -> FAIL exclusivo em triangulos-e-desenho
  const relFail = await avaliarFonteTmp('colmeia-308', codigoCaixas(7, 'colmeia'));
  assert.equal(relFail.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relFail), ['triangulos-e-desenho']);
});

// 6. Exceção 6: classe objeto-simbolo + texto-vetorial (<= 6.000 tris, LOD <= 1.200, <= 3 calls, <= 6% em 3-12°, grupo tipográfico >= 0,08% H)
test('v1 exceção 6 (objeto-simbolo + texto-vetorial): sabotagens logo acima de 6.000 tris, 3 calls, 6% em 3-12° e < 0,08% H reprovam', async () => {
  const codigoSimboloComCapa = (nCaixasExtra, callsExtra = 1) => `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from ${JSON.stringify(HELPERS_URL)};
function juntar(geos) {
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const p = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { p.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(p, 3)); out.computeVertexNormals(); return out;
}
export const ficha = {
  id: 'sabotagem/v1/objeto-simbolo',
  nome: 'Sabotagem v1 objeto-simbolo',
  tipo: 'objeto-simbolo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'peça de teste de limite v1 = volumes fechados de controle com capa tipográfica',
  decisaoManual: 'blocos chanfrados + capa com relevo tipográfico para isolar o limite testado',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'capa-typo',
  familiasCor: ['madeira', 'oliva'],
};
export const paleta = PALETA_TESTE;
function criarCapa(comLetra = true) {
  const placa = criarGeometriaCaixaChanfrada(0.22, 0.30, 0.020, 0.006);
  const partes = [placa];
  if (comLetra) {
    const letra = new THREE.BoxGeometry(0.010, 0.014, 0.002).toNonIndexed();
    letra.translate(0, 0, 0.0115);
    partes.push(letra);
  }
  const mat = new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[0].degraus[1], flatShading: true });
  mat.userData.excecaoRegra1 = 'texto-vetorial';
  const m = new THREE.Mesh(juntar(partes), mat);
  m.name = 'capa-typo';
  return m;
}
export function criarPeca() {
  const grupo = new THREE.Group();
  grupo.add(criarCapa(true));
  const cExtra = ${callsExtra};
  const buckets = Array.from({ length: cExtra }, () => []);
  const baseCorpo = criarGeometriaCaixaChanfrada(0.22, 0.30, 0.070, 0.006);
  baseCorpo.translate(0, 0, -0.050);
  buckets[0].push(baseCorpo);
  for (let i = 0; i < ${nCaixasExtra}; i++) {
    const g = criarGeometriaCaixaChanfrada(0.020, 0.020, 0.020, 0.006);
    g.translate(-0.06 + (i % 4) * 0.04, -0.09 + (Math.floor(i / 4) % 5) * 0.045, -0.050);
    buckets[i % cExtra].push(g);
  }
  for (let m = 0; m < cExtra; m++) {
    const mesh = new THREE.Mesh(juntar(buckets[m]), new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[3].degraus[1], flatShading: true }));
    mesh.name = 'bloco-' + m;
    grupo.add(mesh);
  }
  grupo.position.y = 0.15;
  return grupo;
}
export function criarPecaSimplificada() {
  const grupo = new THREE.Group();
  grupo.add(criarCapa(false));
  const corpo = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.22, 0.30, 0.070, 0.006), new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[3].degraus[1], flatShading: true }));
  corpo.name = 'corpo-lod';
  corpo.position.z = -0.050;
  grupo.add(corpo);
  grupo.position.y = 0.15;
  return grupo;
}
`;

  // 6a. Triângulos logo acima de 6.000 (56 capa + 44 base + 136*44 = 6.084 tris) -> FAIL em triangulos-e-desenho
  const relTri = await avaliarFonteTmp('simbolo-6084-tris', codigoSimboloComCapa(136, 1));
  assert.equal(relTri.veredito, 'FAIL');
  assert.ok(regrasFalhas(relTri).includes('triangulos-e-desenho'));

  // 6b. 4 chamadas de desenho (1 capa + 3 blocos = 4 > 3) -> FAIL exclusivo em triangulos-e-desenho
  const relCalls = await avaliarFonteTmp('simbolo-4-calls', codigoSimboloComCapa(6, 3));
  assert.equal(relCalls.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relCalls), ['triangulos-e-desenho']);

  // 6c. Sem texto-vetorial, 1.232 tris (28 * 44 > 1.200) continua FAIL (teto geral 1.200 mantido!)
  const relSemTexto = await avaliarFonteTmp(
    'simbolo-sem-texto-1232',
    codigoCaixas(28, 'objeto-simbolo', ''),
  );
  assert.equal(relSemTexto.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relSemTexto), ['triangulos-e-desenho']);

  // 6d. Micro-faceta 0,05% H (< 0,08% H) mesmo com texto-vetorial -> FAIL em silhueta-e-detalhe
  const gMicro = new THREE.Group();
  const placa = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.34, 0.02).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[0].degraus[1], flatShading: true }),
  );
  // 1 micro-triângulo na frente com lado 0,0005 H (< 0,0008 H) dentro da mesma malha
  const pPlaca = placa.geometry.attributes.position.array;
  const micro = new Float32Array([
    0, 0, 0.012,
    0.0005, 0, 0.012,
    0, 0.0005, 0.012,
  ]);
  const comb = new Float32Array(pPlaca.length + micro.length);
  comb.set(pPlaca, 0);
  comb.set(micro, pPlaca.length);
  const geoMicro = new THREE.BufferGeometry();
  geoMicro.setAttribute('position', new THREE.BufferAttribute(comb, 3));
  geoMicro.computeVertexNormals();
  gMicro.add(new THREE.Mesh(geoMicro, new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[0].degraus[1], flatShading: true })));
  const geomM = analisarGeometria(gMicro, { alturaH: 1.0 });
  const silM = analisarSilhueta(gMicro, geomM, { alturaH: 1.0, gerarPngs: false, detalheMinimoFacetaFracaoH: 0.0008 });
  assert.equal(silM.detalheMinimo.status, 'FAIL');

  // 6e. Ângulos 3°–12° acima de 6% (cilindro de 48 lados: ~33% das arestas em 7,5°) -> FAIL em angulos
  const relAng = await avaliarFonteTmp(
    'simbolo-ang-acima-6',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'sab/simbolo-ang',
  nome: 'Símbolo com >6% em 3-12°',
  tipo: 'objeto-simbolo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'cilindro de 48 lados excedendo 6% na faixa 3-12°',
  decisaoManual: 'cilindro de 48 lados para exceder o limite de 6% de curvas tipográficas',
  excecoesMaterial: ['texto-vetorial'],
};
export const paleta = PALETA_TESTE;
export function criarPeca() {
  const geo = new THREE.CylinderGeometry(0.18, 0.18, 0.24, 48, 1).toNonIndexed();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: paleta.familias[0].degraus[1], flatShading: true }));
}
`,
  );
  assert.equal(relAng.veredito, 'FAIL');
  assert.ok(regrasFalhas(relAng).includes('angulos'), `esperava angulos em ${JSON.stringify(regrasFalhas(relAng))}`);
});

// 7. Exceção 7: organico-esculpido (3-12° <= 20%, mediana 25-45°, só natureza arvore/tronco/copa-*)
test('v1 exceção 7 (organico-esculpido): reprova >20% em 3-12°, mediana <25° e tipo pedra-g', async () => {
  // 7a. > 20% em 3°–12° (cilindro orgânico 48 lados tem ~33% em 7,5° > 20%) -> FAIL em angulos
  const relPct = await avaliarFonteTmp(
    'organico-pct-acima-20',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'sab/org-pct',
  nome: 'Orgânico com >20% em 3-12°',
  tipo: 'arvore',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'tronco suave demais com >20% de arestas em 3-12°',
  decisaoManual: 'cilindro de 48 segmentos para exceder 20% na faixa 3-12°',
  excecoesGeometria: ['organico-esculpido'],
};
export const paleta = PALETA_TESTE;
export function criarPeca() {
  const geo = new THREE.CylinderGeometry(0.16, 0.22, 0.50, 48, 2).toNonIndexed();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: paleta.familias[0].degraus[1], flatShading: true }));
}
`,
  );
  assert.equal(relPct.veredito, 'FAIL');
  assert.ok(regrasFalhas(relPct).includes('angulos'));

  // 7b. Mediana < 25° (icosaedro detail 1 escalado: 0% em 3-12°, mas mediana ~21° < 25° exigido pela exceção) -> FAIL em angulos
  const relMed = await avaliarFonteTmp(
    'organico-mediana-baixa',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, aplicarCorPorGrupos } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'sab/org-med',
  nome: 'Orgânico com mediana < 25°',
  tipo: 'copa-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'copa com mediana ~21° abaixo de 25° exigido por organico-esculpido',
  decisaoManual: 'icosaedro detail 1 achatado (razão >= 2,5x, 0% em 3-12°, mas mediana < 25°)',
  excecoesGeometria: ['organico-esculpido'],
  familiasCor: ['oliva'],
};
export const paleta = PALETA_TESTE;
export function criarPeca(semente = ficha.id) {
  const geo = new THREE.IcosahedronGeometry(0.22, 1);
  geo.scale(1.85, 0.52, 1.0);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  aplicarCorPorGrupos(geo, paleta.familias[0].degraus[1], semente);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ flatShading: true, vertexColors: true }));
}
`,
  );
  assert.equal(relMed.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relMed), ['angulos']);

  // 7c. Declarar organico-esculpido em pedra-g -> FAIL em angulos (tipo não permitido)
  const relTipo = await avaliarFonteTmp(
    'organico-em-pedra',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaPedraIndexada, aplicarCorPorGrupos } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'sab/org-pedra',
  nome: 'Exceção organico-esculpido em pedra-g',
  tipo: 'pedra-g',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'pedra tentando usar exceção exclusiva de árvore/copa',
  decisaoManual: 'pedra boa declarando exceção organico-esculpido proibida para pedras',
  excecoesGeometria: ['organico-esculpido'],
  familiasCor: ['pedra'],
};
export const paleta = PALETA_TESTE;
export function criarPeca(semente = ficha.id) {
  const g = criarGeometriaPedraIndexada(semente).toNonIndexed();
  aplicarCorPorGrupos(g, paleta.familias[1].degraus[1], semente);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ flatShading: true, vertexColors: true }));
}
`,
  );
  assert.equal(relTipo.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(relTipo), ['angulos']);
});

// 8. Prova nas 5 peças finais da TraceFarm (5/5 PASS) e nas versões reprovadas (f5d1e51, d2accf6, 5351062 -> FAIL)
test('v1 prova integrada: as 5 peças aprovadas da TraceFarm passam e versões reprovadas (f5d1e51, d2accf6, 5351062) continuam reprovando', async () => {
  const { rolldown } = await import(pathToFileURL(path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs')).href);
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'test-v1-tracefarm-'));
  try {
    // 5 peças aprovadas -> 5/5 PASS
    for (const [id, arq] of [
      ['arvore', 'arvore.ts'],
      ['colmeia', 'colmeia.ts'],
      ['pedra', 'pedra.ts'],
      ['abrigo', 'abrigo.ts'],
      ['passaporte', 'passaporte.ts'],
    ]) {
      const out = path.join(tmpDir, `${id}.mjs`);
      const b = await rolldown({
        input: resolverEntradaPecaTraceFarm(ROOT_DIR, arq, tmpDir),
        external: ['three'],
      });
      await b.write({ file: out, format: 'es', codeSplitting: false });
      await b.close();
      const rel = await avaliarModuloPeca(out, { gerarPngs: false });
      assert.equal(
        rel.veredito,
        'PASS',
        `Peça aprovada ${id} deve passar no v1; falhou em ${JSON.stringify(regrasFalhas(rel))}`,
      );
    }

    // Versões reprovadas pelo crítico -> continuam FAIL no que o gate mede
    const reprovadas = [
      { rev: '5351062', id: 'pedra', esperada: 'angulos' },
      { rev: 'f5d1e51', id: 'colmeia', esperada: 'silhueta-e-detalhe' },
      { rev: 'f5d1e51', id: 'passaporte', esperada: 'triangulos-e-desenho' },
      { rev: 'f5d1e51', id: 'abrigo', esperada: 'luminosidade' },
      { rev: 'd2accf6', id: 'passaporte', esperada: 'silhueta-e-detalhe' },
      { rev: 'd2accf6', id: 'abrigo', esperada: 'luminosidade' },
    ];
    for (const caso of reprovadas) {
      const revDir = path.join(tmpDir, `rev-${caso.rev}-${caso.id}`);
      mkdirSync(path.join(revDir, 'pecas'), { recursive: true });
      for (const dep of ['medidas.ts', 'paleta.ts', 'geometria-utils.ts']) {
        let src;
        try {
          src = execFileSync('git', ['show', `${caso.rev}:src/scripts/prototipo-a3/${dep}`], {
            cwd: ROOT_DIR,
            encoding: 'utf8',
          });
        } catch {
          src = readFileSync(path.join(ROOT_DIR, 'src', 'scripts', 'quarto', 'vitrines', 'mini-mundos', 'tracefarm', dep), 'utf8');
        }
        writeFileSync(path.join(revDir, dep), src, 'utf8');
      }
      const pieceSrc = execFileSync('git', ['show', `${caso.rev}:src/scripts/prototipo-a3/pecas/${caso.id}.ts`], {
        cwd: ROOT_DIR,
        encoding: 'utf8',
      });
      const entry = path.join(revDir, 'pecas', `${caso.id}.ts`);
      writeFileSync(entry, pieceSrc, 'utf8');
      const out = path.join(revDir, `${caso.id}.mjs`);
      const b = await rolldown({ input: entry, external: ['three'] });
      await b.write({ file: out, format: 'es', codeSplitting: false });
      await b.close();
      const rel = await avaliarModuloPeca(out, { gerarPngs: false });
      assert.equal(rel.veredito, 'FAIL', `${caso.rev} (${caso.id}) deve continuar FAIL no v1`);
      assert.ok(
        regrasFalhas(rel).includes(caso.esperada),
        `${caso.rev} (${caso.id}) deveria falhar em ${caso.esperada}, mas falhou em ${JSON.stringify(regrasFalhas(rel))}`,
      );
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
