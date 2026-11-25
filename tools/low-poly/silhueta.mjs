import * as THREE from 'three';
import { LIMITES } from './limites.mjs';
import { codificarPngGrayscale } from './png.mjs';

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

  // 2) Verifica facetas frontais pelo maior eixo projetado (se até o maior eixo < piso, é micro-faceta)
  const limiarFacetaFracaoH = opcoes.detalheMinimoFacetaFracaoH ?? lim.detalheMinimoAbsolutoFracaoH;
  const camerasAprox = lim.angulos.map((ang) => ({
    ang,
    ...criarCameraVista(centro, alturaH, cfgAprox, ang, lim.fovGraus),
  }));

  let qtdMicroFacetas = 0;
  for (const f of geomInfo.facetas) {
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
      if (melhorSpanFrontal < limiarFacetaFracaoH) {
        qtdMicroFacetas++;
      }
    }
  }

  if (qtdMicroFacetas > 0) {
    violacoesDetalhe.push({
      tipo: 'micro-faceta',
      quantidade: qtdMicroFacetas,
      menorSpanFracaoH: Number(menorFacetaFrontalFracaoH.toFixed(5)),
      menorSpanDesktopPx: Number((menorFacetaFrontalFracaoH * cfgAprox.alturaHPx).toFixed(2)),
      limiarFracaoH: limiarFacetaFracaoH,
    });
  }

  const detalheMinimo = {
    status: violacoesDetalhe.length > 0 ? 'FAIL' : 'PASS',
    menorSubMalhaFracaoH: Number.isFinite(menorSubMalhaFracaoH) ? Number(menorSubMalhaFracaoH.toFixed(5)) : 0,
    menorFacetaFrontalFracaoH: Number.isFinite(menorFacetaFrontalFracaoH)
      ? Number(menorFacetaFrontalFracaoH.toFixed(5))
      : 0,
    limiarMinimoAbsolutoFracaoH: lim.detalheMinimoAbsolutoFracaoH,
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
