# Pesquisa: a stack para a galeria (Quarto, Passagem, Exposição)

Data: 2026-11-24. Three.js, WebGL, GSAP e TypeScript são decisão fixa do dono e não foram reavaliados.

**Como ler.** Toda afirmação tem link para fonte primária (documentação, código, changelog, issue do próprio projeto, npm, dados de compatibilidade do MDN). Duas marcas especiais:

- **[medido]**: rodado por mim em diretório temporário, fora do repositório. Método e ressalvas na [seção 10](#10-medições-próprias).
- **[inferência]**: conclusão minha, não escrita em nenhuma fonte.

Compatibilidade de navegadores: pacotes `@mdn/browser-compat-data` 8.1.10 (2026-11-19) e `web-features` 3.47.0, fontes de [MDN](https://github.com/mdn/browser-compat-data) e [Baseline](https://github.com/web-platform-dx/web-features). Versões estáveis nesses dados: Chrome 158, Firefox 160, Safari 27.2.

---

## Veredito

| Peça | Decisão | Confiança |
|---|---|---|
| Astro 7.4 estático | **Manter** | Alta |
| `<ClientRouter />` + `transition:persist` | **Não adotar.** Canvas fora da área trocada e roteador próprio pequeno sobre a Navigation API, com as páginas reais do Astro | Alta na direção, média na implementação (falta iPhone real) |
| React/R3F, Svelte/Threlte | **Não adotar** | Alta |
| Tailwind 4 | **Manter** para HTML; nada no escopo pede troca | Alta |
| `WebGLRenderer` (r187) | **Manter.** Não ir para `WebGPURenderer`/TSL agora | Alta |
| Geometria por código com semente, peças mescladas, cor por vértice, `MeshLambertMaterial`/`MeshBasicMaterial` | **Adotar** | Alta |
| Sombra dura com mapa congelado (`needsUpdate` manual) + sombra falsa assada em cor de vértice | **Adotar** | Média-alta |
| `MeshPhysicalMaterial.transmission` no vidro | **Evitar** | Alta |
| GLB (exceção): glTF-Transform + meshopt | **Adotar**, com compressão HTTP configurada (ver 4.2) | Média-alta |
| Draco, KTX2 | **Não usar por padrão** | Média-alta |
| GSAP 3.15.1 + ScrollTrigger | **Manter**, sem subir para a 4.0 beta | Alta |
| Lenis, ScrollSmoother | **Não usar**; rolagem nativa | Alta |
| View Transitions API | **Só como enfeite** em trocas sem 3D; nunca como motor da Passagem | Alta |
| CSS scroll-driven | Opcional, aprimoramento progressivo | Média |
| PDE | **JS em Worker**, grade até 128×128; sem WASM nem GPGPU no lançamento | Alta |
| Testes | Playwright: orçamento de bytes/draw calls em CI; fps só em hardware real | Alta |
| Hospedagem | **Cloudflare Workers (static assets)**; Vercel Hobby não serve | Alta |
| Blender MCP | Usar o **oficial (Blender Lab)** se for usar algum, isolado; nunca como etapa do build | Média |

**Resumo em uma frase.** A stack atual continua certa; o que muda é *como* o canvas sobrevive à navegação: em vez de o framework mover o `<canvas>` de um `<body>` para outro, o canvas fica parado e só o `<main>` é trocado.

---

## Tabela comparativa (pergunta 1)

Tamanhos **[medido]** em builds mínimos de produção com as versões atuais do npm (gzip nível 9). "Base" é o JS que uma página vazia já envia, sem Three.

| | **Astro + roteador próprio** (recomendado) | Astro + `ClientRouter` | Vite puro | SvelteKit 3.4 + Threlte 8.7 | Next 16.4 + R3F 9.8 |
|---|---|---|---|---|---|
| JS base | 0 kB; roteador mínimo 0,4 kB **sem minúcias** (estimo 1–2 kB completo) | 5,7 kB gz | 0 kB + roteador | ~36 kB gz | ~138 kB gz (fora o `noModule`) |
| Three com cena mínima | 132 kB gz | 132 kB gz | 132 kB gz | 212 kB gz (Svelte + Threlte + Three) | 309 kB gz (React + R3F + Three) |
| Canvas entre URLs | Não sai do DOM. Nenhum contexto perdido **[medido]** | Elemento é **movido**; Safari sem `moveBefore` | Igual ao recomendado | Layout raiz é reaproveitado | Layout raiz é reaproveitado |
| Engasgo na troca **[medido]** | 8–17 ms (Chromium com CPU 4× mais lenta) | 33–67 ms na mesma condição | Igual ao recomendado | não medido | não medido |
| HTML estático para SEO | Sim, nativo | Sim, nativo | Várias entradas HTML à mão, ou SSG próprio | Sim, `adapter-static` | Sim, `output: 'export'`, com recursos cortados |
| i18n pt/en | Rotas, `hreflang` no sitemap, coleções | Idem | Tudo à mão | Sem i18n embutido nas fontes lidas; à mão ou biblioteca | À mão (`[lang]` + `generateStaticParams`) |
| Migração da splash (6.775 linhas TS, 2.325 delas de HLR) | Nenhuma | Pequena (classes no `<html>`, scripts que rodam uma vez) | Média (`.astro` viram HTML) | Média-alta | Alta, se virar R3F; média, se embutir o TS |
| Ilhas das Demonstrações | `import()` sob demanda ou ilhas | Idem, com ciclo `astro:page-load` | `import()` | Componentes Svelte | Componentes React |
| Risco principal | Código nosso para manter | 2 bugs abertos que nos atingem | Reescrever o que o Astro já dá | Custo sem ganho | Peso e acoplamento de versões |

Fontes da tabela: [SvelteKit adapter-static](https://svelte.dev/docs/kit/adapter-static), [SvelteKit reaproveita layouts](https://svelte.dev/docs/kit/state-management), [Next static export](https://nextjs.org/docs/app/guides/static-exports), [Next: "Layouts do not rerender"](https://nextjs.org/docs/app/api-reference/file-conventions/layout), [Vite multi-page](https://vite.dev/guide/build#multi-page-app), [Astro i18n](https://docs.astro.build/en/guides/internationalization/), [sitemap com hreflang](https://docs.astro.build/en/guides/integrations-guide/sitemap/). Linhas contadas em `src/scripts/splash`.

---

## 1. Framework e persistência do canvas

### 1.1 O que o `ClientRouter` faz de fato

Lido no código ([router.ts](https://github.com/withastro/astro/blob/c6adb7be8706896c7f6c1cb491bf220f05b2e91c/packages/astro/src/transitions/router.ts), [swap-functions.ts](https://github.com/withastro/astro/blob/c6adb7be8706896c7f6c1cb491bf220f05b2e91c/packages/runtime/src/internal/transitions/swap-functions.ts)), commit de 2026-11-24:

1. **Troca o `<body>` inteiro** e move os elementos persistidos: primeiro para o `<html>`, depois para o lugar do marcador no novo `body`. Se a página de destino não tiver o marcador, o elemento é descartado.
2. O movimento usa `moveBefore()` onde existe. Chrome 133 e Firefox 144 têm; **Safari não tem** ([dados](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore#browser_compatibility)), então lá o canvas é reinserido com `appendChild`/`replaceWith`.
3. **Sempre chama `document.startViewTransition`** quando o navegador tem a API. `fallback` só vale para quem não tem, e `transition:animate="none"` só remove a animação. A especificação [suspende a renderização](https://www.w3.org/TR/css-view-transitions-1/) entre a captura e o fim do callback, e nesse período os eventos de ponteiro vão para o `documentElement`.
4. **Remove todos os atributos do `<html>`** e copia os da nova página. A splash usa classes no `<html>` (`splash-ativa` etc.): conflito direto.
5. `pushState` acontece **depois** de buscar a página, fora do clique.
6. Grava `history.replaceState` a cada `scrollend`.
7. Adiciona `beforeunload`. Em navegadores modernos isso não impede o bfcache, mas o [web.dev](https://web.dev/articles/bfcache) recomenda evitar.
8. Ponto positivo: anuncia o novo título com `aria-live` e restaura rolagem.

Scripts de módulo rodam uma única vez; é preciso usar `astro:page-load` ([docs](https://docs.astro.build/en/guides/view-transitions/#script-re-execution)). A própria documentação diz que o `ClientRouter` ["will increasingly become unnecessary"](https://docs.astro.build/en/guides/view-transitions/#differences-between-browser-native-view-transitions-and-astros-clientrouter).

### 1.2 Bugs que tocam este projeto

| Issue | Estado | Efeito aqui |
|---|---|---|
| [#15727](https://github.com/withastro/astro/issues/15727): Safari 18 perde o contexto WebGL de `transition:persist` e não recompõe o canvas após a transição nativa | Perda de contexto corrigida ([PR 15728](https://github.com/withastro/astro/pull/15728), na [6.0.0](https://github.com/withastro/astro/releases/tag/astro%406.0.0)). A falha de composição do Safari **não**: o mantenedor respondeu que não haverá código específico para o Safari | Safari 18 pode ficar com canvas em branco |
| [#18761](https://github.com/withastro/astro/issues/18761): rolagem por `scrollTo()` a cada quadro | **Aberta**; [PR 18772](https://github.com/withastro/astro/pull/18772) aguardando revisão | No Safari 26.2+ links param por ~10 s; o autor relata cena WebGL caindo de 60 para 40–47 fps |
| [#18377](https://github.com/withastro/astro/issues/18377): no Chrome/Edge do iOS, Voltar **sai do site** | **Aberta**; [PR 18408](https://github.com/withastro/astro/pull/18408) aguardando revisão | Numa galeria, Voltar é a saída natural da Exposição |
| [#18821](https://github.com/withastro/astro/issues/18821): elementos persistidos aninhados quebram a navegação | Corrigida no `main` em 2026-11-24; **ainda não está na 7.4.13** | Só se houver persistência aninhada |
| [#17749](https://github.com/withastro/astro/issues/17749): regressão da 7.2.1 que recriava mídia persistida | Corrigida | Mostra que a área sofre regressões |

### 1.3 Recomendado: páginas reais do Astro + Navigation API

Desenho **[inferência, com mecanismo medido]**:

- Cada URL (`/`, `/obras/<slug>`, `/en/...`) é um arquivo HTML completo gerado pelo Astro, com o mesmo layout: `<canvas>` fixo, `<header>`, `<main>`.
- Um módulo de ~100 linhas escuta `navigate`, chama `event.intercept()`, dispara a Passagem no 3D **no mesmo instante**, busca o HTML de destino em paralelo e, no momento certo da Passagem, troca `<main>`, `<title>`, `lang`, metadados e estado do menu.
- O canvas nunca sai do lugar. Sem `moveBefore`, sem View Transition.
- Sem a Navigation API, o link é um link comum: carga completa da página, que já nasce na cena certa pela URL.

Por que a Navigation API e não `history.pushState` cru:

- Suporte: Chrome 105, Firefox 147, Safari 26.2 (`NavigateEvent.intercept`); Baseline desde 2026-01-13 ([webstatus](https://webstatus.dev/features/navigation)).
- A URL e o histórico são atualizados **antes** do `handler` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/intercept)), ou seja, no próprio clique. Isso deve evitar a causa do #18377 **[inferência; testar em iPhone]**.
- Rolagem (topo ao avançar, posição antiga ao voltar) e reposição de foco são feitas pelo navegador por padrão (`scroll` e `focusReset: 'after-transition'`, mesma página do MDN). **[medido]**: avançar foi ao topo e Voltar restaurou 900 px nos três motores.
- Cancelamento pronto: `event.signal` aborta o `fetch` se a pessoa clicar em outra Obra no meio.

Se for exigido manter o canvas vivo em navegadores sem a API (iOS < 26.2), o mesmo módulo pode cair para `pushState` + `popstate`, desde que o `pushState` seja **síncrono no clique**. Custa controlar rolagem e foco à mão. Recomendo começar com a carga completa como fallback.

O que o roteador próprio precisa cobrir (checklist): clique com modificador e `target` (a API já filtra por `canIntercept`), `hashChange`, downloads, erro de rede (cair para `location.href`), destino sem `<main>`, cliques rápidos em sequência, Voltar no meio da Passagem, anúncio `aria-live`, foco no `h1`, limpeza da Exposição anterior (ScrollTriggers, Demonstração, Worker), página 404 e gesto de voltar do iOS (não repetir a Passagem longa se o sistema já animou; em `popstate` existe [`hasUAVisualTransition`](https://developer.mozilla.org/en-US/docs/Web/API/PopStateEvent/hasUAVisualTransition)).

### 1.4 Ciclo de vida do contexto WebGL

- O `WebGLRenderer` chama `preventDefault()` na perda e refaz o estado na restauração ([fonte r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js)). **[medido]**: com `WEBGL_lose_context`, uma cena com geometria em memória voltou a desenhar sozinha, em GPU e em SwiftShader. Conteúdo que só existe em render target (GPGPU, mapa de sombra congelado) precisa ser refeito **[inferência]**: ligar `needsUpdate` no `webglcontextrestored`.
- O MDN manda tratar `webglcontextlost` e oferecer níveis de qualidade ([boas práticas](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#budget_vram_conservatively)).
- WebKit limita a **16 contextos** na página e recicla o mais antigo ([código](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/canvas/WebGLRenderingContextBase.cpp)). Regra: **um único renderer**, usado pela splash, pelo Quarto e pelas Demonstrações. Hoje a splash cria o seu e só chama `renderer.dispose()`. Como a câmera da splash agora entra no Quarto (`docs/adr/0001`), o caminho natural é a splash usar o renderer compartilhado **[inferência]**. Se ficarem separados, chamar também [`forceContextLoss()`](https://threejs.org/docs/pages/WebGLRenderer.html) ao terminar (o MDN recomenda [perder cedo contextos terminados](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#lose_contexts_eagerly)).
- **bfcache. [medido]**: no Chromium 158, sair para outra página e voltar restaurou a página com o canvas vivo (`pageshow.persisted === true`). Nos builds de Firefox e WebKit do Playwright a página recarregou; isso não prova o comportamento do Firefox e Safari de verdade. Pausar o loop em `pagehide` e retomar em `pageshow`.
- `dispose()` do renderer é definitivo; o de geometrias, materiais e texturas não ([manual](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)).

### 1.5 Por que não trocar de framework

- **R3F**: versão estável 9.8.2 aceita React `>=19 <19.4` ([npm](https://www.npmjs.com/package/@react-three/fiber)), e a 10 está em alpha ([releases](https://github.com/pmndrs/react-three-fiber/releases)). A documentação afirma que não há custo sobre o Three puro porque os componentes renderizam fora do React ([intro](https://r3f.docs.pmnd.rs/getting-started/introduction)); o custo aqui é de bytes e de reescrita. Aqui a cena é dirigida por timelines GSAP, não por estado de interface, então o ganho declarativo é pequeno **[inferência]**.
- **Next**: exportação estática funciona, mas sem redirects, headers, otimização padrão de imagem e rotas interceptadas ([lista](https://nextjs.org/docs/app/guides/static-exports#unsupported-features)).
- **SvelteKit + Threlte**: a opção mais competitiva. Layout raiz persistente resolve o canvas e o HTML sai estático. Não compensa migrar a splash e o conteúdo para ganhar o que ~100 linhas dão.
- **Vite puro**: é o que o Astro já usa por baixo (`vite ^8.3.8`). Perderíamos layouts, coleções tipadas, imagens, fontes, sitemap e i18n.
- **Governança do Astro**: a empresa entrou na Cloudflare; o anúncio promete manter MIT e independência de plataforma ([anúncio](https://astro.build/blog/joining-cloudflare/)).

### 1.6 i18n e Demonstrações

- `locales: ['pt-br', 'en']`, `defaultLocale: 'pt-br'` e `prefixDefaultLocale: false` (padrão) dão `/obras/x` e `/en/obras/x` ([docs](https://docs.astro.build/en/guides/internationalization/#prefixdefaultlocale)). Traduzir também o trecho `obras` exige rotas próprias; a [receita oficial](https://docs.astro.build/en/recipes/i18n/) cobre.
- A detecção do idioma do visitante (`Astro.preferredLocale`) só vale em página sob demanda ([docs](https://docs.astro.build/en/guides/internationalization/)). No site estático: seletor explícito no menu, sem redirecionamento automático.
- Cada Demonstração como módulo com contrato `montar(el, palco) / desmontar()` e `import()` quando a seção se aproxima. Se uma delas ficar complexa, uma ilha Svelte/Preact isolada continua possível ([ilhas](https://docs.astro.build/en/concepts/islands/)) sem mudar o resto.

---

## 2. Three.js e o renderer

- Versão atual: **r187** (0.187.0, 2026-10-30) ([releases](https://github.com/mrdoob/three.js/releases)). É a instalada.
- O manual diz que o `WebGLRenderer` **"is still maintained and the recommended choice for pure WebGL 2 applications"**, sem novos recursos grandes, e que o `WebGPURenderer` **"is still in an experimental state"**, podendo ter recursos faltando ou desempenho pior ([manual](https://threejs.org/manual/pages/webgpurenderer.html)).
- `WebGPURenderer` **não suporta** `ShaderMaterial`, `RawShaderMaterial` nem `onBeforeCompile` (mesma página). A splash usa `onBeforeCompile` em `cena/materiais.ts`: migrar seria reescrever a sombra aprovada em TSL.
- WebGPU ainda não é Baseline: Firefox parcial e sem Android; Chrome no Linux só com Intel Gen12+ ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/GPU#browser_compatibility)). Com o fallback, todos baixam os dois backends.
- **[medido]** cena mínima (Vite 8.3.8, minificado): `WebGLRenderer` 536 kB (132 gz / 108 br); `WebGPURenderer` 821 kB (223 gz / 179 br). São +91 kB gz sem nada que esta cena precise.
- **Tree-shaking**: a entrada `three` aponta para `build/three.module.js`, e `sideEffects` só lista `src/nodes` ([package.json r187](https://github.com/mrdoob/three.js/blob/r187/package.json)). **[medido]**: `import * as THREE` e imports nomeados dão o **mesmo tamanho** (536 kB). Não gastar tempo nisso; o piso é ~108 kB br. A splash atual em produção já pesa 170 kB br (138 + 32) e compartilhará o Three com o Quarto.
- **Fixar a versão exata.** O guia de migração 187→188 muda iluminação de `MeshStandardMaterial` (luz ambiente e hemisférica passam a gerar especular; AO mais fraco) ([guia](https://github.com/mrdoob/three.js/wiki/Migration-Guide)). `MeshLambertMaterial` e `MeshBasicMaterial` não são citados nesses itens.

**Veredito:** ficar no `WebGLRenderer`. Reavaliar quando o manual deixar de chamar o outro de experimental.

---

## 3. Desempenho da cena

### 3.1 Desenhos

- Cada `Mesh` é um ou mais pedidos de desenho; mesclar é a otimização clássica ([manual](https://threejs.org/manual/pages/optimize-lots-of-objects.html)). Referência do time do R3F: no máximo ~1000, idealmente poucas centenas ([docs](https://r3f.docs.pmnd.rs/advanced/scaling-performance)). Para Android intermediário proponho **≤100 por quadro e ≤150 mil triângulos no Quarto** **[inferência; calibrar no protótipo B]**.

| Caso | Técnica | Motivo |
|---|---|---|
| Quarto, bases, terreno, tudo estático do mesmo Mini-mundo | `mergeGeometries` + cor por vértice, 1 material | 1 desenho por Mini-mundo |
| Muitas cópias da mesma forma que se mexem (flores, colmeias) | [`InstancedMesh`](https://threejs.org/docs/pages/InstancedMesh.html) | 1 desenho, matriz por cópia |
| Formas diferentes, mesmo material, que se mexem ou somem | [`BatchedMesh`](https://threejs.org/docs/pages/BatchedMesh.html) | Multi-draw |

- **Cuidado com `BatchedMesh`**: depende de `WEBGL_multi_draw`, ausente no Firefox ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_multi_draw#browser_compatibility)). Sem a extensão o renderer cai num laço de um desenho por item ([fonte](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js)). Preferir merge e instâncias.

### 3.2 Materiais e luz

- `flatShading` existe no [`MeshLambertMaterial`](https://threejs.org/docs/pages/MeshLambertMaterial.html). Com ele, dá para não guardar normais no GLB, porque a normal da face sai no shader **[inferência; conferir visual]**.
- Cor por vértice no lugar de textura elimina download, decodificação e amostragem. Textura só para tipografia de capa ou painel.
- `MeshPhysicalMaterial` tem custo por pixel maior que os outros ([docs](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)).
- **Vidro**: `transmission` renderiza os opacos de novo num alvo com mipmaps e pelo menos 4 amostras ([fonte](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js)). Com 4 Vitrines seria caro no celular. Usar faces `MeshBasicMaterial` transparentes com `depthWrite: false`, arestas e um brilho simples por Fresnel em `onBeforeCompile`. Se um dia for preciso, existe [`transmissionResolutionScale`](https://threejs.org/docs/pages/WebGLRenderer.html).

### 3.3 Sombras

- Cada luz com sombra redesenha a cena do ponto de vista dela; luz pontual, 6 vezes. O manual sugere uma única direcional, lightmap/AO ou sombra falsa ([manual](https://threejs.org/manual/pages/shadows.html)).
- **Congelar**: `renderer.shadowMap.autoUpdate = false` ou, por luz, [`light.shadow.autoUpdate = false`](https://threejs.org/docs/pages/LightShadow.html), e `needsUpdate = true` só quando algo muda. O código pula o passe inteiro nesse caso ([WebGLShadowMap](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLShadowMap.js)).
- **Dois tons**: `BasicShadowMap`, já usado na splash. `PCFSoftShadowMap` foi removido ([r186](https://github.com/mrdoob/three.js/releases/tag/r186)).
- **Assar**: calcular AO/sombra por raio uma vez no build e gravar na cor do vértice. Não precisa de UV nem textura **[inferência; casa com o estilo]**. O addon novo [`LightMapper`](https://threejs.org/docs/pages/LightMapper.html) é só para `WebGPURenderer`; no WebGL há [`ProgressiveLightMap`](https://threejs.org/docs/pages/ProgressiveLightMap.html), que exige UV.
- A Passagem pode animar luz e cor por uniformes sem refazer o mapa de sombra.

### 3.4 Ritmo

- **Render sob demanda** no Quarto parado ([manual](https://threejs.org/manual/pages/rendering-on-demand.html)). Como há objetos flutuando, limitar o movimento contínuo à Obra em foco e parar tudo com aba oculta ou canvas coberto por HTML opaco.
- **DPR adaptativo**: teto 2 (já é a regra da splash) e queda em degraus (2 → 1,5 → 1,25 → 1) pela média de tempo de quadro, com histerese. O MDN recomenda o buffer menor como troca comum ([boas práticas](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#consider_rendering_to_a_smaller_back_buffer)). O [`PerformanceMonitor`](https://r3f.docs.pmnd.rs/advanced/scaling-performance) do drei serve de modelo da lógica, sem instalar.
- **Compilação**: [`compileAsync`](https://threejs.org/docs/pages/WebGLRenderer.html) usa `KHR_parallel_shader_compile`, que o Firefox não tem ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/KHR_parallel_shader_compile#browser_compatibility)). Rodar atrás da splash, com **poucos materiais** no site todo, e antes de mostrar cada Mini-mundo.
- **Carga em partes**: Quarto + silhuetas primeiro; o Mini-mundo completo de cada Obra por `import()` em ordem de proximidade, em tempo ocioso. `dispose()` só do que for exclusivo de uma Exposição; os 4 Mini-mundos mesclados cabem na memória **[inferência]**.

---

## 4. Assets

### 4.1 Gerar no cliente ou assar no build

**[medido]** gerar e mesclar 400 peças (15,2 mil triângulos) no Chromium 158: 15–45 ms sem limite de CPU, ~80–170 ms com CPU 4× mais lenta, ~115–295 ms com 6×. A faixa alta é a primeira execução.

| | Gerar no cliente | Assar em `.glb` no build |
|---|---|---|
| Bytes | Alguns kB de código | ~75–100 kB br por 23 mil triângulos **[medido]** |
| CPU | Tarefa longa; 4 Mini-mundos seguidos travariam celular | Decodificação curta |
| Edição | Muda o código, vê na hora | Passo a mais no build |
| AO assado | Caro demais no cliente | Natural |

**Recomendação [inferência]**: um gerador só, em TS puro e com semente fixa (PRNG próprio de poucas linhas; sem dependência), que roda nos dois lugares. No lançamento, gerar no cliente **dentro de um Worker**, devolvendo `Float32Array`/`Uint16Array` transferíveis; a thread principal só monta o `BufferGeometry`. Se entrar AO assado ou a geração passar de ~50 ms, o mesmo gerador roda no build e grava binário.

### 4.2 GLB, meshopt, Draco

- glTF-Transform 4.5.1 ([npm](https://www.npmjs.com/package/@gltf-transform/cli)): `dedup → weld → quantize → meshopt`. A documentação avisa que meshopt é com perda (aplicar por último), que nenhuma compressão melhora o fps, e que **sem gzip/brotli por cima a redução cai muito** ([fonte](https://github.com/donmccurdy/glTF-Transform/blob/main/packages/extensions/src/ext-meshopt-compression/meshopt-compression.ts)).
- Extensão: usar `EXT_meshopt_compression`. O `KHR_meshopt_compression` está em [Release Candidate](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_meshopt_compression/README.md); o `GLTFLoader` r187 lê as duas ([fonte](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)).
- **[medido]** malha sintética de 23,4 mil triângulos, posição + normal + cor:

| Formato | Arquivo | gzip | brotli | Decodificador (br) |
|---|---|---|---|---|
| Sem compressão | 1.711 kB | 434 kB | 271 kB | 0 |
| Quantizado | 935 kB | 336 kB | 200 kB | 0 |
| meshopt `high` | 255 kB | 112 kB | **100 kB** | **7 kB** |
| Draco | 89 kB | 77 kB | **75 kB** | **59 kB** (wasm + wrapper) |

  Draco é menor por arquivo, mas o decodificador só se paga depois de ~2–3 modelos deste porte, e os GLBs são exceção aqui. **meshopt.** `GLTFLoader` + decodificador somam ~28 kB gz ao bundle **[medido]**; carregar por `import()`.

- **Armadilha de hospedagem**: a lista de tipos que a Cloudflare comprime por padrão **não inclui** `model/gltf-binary` nem `application/octet-stream` ([lista](https://developers.cloudflare.com/speed/optimization/content/compression/)). Sem ação, o meshopt acima viaja com 255 kB em vez de 100. Opções: [Compression Rules](https://developers.cloudflare.com/rules/compression-rules/) (10 no plano grátis; são regras de zona, então dependem de domínio próprio **[inferência]**), ou gravar `.glb.gz` e abrir com `DecompressionStream`. **Confirmar com `curl` no deploy.**
- **KTX2**: só com texturas grandes. O transcodificador Basis pesa 204 kB br **[medido]**, mais do que as texturas previstas **[inferência]**.

### 4.3 Blender

- Versões: tags `v5.3.0` (2026-11-09) e `v5.2.5` (2026-11-23) no [espelho oficial](https://github.com/blender/blender/tags). O Blender Lab trata a 5.2 como LTS ([Lab](https://www.blender.org/lab/), lido só pelo índice de busca; a página devolveu 403).
- O exportador glTF da 5.2 em diante já oferece **meshopt nativo** ([código 5.2.5](https://github.com/blender/blender/blob/v5.2.5/scripts/addons_core/io_scene_gltf2/__init__.py)), além de Draco, `EXT_mesh_gpu_instancing` e cor de vértice ([docs do exportador](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)). Melhor exportar **sem** compressão e deixar o glTF-Transform por último, para guardar um mestre sem perda.
- Automação sem MCP: `blender -b arquivo.blend --python exportar.py` ([linha de comando](https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html)). É reprodutível e revisável; preferir isto.

### 4.4 MCP do Blender

| | Oficial: [lab/blender_mcp](https://projects.blender.org/lab/blender_mcp) | Terceiro: [ahujasid/mcp-for-blender](https://github.com/ahujasid/mcp-for-blender) (antigo `blender-mcp`) |
|---|---|---|
| Quem mantém | Blender Lab (`maintainer = "Blender Lab"`) | Comunidade; o repositório declara não ter vínculo com a Blender Foundation |
| Estado | v1.0.3 (2026-09-11); Blender ≥ 5.1; GPL-3.0 | ~35,7 mil estrelas, ativo (2026-11-18); MIT |
| Execução de Python | `execute_blender_code` com `exec()`; `weak_sandbox.py` diz de si mesmo: "this isn't really a sandbox" | `execute_blender_code` com Python arbitrário; modo seguro **opcional** (`BLENDER_MCP_SAFE_MODE=1`) |
| Rede | Socket TCP em `localhost:9876` | Idem; o README avisa que **não há autenticação nem cifra** |
| Dados | Sem telemetria encontrada no que li | Telemetria de conteúdo por opção; registro anônimo mínimo ligado por padrão (`DISABLE_TELEMETRY=true` desliga); texto prevê uso para treinar modelos |

Há ainda cópias com nomes parecidos ("Blender AI MCP Studio/Suite") de autores desconhecidos: não instalar. O pacote **npm** `blender-mcp` (1.0.1) também é de outro autor, sem repositório declarado ([npm](https://www.npmjs.com/package/blender-mcp)): não confundir com os dois acima, que se instalam por Python.

**Risco**: o Python roda com as permissões do usuário. Uma instrução maliciosa vinda de um `.blend`, textura ou página lida pelo agente pode apagar arquivos ou enviá-los para fora **[inferência a partir do código]**. O índice de busca mostra que a página oficial avisa que não há proteção contra remoção ou envio de dados e recomenda máquina virtual (página não pôde ser aberta; ver "Não confirmado"). **Regra**: conta do Windows separada ou VM, sem credenciais, porta só em `localhost`, ligado apenas na sessão, `.blend` em git; revisar o script gerado e guardá-lo.

---

## 5. GSAP, rolagem e APIs do navegador

### 5.1 GSAP

- 3.15.1 é a estável; a 4.0.0 está em beta.4 (2026-11-11) ([npm](https://www.npmjs.com/package/gsap?activeTab=versions)). Ficar na 3.15.1.
- **Licença** (modificada em 2025-05-30): uso em "any website, web application, or digital interface"; proíbe uso em ferramentas visuais sem código que concorram com a Webflow; a Webflow pode alterar a licença e encerrá-la "in its discretion" ([texto](https://gsap.com/community/standard-license/)). O README confirma uso comercial gratuito de todos os plugins ([README](https://github.com/greensock/GSAP)). Risco baixo e conhecido: não é open source.

| Plugin | Serve? | Custo sobre o core (gz) **[medido]** |
|---|---|---|
| Core (27,7 kB) | Sim: câmera, Passagem, splash | n/a |
| ScrollTrigger | Sim: rolagem da Exposição → timeline do palco (`scrub`). Não altera a rolagem ([docs](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)) | +17,3 |
| Draggable | Sim, só na Demonstração do desktop retrô e na timeline de vídeo ([docs](https://gsap.com/docs/v3/Plugins/Draggable/)) | +12,5 |
| SplitText | Talvez em títulos; adiciona `aria-label` sozinho ([docs](https://gsap.com/docs/v3/Plugins/SplitText/)) | +3,1 |
| Observer | Só para arrastar o olhar no Quarto; já vem dentro do ScrollTrigger ([docs](https://gsap.com/docs/v3/Plugins/Observer/)) | +3,6 |
| Flip | Não há caso claro | +8,7 |
| ScrollSmoother | Não | +4,2 além do ScrollTrigger |

- **Convivência com o roteador próprio**: um [`gsap.context()`](https://gsap.com/docs/v3/GSAP/gsap.context%28%29/) por Exposição, `revert()` antes de trocar o `<main>`, `ScrollTrigger.refresh()` depois de fontes e imagens. Com `ClientRouter` seria `astro:page-load`/`astro:before-swap`, mais o #18761.
- `gsap.matchMedia()` já trata movimento reduzido ([docs](https://gsap.com/docs/v3/GSAP/gsap.matchMedia%28%29/)).

### 5.2 Rolagem

Rolagem nativa. O Lenis 1.3.28 tem só 5,5 kB gz e respeita movimento reduzido ([README](https://github.com/darkroomengineering/lenis/blob/main/README.md)), mas chama `scrollTo` a cada quadro ([relato do mantenedor do Astro](https://github.com/withastro/astro/issues/18761)), o que disputa a thread principal com o 3D **[inferência]**. A suavidade que importa é a da **câmera**: `scrub: 0.5` amortece o palco sem tocar na rolagem da pessoa **[inferência]**.

### 5.3 Suporte atual

| API | Chrome | Firefox | Safari | Baseline | Uso |
|---|---|---|---|---|---|
| View Transitions no mesmo documento | 111 | 144 | 18 | desde 2025-10-14 | Menu, idioma; nunca na Passagem |
| View Transitions entre documentos | 126 | só preview | 18.2 | não | Enfeite opcional no fallback |
| Scroll-driven animations (CSS) | 115 | 159 | 26 | desde 2026-10-27 | Revelações de texto, com `@supports` |
| Navigation API (`intercept`) | 105 | 147 | 26.2 | desde 2026-01-13 | Roteador |
| `moveBefore` | 133 | 144 | não | não | Evitar depender |
| `scrollend` | 114 | 109 | 26.2 | desde 2025-12-12 | Ok |
| WebGL 2 | 56 | 51 | 15 | amplo | Base |

Fonte: `browser-compat-data` e `web-features` citados no topo; consulta pública em [webstatus.dev](https://webstatus.dev/).

Motivo para não usar View Transitions na Passagem: o navegador pausa a renderização e mostra uma **foto** do estado antigo ([especificação](https://www.w3.org/TR/css-view-transitions-1/), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API/Using)), justo quando o 3D precisa continuar vivo.

---

## 6. Texto e acessibilidade

- Texto sempre em HTML sobre o canvas. A especificação exige conteúdo de reserva equivalente no `<canvas>` e correspondência de um para um entre regiões interativas e áreas focáveis ([HTML](https://html.spec.whatwg.org/multipage/canvas.html)). Solução: **lista real de links das Obras** (`<a href="/obras/...">`) sempre no DOM; focar um link move a câmera para a Vitrine; o clique no 3D aciona o mesmo link. Canvas com `aria-hidden="true"`.
- Essa mesma lista é o fallback sem WebGL e o conteúdo de SEO.
- **Movimento**: animação disparada por interação deve poder ser desligada ([WCAG 2.3.3, AAA](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)). Com movimento reduzido: corte com fade curto no lugar da Passagem, câmera sem trajeto, objetos parados. Ler com `matchMedia` e reagir à mudança em tempo real.
- **Movimento contínuo** por mais de 5 s ao lado de conteúdo precisa de pausa ([WCAG 2.2.2, A](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)): a rotação do passaporte exige botão "pausar movimento" ou parada automática.
- **Arrastar** precisa de alternativa sem arrastar ([WCAG 2.5.7, AA](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)): vale para as janelas do desktop retrô (botões/setas para mover) e para a timeline de corte (campos ou setas).
- Navbar fixa não pode cobrir inteiramente o elemento focado ([WCAG 2.4.11, AA](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)): `scroll-padding-top`.
- **Na troca de rota**: foco no `h1` da Exposição (`tabindex="-1"`), anúncio `aria-live`, `inert` no que sai (`inert`: [Baseline amplo](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inert)). Ao voltar, foco no link da Obra de origem. O padrão `focusReset` põe o foco no `body` ou no `[autofocus]`; por isso usar `focusReset: 'manual'`.
- Contraste sobre 3D móvel: o texto precisa de um plano de cor próprio, não do que estiver atrás **[inferência]**.

---

## 7. Demonstração de PDE

**[medido]** equação de onda 2D explícita, `Float32Array`, JS simples, no Chromium 158 (ms por passo):

| Grade | Sem limite | CPU 4× mais lenta | CPU 6× mais lenta |
|---|---|---|---|
| 64² | 0,02 | 0,14 | 0,21 |
| 128² | 0,10 | 0,46 | 0,97 |
| 256² | 0,28 | 1,7 | 4,4 |
| 512² | 1,1 | 8,9 | 11,2 |

- **JS em Worker**: 128² com 4 a 8 passos por quadro cabe com folga até no cenário de 6×. Uma superfície 3D de 128² são 32 mil triângulos, já perto do limite do que se vê. Usar `postMessage` com `ArrayBuffer` transferido (dois buffers em vai e volta); não precisa de `SharedArrayBuffer`, que exigiria cabeçalhos de isolamento de origem ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer#security_requirements)).
- **WASM (Rust)**: `wasm-pack` e `wasm-bindgen` seguem ativos, agora na organização [wasm-bindgen](https://github.com/wasm-bindgen/wasm-pack). Acrescenta toolchain sem necessidade nesta escala.
- **GPGPU**: o addon [`GPUComputationRenderer`](https://threejs.org/docs/pages/GPUComputationRenderer.html) existe e usa texturas float em vai e volta. Vale só acima de 512² ou se a tela precisar de dezenas de passos por quadro; traz custo de precisão em GPU móvel, releitura e perda de estado com o contexto **[inferência]**.
- Se a EDP for implícita (difusão rígida, Poisson), continuar em JS com Gauss-Seidel/multigrid; o gargalo muda pouco nesta escala **[inferência]**.
- Parar o Worker (`terminate()`) ao sair da Exposição.

---

## 8. Testes e gates

- **SwiftShader**: o Chromium está removendo o fallback automático e exige `--enable-unsafe-swiftshader` ([doc](https://github.com/chromium/chromium/blob/main/docs/gpu/swiftshader.md)). O Playwright já passa essa flag por padrão ([chromiumSwitches.ts](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/chromiumSwitches.ts)). Consequência de produto: máquinas sem GPU passarão a **falhar** no WebGL em vez de ficarem lentas. O fallback HTML deixa de ser caso raro.
- **[medido]** a mesma cena (160 mil triângulos, 1280×720): 8,4 ms por quadro na GPU contra 117 ms no SwiftShader. **fps em CI sem GPU não significa nada.** Na GPU local, headless com `--use-angle=d3d11` funcionou.
- O Playwright usa por padrão o *headless shell*; `channel: 'chromium'` liga o headless novo, que é "the real Chrome browser" ([docs](https://playwright.dev/docs/browsers)).
- O Playwright **desliga o bfcache** (`--disable-back-forward-cache`, mesmo arquivo acima). Para testar Voltar: `ignoreDefaultArgs: ['--disable-back-forward-cache']`; no meu teste o `page.goBack()` estoura o tempo ao restaurar do bfcache, então usar `waitUntil: 'commit'`.
- O WebKit do Playwright no Windows **não é o Safari**. Serve para lógica, não para WebGL em iPhone.
- `renderer.info` zera a cada `render`; com vários passes usar `autoReset = false` ([docs](https://threejs.org/docs/pages/WebGLRenderer.html)).
- Tempo de GPU por `EXT_disjoint_timer_query_webgl2` só existe em Chrome/Edge de desktop ([browser-compat-data](https://github.com/mdn/browser-compat-data/tree/main/api)).

| Gate | Onde | Critério proposto **[inferência]** |
|---|---|---|
| Bytes até o Quarto utilizável | CI, somando respostas de rede no Playwright com brotli | ≤ 1,5 MB (meta); alvo interno 700 kB |
| Draw calls, triângulos, programas, geometrias | CI, `window.__palco.info()` em pontos fixos da câmera | ≤100 / ≤150 mil / ≤12; sem crescer após 10 idas e voltas |
| Mesmo `<canvas>` e nenhum `webglcontextlost` após 10 navegações | CI, 3 motores | exato |
| Perda e restauração forçadas (`WEBGL_lose_context`) | CI | volta a desenhar em 2 s |
| Voltar/avançar, rolagem, foco, título, `lang` | CI | exato |
| Sem JS, sem WebGL, movimento reduzido (`reducedMotion: 'reduce'`) | CI | todas as Obras acessíveis |
| Captura visual determinística (`seek(t)`) | CI com SwiftShader | diff por limiar, como já se faz no Gauntlet |
| fps e pior quadro da Passagem | Notebook com GPU e **Android físico por USB** | p95 ≤ 20 ms / ≤ 40 ms; nenhum quadro > 100 ms |

Para o orçamento de bytes basta um script de ~30 linhas; `size-limit` (14.3.0) é opcional.

---

## 9. Hospedagem estática

| | Cloudflare Workers (static assets) | Cloudflare Pages | Vercel Hobby |
|---|---|---|---|
| Uso comercial | Nenhuma proibição encontrada nos [termos](https://www.cloudflare.com/terms/) (não é parecer jurídico) | Idem | **Proibido**: "only [...] for your personal or non-commercial use" ([termos](https://vercel.com/legal/terms), 2026-10-19) |
| Situação | Plataforma principal: "Start new projects with Workers" ([aviso](https://developers.cloudflare.com/pages/)) | Mantida, não indicada para projeto novo | n/a |
| Tráfego | Requisições a assets grátis e ilimitadas ([cobrança](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)) | 500 builds/mês ([limites](https://developers.cloudflare.com/pages/platform/limits/)) | 100 GB ([fair use](https://vercel.com/docs/limits/fair-use-guidelines)) |
| Arquivos | 20.000 por versão, 25 MiB cada ([limites](https://developers.cloudflare.com/workers/platform/limits/#static-assets)) | 20.000, 25 MiB | n/a |
| Compressão | Zstandard por padrão no plano grátis; tipos fixos, **sem GLB** ([docs](https://developers.cloudflare.com/speed/optimization/content/compression/)) | Idem | gzip e brotli ([docs](https://vercel.com/docs/how-vercel-cdn-works/compression)) |
| Cache padrão | `public, max-age=0, must-revalidate` + ETag ([headers](https://developers.cloudflare.com/workers/static-assets/headers/)) | n/a | n/a |

- Os termos da Vercel também permitem usar o conteúdo do plano Hobby para treinar modelos de IA (mesmo link).
- **Fazer**: `public/_headers` com `/_astro/*` em `Cache-Control: public, max-age=31536000, immutable` (os nomes têm hash). Sem isso, toda visita revalida cada arquivo.
- **Vídeo**: Workers ignora `Range` e responde 200 com o arquivo inteiro, o que afeta o Safari ([limitação](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/#range-requests)). Atinge a Demonstração de corte de vídeo: usar clipes curtos, R2 ou um Worker só para essa rota.
- **Versões misturadas**: após deploy, página antiga pode pedir arquivo que sumiu ([nota](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/#troubleshooting)). Com navegação sem recarga isso fica mais provável: tratar falha de `import()` com `location.reload()` único.

---

## 10. Medições próprias

Tudo em diretório temporário, Windows 11, Node 26.7.0, GPU AMD Radeon integrada, headless a 120 Hz. Nada foi instalado no projeto.

**A. Canvas entre rotas.** Astro 7.4.13, Three 0.187.0, 8.000 icosaedros instanciados (160 mil triângulos), 2 páginas, 6 navegações por caso. Maior intervalo entre quadros em cada navegação (ms):

| Motor | `ClientRouter` padrão | `ClientRouter` + `animate="none"` | Navigation API + troca do `<main>` |
|---|---|---|---|
| Chromium 158 | 17–42 | 8–17 | **8–9** |
| Chromium 158, CPU 4× | 33–67 | 25–58 | **8–17** |
| Firefox 159 | 25–33 | 8–17 | 8–17 |
| WebKit 27.2 (Playwright/Windows) | 60–77 | 61–70 | 20–58 |

Nos 12 casos (3 variantes em cada linha): mesmo `<canvas>`, nenhum `webglcontextlost` (contexto conferido também ao fim das navegações), URL e título corretos, rolagem restaurada ao Voltar.

**Limites**: página pequena, servidor local, sem Passagem, sem GPU móvel, headless. Mostra que os dois caminhos preservam o contexto e que o próprio engasga menos. Não mede a experiência final. O `ClientRouter` sai com 5,7 kB gz; o roteador do teste, com 448 bytes minificado (sem foco, anúncio e tratamento de erro).

**B. Bundles.** Vite 8.3.8, alvo ES2022. gz: Three+WebGL 132,1; +GLTF+meshopt 160,6; +GLTF+Draco (só JS) 155,7; +SVGLoader+merge+Extrude 156,6; WebGPU 222,9; GSAP core 27,7; React+DOM 67,3; React+R3F+Three 309,0; Svelte 16,2; Svelte+Threlte+Three 212,4; Lenis 5,5. Splash atual (build de cópia do `main`): `animacao.js` 167 gz / 138 br; controlador 35 gz / 32 br; CSS 3,5 gz. O R3F puxa o catálogo inteiro do Three no uso simples; dá para reduzir registrando só o necessário, não medi.

**C. Perda de contexto, PDE, geração e GLB**: nas seções 1.4, 7 e 4. CPU "4×/6×" é o limitador do DevTools, que **não** simula um Android específico.

---

## Riscos principais

1. **iPhone real não testado.** É onde estão os bugs de Voltar, `moveBefore` ausente, barra de endereço e memória. Maior incerteza do projeto.
2. **Roteador próprio é código nosso.** Pequeno, mas com casos de borda (checklist em 1.3). Mitigação: fallback natural de carga completa e os gates da seção 8.
3. **Preenchimento de pixels no Android** (vidro, DPR, MSAA, HTML translúcido por cima) deve pesar mais que triângulos **[inferência]**. `backdrop-filter` sobre canvas vivo: evitar.
4. **Splash em todo carregamento + fallback sem Navigation API**: nesses navegadores, voltar da Exposição para o Quarto recarrega a página e repetiria a splash. A decisão do dono (`docs/decisoes-galeria.md`) é "Volta ao Quarto: sem splash", então o fallback precisa de uma marca (por exemplo em `sessionStorage`, gravada pelo link de volta) que pule a splash só nesse caso, ou do fallback com `pushState` **[inferência]**.
5. **GLB sem compressão na Cloudflare** e vídeo sem `Range`: silenciosos, só aparecem no deploy.
6. **Mudanças de aparência do Three a cada versão**: fixar e atualizar com captura visual.
7. **Fim do SwiftShader automático**: mais visitantes cairão no fallback HTML; ele precisa ser bonito.
8. **Licença do GSAP** pode ser alterada pela Webflow; fixar a versão não muda os termos **[inferência]**.
9. **MCP do Blender** executa Python com as permissões do usuário.

## Não confirmado

- Comportamento em **Safari/iOS e Chrome/iOS reais** de tudo em 1.3 e 1.4, inclusive se a Navigation API evita o #18377.
- bfcache com WebGL em Firefox e Safari reais (só Chromium foi medido).
- Se a Compression Rule da Cloudflare atua sobre Workers static assets e em `*.workers.dev`.
- Páginas de `blender.org` e o wiki do Blender Lab (HTTP 403 ao acesso automatizado): o aviso de segurança e o rótulo LTS vieram do índice de busca; o código foi lido por clone do repositório oficial (`dbbf836`, 2026-09-29). O `readme.md` do `main` não traz o aviso.
- Autorização **expressa** de uso comercial no plano grátis da Cloudflare: só ausência de proibição, por busca de termos.
- Página do manual sobre a definição de "uso comercial" da Vercel: só a cláusula dos termos foi lida.
- Limite de contextos WebGL do Chromium no Android (não achei a constante na versão atual do código).
- Engasgo de navegação e persistência em SvelteKit/Threlte e Next/R3F: só tamanho foi medido; a persistência vem da documentação.
- Se o `NavigateEvent` informa transição visual do sistema (gesto de voltar) no Safari.
- Orçamentos numéricos de draw calls e triângulos: proposta minha, sem medição em Android.
- Prazo das correções dos PRs 18772 e 18408 do Astro.

## Protótipos mínimos recomendados

| # | Protótipo | Pergunta que responde | Passa se |
|---|---|---|---|
| **A** | 1 Quarto cinza + 2 Exposições vazias com páginas Astro reais e roteador próprio; Passagem de 1,2 s. Testar em **iPhone (Safari e Chrome)**, Android médio, Firefox | O canvas sobrevive? Voltar, gesto de voltar, bfcache, cliques em sequência? | 20 idas e voltas sem perda de contexto; Voltar nunca sai do site; nenhum quadro > 100 ms |
| **B** | Quarto com 4 Mini-mundos de densidade final (~25 mil triângulos cada), vidro falso, sombra congelada, DPR adaptativo; painel com `renderer.info` e ms | Cabe em 30 fps no Android de 4 anos? Onde está o gargalo? | p95 ≤ 33 ms por 5 min (inclui aquecimento) |
| **C** | Mesmo gerador com semente em três modos: thread principal, Worker, GLB meshopt | Qual custa menos até o primeiro quadro completo? | Nenhuma tarefa > 50 ms na thread principal |
| **D** | PDE em Worker 128² → deformação da malha + sliders em HTML | Latência e fps com o palco vivo | 30 fps no Android; teclado opera tudo |
| **E** | Deploy descartável na Cloudflare com 1 GLB, 1 vídeo, `_headers` | Compressão do GLB, `Range`, cache | `curl -I` mostra `content-encoding` e `immutable` |
| **F** | Exposição com texto HTML, ScrollTrigger `scrub`, leitor de tela e movimento reduzido | Foco, anúncio, contraste e pausa | Percurso completo só com teclado e NVDA/VoiceOver |

Ordem: **A e B primeiro** (decidem arquitetura), depois E, C, D, F. A e B podem dividir a mesma base.

## Próximos passos na stack (sem executar agora)

1. `src/scripts/palco/`: renderer único, laço sob demanda, DPR, perda de contexto, `info()`.
2. `src/scripts/rota.ts`: Navigation API + fallback.
3. Layout com `<canvas>` fixo e `<main>` trocável; splash usando o renderer compartilhado.
4. `i18n` no `astro.config.mjs`, coleção de Obras com `idioma`, `site` definido e `@astrojs/sitemap`.
5. `public/_headers` e `wrangler.jsonc`.
6. Nenhuma dependência nova de execução no lançamento; em desenvolvimento, `@gltf-transform/cli` só quando houver o primeiro GLB e `wrangler` no deploy.
