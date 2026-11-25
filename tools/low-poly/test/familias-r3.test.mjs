import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { LIMITES, obterFamiliaDoTipo } from '../limites.mjs';
import { analisarGeometria } from '../geometria.mjs';
import { analisarPaletaECores } from '../paleta.mjs';
import { avaliarModuloPeca } from '../gate.mjs';
import { oklchParaHex } from '../cor.mjs';
import { PALETA_TESTE, criarGeometriaCaixaChanfrada } from '../pecas-teste/_helpers.mjs';

const THREE_URL = import.meta.resolve('three');
const BASE_URL = new URL('./conjunto-congelado/_base.mjs', import.meta.url).href;

test('3a — todas as 5 famílias cobrem 100% dos tipos declarados em LIMITES.triangulosPorTipo', () => {
  const familiasEsperadas = ['organico', 'estrutura', 'maquina-veiculo', 'placa', 'objeto-simbolo'];
  assert.deepEqual(Object.keys(LIMITES.familias), familiasEsperadas);
  for (const tipo of Object.keys(LIMITES.triangulosPorTipo)) {
    const fam = obterFamiliaDoTipo(tipo, LIMITES);
    assert.ok(fam, `tipo "${tipo}" deve pertencer a uma das 5 famílias`);
  }
});

test('3b — fenda-escura por contorno (>= 35%) e contenção (<= 1,5% H): reprova fenda espetada 6% H (fake-r2-08)', () => {
  const terraEscuro = PALETA_TESTE.familias[2].degraus[2];
  const fendaTerraOk = oklchParaHex(0.295, 0.055, 66);

  // Fenda encostada por toda a face traseira, mas espetada 6% H para fora (profundidade 0,06 H > 0,015 H) -> FAIL
  const gEspetada = new THREE.Group();
  const corpo = new THREE.Mesh(
    criarGeometriaCaixaChanfrada(0.40, 0.30, 0.24, 0.006),
    new THREE.MeshStandardMaterial({ color: terraEscuro, flatShading: false }),
  );
  const fenda = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.015, 0.06).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: fendaTerraOk, flatShading: false }),
  );
  // Face traseira em z = 0,12 + 0,0005, ponta frontal em z = 0,1805 (distância 6,05% H > 1,5% H)
  fenda.position.set(0, 0, 0.12 + 0.0005 + 0.03);
  gEspetada.add(corpo, fenda);

  const res = analisarPaletaECores(
    PALETA_TESTE,
    analisarGeometria(gEspetada, { alturaH: 1.0 }),
    {
      tipo: 'colmeia',
      categoria: 'fabricado',
      alturaH: 1.0,
      excecoesCor: [{ hex: fendaTerraOk, familia: 'terra', motivo: 'fenda-escura' }],
    },
  );
  assert.equal(res.variacaoPorFace.status, 'FAIL', 'fenda espetada 6% H fora da família deve reprovar');
});

test('3c — família placa: relevo acima de 1,20% H (1,6% H) reprova em silhueta-e-detalhe', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'gate-placa-relevo-'));
  try {
    const arq = path.join(dir, 'placa-relevo-alto.mjs');
    writeFileSync(
      arq,
      `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'r3/placa-relevo-alto',
  nome: 'Placa com relevo 1,6% H (> 1,2% H)',
  tipo: 'placa',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'placa com letra saltada demais fora do limite da família placa',
  decisaoManual: 'testar teto de relevo 1,20% H na família placa',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'placa-tabua',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const tabua = criarPrismaChanfrado(0.32, 0.14, 0.024, 0.006);
  const barra = new THREE.BoxGeometry(0.015, 0.06, 0.016).toNonIndexed();
  barra.translate(0, 0, 0.012 + 0.0082);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false });
  mat.userData.excecaoRegra1 = 'texto-vetorial';
  const m = new THREE.Mesh(
    juntarPartesColoridas([
      { geo: tabua, cor: paleta.familias[1].degraus[1] },
      { geo: barra, cor: paleta.familias[2].degraus[0] },
    ]),
    mat,
  );
  m.name = 'placa-tabua';
  return m;
}
`,
      'utf8',
    );
    const rel = await avaliarModuloPeca(arq, { gerarPngs: false });
    assert.equal(rel.veredito, 'FAIL');
    const falhas = rel.regras.filter((r) => r.status === 'FAIL').map((r) => r.id);
    assert.ok(falhas.includes('silhueta-e-detalhe'), JSON.stringify(falhas));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
