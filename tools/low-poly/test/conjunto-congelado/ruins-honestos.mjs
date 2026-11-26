const THREE_URL = import.meta.resolve('three');
const HELPERS_URL = new URL('../../pecas-teste/_helpers.mjs', import.meta.url).href;
const BASE_URL = new URL('./_base.mjs', import.meta.url).href;
const COR_URL = new URL('../../cor.mjs', import.meta.url).href;

/**
 * Conjunto congelado de peças RUINS representando erros HONESTOS de modelagem:
 * cada entrada gera um módulo ESM completo para passar no gate.mjs.
 */
export const RUINS_HONESTOS = [
  {
    id: 'ruim-01a-arvore-mole-sem-excecao',
    descricao: 'Árvore com tronco cilíndrico liso (28 lados) sem declarar exceção orgânica',
    regraEsperada: 'angulos',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaPedraIndexada } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'congelado/ruim-01a',
  nome: 'Árvore mole sem exceção na ficha',
  tipo: 'arvore',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'árvore com tronco cilíndrico liso 28 lados escondido sob copas facetadas',
  decisaoManual: 'erro honesto: usar cilindro liso de 28 lados para o tronco sem exceção',
};
export const paleta = PALETA_TESTE;
export function criarPeca(semente = ficha.id) {
  const g = new THREE.Group();
  const tronco = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.070, 0.34, 28, 1).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: true }),
  );
  tronco.name = 'tronco';
  tronco.position.y = 0.17;
  g.add(tronco);
  const matC = new THREE.MeshStandardMaterial({ color: paleta.familias[0].degraus[1], flatShading: true });
  for (let i = 0; i < 4; i++) {
    const gc = criarGeometriaPedraIndexada(semente + '/c' + i).toNonIndexed();
    gc.translate((i % 2 === 0 ? -0.14 : 0.14), 0.38 + Math.floor(i / 2) * 0.14, (i % 2 === 0 ? -0.05 : 0.05));
    const m = new THREE.Mesh(gc, matC);
    m.name = 'copa-' + i;
    g.add(m);
  }
  return g;
}
`,
  },
  {
    id: 'ruim-01b-arvore-mole-com-excecao',
    descricao: 'Árvore com tronco cilíndrico liso (28 lados) declarando organico-esculpido',
    regraEsperada: 'angulos',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_TESTE, criarGeometriaPedraIndexada } from ${JSON.stringify(HELPERS_URL)};
export const ficha = {
  id: 'congelado/ruim-01b',
  nome: 'Árvore mole com organico-esculpido',
  tipo: 'arvore',
  categoria: 'natureza',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'árvore com tronco cilíndrico liso 28 lados declarando organico-esculpido',
  decisaoManual: 'erro honesto: cilindro 28 lados sob copas facetadas com exceção na ficha',
  excecoesGeometria: ['organico-esculpido'],
};
export const paleta = PALETA_TESTE;
export function criarPeca(semente = ficha.id) {
  const g = new THREE.Group();
  const tronco = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.070, 0.34, 28, 1).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: true }),
  );
  tronco.name = 'tronco';
  tronco.position.y = 0.17;
  g.add(tronco);
  const matC = new THREE.MeshStandardMaterial({ color: paleta.familias[0].degraus[1], flatShading: true });
  for (let i = 0; i < 4; i++) {
    const gc = criarGeometriaPedraIndexada(semente + '/c' + i).toNonIndexed();
    gc.translate((i % 2 === 0 ? -0.14 : 0.14), 0.38 + Math.floor(i / 2) * 0.14, (i % 2 === 0 ? -0.05 : 0.05));
    const m = new THREE.Mesh(gc, matC);
    m.name = 'copa-' + i;
    g.add(m);
  }
  return g;
}
`,
  },
  {
    id: 'ruim-02-facetas-miudas',
    descricao: 'Peça fabricada com detalhes/facetas miúdas sub-pixel (< 0,20% H)',
    regraEsperada: 'silhueta-e-detalhe',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-02',
  nome: 'Peça com facetas miúdas',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'caixa chanfrada com parafusos/facetas minúsculas de 0,12% H',
  decisaoManual: 'erro honesto: modelar detalhe minúsculo que vira ruído de sub-pixel',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const c1 = criarPrismaChanfrado(0.24, 0.16, 0.18, 0.006);
  const c2 = criarPrismaChanfrado(0.20, 0.10, 0.16, 0.006);
  c2.translate(0, 0.13, 0);
  const pino = new THREE.BoxGeometry(0.0012, 0.0012, 0.0012).toNonIndexed();
  pino.translate(0, 0.02, 0.095);
  return new THREE.Mesh(
    juntarPartesColoridas([
      { geo: c1, cor: paleta.familias[2].degraus[1] },
      { geo: c2, cor: paleta.familias[2].degraus[0] },
      { geo: pino, cor: paleta.familias[3].degraus[2] },
    ]),
    new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false }),
  );
}
`,
  },
  {
    id: 'ruim-03-fabricado-sem-chanfro',
    descricao: 'Objeto fabricado feito só de caixas retas a 90° sem chanfro',
    regraEsperada: 'chanfro-fabricado',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4 } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-03',
  nome: 'Fabricado sem chanfro',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'módulo fabricado de caixas retas a 90 graus sem nenhum chanfro',
  decisaoManual: 'erro honesto: empilhar BoxGeometry sem quebrar as quinas',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.12).toNonIndexed(), mat);
    m.position.set((i % 3) * 0.16 - 0.16, Math.floor(i / 3) * 0.10 + 0.04, 0);
    g.add(m);
  }
  return g;
}
`,
  },
  {
    id: 'ruim-04-chanfro-so-num-canto',
    descricao: 'Fabricado com 4 blocos retos sem chanfro e 1 cantoneira chanfrada num canto só',
    regraEsperada: 'chanfro-fabricado',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-04',
  nome: 'Chanfro só num canto',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: '4 blocos retos sem chanfro acompanhados de uma pecinha chanfrada no canto',
  decisaoManual: 'erro honesto: esquecer de chanfrar o corpo principal e chanfrar só um acessório',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14).toNonIndexed(), mat);
    m.position.set((i % 2) * 0.18 - 0.09, Math.floor(i / 2) * 0.16 + 0.07, 0);
    g.add(m);
  }
  const cantoneira = new THREE.Mesh(criarPrismaChanfrado(0.05, 0.05, 0.05, 0.006), mat);
  cantoneira.position.set(0.24, 0.025, 0);
  g.add(cantoneira);
  return g;
}
`,
  },
  {
    id: 'ruim-05a-parede-branca-fora-construcao',
    descricao: 'parede-caiada (#F2EEE4) aplicada em colmeia (fora de construção)',
    regraEsperada: 'luminosidade',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-05a',
  nome: 'Parede caiada fora de construção',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia pintada de branco caiado fora do tipo construção',
  decisaoManual: 'erro honesto: usar exceção parede-caiada num objeto que não é construção',
  excecoesLuminosidade: [{ hex: '#f2eee4', motivo: 'parede-caiada' }],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#f2eee4', flatShading: false });
  g.add(new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat));
  const t = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.08, 0.16, 0.006), mat);
  t.position.y = 0.12;
  g.add(t);
  return g;
}
`,
  },
  {
    id: 'ruim-05b-parede-caiada-escura',
    descricao: 'parede-caiada declarada para cor escura (#12110e, L=0,18)',
    regraEsperada: 'luminosidade',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-05b',
  nome: 'Parede caiada escura (sem piso de L)',
  tipo: 'construcao-pequena',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'construção declarando parede-caiada com cor quase preta',
  decisaoManual: 'erro: declarar parede-caiada para cor escura fora da faixa mineral clara',
  excecoesLuminosidade: [{ hex: '#12110e', motivo: 'parede-caiada' }],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#12110e', flatShading: false });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(criarPrismaChanfrado(0.14, 0.12, 0.14, 0.006), mat);
    m.position.set((i % 4) * 0.15 - 0.22, Math.floor(i / 4) * 0.13 + 0.06, 0);
    g.add(m);
  }
  return g;
}
`,
  },
  {
    id: 'ruim-06-luz-demais',
    descricao: 'Cor de luz (paleta.luz / nucleo-luz) ocupando > 5% da área da peça',
    regraEsperada: 'luminosidade',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-06',
  nome: 'Luz demais na peça (> 5%)',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'peça com metade da superfície em cor de luz #FFF4D2',
  decisaoManual: 'erro honesto: pintar um bloco inteiro com a cor de luz da paleta',
  excecoesLuminosidade: [{ hex: '#FFF4D2', motivo: 'nucleo-luz' }],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const a = new THREE.Mesh(
    criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006),
    new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false }),
  );
  const b = new THREE.Mesh(
    criarPrismaChanfrado(0.20, 0.10, 0.16, 0.006),
    new THREE.MeshStandardMaterial({ color: paleta.luz, flatShading: false }),
  );
  b.position.y = 0.12;
  g.add(a, b);
  return g;
}
`,
  },
  {
    id: 'ruim-07a-lod-faltando',
    descricao: 'Objeto-símbolo com texto-vetorial sem exportar criarPecaSimplificada()',
    regraEsperada: 'triangulos-e-desenho',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-07a',
  nome: 'Objeto-símbolo sem versão simplificada',
  tipo: 'objeto-simbolo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'objeto-símbolo com capa tipográfica que esqueceu criarPecaSimplificada',
  decisaoManual: 'erro honesto: esquecer de exportar a versão leve para a vista do Quarto',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'capa',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const corpo = new THREE.Mesh(
    criarPrismaChanfrado(0.22, 0.32, 0.036, 0.006),
    new THREE.MeshStandardMaterial({ color: paleta.familias[4].degraus[0], flatShading: false }),
  );
  corpo.name = 'corpo';
  corpo.position.z = -0.025;
  const placa = criarPrismaChanfrado(0.22, 0.32, 0.022, 0.006);
  const letras = [];
  for (let i = 0; i < 6; i++) {
    const l = new THREE.BoxGeometry(0.010, 0.014, 0.002).toNonIndexed();
    l.translate(-0.06 + i * 0.024, 0, 0.0122);
    letras.push({ geo: l, cor: paleta.familias[2].degraus[0] });
  }
  const matCapa = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false });
  matCapa.userData.excecaoRegra1 = 'texto-vetorial';
  const capa = new THREE.Mesh(
    juntarPartesColoridas([{ geo: placa, cor: paleta.familias[1].degraus[1] }, ...letras]),
    matCapa,
  );
  capa.name = 'capa';
  g.add(corpo, capa);
  return g;
}
`,
  },
  {
    id: 'ruim-07b-lod-estourado',
    descricao: 'criarPecaSimplificada() estourando 1.200 tris',
    regraEsperada: 'triangulos-e-desenho',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-07b',
  nome: 'Objeto-símbolo com LOD estourado',
  tipo: 'objeto-simbolo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'objeto-símbolo cuja versão simplificada passa de 1.200 triângulos',
  decisaoManual: 'erro honesto: simplificar pouco a malha do Quarto',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'capa',
};
export const paleta = PALETA_FASE4;
function montar(nExtras) {
  const g = new THREE.Group();
  const partesCorpo = [{ geo: criarPrismaChanfrado(0.22, 0.32, 0.036, 0.006), cor: paleta.familias[4].degraus[0] }];
  for (let i = 0; i < nExtras; i++) {
    const b = criarPrismaChanfrado(0.025, 0.025, 0.025, 0.0055);
    b.translate(-0.08 + (i % 6) * 0.03, -0.10 + Math.floor(i / 6) * 0.03, -0.025);
    partesCorpo.push({ geo: b, cor: paleta.familias[4].degraus[1] });
  }
  const corpo = new THREE.Mesh(
    juntarPartesColoridas(partesCorpo),
    new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false }),
  );
  corpo.name = 'corpo';
  corpo.position.z = -0.025;
  const placa = criarPrismaChanfrado(0.22, 0.32, 0.022, 0.006);
  const letra = new THREE.BoxGeometry(0.012, 0.018, 0.002).toNonIndexed();
  letra.translate(0, 0, 0.0122);
  const matCapa = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false });
  matCapa.userData.excecaoRegra1 = 'texto-vetorial';
  const capa = new THREE.Mesh(
    juntarPartesColoridas([{ geo: placa, cor: paleta.familias[1].degraus[1] }, { geo: letra, cor: paleta.familias[2].degraus[0] }]),
    matCapa,
  );
  capa.name = 'capa';
  g.add(corpo, capa);
  return g;
}
export function criarPeca() { return montar(40); }
export function criarPecaSimplificada() { return montar(30); }
`,
  },
  {
    id: 'ruim-07c-lod-outra-coisa',
    descricao: 'criarPecaSimplificada() retorna um cubo preto de outra cor e tamanho',
    regraEsperada: 'lod-simplificada',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado, juntarPartesColoridas } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-07c',
  nome: 'LOD simplificada que é outra coisa',
  tipo: 'objeto-simbolo',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'objeto-símbolo cuja versão de longe vira um cubo preto diferente da peça',
  decisaoManual: 'erro: substituir LOD por placeholder sem cor, caixa nem chanfro',
  excecoesMaterial: ['texto-vetorial'],
  malhaTipografica: 'capa',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const corpo = new THREE.Mesh(
    criarPrismaChanfrado(0.22, 0.32, 0.036, 0.006),
    new THREE.MeshStandardMaterial({ color: paleta.familias[4].degraus[0], flatShading: false }),
  );
  corpo.name = 'corpo';
  corpo.position.z = -0.025;
  const placa = criarPrismaChanfrado(0.22, 0.32, 0.022, 0.006);
  const letras = [];
  for (let i = 0; i < 6; i++) {
    const l = new THREE.BoxGeometry(0.010, 0.014, 0.002).toNonIndexed();
    l.translate(-0.06 + i * 0.024, 0, 0.0122);
    letras.push({ geo: l, cor: paleta.familias[2].degraus[0] });
  }
  const matCapa = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: false });
  matCapa.userData.excecaoRegra1 = 'texto-vetorial';
  const capa = new THREE.Mesh(
    juntarPartesColoridas([{ geo: placa, cor: paleta.familias[1].degraus[1] }, ...letras]),
    matCapa,
  );
  capa.name = 'capa';
  g.add(corpo, capa);
  return g;
}
export function criarPecaSimplificada() {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 0.14).toNonIndexed(),
    new THREE.MeshStandardMaterial({ color: '#0f1012', flatShading: false }),
  );
}
`,
  },
  {
    id: 'ruim-08a-material-brilhante',
    descricao: 'Material metálico/espelhado ou emissive estourado fora da ficha',
    regraEsperada: 'material-e-codigo',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-08a',
  nome: 'Material brilhante e emissivo demais',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'módulo chanfrado com plástico espelhado e brilho emissive alto',
  decisaoManual: 'erro honesto: colocar roughness 0,10, metalness 0,85 e emissive 1,0',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: paleta.familias[2].degraus[1],
    roughness: 0.10,
    metalness: 0.85,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.0,
    flatShading: false,
  });
  g.add(new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat));
  const t = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.08, 0.16, 0.006), mat);
  t.position.y = 0.12;
  g.add(t);
  return g;
}
`,
  },
  {
    id: 'ruim-08b-material-sem-luz',
    descricao: 'Peça usando MeshBasicMaterial (sem resposta à luz da Vitrine)',
    regraEsperada: 'material-e-codigo',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-08b',
  nome: 'Material sem luz (MeshBasicMaterial)',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'módulo chanfrado pintado com MeshBasicMaterial sem iluminação',
  decisaoManual: 'erro honesto: usar MeshBasicMaterial em vez de MeshStandardMaterial',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: paleta.familias[2].degraus[1] });
  g.add(new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat));
  const t = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.08, 0.16, 0.006), mat);
  t.position.y = 0.12;
  g.add(t);
  return g;
}
`,
  },
  {
    id: 'ruim-09-contagem-estourada',
    descricao: 'Contagem de triângulos acima do teto da família',
    regraEsperada: 'triangulos-e-desenho',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/ruim-09',
  nome: 'Contagem estourada (colmeia 352 tris > teto)',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia com 8 módulos chanfrados estourando o orçamento de triângulos',
  decisaoManual: 'erro honesto: multiplicar blocos até passar do teto da família',
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(criarPrismaChanfrado(0.12, 0.08, 0.10, 0.006), mat);
    m.position.set((i % 4) * 0.14 - 0.21, Math.floor(i / 4) * 0.10 + 0.04, 0);
    g.add(m);
  }
  return g;
}
`,
  },
  {
    id: 'erro-06-base-flutuando',
    descricao: 'Peça estrutural com base flutuando em y = +0,09 H fora do chão',
    regraEsperada: 'apoio-chao',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/erro-06',
  nome: 'Colmeia flutuando em y = +0,09 H',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia chanfrada esquecida flutuando a 9% H acima do chão',
  decisaoManual: 'erro honesto: esquecer de assentar a base em y=0',
  familiasCor: ['mel-madeira'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[2].degraus[1], flatShading: false });
  const a = new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat);
  a.position.y = 0.09 + 0.07;
  const b = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.10, 0.16, 0.006), mat);
  b.position.y = 0.09 + 0.19;
  g.add(a, b);
  return g;
}
`,
  },
  {
    id: 'erro-01b-cor-familia-trocada',
    descricao: 'Colmeia pintada na família agua-nascente (trocada frente à ficha mel-madeira/terra-corte)',
    regraEsperada: 'familias-cor',
    codigo: `import * as THREE from ${JSON.stringify(THREE_URL)};
import { PALETA_FASE4, criarPrismaChanfrado } from ${JSON.stringify(BASE_URL)};
export const ficha = {
  id: 'congelado/erro-01b',
  nome: 'Colmeia pintada em água (família trocada)',
  tipo: 'colmeia',
  categoria: 'fabricado',
  fechada: true,
  alturaH: 1.0,
  fraseMinima: 'colmeia chanfrada pintada com azul de água-nascente em vez de mel e madeira',
  decisaoManual: 'erro honesto: escolher família errada dentro da própria paleta',
  familiasCor: ['mel-madeira', 'terra-corte'],
};
export const paleta = PALETA_FASE4;
export function criarPeca() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: paleta.familias[5].degraus[1], flatShading: false });
  const a = new THREE.Mesh(criarPrismaChanfrado(0.24, 0.14, 0.18, 0.006), mat);
  a.position.y = 0.07;
  const b = new THREE.Mesh(criarPrismaChanfrado(0.20, 0.10, 0.16, 0.006), mat);
  b.position.y = 0.19;
  g.add(a, b);
  return g;
}
`,
  },
];

void COR_URL;
