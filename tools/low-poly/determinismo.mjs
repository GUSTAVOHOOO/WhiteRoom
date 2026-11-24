import * as THREE from 'three';

function removerComentariosJs(codigo) {
  return String(codigo ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function capturarAssinaturaObjeto(objeto3d) {
  objeto3d.updateMatrixWorld(true);
  const malhas = [];

  objeto3d.traverse((no) => {
    if (!no.isMesh) return;
    const geom = no.geometry;
    const pos = geom?.attributes?.position?.array;
    const idx = geom?.index?.array;
    const col = geom?.attributes?.color?.array;
    const matCor = no.material?.color?.isColor
      ? [no.material.color.r, no.material.color.g, no.material.color.b]
      : null;

    malhas.push({
      tipo: no.type,
      matriz: Array.from(no.matrixWorld.elements),
      matCor,
      pos: pos ? Array.from(pos) : [],
      idx: idx ? Array.from(idx) : [],
      col: col ? Array.from(col) : [],
      instMatrix: no.isInstancedMesh && no.instanceMatrix ? Array.from(no.instanceMatrix.array) : [],
      instColor: no.isInstancedMesh && no.instanceColor ? Array.from(no.instanceColor.array) : [],
    });
  });

  return malhas;
}

function compararArraysNumericos(a, b, tol = 0) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > tol) return false;
  }
  return true;
}

function assinaturasIguais(s1, s2) {
  if (s1.length !== s2.length) return false;
  for (let i = 0; i < s1.length; i++) {
    const a = s1[i];
    const b = s2[i];
    if (a.tipo !== b.tipo) return false;
    if (!compararArraysNumericos(a.matriz, b.matriz)) return false;
    if ((a.matCor === null) !== (b.matCor === null)) return false;
    if (a.matCor && !compararArraysNumericos(a.matCor, b.matCor)) return false;
    if (!compararArraysNumericos(a.pos, b.pos)) return false;
    if (!compararArraysNumericos(a.idx, b.idx)) return false;
    if (!compararArraysNumericos(a.col, b.col)) return false;
    if (!compararArraysNumericos(a.instMatrix, b.instMatrix)) return false;
    if (!compararArraysNumericos(a.instColor, b.instColor)) return false;
  }
  return true;
}

/**
 * Verifica Regra 15 (determinismo):
 * 1) Gerar duas vezes com a mesma semente (intercalando perturbação global) produz buffers idênticos.
 * 2) Ordem de geração (A depois B vs B depois A) não altera o resultado de nenhuma peça.
 * 3) Código-fonte não usa THREE.MathUtils.seededRandom global nem Math.random().
 */
export function verificarDeterminismo(criarPeca, semente, codigoFonte = '') {
  const violacoes = [];

  // Teste 1: duas execuções com perturbação global no meio
  const snap1 = capturarAssinaturaObjeto(criarPeca(semente));
  THREE.MathUtils.seededRandom(987654321);
  for (let i = 0; i < 13; i++) THREE.MathUtils.seededRandom();
  criarPeca(`${semente}/interferente-1`);
  const snap2 = capturarAssinaturaObjeto(criarPeca(semente));

  const identicoDuasVezes = assinaturasIguais(snap1, snap2);
  if (!identicoDuasVezes) {
    violacoes.push('Duas execuções com a mesma semente geraram buffers diferentes');
  }

  // Teste 2: independência da ordem de geração
  const semA = `${semente}/ordem-A`;
  const semB = `${semente}/ordem-B`;
  const aPrimeiro = capturarAssinaturaObjeto(criarPeca(semA));
  const bSegundo = capturarAssinaturaObjeto(criarPeca(semB));
  const bPrimeiro = capturarAssinaturaObjeto(criarPeca(semB));
  const aSegundo = capturarAssinaturaObjeto(criarPeca(semA));

  const independenteOrdem =
    assinaturasIguais(aPrimeiro, aSegundo) && assinaturasIguais(bPrimeiro, bSegundo);
  if (!independenteOrdem) {
    violacoes.push('Resultado depende da ordem de geração (estado global ou compartilhado detectado)');
  }

  // Teste 3: busca estática por MathUtils.seededRandom e Math.random
  const limpo = removerComentariosJs(codigoFonte);
  if (/\bseededRandom\b/.test(limpo)) {
    violacoes.push('Código-fonte usa MathUtils.seededRandom (estado global proibido; usar PRNG local por peça)');
  }
  if (/\bMath\.random\s*\(/.test(limpo)) {
    violacoes.push('Código-fonte usa Math.random() (não determinístico)');
  }

  return {
    status: violacoes.length > 0 ? 'FAIL' : 'PASS',
    identicoDuasVezes,
    independenteOrdem,
    violacoes,
  };
}
