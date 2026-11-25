import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { avaliarModuloPeca } from '../gate.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { analisarSilhueta } from '../silhueta.mjs';
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from '../pecas-teste/_helpers.mjs';

const DIR_ATUAL = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(DIR_ATUAL, '..', '..', '..');
const HELPERS_URL = new URL('../pecas-teste/_helpers.mjs', import.meta.url).href;
const THREE_URL = import.meta.resolve('three');

function regrasFalhas(rel) {
  return rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
}

async function avaliarFonteTmp(nome, codigoJs) {
  const dir = mkdtempSync(path.join(tmpdir(), `gate-a5-r2-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigoJs, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Gera um módulo objeto-simbolo + texto-vetorial válido de base, com ganchos para sabotagens pontuais. */
function codigoSimboloVetorial(opts = {}) {
  const incluirLod = opts.incluirLod ?? true;
  const trisLod = opts.trisLod ?? 'valido'; // 'valido' (~180 tris) | 'estourado' (>1200 tris)
  const malhaTipografica = opts.malhaTipografica === undefined ? `'capa-frontal'` : opts.malhaTipografica;
  const extraCorpo = opts.extraCorpo ?? '';
  const extraCapa = opts.extraCapa ?? '';
  const qtdLetras = opts.qtdLetras ?? 6;
  const relevoZ = opts.relevoZ ?? 0.002;
  const letraW = opts.letraW ?? 0.008;
  const letraH = opts.letraH ?? 0.012;
  const letraForaPlaca = opts.letraForaPlaca ?? false;
  const corpoAngulos = opts.corpoAngulos ?? false;
  const semLetras = opts.semLetras ?? false;

  return `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from ${JSON.stringify(HELPERS_URL)};

function juntarGeos(geos) {
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  let off = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, off);
    off += g.attributes.position.array.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

export const ficha = {
  id: 'auditoria-a5-r2/${opts.id ?? 'simbolo'}',
  nome: 'Auditoria A5 R2 ${opts.id ?? 'simbolo'}',
  tipo: 'objeto-simbolo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'objeto-símbolo de teste = corpo chanfrado + capa com relevo tipográfico',
  decisaoManual: 'placa chanfrada 0,6% H com relevo tipográfico controlado para teste das travas R6/R4/LOD',
  excecoesMaterial: ['texto-vetorial'],
  ${malhaTipografica ? `malhaTipografica: ${malhaTipografica},` : ''}
};

export const paleta = PALETA_TESTE;

function construirBase(incluirRelevo) {
  const grupo = new THREE.Group();
  const matCorpo = new THREE.MeshStandardMaterial({ color: paleta.familias[1].degraus[1], flatShading: true });
  const matCapa = new THREE.MeshStandardMaterial({ color: paleta.familias[0].degraus[1], flatShading: true });
  matCapa.userData.excecaoRegra1 = 'texto-vetorial';

  const partesCorpo = [
    criarGeometriaCaixaChanfrada(0.22, 0.32, 0.032, 0.006),
  ];
  partesCorpo[0].translate(0, 0, -0.025);
  ${corpoAngulos ? `
  // Cilindro de 32 lados (11,25° -> faixa proibida 3–12°): 32 arestas em 3–12° sobre ~460 totais (~6,9% > 6% e < 8%)
  const cil = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 32, 1).toNonIndexed();
  cil.translate(0, 0, -0.08);
  partesCorpo.push(cil);
  // 4 caixas chanfradas extras para calibrar denominador de arestas (~6,5% em 3-12°)
  for (let b = 0; b < 4; b++) {
    const bx = criarGeometriaCaixaChanfrada(0.06, 0.06, 0.06, 0.006);
    bx.translate(-0.12 + b * 0.08, -0.22, -0.04);
    partesCorpo.push(bx);
  }
  ` : ''}
  ${extraCorpo}
  const meshCorpo = new THREE.Mesh(juntarGeos(partesCorpo), matCorpo);
  meshCorpo.name = 'corpo';
  grupo.add(meshCorpo);

  const partesCapa = [
    criarGeometriaCaixaChanfrada(0.22, 0.32, 0.020, 0.006),
  ];
  if (incluirRelevo && !${semLetras}) {
    const nLet = ${qtdLetras};
    for (let i = 0; i < nLet; i++) {
      const g = new THREE.BoxGeometry(${letraW}, ${letraH}, ${relevoZ}).toNonIndexed();
      const col = i % 6;
      const lin = Math.floor(i / 6);
      const x = ${letraForaPlaca ? '0.16' : '-0.075 + col * 0.030'};
      const y = -0.08 + lin * 0.030;
      g.translate(x, y, 0.010 + 0.0005 + ${relevoZ} * 0.5);
      partesCapa.push(g);
    }
  }
  ${extraCapa}
  const meshCapa = new THREE.Mesh(juntarGeos(partesCapa), matCapa);
  meshCapa.name = 'capa-frontal';
  grupo.add(meshCapa);
  return grupo;
}

export function criarPeca() {
  return construirBase(true);
}

${incluirLod ? `
export function criarPecaSimplificada() {
  ${trisLod === 'estourado' ? `
  const grupo = construirBase(false);
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[1].degraus[1], flatShading: true });
  const extras = [];
  // 105 cubos * 12 = 1.260 tris extras (> 1.200)
  for (let i = 0; i < 105; i++) {
    const c = new THREE.BoxGeometry(0.012, 0.012, 0.012).toNonIndexed();
    c.translate((i % 15) * 0.015 - 0.1, Math.floor(i / 15) * 0.015 - 0.1, -0.05);
    extras.push(c);
  }
  const m = new THREE.Mesh(juntarGeos(extras), mat);
  m.name = 'lod-inchado';
  grupo.add(m);
  return grupo;
  ` : `
  return construirBase(true);
  `}
}
` : ''}
`;
}

// ============================================================================
// ITEM 1: objeto-símbolo com texto (LOD <= 1.200, grupo tipográfico, R6 3D, 6%)
// ============================================================================

test('item 1 — controle base: objeto-simbolo + texto-vetorial válido com LOD <= 1.200 e grupo tipográfico passa', async () => {
  const rel = await avaliarFonteTmp('simbolo-ok', codigoSimboloVetorial({ id: 'simbolo-ok' }));
  assert.equal(rel.veredito, 'PASS', JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL')));
});

test('item 1 — LOD simplificado obrigatório: sem criarPecaSimplificada reprova; LOD > 1.200 tris reprova', async () => {
  const relSemLod = await avaliarFonteTmp(
    'simbolo-sem-lod',
    codigoSimboloVetorial({ id: 'sem-lod', incluirLod: false }),
  );
  assert.equal(relSemLod.veredito, 'FAIL');
  assert.ok(regrasFalhas(relSemLod).includes('triangulos-e-desenho'), JSON.stringify(regrasFalhas(relSemLod)));

  const relLodAlto = await avaliarFonteTmp(
    'simbolo-lod-estourado',
    codigoSimboloVetorial({ id: 'lod-estourado', incluirLod: true, trisLod: 'estourado' }),
  );
  assert.equal(relLodAlto.veredito, 'FAIL');
  assert.ok(regrasFalhas(relLodAlto).includes('triangulos-e-desenho'), JSON.stringify(regrasFalhas(relLodAlto)));
});

test('item 1 — fake-2e-merged-009-sem-texto (caixas sem texto nenhum, faceta 0,09% H) reprova', async () => {
  const rel = await avaliarFonteTmp(
    'fake-2e-merged-009-sem-texto',
    codigoSimboloVetorial({
      id: 'fake-2e',
      malhaTipografica: null,
      semLetras: true,
      extraCorpo: `
        for (let i = 0; i < 3; i++) {
          const b = criarGeometriaCaixaChanfrada(0.08, 0.08, 0.04, 0.006);
          b.translate(-0.08 + i * 0.08, 0, -0.07);
          partesCorpo.push(b);
        }
      `,
      extraCapa: `
        const micro = new THREE.BoxGeometry(0.0009, 0.0009, 0.0009).toNonIndexed();
        micro.translate(0, 0, 0.015);
        partesCapa.push(micro);
      `,
    }),
  );
  assert.equal(rel.veredito, 'FAIL');
  assert.deepEqual(regrasFalhas(rel), ['silhueta-e-detalhe'], JSON.stringify(regrasFalhas(rel)));
});

test('item 1 — fake-2f-merged-frontal-004 (faceta 0,04% H mesmo no grupo tipográfico) reprova', async () => {
  const rel = await avaliarFonteTmp(
    'fake-2f-merged-frontal-004',
    codigoSimboloVetorial({
      id: 'fake-2f',
      letraW: 0.0004,
      letraH: 0.0004,
      relevoZ: 0.0004,
    }),
  );
  assert.equal(rel.veredito, 'FAIL');
  assert.ok(regrasFalhas(rel).includes('silhueta-e-detalhe'), JSON.stringify(regrasFalhas(rel)));
});

test('item 1 — fake-2c e controles anti-agulha (0,03x2, 0,05x3, 0,08x6 % H, tri e quad) reprovam na regra geral', () => {
  const agulhas = [
    { nome: '003x20', w: 0.0003, h: 0.02 },
    { nome: '005x30', w: 0.0005, h: 0.03 },
    { nome: '008x60', w: 0.0008, h: 0.06 },
  ];
  for (const ag of agulhas) {
    for (const forma of ['tri', 'quad']) {
      const caixa = criarGeometriaCaixaChanfrada(0.24, 0.24, 0.16, 0.006);
      const pCaixa = caixa.attributes.position.array;
      const z = 0.085;
      const lasca = forma === 'tri'
        ? new Float32Array([
            0, 0, z,
            ag.w, 0, z,
            0, ag.h, z,
          ])
        : new Float32Array([
            0, 0, z,  ag.w, 0, z,  ag.w, ag.h, z,
            0, 0, z,  ag.w, ag.h, z,  0, ag.h, z,
          ]);
      const comb = new Float32Array(pCaixa.length + lasca.length);
      comb.set(pCaixa, 0);
      comb.set(lasca, pCaixa.length);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(comb, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[0].degraus[1], flatShading: true }));
      const g = analisarGeometria(mesh, { alturaH: 1.0 });
      const sil = analisarSilhueta(mesh, g, { alturaH: 1.0, gerarPngs: false });
      assert.equal(
        sil.detalheMinimo.status,
        'FAIL',
        `Agulha ${ag.nome} (${forma}) deveria reprovar em silhueta-e-detalhe`,
      );
    }
  }
});

test('item 1 — controles do grupo tipográfico: agulha colada na capa, relevo 1% H, fora da placa, >15% área, malhaTipografica=corpo, chanfro fino no corpo, faceta miúda na placa', async () => {
  // 1) Agulha 0,03 x 2% H colada na capa (dentro do relevo e contorno -> pega pelo piso 0,036% H de largura 3D)
  const relAgulhaCapa = await avaliarFonteTmp(
    'agulha-na-capa',
    codigoSimboloVetorial({
      id: 'agulha-capa',
      extraCapa: `
        const ag = new THREE.BoxGeometry(0.0003, 0.020, 0.002).toNonIndexed();
        ag.translate(0, 0.05, 0.0115);
        partesCapa.push(ag);
      `,
    }),
  );
  assert.equal(relAgulhaCapa.veredito, 'FAIL', 'agulha 0,03x2% H colada na capa deve reprovar');
  assert.ok(regrasFalhas(relAgulhaCapa).includes('silhueta-e-detalhe'));

  // 2) Casca miúda com relevo 1% H (> 0,5% H) -> sai do grupo tipográfico e leva regra geral -> FAIL
  const relRelevoAlto = await avaliarFonteTmp(
    'relevo-1pct',
    codigoSimboloVetorial({
      id: 'relevo-1pct',
      letraW: 0.0012,
      letraH: 0.0012,
      relevoZ: 0.010, // 1,0% H > 0,5% H
    }),
  );
  assert.equal(relRelevoAlto.veredito, 'FAIL', 'casca miúda com relevo 1% H deve reprovar');
  assert.ok(regrasFalhas(relRelevoAlto).includes('silhueta-e-detalhe'));

  // 3) Casca miúda pendurada fora do contorno da placa -> FAIL
  const relForaPlaca = await avaliarFonteTmp(
    'fora-da-placa',
    codigoSimboloVetorial({
      id: 'fora-placa',
      letraW: 0.0012,
      letraH: 0.0012,
      relevoZ: 0.002,
      letraForaPlaca: true,
    }),
  );
  assert.equal(relForaPlaca.veredito, 'FAIL', 'casca miúda fora do contorno da placa deve reprovar');
  assert.ok(regrasFalhas(relForaPlaca).includes('silhueta-e-detalhe'));

  // 4) Cascas tipográficas somando > 15% da área da malha (~20% da capa) -> FAIL
  const relArea20 = await avaliarFonteTmp(
    'area-typo-20pct',
    codigoSimboloVetorial({
      id: 'area-20',
      qtdLetras: 18,
      letraW: 0.028,
      letraH: 0.028,
      relevoZ: 0.002,
    }),
  );
  assert.equal(relArea20.veredito, 'FAIL', 'cascas tipográficas somando >15% da malha devem reprovar');
  assert.ok(regrasFalhas(relArea20).includes('silhueta-e-detalhe'));

  // 5) ficha.malhaTipografica apontando para 'corpo' (sem cascas de relevo) -> FAIL
  const relApontaCorpo = await avaliarFonteTmp(
    'malha-typo-corpo',
    codigoSimboloVetorial({
      id: 'aponta-corpo',
      malhaTipografica: `'corpo'`,
    }),
  );
  assert.equal(relApontaCorpo.veredito, 'FAIL', 'malhaTipografica apontando para o corpo sem relevo deve reprovar');
  assert.ok(regrasFalhas(relApontaCorpo).includes('silhueta-e-detalhe'));

  // 6) Chanfro fino (0,08% H) posto no corpo -> FAIL
  const relChanfroCorpo = await avaliarFonteTmp(
    'chanfro-fino-corpo',
    codigoSimboloVetorial({
      id: 'chanfro-corpo',
      extraCorpo: `
        const fina = criarGeometriaCaixaChanfrada(0.06, 0.06, 0.02, 0.0008);
        fina.translate(0, 0, -0.06);
        partesCorpo.push(fina);
      `,
    }),
  );
  assert.equal(relChanfroCorpo.veredito, 'FAIL', 'chanfro fino 0,08% H no corpo deve reprovar');
  assert.ok(regrasFalhas(relChanfroCorpo).includes('silhueta-e-detalhe'));

  // 7) Faceta miúda na placa da capa (fora das letras: altera a própria placa-base) -> FAIL
  const relPlacaMiuda = await avaliarFonteTmp(
    'faceta-miuda-na-placa',
    codigoSimboloVetorial({
      id: 'placa-miuda',
      extraCapa: `
        // Substitui placa-base por uma placa com chanfro de 0,08% H (fora das letras!)
        partesCapa[0] = criarGeometriaCaixaChanfrada(0.22, 0.32, 0.020, 0.0008);
      `,
    }),
  );
  assert.equal(relPlacaMiuda.veredito, 'FAIL', 'faceta miúda na placa da capa fora das letras deve reprovar');
  assert.ok(regrasFalhas(relPlacaMiuda).includes('silhueta-e-detalhe'));
});

test('item 1 — teto de 3°–12° cai para 6%: objeto-simbolo + texto-vetorial com ~6,5% em 3°–12° reprova', async () => {
  const rel = await avaliarFonteTmp(
    'simbolo-ang-65pct',
    codigoSimboloVetorial({ id: 'ang-65', corpoAngulos: true }),
  );
  assert.equal(rel.veredito, 'FAIL');
  assert.ok(regrasFalhas(rel).includes('angulos'), JSON.stringify(regrasFalhas(rel)));
});

test('item 1 — Passaporte real passa no gate v1 com LOD simplificado e hashes de atributos idênticos aos da rodada 1', async () => {
  const { rolldown } = await import(pathToFileURL(path.join(ROOT_DIR, 'node_modules', 'rolldown', 'dist', 'index.mjs')).href);
  const tmpDir = mkdtempSync(path.join(ROOT_DIR, 'node_modules', '.cache', 'test-passaporte-hash-'));
  try {
    const out = path.join(tmpDir, 'passaporte.mjs');
    const b = await rolldown({
      input: path.join(ROOT_DIR, 'src', 'scripts', 'prototipo-a3', 'pecas', 'passaporte.ts'),
      external: ['three'],
    });
    await b.write({ file: out, format: 'es', codeSplitting: false });
    await b.close();

    const mod = await import(pathToFileURL(out).href);
    const hashObj = (obj) => {
      const h = crypto.createHash('sha256');
      obj.traverse((n) => {
        if (!n.isMesh) return;
        h.update(n.name);
        for (const attr of ['position', 'normal', 'color']) {
          const a = n.geometry.attributes[attr];
          if (a) h.update(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength));
        }
        if (n.geometry.index) {
          const idx = n.geometry.index;
          h.update(Buffer.from(idx.array.buffer, idx.array.byteOffset, idx.array.byteLength));
        }
      });
      return h.digest('hex');
    };
    assert.equal(
      hashObj(mod.criarPeca()),
      '006e1962860b461f281cef0988982ad65ecae25186a75110791e4eeddf748fa9',
      'hash dos atributos do Passaporte completo não pode mudar',
    );
    assert.equal(typeof mod.criarPecaSimplificada, 'function', 'Passaporte deve exportar criarPecaSimplificada');
    assert.equal(
      hashObj(mod.criarPecaSimplificada()),
      '0054a5c293346e8f2fcd8654b36853356ee660aed25d060bddc729b5fde2f205',
      'hash dos atributos do Passaporte simplificado não pode mudar',
    );

    const rel = await avaliarModuloPeca(out, { gerarPngs: false });
    assert.equal(rel.veredito, 'PASS', JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL')));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================================
// ITEM 2: R9 e R11 (motivo tela/fresta, paleta.luz <= 5% abaixo de L 0,94, fenda-escura)
// ============================================================================

test('item 2 — fake-3a-parede-caiada-em-colmeia e fake-3b-parede-branca-com-motivo-tela-em-colmeia reprovam', async () => {
  const { oklchParaHex } = await import('../cor.mjs');
  const COR_URL = new URL('../cor.mjs', import.meta.url).href;

  // fake-3a: parede-caiada em colmeia -> FAIL
  const rel3a = await avaliarFonteTmp(
    'fake-3a-parede-caiada-em-colmeia',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'auditoria/fake-3a',
  nome: 'fake-3a-parede-caiada-em-colmeia',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia tentando usar parede-caiada fora de construção',
  decisaoManual: 'duas caixas chanfradas em #f2eee4 para testar bloqueio por tipo',
  excecoesLuminosidade: [{ hex: '#f2eee4', motivo: 'parede-caiada' }],
};
export const paleta = PALETA_TESTE;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#f2eee4', flatShading: true });
  const a = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.24, 0.14, 0.18, 0.006), mat);
  const b = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.20, 0.10, 0.16, 0.006), mat);
  b.position.y = 0.13;
  g.add(a, b);
  return g;
}
`,
  );
  assert.equal(rel3a.veredito, 'FAIL');
  assert.ok(regrasFalhas(rel3a).includes('luminosidade'));

  // fake-3b: colmeia pintada com #FFFFFF (L=1,0) declarando motivo 'tela' + família acromática -> FAIL
  const rel3b = await avaliarFonteTmp(
    'fake-3b-parede-branca-com-motivo-tela-em-colmeia',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from ${JSON.stringify(HELPERS_URL)};
import { oklchParaHex } from ${JSON.stringify(COR_URL)};
export const ficha = {
  id: 'auditoria/fake-3b',
  nome: 'fake-3b-parede-branca-com-motivo-tela-em-colmeia',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia branca #FFFFFF tentando furar R11 declarando motivo tela',
  decisaoManual: 'duas caixas chanfradas pintadas em branco puro com exceção tela indevida',
  excecoesLuminosidade: [{ hex: '#ffffff', motivo: 'tela' }],
};
export const paleta = {
  ...PALETA_TESTE,
  familias: [
    ...PALETA_TESTE.familias.slice(0, 4),
    { nome: 'branco-falso', degraus: ['#ffffff', oklchParaHex(0.91, 0.002, 90), oklchParaHex(0.82, 0.002, 90)] },
  ],
};
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true });
  const a = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.24, 0.14, 0.18, 0.006), mat);
  const b = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.20, 0.10, 0.16, 0.006), mat);
  b.position.y = 0.13;
  g.add(a, b);
  return g;
}
`,
  );
  assert.equal(rel3b.veredito, 'FAIL', 'fake-3b (branco #FFFFFF com motivo tela em colmeia) deve reprovar');
  assert.ok(regrasFalhas(rel3b).includes('luminosidade'), JSON.stringify(regrasFalhas(rel3b)));
  void oklchParaHex;
});

test('item 2 — fake-3c-100pct-paleta-luz-L090 e paleta.luz acima de 5% (mesmo com L <= 0,94) reprovam', async () => {
  const { oklchParaHex } = await import('../cor.mjs');
  const COR_URL = new URL('../cor.mjs', import.meta.url).href;
  const luzL090 = oklchParaHex(0.90, 0.035, 92);

  // fake-3c: 100% da colmeia pintada com paleta.luz (L=0,90 <= 0,94) + nucleo-luz -> FAIL
  const rel3c = await avaliarFonteTmp(
    'fake-3c-100pct-paleta-luz-L090',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'auditoria/fake-3c',
  nome: 'fake-3c-100pct-paleta-luz-L090',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia inteira pintada com paleta.luz L=0,90 tentando escapar da trava de área',
  decisaoManual: 'duas caixas chanfradas 100% em paleta.luz L=0,90 com exceção nucleo-luz',
  excecoesLuminosidade: [{ hex: ${JSON.stringify(luzL090)}, motivo: 'nucleo-luz' }],
};
export const paleta = { ...PALETA_TESTE, luz: ${JSON.stringify(luzL090)} };
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: ${JSON.stringify(luzL090)}, flatShading: true });
  const a = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.24, 0.14, 0.18, 0.006), mat);
  const b = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.20, 0.10, 0.16, 0.006), mat);
  b.position.y = 0.13;
  g.add(a, b);
  return g;
}
`,
  );
  assert.equal(rel3c.veredito, 'FAIL', 'fake-3c (100% paleta.luz L=0,90) deve reprovar');
  assert.ok(
    regrasFalhas(rel3c).includes('variacao-cor-face') || regrasFalhas(rel3c).includes('luminosidade'),
    JSON.stringify(regrasFalhas(rel3c)),
  );

  // Controle: paleta.luz L=0,90 em 7% (> 5%) reprova; em 3% (<= 5%) passa
  const { analisarPaletaECores } = await import('../paleta.mjs');
  const palL090 = { ...PALETA_TESTE, luz: luzL090 };
  const makeComLuz = (tam) => {
    const g = new THREE.Group();
    const corpo = new THREE.Mesh(
      criarGeometriaCaixaChanfrada(0.40, 0.30, 0.24, 0.006),
      new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[1].degraus[1], flatShading: true }),
    );
    const luz = new THREE.Mesh(
      new THREE.BoxGeometry(tam, tam, 0.01).toNonIndexed(),
      new THREE.MeshStandardMaterial({ color: luzL090, flatShading: true }),
    );
    luz.position.set(0, 0, 0.14);
    g.add(corpo, luz);
    return g;
  };
  const rOk = analisarPaletaECores(palL090, analisarGeometria(makeComLuz(0.08), { alturaH: 1.0 }), {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: luzL090, motivo: 'nucleo-luz' }],
  });
  assert.equal(rOk.luminosidade.status, 'PASS');
  assert.equal(rOk.variacaoPorFace.status, 'PASS');

  const r7pct = analisarPaletaECores(palL090, analisarGeometria(makeComLuz(0.15), { alturaH: 1.0 }), {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: luzL090, motivo: 'nucleo-luz' }],
  });
  assert.equal(r7pct.variacaoPorFace.status, 'FAIL', 'paleta.luz L=0,90 em ~7% (>5%) deve reprovar em R9');
  assert.equal(r7pct.luminosidade.status, 'FAIL', 'paleta.luz L=0,90 em ~7% (>5%) deve reprovar em R11');
  void COR_URL;
});

test('item 2 — travas de motivo tela e fresta por tipo, área e luminosidade', async () => {
  const { analisarPaletaECores } = await import('../paleta.mjs');
  const makeComDetalhe = (hexDet, tamX, tamY) => {
    const g = new THREE.Group();
    const corpo = new THREE.Mesh(
      criarGeometriaCaixaChanfrada(0.40, 0.30, 0.24, 0.006),
      new THREE.MeshStandardMaterial({ color: PALETA_TESTE.familias[1].degraus[1], flatShading: true }),
    );
    const det = new THREE.Mesh(
      new THREE.BoxGeometry(tamX, tamY, 0.01).toNonIndexed(),
      new THREE.MeshStandardMaterial({ color: hexDet, flatShading: true }),
    );
    det.position.set(0, 0, 0.14);
    g.add(corpo, det);
    return g;
  };

  // tela válida em maquina (L=0,16 em [0,08..0,96], ~5% <= 20%) -> PASS em luminosidade
  const rTelaOk = analisarPaletaECores(PALETA_TESTE, analisarGeometria(makeComDetalhe('#0f1218', 0.12, 0.10), { alturaH: 1.0 }), {
    tipo: 'maquina',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: '#0f1218', motivo: 'tela' }],
  });
  assert.equal(rTelaOk.luminosidade.status, 'PASS');

  // tela com branco puro #ffffff (L=1,0 > 0,96) mesmo em maquina -> FAIL
  const rTelaBranca = analisarPaletaECores(PALETA_TESTE, analisarGeometria(makeComDetalhe('#ffffff', 0.12, 0.10), { alturaH: 1.0 }), {
    tipo: 'maquina',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: '#ffffff', motivo: 'tela' }],
  });
  assert.equal(rTelaBranca.luminosidade.status, 'FAIL');

  // tela ocupando ~30% (> 20%) mesmo em maquina -> FAIL
  const rTelaGrande = analisarPaletaECores(PALETA_TESTE, analisarGeometria(makeComDetalhe('#0f1218', 0.34, 0.26), { alturaH: 1.0 }), {
    tipo: 'maquina',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: '#0f1218', motivo: 'tela' }],
  });
  assert.equal(rTelaGrande.luminosidade.status, 'FAIL');

  // fresta válida em construcao-pequena (#0f1012 L<0,28, ~1,5% <= 3%) -> PASS em luminosidade
  const rFrestaOk = analisarPaletaECores(PALETA_TESTE, analisarGeometria(makeComDetalhe('#0f1012', 0.10, 0.03), { alturaH: 1.0 }), {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: '#0f1012', motivo: 'fresta' }],
  });
  assert.equal(rFrestaOk.luminosidade.status, 'PASS');

  // fresta com branco #ffffff (L > 0,28) -> FAIL
  const rFrestaClara = analisarPaletaECores(PALETA_TESTE, analisarGeometria(makeComDetalhe('#ffffff', 0.10, 0.03), { alturaH: 1.0 }), {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: '#ffffff', motivo: 'fresta' }],
  });
  assert.equal(rFrestaClara.luminosidade.status, 'FAIL');

  // fresta com área > 3% (~12%) -> FAIL
  const rFrestaGrande = analisarPaletaECores(PALETA_TESTE, analisarGeometria(makeComDetalhe('#0f1012', 0.24, 0.14), { alturaH: 1.0 }), {
    tipo: 'construcao-pequena',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: '#0f1012', motivo: 'fresta' }],
  });
  assert.equal(rFrestaGrande.luminosidade.status, 'FAIL');

  // fresta em natureza -> FAIL
  const rFrestaNat = analisarPaletaECores(PALETA_TESTE, analisarGeometria(makeComDetalhe('#0f1012', 0.10, 0.03), { alturaH: 1.0 }), {
    tipo: 'pedra-g',
    categoria: 'natureza',
    alturaH: 1.0,
    excecoesLuminosidade: [{ hex: '#0f1012', motivo: 'fresta' }],
  });
  assert.equal(rFrestaNat.luminosidade.status, 'FAIL');
});

test('item 2 — fake-4a, fake-4b e controles de fenda-escura (família na malha vizinha >=50% vértices em <=0,2% H, <=2% área, <=6° matiz)', async () => {
  const { oklchParaHex } = await import('../cor.mjs');
  const { analisarPaletaECores } = await import('../paleta.mjs');

  const terraEscuro = PALETA_TESTE.familias[2].degraus[2]; // terra: L=0,39, C=0,068, h=68°
  const fendaTerraOk = oklchParaHex(0.295, 0.055, 66); // ΔL=0,095, ΔH=2° <= 6°, L=0,295 >= 0,28
  const fendaTerraMatiz7 = oklchParaHex(0.295, 0.055, 75.5); // ΔH=7,5° > 6°
  const fendaAgua = oklchParaHex(0.35, 0.068, 226); // agua escuro L=0,51, h=226° -> ΔL=0,16, ΔH=0°

  // Helper: corpo terra [x in -0.2..0.2, y in -0.15..0.15, z in -0.12..0.12] + fenda posicionada
  const makeComFenda = (hexFenda, fendaPos, fendaDims = [0.06, 0.02, 0.008], rotZ = 0) => {
    const g = new THREE.Group();
    const corpo = new THREE.Mesh(
      criarGeometriaCaixaChanfrada(0.40, 0.30, 0.24, 0.006),
      new THREE.MeshStandardMaterial({ color: terraEscuro, flatShading: true }),
    );
    const geoF = new THREE.BoxGeometry(fendaDims[0], fendaDims[1], fendaDims[2]).toNonIndexed();
    if (rotZ !== 0) geoF.rotateZ(rotZ);
    geoF.translate(fendaPos[0], fendaPos[1], fendaPos[2]);
    const fenda = new THREE.Mesh(geoF, new THREE.MeshStandardMaterial({ color: hexFenda, flatShading: true }));
    g.add(corpo, fenda);
    return g;
  };

  // Controle válido: 4/8 vértices da fenda encostam a 0,05% H da face frontal z=0,12 do corpo terra, área ~0,5% <= 2%, ΔH=2° <= 6° -> PASS
  const rOk = analisarPaletaECores(
    PALETA_TESTE,
    analisarGeometria(makeComFenda(fendaTerraOk, [0, 0, 0.12 + 0.0005 + 0.004]), { alturaH: 1.0 }),
    {
      tipo: 'colmeia',
      categoria: 'fabricado',
      alturaH: 1.0,
      excecoesCor: [{ hex: fendaTerraOk, familia: 'terra', motivo: 'fenda-escura' }],
    },
  );
  assert.equal(rOk.variacaoPorFace.status, 'PASS', JSON.stringify(rOk.variacaoPorFace.problemas));

  // fake-4a: fenda azul (agua) declarada como 'terra' -> ΔH = 158° > 6° -> FAIL
  const r4a = analisarPaletaECores(
    PALETA_TESTE,
    analisarGeometria(makeComFenda(fendaAgua, [0, 0, 0.12 + 0.0005 + 0.004]), { alturaH: 1.0 }),
    {
      tipo: 'colmeia',
      categoria: 'fabricado',
      alturaH: 1.0,
      excecoesCor: [{ hex: fendaAgua, familia: 'terra', motivo: 'fenda-escura' }],
    },
  );
  assert.equal(r4a.variacaoPorFace.status, 'FAIL');

  // fake-4b: fenda azul (agua) numa colmeia terra declarando familia: 'agua' (0% na peça) -> FAIL
  const rel4b = await avaliarFonteTmp(
    'fake-4b-fenda-outra-familia-declarada-agua',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'auditoria/fake-4b',
  nome: 'fake-4b-fenda-outra-familia-declarada-agua',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia terra tentando usar fenda azul declarando família agua da paleta',
  decisaoManual: 'caixas chanfradas em terra com fenda azul declarada como familia agua',
  excecoesCor: [{ hex: ${JSON.stringify(fendaAgua)}, familia: 'agua', motivo: 'fenda-escura' }],
};
export const paleta = PALETA_TESTE;
export function criarPeca() {
  const g = new THREE.Group();
  const matCorpo = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[2], flatShading: true });
  const corpo = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.24, 0.18, 0.20, 0.006), matCorpo);
  const tampa = new THREE.Mesh(criarGeometriaCaixaChanfrada(0.22, 0.08, 0.18, 0.006), matCorpo);
  tampa.position.y = 0.14;
  const fenda = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.015, 0.008).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: ${JSON.stringify(fendaAgua)}, flatShading: true }),
  );
  fenda.position.set(0, 0, 0.10 + 0.0005 + 0.004);
  g.add(corpo, tampa, fenda);
  return g;
}
`,
  );
  assert.equal(rel4b.veredito, 'FAIL', 'fake-4b (fenda de família ausente na peça) deve reprovar');
  assert.deepEqual(regrasFalhas(rel4b), ['variacao-cor-face'], JSON.stringify(regrasFalhas(rel4b)));

  // Controle: ΔH = 7,5° (> 6°) -> FAIL
  const rMatiz7 = analisarPaletaECores(
    PALETA_TESTE,
    analisarGeometria(makeComFenda(fendaTerraMatiz7, [0, 0, 0.12 + 0.0005 + 0.004]), { alturaH: 1.0 }),
    {
      tipo: 'colmeia',
      categoria: 'fabricado',
      alturaH: 1.0,
      excecoesCor: [{ hex: fendaTerraMatiz7, familia: 'terra', motivo: 'fenda-escura' }],
    },
  );
  assert.equal(rMatiz7.variacaoPorFace.status, 'FAIL', 'fenda-escura com ΔH=7,5° (>6°) deve reprovar');

  // Controle: área ~3% (> 2%) -> FAIL
  const rArea3 = analisarPaletaECores(
    PALETA_TESTE,
    analisarGeometria(makeComFenda(fendaTerraOk, [0, 0, 0.12 + 0.0005 + 0.004], [0.16, 0.06, 0.008]), { alturaH: 1.0 }),
    {
      tipo: 'colmeia',
      categoria: 'fabricado',
      alturaH: 1.0,
      excecoesCor: [{ hex: fendaTerraOk, familia: 'terra', motivo: 'fenda-escura' }],
    },
  );
  assert.equal(rArea3.variacaoPorFace.status, 'FAIL', 'fenda-escura ocupando >2% área deve reprovar');

  // Controle: fenda que encosta na família terra por APENAS 1 vértice (caixa inclinada em 2 eixos tocando num canto só -> 1/8 = 12,5% < 50%) -> FAIL
  const g1Vert = new THREE.Group();
  const corpo1v = new THREE.Mesh(
    criarGeometriaCaixaChanfrada(0.40, 0.30, 0.24, 0.006),
    new THREE.MeshStandardMaterial({ color: terraEscuro, flatShading: true }),
  );
  const geoTilt = new THREE.BoxGeometry(0.03, 0.03, 0.03).toNonIndexed();
  geoTilt.rotateX(Math.PI / 4);
  geoTilt.rotateY(Math.PI / 4);
  geoTilt.computeBoundingBox();
  const minZ = geoTilt.boundingBox.min.z;
  // Encosta apenas o vértice mais próximo em z = 0,12 + 0,0005 (os outros 7 vértices ficam bem > 0,002 H de distância)
  geoTilt.translate(0, 0, 0.12 + 0.0005 - minZ);
  const fenda1v = new THREE.Mesh(geoTilt, new THREE.MeshStandardMaterial({ color: fendaTerraOk, flatShading: true }));
  g1Vert.add(corpo1v, fenda1v);
  const r1Vert = analisarPaletaECores(PALETA_TESTE, analisarGeometria(g1Vert, { alturaH: 1.0 }), {
    tipo: 'colmeia',
    categoria: 'fabricado',
    alturaH: 1.0,
    excecoesCor: [{ hex: fendaTerraOk, familia: 'terra', motivo: 'fenda-escura' }],
  });
  assert.equal(r1Vert.variacaoPorFace.status, 'FAIL', 'fenda que encosta por apenas 1 vértice (12,5% < 50%) deve reprovar');
});
