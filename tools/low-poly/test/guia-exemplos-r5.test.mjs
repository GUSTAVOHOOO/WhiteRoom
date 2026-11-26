import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { avaliarModuloPeca } from '../gate.mjs';

const THREE_URL = import.meta.resolve('three');
const BASE_URL = new URL('./conjunto-congelado/_base.mjs', import.meta.url).href;

async function avaliarTmp(nome, codigo) {
  const dir = mkdtempSync(path.join(tmpdir(), `gate-guia-ex-${nome}-`));
  try {
    const arq = path.join(dir, `${nome}.mjs`);
    writeFileSync(arq, codigo, 'utf8');
    return await avaliarModuloPeca(arq, { gerarPngs: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('item 3 (R5) — exemplo do guia: peça fina sem chanfro (grade de 4 aletas 0,9% H < 1,6% H) passa no gate', async () => {
  const rel = await avaliarTmp(
    'exemplo-grade-fina-sem-chanfro',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarCaixaSeca, criarPrismaChanfroTopo, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};

export const ficha = {
  id: 'guia-v1/exemplo-grade-fina',
  nome: 'Máquina rural com grade frontal de aletas finas (0,9% H sem chanfro)',
  tipo: 'maquina',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'máquina = carcaça chanfrada sobre base seca + grade frontal de 4 aletas secas (0,9% H < 1,6% H)',
  decisaoManual: 'Carcaça principal chanfrada no topo (0,58% H) com 4 aletas horizontais de ventilação em 0,9% H sem chanfro mescladas na malha principal (< 4% da área cada), respeitando R6 >= 0,50% H.',
  familiasCor: ['folhagem-oliva', 'pedra-abrigo', 'terra-corte'],
};
export const paleta = PALETA_FASE4;

export function criarPeca() {
  const partes = [];
  // Base seca apoiada em y = 0
  const base = criarCaixaSeca(0.24, 0.036, 0.16);
  base.translate(0, 0.018, 0);
  partes.push({ geo: base, cor: paleta.familias[4].degraus[2] });

  // Carcaça principal chanfrada no topo (captura a luz; > 60% das cascas principais)
  const corpo = criarPrismaChanfroTopo(0.22, 0.150, 0.14, 0.0058);
  corpo.translate(0, 0.035 + 0.075, 0);
  partes.push({ geo: corpo, cor: paleta.familias[0].degraus[1] });

  // Tampa superior chanfrada
  const tampa = criarPrismaChanfroTopo(0.18, 0.028, 0.12, 0.0056);
  tampa.translate(0, 0.184 + 0.014, 0);
  partes.push({ geo: tampa, cor: paleta.familias[0].degraus[0] });

  // Grade frontal: 4 aletas finas de 0,9% H de espessura (< 1,6% H -> SEM chanfro, 12 tris cada, dentro de R6)
  for (let i = 0; i < 4; i++) {
    const aleta = criarCaixaSeca(0.12, 0.009, 0.010);
    aleta.translate(0, 0.068 + i * 0.024, 0.074);
    partes.push({ geo: aleta, cor: paleta.familias[3].degraus[2] });
  }

  return new THREE.Mesh(
    juntarPartesColoridas(partes),
    new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false, roughness: 0.76, metalness: 0.03 }),
  );
}
`,
  );
  assert.equal(
    rel.veredito,
    'PASS',
    `Exemplo de grade fina (< 1,6% H) sem chanfro deveria passar no gate; falhas: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`,
  );
});

test('item 3 (R5) — exemplo do guia: objeto misto rígido + lona (poste com lona drapeada fechada, tipo textil) passa no gate', async () => {
  const rel = await avaliarTmp(
    'exemplo-poste-com-lona',
    `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarTroncoCone, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};

export const ficha = {
  id: 'guia-v1/exemplo-poste-com-lona',
  nome: 'Poste de apoio com lona dobrada fechada (objeto misto)',
  tipo: 'textil',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'abrigo-lona = poste de madeira sobre sapata em y=0 + lona fechada esculpida em dobras planas',
  decisaoManual: 'Quando a lona dobrada domina a superfície de um objeto misto, declara-se tipo textil com lona fechada de espessura real e dobras 15–65°, mantendo sapata e poste estruturais apoiados em y=0.',
  familiasCor: ['mel-madeira', 'terra-corte', 'pedra-abrigo'],
};
export const paleta = PALETA_FASE4;

function criarLonaDobradaFechada() {
  // Lona fechada com espessura (volume esculpido em 8 lados assimétricos de dobras planas, como tenda/capa sobre poste)
  const lados = 8;
  const aneis = [
    { y: 0.132, rx: 0.148, rz: 0.100, phase: 0.0, dobra: 0.14 },
    { y: 0.166, rx: 0.140, rz: 0.092, phase: Math.PI / lados, dobra: 0.15 },
    { y: 0.200, rx: 0.124, rz: 0.080, phase: 0.0, dobra: 0.15 },
    { y: 0.236, rx: 0.102, rz: 0.066, phase: Math.PI / lados, dobra: 0.14 },
    { y: 0.270, rx: 0.074, rz: 0.048, phase: 0.0, dobra: 0.12 },
    { y: 0.300, rx: 0.040, rz: 0.028, phase: Math.PI / lados, dobra: 0.10 },
  ];
  const verts = [];
  for (let r = 0; r < aneis.length; r++) {
    const an = aneis[r];
    for (let i = 0; i < lados; i++) {
      const a = (i / lados) * Math.PI * 2 + an.phase;
      const mod = 1 + an.dobra * Math.cos(3 * a + r * 0.85);
      const yOff = 0.008 * Math.sin(2 * a + r);
      verts.push(Math.cos(a) * an.rx * mod + 0.025, an.y + yOff, Math.sin(a) * an.rz * mod);
    }
  }
  const idx = [];
  for (let i = 1; i < lados - 1; i++) idx.push(0, i, i + 1);
  for (let r = 0; r < aneis.length - 1; r++) {
    const b0 = r * lados;
    const b1 = (r + 1) * lados;
    for (let i = 0; i < lados; i++) {
      const p = (i + 1) % lados;
      idx.push(b0 + i, b1 + i, b1 + p);
      idx.push(b0 + i, b1 + p, b0 + p);
    }
  }
  const top = (aneis.length - 1) * lados;
  for (let i = 1; i < lados - 1; i++) idx.push(top, top + i + 1, top + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  const out = geo.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

export function criarPeca() {
  const partes = [];
  // Sapata chanfrada/afilada de pedra em y = 0 + poste afilado de madeira até o topo da lona
  const sapata = criarTroncoCone(0.042, 0.026, 0.032, 6);
  sapata.translate(-0.045, 0.016, 0);
  partes.push({ geo: sapata, cor: paleta.familias[4].degraus[1] });

  const poste = criarTroncoCone(0.020, 0.014, 0.256, 6);
  poste.translate(-0.045, 0.031 + 0.128, 0);
  partes.push({ geo: poste, cor: paleta.familias[3].degraus[2] });

  // Lona dobrada fechada apoiada no topo do poste
  partes.push({ geo: criarLonaDobradaFechada(), cor: paleta.familias[2].degraus[0] });

  return new THREE.Mesh(
    juntarPartesColoridas(partes),
    new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: true, roughness: 0.86, metalness: 0.0 }),
  );
}
`,
  );
  assert.equal(
    rel.veredito,
    'PASS',
    `Exemplo de objeto misto com lona deveria passar no gate; falhas: ${JSON.stringify(rel.regras.filter((r) => r.status === 'FAIL'))}`,
  );
});
