/**
 * Limites v1 do guia low-poly da WhiteRoom.
 * Calibrados em A5 sobre as 5 peças aprovadas da TraceFarm
 * (árvore, colmeia, pedra, abrigo e passaporte) com exceções estreitas,
 * nomeadas e com limites próprios (nenhum afrouxamento geral).
 */
export const LIMITES = {
  versao: 'v1',
  calibradoEm: ['arvore', 'colmeia', 'pedra', 'abrigo', 'passaporte'],
  calibracaoPendente: [],

  unidade: {
    // H = altura interna do vidro da Vitrine em unidades de mundo da peça
    alturaHPadrao: 1.0,
    razaoLarguraVidro: 1.1, // vidro 1,1x mais largo que alto (seção 6)
  },

  triangulosPorTipo: {
    'pedra-p': { min: 8, max: 24 },
    'pedra-g': { min: 24, max: 60 },
    'copa-p': { min: 20, max: 60 },
    'copa-g': { min: 80, max: 160 },
    'tronco': { min: 40, max: 120 },
    'arvore': { min: 180, max: 420 }, // peça composta inteira (tronco com raízes + copas; Ipê = 340 tris)
    'tufo': { min: 4, max: 12 },
    'flor': { min: 8, max: 16 },
    'colmeia': { min: 60, max: 280 }, // 60–140 módulo simples; até 280 objeto médio chanfrado (Colmeia = 256 tris)
    'cerca': { min: 60, max: 600 }, // elemento estrutural linear chanfrado (Cerca Fase 4 = 396 tris)
    'silo': { min: 200, max: 1000 }, // estrutura rural vertical (Silo Fase 4 = 548 tris)
    'galpao': { min: 200, max: 1000 }, // estrutura rural ampla
    'estrutura': { min: 200, max: 1000 }, // estrutura geral chanfrada
    'textil': { min: 60, max: 400 }, // fabricado têxtil ou esculpido dobrado (saco de grãos, lona)
    'construcao-pequena': { min: 300, max: 900 }, // Casa do Mel = 392 tris
    'maquina': { min: 80, max: 600 }, // equipamento / máquina chanfrada
    'veiculo': { min: 200, max: 1200 }, // veículo low-poly chanfrado (Caminhão Fase 4 = 856 tris)
    'cabo': { min: 60, max: 100 },
    'superficie-matematica': { min: 288, max: 800 },
    'placa': { min: 60, max: 400 }, // placa sem texto vetorial (com texto: 80–2.500 em familias.placa.textoVetorial)
    'fumaca': { min: 100, max: 400 },
    'agua': { min: 150, max: 500 },
    'terreno': { min: 800, max: 2000 },
    'objeto-simbolo': { min: 150, max: 1200 },
  },

  // Limites organizados por FAMÍLIA (orçamento, detalhe mínimo R6 e relevo de texto)
  familias: {
    organico: {
      nome: 'orgânico',
      tipos: ['pedra-p', 'pedra-g', 'copa-p', 'copa-g', 'tronco', 'arvore', 'tufo', 'flor', 'agua', 'fumaca', 'terreno'],
      detalheMinimo2DFracaoH: 0.005, // 0,50% H (Ipê 1,063%, Pedra 1,514%)
      detalheMinimoRaizArea3DFracaoH: 0.0028, // 0,28% H (Ipê 0,936%, Pedra 0,961%)
      detalheMinimoLargura3DFracaoH: 0.001, // 0,10% H (Ipê 0,470%, Pedra 0,534%)
      textoVetorial: null,
    },
    estrutura: {
      nome: 'estrutura',
      tipos: ['colmeia', 'cerca', 'construcao-pequena', 'silo', 'galpao', 'estrutura', 'textil'],
      detalheMinimo2DFracaoH: 0.005, // 0,50% H (igual ao v0; Colmeia 0,504%, Cerca 0,507%, Silo 0,517%, Casa 0,605%)
      detalheMinimoRaizArea3DFracaoH: 0.0028, // 0,28% H (Colmeia 0,301%, Silo 0,484%, Cerca 0,521%)
      detalheMinimoLargura3DFracaoH: 0.001, // 0,10% H (Casa 0,160%, Colmeia 0,220%)
      textoVetorial: null,
    },
    'maquina-veiculo': {
      nome: 'máquina ou veículo',
      tipos: ['maquina', 'veiculo', 'cabo', 'superficie-matematica'],
      detalheMinimo2DFracaoH: 0.005, // 0,50% H (igual ao v0; Caminhão R4 0,506%)
      detalheMinimoRaizArea3DFracaoH: 0.0028, // 0,28% H (Caminhão R4 0,503%)
      detalheMinimoLargura3DFracaoH: 0.001, // 0,10% H (Caminhão R4 0,661%)
      textoVetorial: null,
    },
    placa: {
      nome: 'placa',
      tipos: ['placa'],
      detalheMinimo2DFracaoH: 0.005, // 0,50% H (igual ao v0; Placa MEL R4 corpo 0,533%)
      detalheMinimoRaizArea3DFracaoH: 0.0028, // 0,28% H (Placa MEL R4 corpo 0,521%)
      detalheMinimoLargura3DFracaoH: 0.001, // 0,10% H (Placa MEL R4 corpo 0,686%)
      textoVetorial: {
        triangulosMin: 80,
        triangulosMax: 2500,
        lodObrigatoriaAcimaDe: 1200,
        triangulosSimplificadaMax: 800,
        maxChamadasDesenhoPeca: 4,
        maxPorcentagemFaixaProibida: 8,
        detalheMinimoFacetaFracaoH: 0.0012, // 0,12% H em sqrt(area3D) (~0,37 px celular)
        detalheMinimoLargura3DFacetaFracaoH: 0.0006, // 0,06% H em largura mínima 3D (~0,19 px celular)
        relevoMaxFracaoH: 0.012, // 1,20% H (Placa MEL R4 = 0,95% H -> folga -0,25% H)
        areaTipograficaMaxFracaoMalha: 0.40, // <= 40% da tábua
        areaTipograficaMaxFracaoPeca: 0.30, // <= 30% da peça
      },
    },
    'objeto-simbolo': {
      nome: 'objeto-símbolo',
      tipos: ['objeto-simbolo'],
      detalheMinimo2DFracaoH: 0.005, // 0,50% H (igual ao v0; Passaporte corpo 0,856%)
      detalheMinimoRaizArea3DFracaoH: 0.0028, // 0,28% H (Passaporte corpo 0,438%)
      detalheMinimoLargura3DFracaoH: 0.001, // 0,10% H (Passaporte corpo 0,160%)
      textoVetorial: {
        triangulosMin: 150,
        triangulosMax: 6000, // completa (Passaporte = 5.260 tris -> folga 740 tris)
        lodObrigatoriaAcimaDe: 0, // sempre obrigatória em objeto-simbolo + texto-vetorial
        triangulosSimplificadaMax: 1200, // LOD Quarto (Passaporte = 1.192 tris -> folga 8 tris)
        maxChamadasDesenhoPeca: 3,
        maxPorcentagemFaixaProibida: 6, // Passaporte = 5,01% -> folga 0,99 pp
        detalheMinimoFacetaFracaoH: 0.0008, // 0,08% H (Passaporte = 0,100% H; d2accf6 = 0,067% FAIL)
        detalheMinimoLargura3DFacetaFracaoH: 0.00036, // 0,036% H (Passaporte = 0,0452% H)
        relevoMaxFracaoH: 0.005, // 0,50% H (Passaporte = 0,275% H)
        areaTipograficaMaxFracaoMalha: 0.15, // <= 15% da capa (Passaporte = 10,50%)
        areaTipograficaMaxFracaoPeca: 0.05, // <= 5% da peça (Passaporte = 2,16%)
      },
    },
  },

  // Alias de compatibilidade apontando para familias['objeto-simbolo'].textoVetorial
  objetoSimboloTextoVetorial: {
    triangulosMin: 150,
    triangulosMax: 6000,
    lodObrigatoriaAcimaDe: 0,
    triangulosSimplificadaMax: 1200,
    maxChamadasDesenhoPeca: 3,
    maxPorcentagemFaixaProibida: 6,
    detalheMinimoFacetaFracaoH: 0.0008,
    detalheMinimoLargura3DFacetaFracaoH: 0.00036,
    relevoMaxFracaoH: 0.005,
    areaTipograficaMaxFracaoMalha: 0.15,
    areaTipograficaMaxFracaoPeca: 0.05,
  },

  miniMundo: {
    maxTriangulos: 20000,
    maxChamadasDesenho: 25,
  },

  geometria: {
    toleranciaSolda: 1e-4,
    toleranciaPlanoFracaoH: 1e-3,
    areaDegeneradaMin: 1e-10,
    arestaDegeneradaMin: 1e-7,
  },

  apoioChao: {
    minYFracaoH: -0.005, // -0,50% H (Pedra R5 = -0,30% H)
    maxYFracaoH: 0.005, // +0,50% H
    tiposFlutuantesPermitidos: ['objeto-simbolo'],
    folgaFlutuanteFracaoH: 0.01, // ±1,00% H em torno de ficha.minYEsperadoFracaoH (Passaporte = -17,00% H)
  },

  chanfro: {
    // Conflito v0 (0,3% vs Regra 6 0,5% H) fechado em A5: faixa única 0,50–0,80% H checada automaticamente
    minFracaoH: 0.005, // 0,50% H (Regras 3 e 6)
    maxFracaoH: 0.008, // 0,80% H (Regra 3)
    toleranciaFracaoH: 0.00015, // folga de arredondamento geométrico/escala (não afrouxa 0,2% nem 1,5%)
    anguloMinGraus: 30, // ângulo entre faixa chanfrada e cada face principal vizinha (~45°)
    anguloMaxGraus: 60,
    anguloVizinhosMinGraus: 70, // ângulo entre as duas faces principais ligadas pelo chanfro (~90°)
    anguloVizinhosMaxGraus: 115,
    minAspectoFaixa: 1.5, // faixa alongada ao longo da aresta (comprimento/largura)
    maxInsetCandidatoFracaoH: 0.03, // ignora rampas arquitetônicas largas (> 3% H)
    minFaixasNaFaixa: 4, // mínimo absoluto de faixas chanfradas na faixa 0,50–0,80% H (reais: Colmeia 16, Casa 16, Passaporte 30)
    minFracaoAreaCascaPrincipal: 0.04, // cascas principais >= 4% da área da peça (ignora tipografia e ferragens miúdas)
    minFracaoQuinasExternas: 0.15, // >= 15% do comprimento das quinas externas 70–115° nas cascas principais (reais: Colmeia 19,1%, Casa 29,1%, Passaporte 35,9%)
    minFracaoAreaCascasComChanfro: 0.50, // >= 50% da área das cascas principais deve ter chanfro na faixa (reais: Passaporte 63,1%, Colmeia 67,5%, Casa 71,8%)
  },

  dobraTextil: {
    // Régua de dobra para fabricado têxtil/esculpido (saco de grãos, lona) em vez de chanfro de quina rígida
    tiposPermitidos: ['textil'],
    minFacetas: 24, // bloqueia caixas lisas de 6 facetas
    anguloDobraMinGraus: 15, // faixa de dobra esculpida 15°–65°
    anguloDobraMaxGraus: 65,
    minFracaoArestasDobra: 0.50, // >= 50% das arestas entre facetas são dobras 15°–65° (caixa = 0%)
    maxFracaoArestasQuinaRigida: 0.25, // <= 25% das arestas em 70°–115° (caixa = 100%)
    medianaMinGraus: 20, // mediana entre 20° e 55° (caixa = 90°)
    medianaMaxGraus: 55,
    razaoMaiorMenorMin: 2.5, // variação de escala de faceta >= 2,5x
    maxPorcentagemFaixaProibida: 10, // <= 10% em 3°–12° (bloqueia esfera/tubo mole)
  },

  lodSimplificada: {
    maxDiffCaixaFracao: 0.03, // cada lado da caixa dentro de 3% da peça completa
    corDominanteMinFracaoArea: 0.05, // cores que ocupam >= 5% da completa são dominantes
    corDominanteMaxDeltaE: 0.04, // tolerância OKLab para casar cor dominante
    corDominanteMaxDiffFracaoArea: 0.15, // variação máxima de área de cada cor dominante (±15 pp)
    corNovaMaxFracaoArea: 0.10, // simplificada não pode introduzir cor ausente na completa acima de 10%
  },

  angulos: {
    coplanarMaxGraus: 3, // < 3° funde como mesma faceta
    visivelMinGraus: 12, // > 12° visível; 3°–12° é faixa proibida
    maxPorcentagemFaixaProibida: 5, // até 5% das arestas entre facetas (regra geral mantida)
    medianaNaturezaMinGraus: 20,
    medianaNaturezaMaxGraus: 45,
    binsHistogramaGraus: [0, 3, 12, 20, 30, 45, 60, 90, 180],
    // Exceção estreita para natureza orgânica esculpida (excecoesGeometria: ['organico-esculpido'])
    organicoEsculpido: {
      excecaoNome: 'organico-esculpido',
      tiposPermitidos: ['arvore', 'tronco', 'copa-g', 'copa-p'],
      maxPorcentagemFaixaProibida: 20, // Ipê = 17,69% (por casca >= 24 facetas: 15,0–16,5%)
      medianaMinGraus: 25, // obriga dobras marcadas na maioria das arestas (Ipê = 37,34°; cascas >= 24: 32,9–39,4°)
      medianaMaxGraus: 45,
      minFacetasCasca: 24, // mesmo piso minFacetasParaReguaFirme para avaliar cada casca conexa
      maxFracaoAreaCascasPequenas: 0.10, // soma das cascas < 24 facetas <= 10% da área (Ipê = 8,65%: galhoMeio 1,55% + copaC 7,10%)
    },
  },

  tamanhos: {
    // Classificação por área de faceta relativa a a_ref = percentil 95 das facetas
    percentilReferencia: 0.95,
    limiarGFracaoRef: 0.40, // G >= 40% de a_ref
    limiarMFracaoRef: 0.15, // 15% <= M < 40% de a_ref; P < 15% de a_ref
    alvoPorcentagem: { G: 60, M: 30, P: 10 },
    bandasAceitasPorcentagem: {
      G: { min: 40, max: 80 },
      M: { min: 10, max: 50 },
      P: { min: 2, max: 30 },
    },
    razaoMaiorMenorMin: 2.5,
    minFacetasParaReguaFirme: 24, // abaixo disso, 60/30/10 em peça isolada é frágil (AVISO)
  },

  paleta: {
    degrausPorFamilia: 3,
    familiasMin: 5,
    familiasMax: 7,
    maxCoresBase: 24,
    degrauDeltaLMin: 0.06,
    degrauDeltaLMax: 0.12,
    degrauDeltaHMinGraus: 6,
    degrauDeltaHMaxGraus: 20,
    cromaMinimoParaMatiz: 0.01,
    luminosidadeMin: 0.28,
    luminosidadeMax: 0.94,
    excecoesLuminosidadePermitidas: ['fresta', 'tela', 'nucleo-luz', 'parede-caiada'],
    // Limite próprio para nucleo-luz (paleta.luz na Regra 9/11, contado em qualquer L: Casa 2,50%, Passaporte 0,23%)
    nucleoLuzMaxFracaoArea: 0.05,
    // Travas para motivo 'tela' (somente fabricado em maquina/veiculo/objeto-simbolo, sem branco/preto puros, área <= 20%)
    telaTiposPermitidos: ['maquina', 'veiculo', 'objeto-simbolo'],
    telaLMin: 0.08,
    telaLMax: 0.92,
    telaMaxFracaoArea: 0.20,
    // Travas para motivo 'fresta' (somente fabricado estrutural, só escuro L < 0,28, área <= 3%)
    frestaTiposPermitidos: ['construcao-pequena', 'silo', 'galpao', 'estrutura', 'maquina', 'veiculo', 'colmeia', 'objeto-simbolo'],
    frestaMaxFracaoArea: 0.03,
    // Exceção estreita parede-caiada (Casa do Mel #F2EEE4: L=0,9495, C=0,0126, área=19,1%)
    paredeCaiadaTiposPermitidos: ['construcao-pequena', 'galpao'],
    paredeCaiadaLMin: 0.92,
    paredeCaiadaLMax: 0.955,
    paredeCaiadaCMin: 0.005,
    paredeCaiadaCMax: 0.025,
    paredeCaiadaMaxFracaoArea: 0.60, // <= 60% da peça (impede 97% caiada ocultando a família dominante)
    acentoMaxFracaoArea: 0.25, // <= 25% da peça e nunca acima da família dominante (Ipê 3,6%, Passaporte 17,8%)
    // Exceção estreita fenda-escura em ficha.excecoesCor (Colmeia #4a2c1d: terra-corte 34,8%, ΔL=0,1722, ΔH=1,8°, área=0,38%, contorno=48,1% a 0,03% H, distMax=0,57% H)
    excecoesCorPermitidas: ['fenda-escura'],
    fendaEscuraMaxDeltaL: 0.20,
    fendaEscuraMaxDeltaHGraus: 6,
    fendaEscuraMaxDeltaC: 0.01,
    fendaEscuraMaxFracaoArea: 0.02,
    fendaEscuraMinFracaoAreaFamiliaPeca: 0.05,
    fendaEscuraProximidade3DMaxFracaoH: 0.002,
    fendaEscuraMinFracaoContorno: 0.35, // >= 35% do perímetro do contorno encostado na família (Colmeia = 48,1% -> folga +13,1 pp)
    fendaEscuraDistMaxFracaoH: 0.015, // distância máxima de qualquer vértice da fenda à família <= 1,5% H (Colmeia = 0,57% H -> folga 0,93% H)
    toleranciaCorIgualDeltaE: 0.004,
    variacaoFaceDeltaLMin: 0.02,
    variacaoFaceDeltaLMax: 0.035,
    variacaoFaceDeltaHMinGraus: 4,
    variacaoFaceDeltaHMaxGraus: 8,
    variacaoFaceDeltaCMax: 0.012,
    grupoFacesMin: 2,
    grupoFacesMax: 4,
    // Acima desta fração de ilhas de cor com 1 só triângulo/faceta (quando há variação),
    // caracterizamos sorteio por triângulo isolado (ruído).
    maxFracaoIlhasUnitarias: 0.35,
    familiaNaoDeclaradaMaxFracaoArea: 0.02, // <= 2% da área para família não listada em ficha.familiasCor
    familiaDeclaradaMinFracaoArea: 0.001, // >= 0,1% (toda família declarada em ficha.familiasCor precisa ser usada)
    deltaEVisivelClaroMin: 0.02,
    deltaEVisivelSombraMin: 0.015,
    deltaEFracaoArestasMin: 0.90,
  },

  iluminacaoAnexoA: {
    // Modelo simplificado do Anexo A (direcional 0,65 + hemisférica 0,35)
    direcaoSol: [0.55, 0.78, 0.30],
    intensidadeDirecional: 0.65,
    corDirecionalHex: '#fff9ef',
    intensidadeHemisferica: 0.35,
    corCeuHex: '#fff2dc',
    corChaoHex: '#4a6482', // sombra com matiz azulado, L >= 0,18
    limiarLadoClaroNdotL: 0.15,
    limiarSombraNdotL: 0.0,
  },

  silhueta: {
    fovGraus: 35,
    cameras: {
      quarto: {
        // Vitrine vista do Quarto (~32% da altura de aproximação em v0; ajustar na Fase 3)
        desktop: { alturaHPx: 240, larguraPx: 264, alturaPx: 240 },
        celular: { alturaHPx: 120, larguraPx: 132, alturaPx: 120 },
      },
      aproximacao: {
        // Meta da seção 6: H ≈ 750 px desktop (1080p) e ≈ 310 px celular (390px)
        desktop: { alturaHPx: 750, larguraPx: 825, alturaPx: 750 },
        celular: { alturaHPx: 310, larguraPx: 341, alturaPx: 310 },
      },
    },
    angulos: [
      { nome: 'frente', azimuteGraus: 0, elevacaoGraus: 18 },
      { nome: 'tres-quartos', azimuteGraus: 45, elevacaoGraus: 22 },
      { nome: 'lateral', azimuteGraus: 90, elevacaoGraus: 18 },
    ],
    detalheIdentidadeMinFracaoH: 0.02, // 2% H (15 px desktop, 6 px celular)
    detalheTexturaMinFracaoH: 0.008, // 0,8% H (6 px desktop, 2,5 px celular)
    detalheMinimoAbsolutoFracaoH: 0.005, // 0,50% H em max(w,h) 2D frontal e sub-malha (3,75 px desktop, 1,55 px celular)
    detalheMinimoRaizArea3DFracaoH: 0.0028, // 0,28% H em sqrt(area3D) por faceta (calibrado nas 5 peças: pior Colmeia = 0,301% H)
    detalheMinimoLargura3DFracaoH: 0.001, // 0,10% H em largura mínima 3D no plano da faceta (calibrado: Passaporte-corpo/Abrigo = 0,160% H)
    normalFrontalMinDot: 0.25, // ignora facetas vistas de perfil (foreshortening)
    preenchimentoMin: 0.005,
    preenchimentoMax: 0.92,
  },

  material: {
    excecoesPermitidas: ['texto-vetorial', 'tela-pixel'],
    toleranciaGradienteVerticeDeltaE: 0.005,
    roughnessMin: 0.45, // piso fosco/acetinado (reais: 0,60 na janela do Abrigo; 0,72–0,88 no resto)
    metalnessMax: 0.20, // sem espelho/cromo (reais: 0,00–0,03)
    emissiveIntensidadeMax: 0.35, // teto de brilho próprio efetivo (reais: 0,28 na janela do Abrigo, 0,24 no texto do Passaporte)
    emissiveMotivosPermitidos: ['nucleo-luz', 'tela'],
  },
};

export function obterFamiliaDoTipo(tipo, limites = LIMITES) {
  const fams = (limites ?? LIMITES).familias ?? {};
  for (const [id, cfg] of Object.entries(fams)) {
    if (Array.isArray(cfg.tipos) && cfg.tipos.includes(tipo)) {
      return { id, ...cfg };
    }
  }
  return null;
}
