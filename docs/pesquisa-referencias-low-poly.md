# Pesquisa: referências e técnica low-poly

Data: 2026-11-24. Termos conforme `GLOSSARY.md`. Complementa `ideias/white-room-low-poly/base-artistica-low-poly.md` e não repete as referências de lá (Bad North, ISLANDERS, Kenney Nature Kit, Townscaper, Monument Valley, Rooms.xyz, Sandback, Turrell). Segue `docs/decisoes-galeria.md`.

**Como ler**

- **[F]** fato com fonte ao lado. **[I]** inferência minha. **[C]** cálculo meu (método no anexo A). Sem marca, em seções de proposta, é proposta.
- Nível de verificação de cada referência: **texto** (li a página), **imagem** (vi a página renderizada), **abriu** (respondeu, mas o conteúdo visual não carregou aqui). Os links que não abriram estão só no anexo B e não sustentam nada.
- "Diorama" e "maquete" aparecem só para obras de terceiros. O nosso é o **Mini-mundo**.
- As referências servem para aprender linguagem e técnica. Nenhuma cena, personagem, nível ou marca deve ser reproduzida.

## Resumo

1. **Corrente recomendada [I]:** *facetado autoral de escultura e papel dobrado, montado como miniatura de museu.* Faceta grande e proposital, cor chapada por face, uma luz principal, silhueta que se lê de longe. Não usar: PS1 (textura, tremor), voxel uniforme, "isométrico fofo" de banco de imagens.
2. **A regra que mais separa do genérico [I]:** natureza facetada, coisa fabricada em planos lisos com chanfro. É uma decisão documentada em Astroneer [F, R05]. Para nós, resolve de uma vez terreno contra colmeia, montanha contra tela, superfície contra máquina.
3. **A luz sozinha não separa as facetas [C].** Com luz principal + hemisférica, duas faces com 22° entre si diferem ΔL ≈ 0,025 (OKLab) no lado claro e só ≈ 0,006 na sombra, contra um limiar de percepção de 0,02. Em `#0f1012`, nem 42° separam. Logo: variação de cor por face, matiz mudando na sombra e nada de material abaixo de L 0,28.
4. **Choque de paleta [C]:** `#243535` (matiz 196°) e um teal clássico como `#008080` (195°) têm o mesmo matiz. TraceFarm e SETAC² precisam se separar por cor dominante e luminosidade.
5. **Orçamento [C]:** um Mini-mundo rico como o da imagem 04 cabe em ≈ 14 mil triângulos. O teto de 20 mil é folgado; o problema não é triângulo, é hierarquia.

## 1. História curta e correntes

### 1.1 De restrição a estilo

- **[F]** Nos anos 90 o hardware não dava polígonos e taxa de quadros ao mesmo tempo. A contagem de polígonos cedia. [Kill Screen, parte 1](https://www.killscreen.com/poly-generational/)
- **[F]** O PS1 oferecia flat e Gouraud; o tremor vinha de vértices presos à grade de pixels, e a textura ondulava por mapeamento afim. [David Colson](https://www.david-colson.com/2021/11/30/ps1-style-renderer.html)
- **[F]** Por volta de 2013–2014 uma segunda onda adota poucos polígonos por escolha. Tim Schneider compara com a arte moderna: tirar o detalhe para cor, linha e forma carregarem o sentido. [Kill Screen, parte 2](https://killscreen.com/poly-generational-2) · [parte 3](https://www.killscreen.com/low-poly-3.md)
- **[F, fonte fraca]** A Wikipédia situa o estilo "por volta do fim de 2013" e cita Timothy J. Reynolds; vários trechos da página pedem citação. [Low poly](https://en.wikipedia.org/wiki/Low_poly)
- **[F]** Um dos entrevistados atribui a força do estilo ao contraste entre polígono de aresta dura e luz suave, e lamenta uma árvore com mais polígonos que o resto da cena. [Kill Screen, parte 2](https://killscreen.com/poly-generational-2)
- **[F]** A família é mais antiga que o computador: Jamnitzer publicou em 1568 um livro de variações facetadas dos sólidos regulares. [Internet Archive / Getty](https://archive.org/details/gri_33125012889602)
- **[I]** Isso nos dá uma linhagem de arte, e não só de jogo: sólido renascentista → construtivismo e neoconcretismo (já nas pesquisas de `ideias/`) → Tony Smith → corte e dobra de Amílcar de Castro → papel → polígono.

### 1.2 Correntes e adequação

| Corrente | Traço | Serve? [I] |
|---|---|---|
| Técnica / PS1 | Textura baixa, tremor, névoa | Não como estilo. Só SETAC² pode citar *pixel*, e dentro de uma tela |
| Cel-shading com contorno | Cor em blocos + linha preta | Não. A linha é do Quarto |
| Flat-shaded "triângulo solto" | Tudo triangulado por igual | Não. É o visual de banco de imagens |
| Voxel / pixel 3D | Grade uniforme | Só como assunto, em SETAC² |
| Isométrico de ilustração | Cena em bloco, fundo colorido | Em parte: composição. Evitar o fundo e a fofura |
| Papercraft / papel dobrado | Plano, vinco, espessura, fatia | **Sim.** Une-se ao plano chapado do Quarto |
| Escultura facetada | Poucos planos, aresta decidida | **Sim.** Melhor para Objeto-símbolo |
| Miniatura de museu / relevo | Corte, vidro, primeiro plano, luz dirigida | **Sim.** É a razão de existir da Vitrine |

**Por que combina [I].** O Quarto já é desenho técnico: plano, aresta, sombra de 2 tons. Papel e escultura facetada também são feitos de planos, então o Mini-mundo parece o *mesmo desenho ganhando cor e vida*, e não um jogo colado dentro do site. O contraste fica em quatro eixos: com linha / sem linha, sem cor / com cor, 2 tons / luz com matiz, parado / vivo.

Apoio técnico ao contraste: Gooch et al. **[F]** descrevem a ilustração técnica como linhas pretas nas arestas, sombreamento só em meios-tons, matiz frio→quente indicando a orientação da face e *sem sombra projetada*; e afirmam que, com as linhas desenhadas, basta pouca faixa dinâmica. [Gooch 1998](https://users.cs.northwestern.edu/~bgooch/PDFs/gooch98.pdf) **[I]** O Mini-mundo não tem linha, portanto precisa do inverso: mais faixa de luminosidade entre faces, mantendo o truque do matiz.

## 2. Referências (28)

### 2.1 Jogos

**R01. The Witness, Luis Antonio (Thekla).** [Entrevista](https://www.gamedeveloper.com/design/-i-the-witness-i-artist-reminds-us-to-keep-it-simple-stupid) · [slides GDC 2014](https://www.artofluis.com/wp-content/uploads/2014/03/gdc2014_luisantonio_theartofthewitness.pdf). *Texto.*
- Observar: "quanta informação mínima diz o que preciso saber sobre o objeto? Use isso e nada mais" [F, tradução minha]. A bétula deles é corpo claro e manchas.
- Aprender: escrever a frase mínima de cada peça antes de modelar; reduzir cor, detalhe e número de silhuetas. Guia dividido em construído / rocha / vegetação.
- Risco: a ilha e seus painéis são reconhecíveis. Usar só o método.

**R02. Alto's Odyssey, Harry Nesbitt.** [Entrevista IGF](https://www.gamedeveloper.com/business/road-to-the-igf-team-alto-s-i-alto-s-odyssey-i-) · [site](https://www.altosodyssey.com/). *Texto.*
- Observar: poucos elementos e regras que geram variedade; momentos feitos à mão para quebrar o acaso [F].
- Aprender: procedural com **exceções autorais** raras; detalhe vivo pequeno (borboleta, ciclo de luz).
- Risco: degradê com sol e silhueta de templo virou clichê.

**R03. TUNIC, Andrew Shouldice.** [Entrevista](https://www.gamedeveloper.com/business/how-tunic-weaves-wondrous-unknowable-worlds-inspired-by-inscrutable-nes-manuals) · [página oficial](https://tunicgame.com/) · [imagens](https://store.steampowered.com/app/553420/TUNIC/). *Texto e miniaturas.*
- Observar: geometria simples, luz como primeira decisão (o jogo nasceu de testes de luz [F]).
- Aprender: montar a luz do Mini-mundo em blocos cinza antes de modelar.
- Risco: raposa, ruína dourada e capim aparado são assinatura dele.

**R04. Lonely Mountains, Megagon.** [Site](https://lonelymountains.com/). *Imagem.*
- Observar: personagem e relevo em planos grandes, sem rosto; roxo e dourado no lugar de cinza.
- Aprender: figura humana só por volume e pose; sombra com matiz.
- Risco: trilha de bicicleta na encosta.

**R05. Astroneer, System Era.** [A arte de Astroneer: low poly](https://blog.astroneer.space/p/the-art-of-astroneer-low-poly/). *Texto.*
- Observar: terreno triangulado e sem textura; módulos fabricados "com menos aspecto facetado" para contrastar [F].
- Aprender: a regra natureza × fabricado (guia, regra 3).
- Risco: astronauta e módulos brancos arredondados com laranja (cuidado em Clipes).

**R06. Cloud Gardens, Noio.** [Página do autor](https://noio.itch.io/cloud-gardens). *Texto; imagem só do cabeçalho.*
- Observar: cena em bloco recortado onde planta cobre objeto fabricado.
- Aprender: vegetação que ocupa **frestas e bordas**, em vez de espalhada por igual.
- Risco: clima de ruína urbana.

**R07. Lumino City, State of Play.** [Estúdio](https://www.stateofplaygames.com/luminocity) · [loja](https://store.steampowered.com/app/205020/). *Imagem e texto.*
- Observar: cenário físico em papel, cartão, madeira, luzes e motores em miniatura [F].
- Aprender: copas em disco e cone, espessura do cartão visível, luz pequena de verdade dentro da cena.
- Risco: textura de papel. Nós ficamos na cor chapada.

**R08. GNOG, KO_OP.** [Loja](https://store.steampowered.com/app/290510/) · [estúdio](https://ko-opmode.com/). *Imagem e texto.*
- Observar: cada objeto é um brinquedo que abre e revela um mundo; máquina em formas de brinquedo.
- Aprender: painel, botão e tela legíveis sem realismo; um gesto por peça. Útil a Clipes e SETAC².
- Risco: cabeças com rosto e paleta neon.

### 2.2 Ilustração 3D e web

**R09. Timothy J. Reynolds.** [Portfólio](https://www.timothyjoereynolds.com/) (Rooms.xyz já citado em `ideias/`; aqui interessam os outros trabalhos, como [Optimal Dynamics](https://www.timothyjoereynolds.com/work/optimal-dynamics)). *Imagem.*
- Observar: cenas quase monocromáticas com um acento; a mesma cena em "argila" cinza e colorida.
- Aprender: aprovar primeiro em cinza; depois cor.
- Risco: estilo muito imitado desde 2014.

**R10. Guillaume Kurkdjian.** [Portfólio](https://www.guillaumekurkdjian.com/). *Imagem.*
- Observar: prédio inteiro lido em uma silhueta, base recortada, um matiz de fundo que entra na sombra.
- Aprender: agrupar em 3 massas, contar vida com 3 ou 4 ações pequenas.
- Risco: fachadas mediterrâneas e personagens arredondados.

**R11. Ben Regimbal.** [Entrevista](https://80.lv/articles/low-poly-art-of-ben-regimbal). *Texto.*
- Observar: "toda aresta é plana e afiada, a luz bate forte nela, e a cor escolhida tem de funcionar com isso" [F, tradução].
- Aprender: escolher a cor **sob a luz**, não no seletor; riqueza que o olho descobre devagar.
- Risco: baixo (princípio).

**R12. Mohamed Chahin.** [Entrevista](https://80.lv/articles/low-poly-art-the-beauty-of-simplicity). *Texto.*
- Observar: só cor difusa; sempre uma direcional e uma de área, com extras pontuais (janela, tela) [F].
- Aprender: receita de luz fixa para os quatro Mini-mundos, variando cor e direção.
- Risco: bloom e AO de pós, que não queremos por padrão.

**R13. Stanley Barrett.** [Entrevista](https://80.lv/articles/creating-visual-interest-in-low-poly-artworks). *Texto.*
- Observar: pequeno / médio / grande em grupos; quebrar uniformidade com rotação e escala; luz "falsa" permitida [F].
- Aprender: teste de três tamanhos por grupo (guia, regra 5).
- Risco: usa texturas em gradiente; não adotar.

**R14. Messenger, abeto.** [Estudo de caso](https://www.awwwards.com/messenger.html) · [site](https://messenger.abeto.co/). *Texto; site só carregou a tela inicial aqui.*
- Observar: todas as cores do mundo num atlas de 16×16 px; "blobs" trocados por folhagem; 4 níveis de LOD que preservam a forma; memória controlada para o Safari do iPhone [F].
- Aprender: paleta única e centralizada; LOD por silhueta.
- Risco: **usa contornos**, ou seja, o oposto da nossa regra interna. E o planeta pequeno é deles.

**R15. The Aviator, Codrops.** [Tutorial](https://tympanus.net/codrops/2016/04/26/the-aviator-animating-basic-3d-scene-threejs/). *Texto.*
- Observar: paleta definida antes do código; tudo de primitivas com vértices puxados; mar de ondas e nuvens de cubos [F].
- Aprender: primitiva + deslocamento manual de poucos vértices = peça própria.
- Risco: cena copiada milhares de vezes; API antiga (`THREE.FlatShading`, `geometry.vertices`).

**R16. In Pieces (Species in Pieces).** [Site](http://www.species-in-pieces.com/). *Texto; a animação não renderizou aqui.*
- Observar: 30 animais, cada um com 30 peças triangulares que se rearranjam, feitas ponto a ponto [F].
- Aprender: **orçamento como conceito** e transição por rearranjo de facetas. Útil à Passagem.
- Risco: bicho em triângulos é o ícone do low-poly genérico; interessa a regra, não o animal.

**R17. Summer Afternoon, Vicente Lucendo.** [Autor](https://vlucendo.com/) · [obra](https://summer-afternoon.vlucendo.com/). *Abriu (só tela de carregamento).*
- Observar, quando testado em GPU real: densidade de vegetação e custo no celular.
- Aprender: padrão de qualidade de mundo pequeno em WebGL. Pendente de confirmação visual.
- Risco: luz dourada e relva já muito citadas.

### 2.3 Papel e dobra

**R18. Charles Young (Paperholm).** [Portfólio](https://www.paperholm.com/). *Imagem.*
- Observar: cidades e objetos de papel, inclusive um computador de mesa completo em cinza; a mesma família em uma cor só e em muitas.
- Aprender: kit de poucos volumes (cilindro, cunha, prisma) gerando prédios diferentes; detalhe por **recorte**, não por textura.
- Risco: composição de cidade-letreiro.

**R19. Zim & Zou, *Back to Basics* I e II.** [I](https://zimandzou.fr/back-to-basics) · [II](https://zimandzou.fr/back-to-basics-ii). *Imagem.*
- Observar: aparelhos retrô em papel (celular, disquete, console, câmera, rádio) com 4 ou 5 cores saturadas fora da cor real.
- Aprender: máquina em **camadas sobrepostas** (furo, grade, botão como plano), cor que tira o objeto da nostalgia literal. Direto para SETAC².
- Risco: a paleta azul/rosa/laranja é deles.

**R20. Matthew Shlian.** [Obras 2026](https://www.mattshlian.com/2026). *Imagem.*
- Observar: uma unidade dobrada repetida com variação contínua; a luz faz o desenho.
- Aprender: ritmo de facetas: módulo + gradiente de escala. Para membrana (PDE) e painel (Clipes).
- Risco: relevo tesselado em parede; não fazer quadro dele.

**R21. Robert J. Lang.** [Obras](https://langorigami.com/artworks/). *Imagem.*
- Observar: animal reconhecível por vincos e proporção, sem desenho de superfície.
- Aprender: aresta só onde a anatomia muda.
- Risco: origami reconhecível como modelo de autor.

### 2.4 Escultura

**R22. Tony Smith, *Smoke* e *Amaryllis*.** [LACMA](https://collections.lacma.org/object/139047) · [UT Landmarks](https://landmarks.utexas.edu/artwork/amaryllis). *Imagem e texto.*
- Observar: malha de hexágonos "como favo", apoiada em trios de colunas com capitéis tetraédricos; vazio com o mesmo peso do cheio [F]. *Amaryllis* muda de plana a volumosa conforme se anda [F].
- Aprender: hexágono **estrutural**, não estampa; peça que recompensa a órbita da câmera.
- Risco: réplica da estrutura preta.

**R23. Amílcar de Castro, corte e dobra.** [Almeida & Dale](https://almeidaedale.com.br/en/artistas/amilcar-de-castro/) · [obra na Mendes Wood](https://mendeswooddm.com/exhibitions/288/works/artworks-50607-amilcar-de-castro-untitled-from-the-corte-e-dobra-series-n.d.). *Texto.*
- Observar: uma chapa, um corte, uma dobra; nada somado nem retirado [F].
- Aprender: cada Objeto-símbolo deve poder ser descrito por **uma operação**. Referência brasileira e ligada ao neoconcretismo já adotado.
- Risco: disco de aço cortado como citação direta.

**R24. Ben Foster.** [Site](https://benfostersculpture.com/). *Imagem.*
- Observar: figura com planos grandes no tronco e triângulos finos só onde o volume vira.
- Aprender: densidade de faceta segue a curvatura.
- Risco: animal metálico facetado é decoração comum.

### 2.5 Dioramas de museu, relevos e maquetes

**R25. Dioramas do Fisher Museum (Harvard Forest).** [Acervo](https://harvardforest.fas.harvard.edu/visit/fisher-museum/dioramas/) · [construção](https://harvardforest.fas.harvard.edu/visit/fisher-museum/dioramas/construction-dioramas/). *Texto.*
- Observar: 23 modelos; árvores de fios de cobre torcidos que viram galho e tronco; um dos modelos **mostra o próprio processo em quatro seções** [F].
- Aprender: proporção galho/tronco antes da folha; a ideia de mostrar o "como foi feito" como objeto.
- Risco: realismo minucioso não é nosso caminho. Complemento: [Scientific American sobre os dioramas do AMNH](https://www.scientificamerican.com/article/new-technology-old-dioramas/) [F: pode-se chegar ao vidro e examinar cada parte].

**R26. Terrain Models, ETH Zürich.** [Site](https://terrainmodels.ethz.ch/) · [cores](https://terrainmodels.ethz.ch/characteristics/colours/) · [exagero vertical](https://terrainmodels.ethz.ch/characteristics/exaggeration/) · [camadas e gesso](https://terrainmodels.ethz.ch/techniques/plaster-models/). *Texto.*
- Observar: relevo por camadas de compensado em curva de nível; a cor "não deve antecipar uma direção de iluminação" nem competir com a forma; exagero vertical é prática normal [F].
- Aprender: **não pintar luz na cor da face**; construir terreno por curvas de nível; assumir exagero vertical.
- Risco: baixo. (Eles recomendam cor pouco saturada; nós decidimos o contrário de propósito.)

**R27. Musée des Plans-Reliefs, Paris.** [Museu](https://museedesplansreliefs.fr/). *Texto.*
- Observar: maquetes históricas de cidades fortificadas, de Luís XIV a Napoleão III [F].
- Aprender: cidade como objeto de vitrine: borda cortada, entorno que rareia, centro denso.
- Risco: baixo.

**R28. Thomas Demand, *Model Studies*.** [Esther Schipper](https://www.estherschipper.com/exhibitions/53-model-studies-thomas-demand/). *Texto.*
- Observar: closes de papelão, papel alcatroado e foam das maquetes de John Lautner, que viram abstração [F].
- Aprender: o enquadramento de aproximação deve funcionar como **composição abstrata** de planos, mesmo sem entender o assunto.
- Risco: baixo. Complemento: [Getty, conservação de maquetes](https://www.getty.edu/news/conserving-architectural-models-behind-the-scenes-in-the-research-institute-conservation-lab/).

## 3. Técnica

Base: three.js 0.187 do repositório.

### 3.1 Três fatos do motor que governam o resto

1. **`flatShading` calcula a normal no fragmento, por derivadas da posição.** [F] [código r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/shaders/ShaderChunk/normal_fragment_begin.glsl.js). Consequências [I]: ignora as normais da geometria, funciona em malha indexada e **acompanha deslocamento feito no vertex shader** (água, vento, superfície matemática sem recalcular normais). Vale em [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) e [MeshLambertMaterial](https://threejs.org/docs/pages/MeshLambertMaterial.html). [Catlike Coding](https://catlikecoding.com/unity/tutorials/advanced-rendering/flat-and-wireframe-shading/) explica o mesmo método.
2. **Cor por face exige vértices não compartilhados.** [`toNonIndexed()`](https://threejs.org/docs/pages/BufferGeometry.html), atributo `color` igual nos 3 vértices, `vertexColors: true`. [F] [fórum three.js](https://discourse.threejs.org/t/how-does-one-disable-interpolation-of-vertex-colors/6045). Alternativa: varying `flat`, que pega o valor de um único vértice por triângulo. [F] [GLSL ES 3.00](https://registry.khronos.org/OpenGL/specs/es/3.0/GLSL_ES_Specification_3.00.pdf)
3. **Cor da instância multiplica a cor do vértice.** [F] `color_vertex.glsl.js` local do r187; [`InstancedMesh.setColorAt`](https://threejs.org/docs/pages/InstancedMesh.html). Guardar no vértice a *variação relativa* da face (perto de branco) e na instância a *cor da família* [I].

**Semente.** [`MathUtils.seededRandom`](https://threejs.org/docs/pages/MathUtils.html) é Mulberry32, mas guarda um estado único no módulo [F, [código](https://github.com/mrdoob/three.js/blob/r187/src/math/MathUtils.js)]: se dois geradores se alternam, o resultado depende da ordem. **[I]** Usar um gerador por peça (mesmo algoritmo, estado local), semente = hash de `obra/peça/índice`. Acrescentar uma peça não embaralha as outras.

**Fenda ao deslocar.** Deslocar vértices de geometria não indexada abre buracos, porque cada cópia anda para um lado [I]. Ordem segura: apagar `uv` e `normal` → [`mergeVertices`](https://threejs.org/docs/pages/module-BufferGeometryUtils.html) → deslocar → `toNonIndexed()` → cor por face → `mergeGeometries` por material.

```ts
// Esqueleto do gerador de peça (proposta)
function peca(geo: BufferGeometry, rnd: () => number, desloca: (v: Vector3) => void, corFace: (n: Vector3, c: Vector3, rnd: () => number) => Color) {
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
  const g = mergeVertices(geo, 1e-4);
  const p = g.attributes.position, v = new Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); desloca(v); p.setXYZ(i, v.x, v.y, v.z); }
  const f = g.toNonIndexed();           // 1 triângulo = 3 vértices próprios
  // para cada triângulo: normal n, centro c -> corFace(n, c, rnd) nos 3 vértices
  return f;
}
```

### 3.2 Silhueta, facetas e densidade

| Tema | Regra prática | Em three.js |
|---|---|---|
| Silhueta | Testar em preto chapado, na câmera do Quarto. Se não disser o que é, não ganha detalhe [I, apoiado em R01] | `MeshBasicMaterial` preto numa captura de teste |
| Tamanho | Faceta maior no topo e nas massas; menor onde a curvatura muda (R24) | `detail` baixo + triangulação própria; nunca subdividir tudo |
| Ritmo | 60/30/10: 60% da área em facetas grandes, 30% médias, 10% pequenas [I] | Medir área dos triângulos no gerador |
| Ângulo | Ou coplanar (< 3°), ou visível (> 12°). O meio parece defeito [C, I] | [`EdgesGeometry`](https://threejs.org/docs/pages/EdgesGeometry.html) com limiar, só como ferramenta de medição |
| Densidade | Rica no percurso, calma na borda | Amostragem com peso: [`MeshSurfaceSampler`](https://threejs.org/docs/pages/MeshSurfaceSampler.html), ou Poisson próprio |
| Aresta manual | Puxar 2 a 4 vértices por peça-chave (R15) | Edição explícita por índice |

Ângulos medidos no three 0.187 **[C]**: `IcosahedronGeometry` detail 0 = 20 triângulos / 41,8°; detail 1 = 80 / 18–22,5°; detail 2 = 180 / ≈ 13,6°; detail 3 = 320 / ≈ 10,4°. **[I]** Detail 2 ou mais já "quer ser esfera": evitar. Detail 0–1 com deslocamento é a faixa útil.

### 3.3 Cor

- **Espaço:** pensar em OKLCH (L, croma, matiz). [Oklab](https://bottosson.github.io/posts/oklab/) · [MDN oklch()](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/oklch). Entregar em hex: o three converte hex/CSS de sRGB para o espaço linear automaticamente [F, [Color](https://threejs.org/docs/pages/Color.html)].
- **Quantas cores [I]:** por Mini-mundo, 5 a 7 famílias de material × 3 degraus + 1 acento + 1 cor de luz. Teto de 24 cores-base. Tudo num único arquivo de paleta (lição de R14).
- **Variação por face:** ΔL ± 0,02–0,035; matiz ± 4–8°; croma ± 0,01. O limiar de percepção usado pelo CSS é 0,02 em OKLab [F, [CSS Color 4](https://www.w3.org/TR/css-color-4/)]; usá-lo como piso é inferência minha. Sortear por **grupo de 2 a 4 faces vizinhas**, e não face a face: ruído por triângulo é o defeito clássico.
- **Matiz com a luz:** luz → amarelo, sombra → azul/verde-azulado. Gooch [F]: deslocar o matiz sugere forma sem grande faixa dinâmica, e o modelo deles soma tons de azul a amarelo à cor do objeto. Na prática: [`HemisphereLight`](https://threejs.org/docs/pages/HemisphereLight.html) quente em cima e fria embaixo, e cor da luz ambiente complementar à principal.
- **Não pintar luz na cor da face** (R26). A cor da face varia por *material*, a luz vem do motor. Exceção: escurecimento de contato (AO por face) calculado no gerador com [`Raycaster`](https://threejs.org/docs/pages/Raycaster.html), em 2 degraus.
- **Escuros:** o lado claro de `#0f1012` varia só 0,013 a 42° [C]. Grafite de modelagem: L ≥ 0,28 (perto de `#2a2c31`), deixando `#0f1012` para fundo de tela e fresta.
- **Amarelo `#FFE100`:** L 0,91, perto do branco do Quarto (0,985) [C]. Precisa de vizinho escuro (verde, terra) para ter silhueta.

### 3.4 Luz e sombra facetada

- Uma direcional com sombra + hemisférica + 1 a 3 luzes locais pequenas **sem** sombra. É a receita de R12 reduzida [I].
- A sombra dura de 2 tons do Quarto continua dentro, mas **com matiz**: escura e fria, nunca preta. Assim a mesma luz liga os dois mundos [I].
- Sombra quase estática: [`shadow.autoUpdate = false`](https://threejs.org/docs/pages/LightShadow.html) e `needsUpdate` só quando algo se move [F: a propriedade existe]. `normalBias` reduz acne em ângulo rasante, com distorção como custo [F].
- Evitar sombra de [`PointLight`](https://threejs.org/docs/pages/PointLight.html) nas luzes de janela: cubo de sombra por luz [I: custo, medir].
- Sombra "facetada": quando a sombra importa como desenho (passaporte no vidro), usar um polígono próprio de 5 a 8 lados em vez do mapa.

### 3.5 Elementos

| Elemento | Forma | Como fazer | Erro comum |
|---|---|---|---|
| **Água** | Lâmina com triângulos irregulares e grandes; 2 degraus de cor por profundidade; borda de 1 faceta clara | Delaunay de pontos com semente ([Delaunator](https://github.com/mapbox/delaunator); ver [tutorial](https://www.redblobgames.com/x/2022-voronoi-maps-tutorial/)) ou grade com jitter; onda no vertex shader via `onBeforeCompile`; o `flatShading` por derivada refaz as faces. [Este relato](https://viclw17.github.io/2016/03/29/low-poly-water) mostra o problema de mover vértices sem normais [F] | Grade regular, transparência com reflexo realista, onda rápida |
| **Vegetação: copa** | 1 a 3 massas fundidas, base achatada, inclinação própria | Icosaedro detail 0–1 deslocado, ou [`ConvexGeometry`](https://threejs.org/docs/pages/ConvexGeometry.html) de 12–24 pontos; topo claro/quente por altura de face | Bola em palito; todas iguais; pinheiro de 3 cones |
| **Vegetação: tronco** | Bifurca, afina, curva | [`LoftGeometry`](https://threejs.org/docs/pages/LoftGeometry.html) com seções de 5–6 lados; proporção galho/tronco antes da folha (R25) | Cilindro reto |
| **Tufo e flor** | 3 a 5 lâminas; flor = 1 polígono + miolo | `InstancedMesh` com 3 variantes; em frestas e bordas (R06) | Confete uniforme |
| **Pedra** | Poucos planos, um lado "deitado" | Casco convexo de poucos pontos; o Infinigen parte de casco de ≈ 32 vértices e extruda faces grandes em dois níveis [F, [arXiv 2306.09310](https://arxiv.org/abs/2306.09310)]. Para nós 8–14 pontos bastam [I]. Ver também [rochas por SDF](https://discourse.threejs.org/t/100k-procedural-rocks-brutally-optimized/89578) | Icosaedro amassado igual em todo lugar |
| **Terreno em corte** | Patamares por curva de nível, parede do corte em 4–6 estratos inclinados | Camadas com [`ExtrudeGeometry`](https://threejs.org/docs/pages/ExtrudeGeometry.html) ou altura em terraços ([Red Blob, terraces](https://www.redblobgames.com/maps/terrain-from-noise/)); exagero vertical (R26) | Ruído Perlin com tudo ondulado |
| **Fogo / luz interna** | 2 a 3 tetraedros aninhados, núcleo quase branco, casca saturada | `MeshBasicMaterial` no núcleo + `PointLight` curta; janela = plano claro com 1 faceta mais quente | Bloom para esconder falta de forma |
| **Tela** | Plano levemente inclinado, 1 faceta de reflexo, conteúdo em blocos | [`ShapeGeometry`](https://threejs.org/docs/pages/ShapeGeometry.html) para UI; [`CanvasTexture`](https://threejs.org/docs/pages/CanvasTexture.html) pequena e `NearestFilter` só se o assunto for pixel | Captura de tela colada; brilho genérico |
| **Cabo** | 4 a 5 lados, catenária com 6–10 segmentos, sempre ligando algo a algo | [`TubeGeometry`](https://threejs.org/docs/pages/TubeGeometry.html) com `radialSegments: 5` | Espaguete decorativo |
| **Máquina** | Caixa com **1 chanfro**, camadas sobrepostas, furo como plano escuro (R19) | Prisma chanfrado próprio; sem deslocamento aleatório | Facetar o que é plano; greeble |
| **Função matemática** | Malha que *é* o método: poucas células, cor por valor em faixas | [`ParametricGeometry`](https://threejs.org/docs/pages/ParametricGeometry.html) ou grade própria; altura no vertex shader; faixas com [`Lut`](https://threejs.org/docs/pages/Lut.html); cor **por célula**, com `flat` | Arco-íris liso, wireframe por cima |
| **Fumaça / fluido** | 5 a 9 cascos convexos que crescem, giram e encolhem; tom pela altura | Instâncias com escala animada. Para fusão: [`MarchingCubes`](https://threejs.org/docs/pages/MarchingCubes.html) de resolução baixa (16–24) + `flatShading`, atualizado a 12 qps; teoria em [Bourke](https://paulbourke.net/geometry/polygonise/) | Partícula macia com alfa, que some do estilo |

### 3.6 Hierarquia e escala

1. **Quarto:** silhueta, 2 cores dominantes, Objeto-símbolo. 2. **Aproximação:** 3 massas, um percurso, uma luz quente. 3. **Perto do vidro:** 3 a 5 descobertas. Segue os quatro estágios de `base-artistica-low-poly.md`.
- Escala: escolher **uma peça-régua** por Mini-mundo (porta, tecla, colmeia) e manter proporção a partir dela [I]. Exceção única: o Objeto-símbolo, que é maior que o mundo.
- Vida: no máximo 3 movimentos simultâneos, lentos, e parados em `prefers-reduced-motion`. Movimento automático com mais de 5 s precisa poder ser pausado quando disputa atenção com conteúdo [F, [WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)].

### 3.7 Leitura da imagem 04 (TraceFarm) [I]

Manter: patamares, caminho em S, copa grande à esquerda equilibrando o galpão, corte de terra, passaporte fora do vidro. Corrigir na modelagem: muros de pedra arredondados e o chão com gradiente (não são facetas), flores brancas com contraste igual em todo lugar, lanterna e cabana de conto (clichê de banco), livro com cantos lisos enquanto o resto é facetado, e o corte de terra em diagonais sem relação com os patamares.

## 4. O que faz parecer genérico e como evitar

Os itens são inferência minha, salvo indicação. Comparar sempre com o que qualquer um baixa pronto: [Kenney](https://kenney.nl/), [Quaternius](https://quaternius.com/) (CC0), [Synty](https://syntystore.com/). Abertos só como régua do lugar-comum, não como fonte de peças.

| # | Erro | Correção |
|---|---|---|
| 1 | Triangular tudo com a mesma densidade | Três tamanhos de faceta; plano grande continua plano |
| 2 | Ruído de cor por triângulo | Variar por grupos de faces; degrau ligado a altura e material |
| 3 | Facetar objeto fabricado | Natureza facetada, fabricado liso com chanfro (R05) |
| 4 | Primitiva sem edição (cone, icosaedro) | Toda peça tem ≥ 1 decisão manual: achatar, inclinar, cortar |
| 5 | Pinheiro de 3 cones + pedra cinza + casinha de telhado vermelho | Lista proibida; espécie, pedra e construção vêm do assunto da Obra |
| 6 | Verde, azul e marrom padrão | Paleta parte da marca da Obra; cada Mini-mundo tem um matiz de sombra próprio |
| 7 | Cinza neutro na sombra | Sombra com matiz |
| 8 | Bloom, AO de tela e profundidade de campo como acabamento | Aprovar sem pós-processamento |
| 9 | Espalhamento uniforme | Agrupar, deixar clareira, encostar em borda |
| 10 | Tudo na mesma escala | Grande, médio e pequeno em cada grupo (R13) |
| 11 | Ilha flutuante sobre degradê | O corte termina na base da Vitrine; o fundo é o Quarto |
| 12 | Uma peça mais detalhada que as outras | Densidade de triângulos por área de tela dentro de 2×, salvo o Objeto-símbolo (o caso da árvore em [Kill Screen](https://killscreen.com/poly-generational-2)) |
| 13 | Objeto só ilustra o tema (abelha = mel, claquete = vídeo) | O objeto mostra a **ação** do projeto |
| 14 | Animação de flutuar e girar em tudo | Um gesto por Mini-mundo, ligado ao que o projeto faz |
| 15 | Texturas, gradientes lisos ou contorno dentro do vidro | Proibidos no Mini-mundo |
| 16 | Mesma receita nas 4 Obras | Cada Obra tem gramática própria de forma (seção 5) |

## 5. Direções de pesquisa por Obra

Não são conceitos. Cada linha abre a prancha da Obra. Todos os candidatos são inferência minha.

**Paletas medidas [C]** (L / croma / matiz OKLCH): `#243535` 0,31/0,02/196° · `#FFE100` 0,91/0,19/99° · `#0f1012` 0,17/0,00 · `#ff5a1f` 0,68/0,21/38° · teal de teste `#008080` 0,54/0,09/195° · índigo de teste `#3F51B5` 0,48/0,16/271°. Os dois últimos são suposição: falta o hex oficial.
Separação proposta à distância: TraceFarm = **amarelo e oliva claros**; Clipes = **escuro com um corte laranja**; PDE = **índigo com faixas de calor**; SETAC² = **cinza claro com teal**, com `#243535` fora dela.

### 5.1 TraceFarm: relevo vivo e documento

Gramática de forma: patamar, hexágono estrutural, dobra de documento. Pergunta: como mostrar *origem rastreável*, e não só um apiário bonito?

- [Terrain Models, camadas](https://terrainmodels.ethz.ch/techniques/plaster-models/): terreno por curva de nível, que já é "dado virando paisagem".
- [Neue, passaportes da Noruega](https://neue.no/work/norwegian-passports/): paisagem como identidade dentro do documento [F]. Risco: não repetir capa nem ilustração.
- [The Hive, Wolfgang Buttress (Stage One)](https://www.stageone.co.uk/case-study/the-hive/): 32 camadas de células hexagonais em espiral, 169.300 peças e luz ligada a uma colmeia real [F]. O dado da colmeia vira luz.
- [Tomáš Libertíny](https://www.tomaslibertiny.com/): escultura na fronteira entre natureza e fabricação (*abriu e vista a capa*).
- [Tony Smith, *Smoke*](https://collections.lacma.org/object/139047): hexágono como estrutura.
- [Langstroth hive](https://en.wikipedia.org/wiki/Langstroth_hive): módulo e quadros removíveis, para acertar a caixa (fonte secundária; procurar manual técnico brasileiro de apicultura).

Objeto-símbolo, 3 candidatos: **(a) Passaporte de origem**, já estudado, refeito em planos e lombada dobrada, que se abre na Passagem. **(b) Quadro de favo**: moldura de madeira com células que acendem uma a uma, cada célula = um lote. **(c) Relevo-selo**: um pedaço hexagonal do próprio terreno que se solta do Mini-mundo, um lugar que vira certificado.

### 5.2 Clipes: tempo cortado

Gramática: lâmina, fatia, horizontal que vira vertical (16:9 → 9:16). Pergunta: como esculpir *o corte*, sem claquete, play ou rolo de filme literais?

- [ART+COM, *The Invisible Shape of Things Past* (1995)](https://artcom.de/?project=the-invisible-shape-of-things-past): quadros de um filme alinhados no espaço conforme o movimento da câmera viram objeto 3D [F; texto e imagem]. É a referência-chave: vídeo como volume. Risco alto de citação direta se só empilharmos quadros.
- [Marey, esculturas do voo](https://greg.org/archive/2024/01/16/the-sculptures-of-etienne-jules-marey.html): instantes fundidos em bronze, entre 1885 e 1887, segundo Marta Braun [F, fonte secundária]. Ver também a [cronofotografia do Cleveland Museum of Art](https://www.clevelandart.org/art/2009.349).
- [Eames, House of Cards](https://www.eamesoffice.com/the-work/house-of-cards-pattern-deck/): cartas com seis encaixes que formam estrutura [F]. Clipes que se encaixam.
- [Amílcar de Castro](https://almeidaedale.com.br/en/artistas/amilcar-de-castro/): o corte que gera volume.
- [GNOG](https://store.steampowered.com/app/290510/): máquina-brinquedo legível.
- [Moviola](https://en.wikipedia.org/wiki/Moviola) (fonte secundária; os acervos do Eastman e do Science Museum não abriram aqui).

Objeto-símbolo: **(a) A lasca**: prisma vertical 9:16 laranja extraído de um bloco grafite horizontal, deixando o vazio exato. **(b) Fita dobrada**: um único plano contínuo que entra deitado e sai em pé, por dobra. **(c) Cunha de corte**: lâmina facetada que é ao mesmo tempo marcador de tempo e ferramenta; a fenda acende. Atenção: grafite modelado em L ≥ 0,28 (3.3).

### 5.3 PDE Solver Studio: a malha é a matéria

Gramática: superfície discretizada. **[I]** Aqui o low-poly deixa de ser estilo e vira conteúdo: resolver por elementos finitos é dividir um domínio em células; facetar é o método. É o elo mais forte entre linguagem e projeto, *se* o app usa malha (confirmar com o autor qual método numérico ele usa).

- [DAMM, arquivo digital de modelos matemáticos](https://mathematical-models.org/en/models): 538 modelos históricos na listagem [F; imagem]. Gesso, arame, papel, vidro.
- [Man Ray – Human Equations, Phillips Collection](https://www.phillipscollection.org/event/2015-02-06-man-ray-human-equations): modelos do Institut Henri Poincaré como escultura e foto [F].
- [Naum Gabo, *Model for 'Column'* (Tate)](https://www.tate.org.uk/art/artworks/gabo-model-for-column-t02167): planos e transparência (*abriu*).
- [DOLFINx, demo de Poisson](https://docs.fenicsproject.org/dolfinx/main/python/demos/demo_poisson.html) e [FEM](https://en.wikipedia.org/wiki/Finite_element_method): malha e solução por células.
- [Nervous System, *Reaction*](https://n-e-r-v-o-u-s.com/projects/reaction/): reação-difusão virando objeto [F].
- [Matthew Shlian](https://www.mattshlian.com/2026): módulo dobrado com variação contínua.
- Cor: [paletas por cosseno, Quílez](https://iquilezles.org/articles/palettes/) e [ColorBrewer](https://colorbrewer2.org/). Mapa de calor em 6–8 faixas com luminosidade monotônica; nunca arco-íris.

Objeto-símbolo: **(a) Placa viva**: superfície u(x, y) de 12×12 a 20×20 células que oscila e assenta, peça única em índigo. **(b) Bloco de calor cortado**: cubo com um canto removido; o interior mostra isotermas em patamares. **(c) Membrana tensionada**: sela presa por quatro hastes, com a malha refinando só onde a curvatura aumenta.

### 5.4 SETAC² 2026: desktop dos anos 90 como lugar

Gramática: camada, janela, pixel como **volume**. Pergunta: homenagem sem cópia. Regra do projeto: desktop retrô nosso, sem logo da Microsoft nem BonziBuddy. Também evitar réplica fiel de gabinete, ícone ou som de marca [I].

- [Zim & Zou, *Back to Basics*](https://zimandzou.fr/back-to-basics): eletrônico em planos de papel e cor não literal.
- [Charles Young](https://www.paperholm.com/): computador de mesa inteiro em papel de uma cor.
- [Nam June Paik, *Electronic Superhighway* (SAAM)](https://americanart.si.edu/artwork/electronic-superhighway-continental-us-alaska-hawaii-71478): 51 canais e neon formando mapa [F]. Tela como paisagem.
- [Susan Kare, caderno de 1982 (SFMOMA)](https://www.sfmoma.org/artwork/2016.65/) e [Smithsonian](https://www.smithsonianmag.com/innovation/how-susan-kare-designed-user-friendly-icons-for-first-macintosh-180973286/): um quadrado do papel = um pixel. Aprender a grade e desenhar ícones próprios.
- [GUIdebook, Windows 95](https://guidebookgallery.org/screenshots/win95/) e [CHM, Saying it With Pictures](https://www.computerhistory.org/revolution/personal-computers/17/303): gramática de bisel e janela. Só estudo: bisel de 2 tons é convenção, o conjunto é marca.
- [Hypnospace Outlaw](https://www.hypnospace.net/): internet de 1999 **inventada**; modelo de homenagem sem cópia. Contraponto: [Cameron's World](https://www.cameronsworld.net/), que cola material real (não fazer).

Objeto-símbolo: **(a) Monitor-cubo**: CRT facetado cuja "barriga" de trás é uma pirâmide truncada, com o ² formado na tela em pixels-volume. **(b) Pilha de janelas**: 4 a 6 janelas próprias como placas espessas em cascata, uma arquitetura. **(c) Cursor-escultura**: seta em degraus de pixel extrudada, de pé, que projeta uma sombra lisa e não serrilhada.

## 6. Guia de estilo low-poly da WhiteRoom

> **PROPOSTA para o dono aprovar.** Nenhum número está decidido. São pontos de partida calculados ou inferidos, a calibrar na fatia TraceFarm.

**Unidade.** H = altura interna do vidro. Na câmera de aproximação, meta de H ≈ 750 px CSS (desktop de 1080 px de altura) e ≈ 310 px (celular de 390 px de largura) [C, supondo 70% da altura e vidro 1,1× mais largo que alto].

### 6.1 Regras

| # | Regra | Como testar |
|---|---|---|
| 1 | **Sem contorno, textura ou gradiente** no Mini-mundo. Exceção: texto vetorial e pixel dentro de tela | Busca no código: sem `Line*`, sem `map`, exceto lista permitida |
| 2 | **Silhueta** reconhecível em preto na câmera do Quarto | Captura em preto; 4 de 5 pessoas descrevem o assunto |
| 3 | **Natureza facetada, fabricado liso com 1 chanfro** de 0,3–0,8% H | Revisão por peça |
| 4 | **Ângulo entre faces vizinhas:** < 3° (fundir) ou > 12°. Mediana de 20–45° em natureza | Script: histograma de ângulos; ≤ 5% das arestas entre 3° e 12° |
| 5 | **Três tamanhos:** 60/30/10% da área em facetas G/M/P; em cada grupo de peças, razão maior/menor ≥ 2,5 | Script de área por triângulo |
| 6 | **Detalhe de identidade** ≥ 2% H (15 px desktop, 6 px celular). **Detalhe de textura** ≥ 0,8% H (6 px / 2,5 px) e removível no celular. Nada < 0,5% H | Script: caixa projetada na câmera de aproximação |
| 7 | **Tons:** 3 degraus por material; 5–7 famílias; ≤ 24 cores-base por Mini-mundo | Arquivo de paleta único; teste conta entradas |
| 8 | **Entre degraus** do mesmo material: ΔL 0,06–0,12 e matiz 6–20° em direção à luz (claro) ou à sombra (escuro) | Script OKLCH |
| 9 | **Variação por face:** ΔL ± 0,02–0,035, matiz ± 4–8°, por grupos de 2–4 faces | Script; proíbe sorteio por triângulo isolado |
| 10 | **Faces vizinhas visíveis:** ΔE OKLab ≥ 0,02 no lado claro e ≥ 0,015 na sombra, em 90% das arestas do 1º plano | Captura sem antisserrilhado, amostra por face |
| 11 | **Luminosidade de material:** 0,28 ≤ L ≤ 0,94. Preto e branco puros só em fresta, tela e núcleo de luz | Script OKLCH |
| 12 | **Acento** da Obra em 5–10% dos pixels do Mini-mundo, perto do foco | Máscara de matiz na captura |
| 13 | **Luz:** 1 direcional com sombra dura, 1 hemisférica, ≤ 3 locais sem sombra. Sombra com matiz, L ≥ 0,18 | Inventário da cena |
| 14 | **Sem pós-processamento** para aprovar forma e cor | Captura com pós desligado é a oficial |
| 15 | **Semente fixa por peça**; duas capturas iguais pixel a pixel | Gate de captura com tempo congelado |
| 16 | **Movimento:** ≤ 3 simultâneos, ciclo ≥ 4 s, pausa em movimento reduzido | Teste com `prefers-reduced-motion` |
| 17 | **Cinza antes de cor:** aprovação em material único, com a luz final | Duas capturas por marco |
| 18 | **Uma decisão manual por peça-chave** e uma frase mínima ("bétula = corpo claro + manchas") | Ficha da peça |
| 19 | **Objeto-símbolo** descrito por uma operação (dobrar, cortar, soltar), lido em 3 ângulos | Três capturas em preto |
| 20 | **Nada reconhecível de terceiros** (cena, personagem, marca, paleta assinada) | Revisão contra a seção 2 |

### 6.2 Triângulos por peça

| Peça | Faixa | Peça | Faixa |
|---|---|---|---|
| Pedra P / G | 8–20 / 24–60 | Construção pequena | 300–900 |
| Copa P / G | 20–60 / 80–160 | Máquina / monitor | 80–300 |
| Tronco com galhos | 40–120 | Cabo | 60–100 |
| Tufo / flor | 4–12 / 8–16 | Água | 150–500 |
| Colmeia ou módulo | 60–140 | Terreno com corte | 800–2.000 |
| Superfície matemática | 288–800 (12×12 a 20×20 células) | Objeto-símbolo | 150–1.200 |
| Fumaça (conjunto) | 100–400 | **Mini-mundo** | **≤ 20 mil; ≤ 25 chamadas de desenho** |

Conta da TraceFarm no nível da imagem 04 **[C]**: terreno 1.500 + água 300 + 7 colmeias 840 + 12 copas 1.440 + 20 arbustos 1.200 + 8 coníferas 480 + 25 pedras 1.000 + 120 blocos de muro 2.400 + 150 tufos 1.200 + 120 flores 1.680 + 30 degraus 360 + galpão 800 + passaporte 800 = **14.000**. O teto de chamadas de desenho depende de medir com `renderer.info` no celular.

No celular: mesma geometria das massas, sem tufos e flores de textura (regra 6). No Quarto: mostrar só massas e Objeto-símbolo (LOD por silhueta, como R14).

### 6.3 Decisões pedidas ao dono

1. Aprova a corrente "facetado de escultura + papel + miniatura de museu"?
2. Aprova natureza facetada × fabricado liso (regra 3) como lei das quatro Obras?
3. Texto e marca reais nas peças (capa do passaporte): plano vetorial, como exceção da regra 1?
4. Pós-processamento proibido sempre, ou só na aprovação (regra 14)?
5. Hex oficiais do índigo (PDE) e do teal/cinza (SETAC²).
6. TraceFarm mais oliva/amarela para não colidir com o teal de SETAC²?
7. PDE: confirmar método numérico e um exemplo real de equação para a peça.

## Anexo A. Como os cálculos foram feitos

- **Ângulos:** geometrias criadas no three 0.187 local, normal de cada triângulo, ângulo entre pares que dividem aresta.
- **ΔL entre faces:** modelo Lambert simplificado em RGB linear, direcional 0,65 + hemisférica 0,35 (quente em cima, fria embaixo), 9.000 pares de normais com ângulo fixo; mediana da diferença de L OKLab. *Lado claro* = n·l > 0,15 nas duas faces; *sombra* = n·l < 0 nas duas. Não usa o tone mapping nem as intensidades do projeto: refazer na cena real.

| Ângulo | Verde oliva claro/sombra | `#ff5a1f` | `#FFE100` | `#0f1012` |
|---|---|---|---|---|
| 10° | 0,012 / 0,003 | 0,016 / 0,004 | 0,021 / 0,005 | 0,004 / 0,001 |
| 22° | 0,025 / 0,006 | 0,032 / 0,009 | 0,041 / 0,011 | 0,008 / 0,002 |
| 42° | 0,042 / 0,011 | 0,052 / 0,015 | 0,071 / 0,018 | 0,013 / 0,003 |

## Anexo B. O que não foi verificado

- **Não abriram (bloqueio, erro ou 403/404/429):** MoMA, National Gallery of Art, Kew (The Hive), Thorne Rooms (Art Institute of Chicago), AMNH, Met, Science Museum Group, Matemática de Oxford (modelos), George Eastman e Ingenium (Moviola), Soane, blog da Unity sobre TUNIC, textos de Bruno Simon no Medium, V&A (página de maquetes), sites próprios de Tony Smith (páginas internas), Sugimoto (formas matemáticas), Richard Sweeney.
- **Abriram sem conteúdo visual aqui:** Summer Afternoon, Messenger (só carregamento), In Pieces, Xavier Veilhan ([site](https://www.veilhan.com/), facetado fotogramétrico; fora da lista por isso), Musée des Plans-Reliefs e Amílcar (texto sim, imagem não).
- **Fontes secundárias:** Wikipédia (low poly, Langstroth, Moviola, FEM) e greg.org (Marey, que cita o livro de Marta Braun). Trocar por primárias se o ponto virar decisão.
- As páginas são de 2026-11-24; nenhuma imagem de terceiros foi salva no repositório.
