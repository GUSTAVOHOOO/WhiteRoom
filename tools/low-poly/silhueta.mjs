import * as THREE from 'three';
import { LIMITES } from './limites.mjs';
import { codificarPngGrayscale } from './png.mjs';
import { envoltoriaConvexa2D } from './geometria.mjs';

function pontoDentroEnvoltoriaConvexa(p, hull, tol) {
  if (hull.length < 3) return false;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const cross = dx * (p[1] - a[1]) - dy * (p[0] - a[0]);
    if (cross < -tol * len) return false;
  }
  return true;
}

/**
 * Identifica geometricamente (sem metadado de faixa na peça) as cascas tipográficas válidas
 * dentro da malha nomeada em `malhaTipografica`:
 * - exatamente 1 malha com esse nome tem de existir;
 * - casca separada da placa-base (a maior casca da malha);
 * - projeção inteira dentro do contorno convexo da placa no plano da placa;
 * - relevo > 0 e <= relevoMaxFracaoH (0,5% H) a partir do plano da placa;
 * - soma da área de todas essas cascas <= 15% da área da malha E <= 5% da área total da peça.
 */
function identificarGrupoTipografico(geomInfo, malhaTipografica, alturaH, cfgSimboloVet) {
  if (!malhaTipografica || typeof malhaTipografica !== 'string') {
    return {
      ok: false,
      erro: 'objeto-simbolo com texto-vetorial deve declarar ficha.malhaTipografica (nome da malha da capa/placa)',
      facetasTipograficas: new Set(),
    };
  }
  const subMatches = geomInfo.subMalhas.filter((s) => s.nome === malhaTipografica);
  if (subMatches.length !== 1) {
    return {
      ok: false,
      erro: `ficha.malhaTipografica="${malhaTipografica}" encontrou ${subMatches.length} malha(s) (esperado exatamente 1)`,
      facetasTipograficas: new Set(),
    };
  }
  const malhaId = subMatches[0].malhaId;
  const comps = (geomInfo.cascas ?? [])
    .filter((c) => c.malhaId === malhaId)
    .sort((a, b) => b.area - a.area);

  if (comps.length < 2) {
    return {
      ok: false,
      erro: `malha tipográfica "${malhaTipografica}" tem apenas ${comps.length} casca(s); exige placa-base + casca(s) de relevo separada(s)`,
      facetasTipograficas: new Set(),
    };
  }

  const placaBase = comps[0];
  const candidatas = comps.slice(1);
  const placaFacetas = placaBase.facetas.map((fi) => geomInfo.facetas[fi]);
  const maxAreaPlaca = Math.max(...placaFacetas.map((f) => f.area));
  const facesCandidatas = placaFacetas.filter((f) => f.area >= maxAreaPlaca * 0.5);

  const relevoMax = (cfgSimboloVet?.relevoMaxFracaoH ?? 0.005) * alturaH;
  const tolContorno = 1e-4 * alturaH;
  const tolPlanoInf = 1e-4 * alturaH;

  let melhorResultado = null;

  for (const bf of facesCandidatas) {
    const n = bf.normal;
    const origin = bf.centro;
    const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ux = up[1] * n[2] - up[2] * n[1];
    let uy = up[2] * n[0] - up[0] * n[2];
    let uz = up[0] * n[1] - up[1] * n[0];
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    const vx = n[1] * uz - n[2] * uy;
    const vy = n[2] * ux - n[0] * uz;
    const vz = n[0] * uy - n[1] * ux;

    const toUVH = (pt) => {
      const dx = pt[0] - origin[0];
      const dy = pt[1] - origin[1];
      const dz = pt[2] - origin[2];
      return [
        dx * ux + dy * uy + dz * uz,
        dx * vx + dy * vy + dz * vz,
        dx * n[0] + dy * n[1] + dz * n[2],
      ];
    };

    const ptsPlaca = [];
    for (const f of placaFacetas) {
      for (const pt of f.vertices) {
        const [pu, pv] = toUVH(pt);
        ptsPlaca.push([pu, pv]);
      }
    }
    const hull = envoltoriaConvexa2D(ptsPlaca);
    if (hull.length < 3) continue;

    const qualificadas = [];
    let maxRelevoObs = 0;
    let somaMinH = 0;

    for (const c of candidatas) {
      let dentro = true;
      let maxH = -Infinity;
      let minH = Infinity;
      for (const fi of c.facetas) {
        const f = geomInfo.facetas[fi];
        for (const pt of f.vertices) {
          const [pu, pv, ph] = toUVH(pt);
          if (ph > maxH) maxH = ph;
          if (ph < minH) minH = ph;
          if (!pontoDentroEnvoltoriaConvexa([pu, pv], hull, tolContorno)) {
            dentro = false;
            break;
          }
        }
        if (!dentro) break;
      }
      if (dentro && minH >= -tolPlanoInf && maxH > 1e-6 && maxH <= relevoMax + 1e-6) {
        qualificadas.push(c);
        if (maxH > maxRelevoObs) maxRelevoObs = maxH;
        somaMinH += Math.max(0, minH);
      }
    }

    const mediaMinH = qualificadas.length > 0 ? somaMinH / qualificadas.length : Infinity;
    if (
      !melhorResultado ||
      qualificadas.length > melhorResultado.qualificadas.length ||
      (qualificadas.length === melhorResultado.qualificadas.length && mediaMinH < melhorResultado.mediaMinH)
    ) {
      melhorResultado = { qualificadas, maxRelevoObs, mediaMinH };
    }
  }

  const qualificadas = melhorResultado?.qualificadas ?? [];
  if (qualificadas.length === 0) {
    return {
      ok: false,
      erro: `nenhuma casca tipográfica válida sobre a placa-base em "${malhaTipografica}" (exige casca separada, dentro do contorno da placa e relevo ≤ ${(cfgSimboloVet.relevoMaxFracaoH * 100).toFixed(2)}% H)`,
      facetasTipograficas: new Set(),
    };
  }

  const areaMalha = comps.reduce((s, c) => s + c.area, 0);
  const areaPeca = geomInfo.tamanhos?.areaTotal || areaMalha;
  const areaTypo = qualificadas.reduce((s, c) => s + c.area, 0);
  const fracaoAreaMalha = areaMalha > 0 ? areaTypo / areaMalha : 0;
  const fracaoAreaPeca = areaPeca > 0 ? areaTypo / areaPeca : 0;
  const maxFracMalha = cfgSimboloVet?.areaTipograficaMaxFracaoMalha ?? 0.15;
  const maxFracPeca = cfgSimboloVet?.areaTipograficaMaxFracaoPeca ?? 0.05;

  const errosArea = [];
  if (fracaoAreaMalha > maxFracMalha + 1e-6) {
    errosArea.push(
      `área tipográfica (${(fracaoAreaMalha * 100).toFixed(2)}% da malha "${malhaTipografica}") excede teto ≤ ${(maxFracMalha * 100).toFixed(0)}%`,
    );
  }
  if (fracaoAreaPeca > maxFracPeca + 1e-6) {
    errosArea.push(
      `área tipográfica (${(fracaoAreaPeca * 100).toFixed(2)}% da peça) excede teto ≤ ${(maxFracPeca * 100).toFixed(0)}%`,
    );
  }
  if (errosArea.length > 0) {
    return {
      ok: false,
      erro: errosArea.join('; '),
      facetasTipograficas: new Set(),
      resumo: {
        malha: malhaTipografica,
        totalCascasTipograficas: qualificadas.length,
        fracaoAreaMalha: Number(fracaoAreaMalha.toFixed(4)),
        fracaoAreaPeca: Number(fracaoAreaPeca.toFixed(4)),
        maxRelevoFracaoH: Number(((melhorResultado?.maxRelevoObs ?? 0) / alturaH).toFixed(5)),
      },
    };
  }

  const facetasTipograficas = new Set();
  for (const c of qualificadas) {
    for (const fi of c.facetas) facetasTipograficas.add(fi);
  }

  return {
    ok: true,
    erro: null,
    facetasTipograficas,
    resumo: {
      malha: malhaTipografica,
      totalCascasTipograficas: qualificadas.length,
      fracaoAreaMalha: Number(fracaoAreaMalha.toFixed(4)),
      fracaoAreaPeca: Number(fracaoAreaPeca.toFixed(4)),
      maxRelevoFracaoH: Number(((melhorResultado?.maxRelevoObs ?? 0) / alturaH).toFixed(5)),
    },
  };
}

function criarCameraVista(centro, alturaH, cfgTela, angulo, fovGraus) {
  const aspect = cfgTela.larguraPx / cfgTela.alturaPx;
  const camera = new THREE.PerspectiveCamera(fovGraus, aspect, 0.005 * alturaH, 100 * alturaH);
  // Distância para que a altura interna H do vidro ocupe exatamente alturaHPx no quadro
  const fovRad = (fovGraus * Math.PI) / 180;
  const escalaQuadro = cfgTela.alturaPx / cfgTela.alturaHPx;
  const alturaVisivelMundo = alturaH * escalaQuadro;
  const distancia = (alturaVisivelMundo / 2) / Math.tan(fovRad / 2);

  const az = (angulo.azimuteGraus * Math.PI) / 180;
  const el = (angulo.elevacaoGraus * Math.PI) / 180;
  const cosEl = Math.cos(el);
  const pos = new THREE.Vector3(
    centro[0] + distancia * cosEl * Math.sin(az),
    centro[1] + distancia * Math.sin(el),
    centro[2] + distancia * cosEl * Math.cos(az),
  );

  camera.position.copy(pos);
  camera.lookAt(centro[0], centro[1], centro[2]);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const projScreen = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  const dirVisao = new THREE.Vector3(
    pos.x - centro[0],
    pos.y - centro[1],
    pos.z - centro[2],
  ).normalize();

  return { camera, projScreen, dirVisao: [dirVisao.x, dirVisao.y, dirVisao.z] };
}

function projetarPonto(p, projScreen, largura, altura) {
  const m = projScreen.elements;
  const x = p[0], y = p[1], z = p[2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w <= 1e-6) return null;
  const invW = 1 / w;
  const ndcX = (m[0] * x + m[4] * y + m[8] * z + m[12]) * invW;
  const ndcY = (m[1] * x + m[5] * y + m[9] * z + m[13]) * invW;
  const ndcZ = (m[2] * x + m[6] * y + m[10] * z + m[14]) * invW;
  return {
    x: (ndcX * 0.5 + 0.5) * largura,
    y: (0.5 - ndcY * 0.5) * altura,
    z: ndcZ,
  };
}

function edgeFn(ax, ay, bx, by, px, py) {
  return (px - ax) * (by - ay) - (py - ay) * (bx - ax);
}

/**
 * Rasterizador por software em Node puro com z-buffer.
 * Preenche mascara (1 = silhueta, 0 = fundo) e pixels (0 = preto, 255 = branco).
 */
export function rasterizarSilhueta(triangulosMundo, projScreen, largura, altura) {
  const total = largura * altura;
  const zBuffer = new Float32Array(total).fill(Infinity);
  const mascara = new Uint8Array(total);

  for (let i = 0; i < triangulosMundo.length; i++) {
    const tri = triangulosMundo[i];
    if (tri.degenerado) continue;
    const p0 = projetarPonto(tri.pontos[0], projScreen, largura, altura);
    const p1 = projetarPonto(tri.pontos[1], projScreen, largura, altura);
    const p2 = projetarPonto(tri.pontos[2], projScreen, largura, altura);
    if (!p0 || !p1 || !p2) continue;

    let area2 = edgeFn(p0.x, p0.y, p1.x, p1.y, p2.x, p2.y);
    if (Math.abs(area2) < 1e-6) continue;

    // Garante orientação consistente para rasterizar frente e verso na silhueta
    let a = p0, b = p1, c = p2;
    if (area2 < 0) {
      b = p2;
      c = p1;
      area2 = -area2;
    }
    const invArea2 = 1 / area2;

    const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const maxX = Math.min(largura - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const maxY = Math.min(altura - 1, Math.ceil(Math.max(a.y, b.y, c.y)));

    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      const linha = y * largura;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = edgeFn(b.x, b.y, c.x, c.y, px, py);
        if (w0 < 0) continue;
        const w1 = edgeFn(c.x, c.y, a.x, a.y, px, py);
        if (w1 < 0) continue;
        const w2 = edgeFn(a.x, a.y, b.x, b.y, px, py);
        if (w2 < 0) continue;

        const z = (w0 * a.z + w1 * b.z + w2 * c.z) * invArea2;
        if (z < -1 || z > 1) continue;
        const idx = linha + x;
        if (z < zBuffer[idx]) {
          zBuffer[idx] = z;
          mascara[idx] = 1;
        }
      }
    }
  }

  let preenchidos = 0;
  let minX = largura, minY = altura, maxX = -1, maxY = -1;
  const pixels = new Uint8Array(total).fill(255);

  for (let y = 0; y < altura; y++) {
    const linha = y * largura;
    for (let x = 0; x < largura; x++) {
      const idx = linha + x;
      if (mascara[idx] === 1) {
        pixels[idx] = 0;
        preenchidos++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Contagem de componentes conexos (vizinhança 8)
  const visitado = new Uint8Array(total);
  const pilha = new Int32Array(total);
  let componentesConexos = 0;

  for (let i = 0; i < total; i++) {
    if (mascara[i] !== 1 || visitado[i]) continue;
    componentesConexos++;
    let topo = 0;
    pilha[topo++] = i;
    visitado[i] = 1;
    while (topo > 0) {
      const cur = pilha[--topo];
      const cx = cur % largura;
      const cy = (cur - cx) / largura;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= altura) continue;
        const nLinha = ny * largura;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= largura) continue;
          const nIdx = nLinha + nx;
          if (mascara[nIdx] === 1 && !visitado[nIdx]) {
            visitado[nIdx] = 1;
            pilha[topo++] = nIdx;
          }
        }
      }
    }
  }

  const caixaProjetadaPx =
    preenchidos > 0
      ? {
          minX,
          minY,
          maxX,
          maxY,
          larguraPx: maxX - minX + 1,
          alturaPx: maxY - minY + 1,
        }
      : { minX: 0, minY: 0, maxX: 0, maxY: 0, larguraPx: 0, alturaPx: 0 };

  return {
    pixels,
    preenchidos,
    fracaoPreenchida: preenchidos / total,
    componentesConexos,
    caixaProjetadaPx,
  };
}

function caixaProjetadaVertices(vertices, projScreen, largura, altura) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let validos = 0;
  for (let i = 0; i < vertices.length; i++) {
    const p = projetarPonto(vertices[i], projScreen, largura, altura);
    if (!p) continue;
    validos++;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  if (validos === 0) return null;
  return {
    larguraPx: Math.max(0, maxX - minX),
    alturaPx: Math.max(0, maxY - minY),
  };
}

export function analisarSilhueta(_objeto3d, geomInfo, opcoes = {}) {
  const lim = (opcoes.limites ?? LIMITES).silhueta;
  const alturaH = opcoes.alturaH ?? (opcoes.limites ?? LIMITES).unidade.alturaHPadrao;
  const gerarPngs = opcoes.gerarPngs ?? true;
  const centro = geomInfo.caixaMundo.centro;

  const vistas = [];
  const problemasSilhueta = [];
  const avisosSilhueta = [];

  for (const [nomeCam, telas] of Object.entries(lim.cameras)) {
    for (const [nomeTela, cfgTela] of Object.entries(telas)) {
      for (const ang of lim.angulos) {
        const { projScreen } = criarCameraVista(centro, alturaH, cfgTela, ang, lim.fovGraus);
        const ras = rasterizarSilhueta(
          geomInfo.triangulosMundo,
          projScreen,
          cfgTela.larguraPx,
          cfgTela.alturaPx,
        );

        const pngBuffer = gerarPngs
          ? codificarPngGrayscale(cfgTela.larguraPx, cfgTela.alturaPx, ras.pixels)
          : null;

        const vista = {
          camera: nomeCam,
          tela: nomeTela,
          angulo: ang.nome,
          arquivo: `silhueta-${nomeCam}-${nomeTela}-${ang.nome}.png`,
          larguraPx: cfgTela.larguraPx,
          alturaPx: cfgTela.alturaPx,
          alturaHPx: cfgTela.alturaHPx,
          fracaoPreenchida: Number(ras.fracaoPreenchida.toFixed(4)),
          componentesConexos: ras.componentesConexos,
          caixaProjetadaPx: ras.caixaProjetadaPx,
          caixaFracaoH: {
            largura: Number((ras.caixaProjetadaPx.larguraPx / cfgTela.alturaHPx).toFixed(4)),
            altura: Number((ras.caixaProjetadaPx.alturaPx / cfgTela.alturaHPx).toFixed(4)),
          },
          pngBuffer,
        };
        vistas.push(vista);

        if (ras.fracaoPreenchida < lim.preenchimentoMin) {
          problemasSilhueta.push(
            `Vista ${nomeCam}/${nomeTela}/${ang.nome}: silhueta quase vazia (${(ras.fracaoPreenchida * 100).toFixed(2)}%)`,
          );
        }
        if (ras.fracaoPreenchida > lim.preenchimentoMax) {
          avisosSilhueta.push(
            `Vista ${nomeCam}/${nomeTela}/${ang.nome}: silhueta ocupa ${(ras.fracaoPreenchida * 100).toFixed(1)}% do quadro`,
          );
        }
      }
    }
  }

  // Verificação de detalhe mínimo (< 0,5% H) por caixa projetada na câmera de aproximação (desktop)
  const cfgAprox = lim.cameras.aproximacao.desktop;
  const violacoesDetalhe = [];
  let menorSubMalhaFracaoH = Infinity;
  let menorFacetaFrontalFracaoH = Infinity;

  // 1) Verifica cada sub-malha (peça / componente) pelo menor lado projetado (max entre os 3 ângulos)
  for (const sub of geomInfo.subMalhas) {
    let melhorMinLado = 0;
    for (const ang of lim.angulos) {
      const { projScreen } = criarCameraVista(centro, alturaH, cfgAprox, ang, lim.fovGraus);
      const cx = caixaProjetadaVertices(sub.vertices, projScreen, cfgAprox.larguraPx, cfgAprox.alturaPx);
      if (!cx) continue;
      const minLado = Math.min(cx.larguraPx, cx.alturaPx) / cfgAprox.alturaHPx;
      if (minLado > melhorMinLado) melhorMinLado = minLado;
    }
    menorSubMalhaFracaoH = Math.min(menorSubMalhaFracaoH, melhorMinLado);
    if (melhorMinLado < lim.detalheMinimoAbsolutoFracaoH) {
      violacoesDetalhe.push({
        tipo: 'sub-malha',
        nome: sub.nome,
        menorLadoFracaoH: Number(melhorMinLado.toFixed(5)),
        menorLadoDesktopPx: Number((melhorMinLado * cfgAprox.alturaHPx).toFixed(2)),
        limiarFracaoH: lim.detalheMinimoAbsolutoFracaoH,
      });
    }
  }

  // 2) Verifica facetas usando os pisos calibrados da FAMÍLIA da peça:
  //    - Geral (3 condições juntas): max(w,h) 2D frontal, sqrt(area3D) e larguraMin3D
  //    - Grupo tipográfico (só cascas válidas dentro de malhaTipografica em placa ou objeto-simbolo): sqrt(area3D) e larguraMin3D da família
  const cfgLimCompleto = opcoes.limites ?? LIMITES;
  const cfgTextoVet = opcoes.cfgTextoVetorial ?? cfgLimCompleto.objetoSimboloTextoVetorial;
  const ehTextoVetorial = Boolean(opcoes.ehTextoVetorial ?? opcoes.ehObjetoSimboloVetorial);
  const limiarMax2DGeral = opcoes.detalheMinimo2DFracaoH ?? lim.detalheMinimoAbsolutoFracaoH;
  const limiarRaizArea3DGeral = opcoes.detalheMinimoRaizArea3DFracaoH ?? lim.detalheMinimoRaizArea3DFracaoH ?? 0.0028;
  const limiarLargura3DGeral = opcoes.detalheMinimoLargura3DFracaoH ?? lim.detalheMinimoLargura3DFracaoH ?? 0.001;
  const limiarRaizArea3DTipo = opcoes.detalheMinimoFacetaFracaoH ?? cfgTextoVet?.detalheMinimoFacetaFracaoH ?? 0.0008;
  const limiarLargura3DTipo = cfgTextoVet?.detalheMinimoLargura3DFacetaFracaoH ?? 0.00036;

  let grupoTipografico = null;
  let facetasTipograficas = new Set();
  if (ehTextoVetorial) {
    grupoTipografico = identificarGrupoTipografico(
      geomInfo,
      opcoes.malhaTipografica,
      alturaH,
      cfgTextoVet,
    );
    if (!grupoTipografico.ok) {
      violacoesDetalhe.push({
        tipo: 'grupo-tipografico',
        erro: grupoTipografico.erro,
      });
    } else {
      facetasTipograficas = grupoTipografico.facetasTipograficas;
    }
  }

  const limiarFacetaFracaoH = ehTextoVetorial
    ? limiarRaizArea3DTipo
    : (opcoes.detalheMinimoFacetaFracaoH ?? limiarMax2DGeral);

  const camerasAprox = lim.angulos.map((ang) => ({
    ang,
    ...criarCameraVista(centro, alturaH, cfgAprox, ang, lim.fovGraus),
  }));

  let qtdMicroFacetas2D = 0;
  let qtdMicroFacetasArea3D = 0;
  let qtdMicroFacetasLargura3D = 0;
  let qtdMicroFacetasTipo = 0;
  let menorRaizArea3DGeral = Infinity;
  let menorLargura3DGeral = Infinity;
  let menorRaizArea3DTipo = Infinity;
  let menorLargura3DTipo = Infinity;

  for (const f of geomInfo.facetas) {
    const ehTipo = facetasTipograficas.has(f.indice);
    const raizArea3DFracH = (f.raizArea3D ?? Math.sqrt(Math.max(0, f.area))) / alturaH;
    const largura3DFracH = (f.larguraMin3D ?? 0) / alturaH;

    if (ehTipo) {
      if (raizArea3DFracH < menorRaizArea3DTipo) menorRaizArea3DTipo = raizArea3DFracH;
      if (largura3DFracH < menorLargura3DTipo) menorLargura3DTipo = largura3DFracH;
      if (raizArea3DFracH < limiarRaizArea3DTipo - 1e-7 || largura3DFracH < limiarLargura3DTipo - 1e-7) {
        qtdMicroFacetasTipo++;
      }
    } else {
      if (raizArea3DFracH < menorRaizArea3DGeral) menorRaizArea3DGeral = raizArea3DFracH;
      if (largura3DFracH < menorLargura3DGeral) menorLargura3DGeral = largura3DFracH;
      if (raizArea3DFracH < limiarRaizArea3DGeral - 1e-7) qtdMicroFacetasArea3D++;
      if (largura3DFracH < limiarLargura3DGeral - 1e-7) qtdMicroFacetasLargura3D++;
    }

    let melhorSpanFrontal = Infinity;
    let vistaFrontal = false;
    for (const cam of camerasAprox) {
      const dot =
        f.normal[0] * cam.dirVisao[0] +
        f.normal[1] * cam.dirVisao[1] +
        f.normal[2] * cam.dirVisao[2];
      if (dot < lim.normalFrontalMinDot) continue;
      vistaFrontal = true;
      const cx = caixaProjetadaVertices(f.vertices, cam.projScreen, cfgAprox.larguraPx, cfgAprox.alturaPx);
      if (!cx) continue;
      const span = Math.max(cx.larguraPx, cx.alturaPx) / cfgAprox.alturaHPx;
      if (span < melhorSpanFrontal) melhorSpanFrontal = span;
    }
    if (vistaFrontal && Number.isFinite(melhorSpanFrontal)) {
      menorFacetaFrontalFracaoH = Math.min(menorFacetaFrontalFracaoH, melhorSpanFrontal);
      if (!ehTipo && melhorSpanFrontal < (ehTextoVetorial ? limiarMax2DGeral : limiarFacetaFracaoH)) {
        qtdMicroFacetas2D++;
      }
    }
  }

  if (qtdMicroFacetas2D > 0) {
    violacoesDetalhe.push({
      tipo: 'micro-faceta',
      quantidade: qtdMicroFacetas2D,
      menorSpanFracaoH: Number(menorFacetaFrontalFracaoH.toFixed(5)),
      menorSpanDesktopPx: Number((menorFacetaFrontalFracaoH * cfgAprox.alturaHPx).toFixed(2)),
      limiarFracaoH: ehTextoVetorial ? limiarMax2DGeral : limiarFacetaFracaoH,
    });
  }
  if (qtdMicroFacetasArea3D > 0) {
    violacoesDetalhe.push({
      tipo: 'micro-faceta-area-3d',
      quantidade: qtdMicroFacetasArea3D,
      menorRaizArea3DFracaoH: Number(menorRaizArea3DGeral.toFixed(5)),
      limiarFracaoH: limiarRaizArea3DGeral,
    });
  }
  if (qtdMicroFacetasLargura3D > 0) {
    violacoesDetalhe.push({
      tipo: 'micro-faceta-largura-3d',
      quantidade: qtdMicroFacetasLargura3D,
      menorLargura3DFracaoH: Number(menorLargura3DGeral.toFixed(5)),
      limiarFracaoH: limiarLargura3DGeral,
    });
  }
  if (qtdMicroFacetasTipo > 0) {
    violacoesDetalhe.push({
      tipo: 'micro-faceta-tipografica',
      quantidade: qtdMicroFacetasTipo,
      menorRaizArea3DFracaoH: Number.isFinite(menorRaizArea3DTipo) ? Number(menorRaizArea3DTipo.toFixed(5)) : 0,
      menorLargura3DFracaoH: Number.isFinite(menorLargura3DTipo) ? Number(menorLargura3DTipo.toFixed(5)) : 0,
      limiarRaizArea3DFracaoH: limiarRaizArea3DTipo,
      limiarLargura3DFracaoH: limiarLargura3DTipo,
    });
  }

  const detalheMinimo = {
    status: violacoesDetalhe.length > 0 ? 'FAIL' : 'PASS',
    menorSubMalhaFracaoH: Number.isFinite(menorSubMalhaFracaoH) ? Number(menorSubMalhaFracaoH.toFixed(5)) : 0,
    menorFacetaFrontalFracaoH: Number.isFinite(menorFacetaFrontalFracaoH)
      ? Number(menorFacetaFrontalFracaoH.toFixed(5))
      : 0,
    menorRaizArea3DFracaoH: Number.isFinite(menorRaizArea3DGeral) ? Number(menorRaizArea3DGeral.toFixed(5)) : 0,
    menorLargura3DFracaoH: Number.isFinite(menorLargura3DGeral) ? Number(menorLargura3DGeral.toFixed(5)) : 0,
    ...(ehTextoVetorial
      ? {
          menorRaizArea3DTipoFracaoH: Number.isFinite(menorRaizArea3DTipo) ? Number(menorRaizArea3DTipo.toFixed(5)) : 0,
          menorLargura3DTipoFracaoH: Number.isFinite(menorLargura3DTipo) ? Number(menorLargura3DTipo.toFixed(5)) : 0,
          grupoTipografico: grupoTipografico?.resumo ?? null,
        }
      : {}),
    limiarMinimoAbsolutoFracaoH: lim.detalheMinimoAbsolutoFracaoH,
    limiarRaizArea3DFracaoH: limiarRaizArea3DGeral,
    limiarLargura3DFracaoH: limiarLargura3DGeral,
    limiarFacetaFracaoH,
    violacoes: violacoesDetalhe,
  };

  const statusGeral =
    problemasSilhueta.length > 0 || detalheMinimo.status === 'FAIL'
      ? 'FAIL'
      : avisosSilhueta.length > 0
        ? 'AVISO'
        : 'PASS';

  return {
    status: statusGeral,
    vistas,
    problemas: problemasSilhueta,
    avisos: avisosSilhueta,
    detalheMinimo,
    reconhecimentoHumano: {
      status: 'HUMANO',
      nota: 'Reconhecimento da silhueta em preto (4 de 5 pessoas descrevem o assunto) é avaliação humana; o gate entrega os PNGs.',
    },
  };
}
