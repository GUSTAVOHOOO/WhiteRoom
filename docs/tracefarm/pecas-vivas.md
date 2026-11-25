# TraceFarm — Peças Vivas e Provas das Quatro Disciplinas

Levantamento feito **exclusivamente em leitura** sobre o repositório local (`C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm`, revisão `dfadecf` de 21/09/2026 + **52 arquivos não salvos** até 04/11/2026) e sobre o site publicado (`https://www.tracefarm.com.br`, medido em Chrome em **25/11/2026**).

**Filtros de privacidade e integridade respeitados:** nenhum segredo, contato (e-mail/telefone), nome de pessoa ou integrante, nome de produtor ou cooperativa, cidade específica (apenas *"oeste do Paraná"*), foto com terceiros, selo restrito de certificação do artefato original, código copiado nem dado operacional real. Todo exemplo usa o lote fictício **`TF-0426`** rotulado como demonstração ilustrativa.

---

## Parte 1 — Inventário das Peças Vivas Reconstruíveis

Regra de construção: **nenhum print, foto de tela, iframe, vídeo ou sequência dos 57 quadros WebP (`1,53 MB`)**. Refazer é reconstruir a mecânica, o desenho vetorial, o HTML/CSS e o 3D nativo dentro da WhiteRoom.

### 1. Caminho da cadeia em 6 etapas (+ passo 07 planejado) e diagrama de fluxo
- **O que faz:** Conduz o visitante pelas 6 etapas do lote (*Origem e produtor → Cadastro do apiário → Lote de produção → Processamento e envase → Evidências do lote → Dossiê digital*), acendendo um trilho contínuo até o cartão escuro `07 · Evolução planejada` (exportação futura). Nas páginas internas de conhecimento, condensa-se em um diagrama horizontal/vertical de 4 nós (`TraceabilityFlowDiagram`).
- **Com o que é feito no original:** HTML semântico (`<ol>` / `<li>`), CSS Grid (`6` colunas no desktop; `1` coluna com barra vertical esquerda abaixo de `56.25rem`), barra de progresso `#ffe100` movida por `framer-motion` (`useScroll` + `useTransform`), círculos numerados `01–06` que escalam e sobem (`y: 8 → 0`, `scale: 0.94 → 1`).
- **Como responde a rolagem, toque e teclado:** Na home original, a barra amarela avança com o scroll vertical; abaixo de `900 px` troca de horizontal para vertical; em `prefers-reduced-motion`, fica 100% preenchida. Na WhiteRoom, deve responder também ao **clique, toque e setas `←` `→` / `Tab`** para inspecionar cada elo no ritmo do visitante.
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **HTML/CSS/SVG (~3–5 KB):** `<ol>` responsiva com marcadores interativos `01–06` + `07` (botões/tabs acessíveis, funcionando sem JS como lista completa ou com `:target`/rádio HTML).
  - **Canvas 3D já na tela:** conecta diretamente aos **3 marcos `#FFE100` e à trilha em S** do Mini-mundo TraceFarm no Quarto (`5` colmeias → Casa do Mel → Passaporte), sem criar geometria pesada nova: apenas acendendo/destacando o trecho da trilha ou a luz da Casa do Mel quando uma etapa é selecionada (~`0` triângulos extras; só uniform/cor, `0` draws em repouso).
  - **Risco:** manter contraste e leitura de texto 100% em HTML (nunca renderizar texto de etapa em textura 3D) e evitar colisão de gesto vertical no celular (exige clique/botão ou botões `Interagir`/`Sair`).
- **O que conta ao cliente:** Mostra que a WhiteRoom sabe transformar uma regra complexa de cadeia produtiva em narrativa clara, navegável e fiel ao negócio do cliente.

### 2. Abertura do Passaporte de origem (objeto-símbolo em movimento)
- **O que faz:** Na dobra inicial original, um passaporte fechado gira e se abre conforme o visitante desce a página, revelando a ideia de "documento vivo de cada lote".
- **Com o que é feito no original:** `<section>` alta (`300svh` desktop / `220svh` mobile) com container `sticky` (`HeroAtlas`) e `<canvas>` 2D (`PassportScrollAnimation.tsx`) que desenha **57 quadros WebP** (`1280×720`, **`1.533,4 KB`** totais) pré-carregados em fila `[0, 56, 1..55]` com `ease-out` para reagir já no primeiro toque mobile. Em `prefers-reduced-motion` ou sem JS, exibe `<picture>` estático.
- **Como responde a rolagem, toque e teclado:** Responde à rolagem via `visualViewport?.height` + `requestAnimationFrame` sob demanda (não roda loop contínuo parado). Não aceita clique direto nem teclado.
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **Proibido trazer os 57 WebP** (estouram o teto de `1,5 MB`, têm borrão nos quadros `24–34` e contêm o selo restrito de certificação e nome de cidade no `frame-56`).
  - **No canvas 3D já na tela (vindo do Quarto):** reaproveita a **malha 3D do Passaporte de origem de canto reto** (já presente como Objeto-símbolo da Vitrine, com `dobradica-capa` articulada!). A capa abre com a **assinatura vetorial fiel** (logo, linha `#ffe100`, selo botânico circular e hexágono, com texto `"Lote ilustrativo · TF-0426 · Oeste do Paraná"`, **sem o selo de certificação do quadro 56**). Ao abrir em `180°` (dobra real), revela miolo claro com ficha HTML sobreposta ou acionável. Custo adicional de geometria: ~`0` a `1.400` triângulos reaproveitados do mesmo `WebGLRenderer`, **0 draws/s em repouso**.
  - **Em HTML/CSS/SVG (link direto / sem WebGL / sem JS):** componente editorial de página dupla com dobra CSS `rotateY` (`0,35 s`, corte seco em movimento reduzido) e `0` bytes de Three.js.
  - **Risco:** no link direto não podemos carregar Three.js; portanto o Passaporte interativo **precisa de versão HTML/CSS/SVG idêntica no desenho** além do 3D da Passagem.
- **O que conta ao cliente:** Prova domínio de engenharia visual e performance: entregamos o mesmo gesto tátil de abertura que exigiu 1,53 MB em quadros usando geometria leve/CSS e fallback imediato.

### 3. Painel que muda de claro para escuro (dossiê `#f4f4f4` × `#243535`)
- **O que faz:** Cria o ritmo editorial de "atlas/caderno de campo": na seção `01 / O endereço` e `02 / Mudança de mercado`, o papel claro `#f4f4f4` encosta em blocos verde-profundo `#243535` onde uma barra `#ffe100` se estende e os 4 marcos legais (CE 178/2002, GS1, ISO 22005, GLOBALG.A.P.) se revelam ao lado das fontes primárias.
- **Com o que é feito no original:** Grid de 2 colunas com borda `1 px solid` (`OriginStory.module.css` e `MarketContext.module.css`), sem `border-radius`, com CSS puro `@supports (animation-timeline: view())` animando `clip-path: inset(0 8% 0 0) → inset(0)` e `scaleX(0 → 1)` na linha amarela.
- **Como responde a rolagem, toque e teclado:** Vinculado à entrada no viewport (`animation-timeline: view()`), sem JS; links de fontes primárias (`SourceNote`) têm alvo mínimo de `44 px` (`min-height: 2.75rem`) e seta que desliza `0.2rem` no hover/foco.
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **HTML/CSS (~2 KB):** reconstrução direta dos painéis contrastantes `#f4f4f4` / `#243535` / `#ffffff` e fio `1 px`.
  - **Canvas 3D já na tela:** na Passagem e ao rolar pela Exposição, o próprio Quarto branco muda de tom (ou projeta faixas verde-profundo `#243535` sobre as paredes e o piso de shader existentes, alterando apenas uniformes de cor do `Palco` sem recompilar shader!).
  - **Risco:** garantir suporte gracioso onde `animation-timeline: view()` não existir (cair no estado visível estático sem `opacity: 0` preso) e manter contraste AA (`9,84:1` em `#dbe3e1` sobre `#243535`).
- **O que conta ao cliente:** Mostra que a WhiteRoom usa o próprio espaço da marca (e não um tema genérico) para traduzir seriedade regulatória em leitura clara.

### 4. Curvas topográficas (`cta-underlay.svg`)
- **O que faz:** Desenha curvas de nível sutis em amarelo translúcido nos cantos dos blocos escuros (`OriginStory` e `ScheduleCta`, rotacionadas `180°` no canto oposto), ligando graficamente o sistema ao território rural.
- **Com o que é feito no original:** SVG vetorial puro (`public/images/cta-underlay.svg`, **`11.508 B` / `11,2 KB`**, `viewBox="0 -132 415 355"`, `20` `<path>` em `#FFE100` com `fill-opacity="0.22"`). Na árvore local (`a918b64`), o `viewBox` foi corrigido e confinado com `overflow: clip`.
- **Como responde a rolagem, toque e teclado:** Decorativa (`pointer-events: none`, fundo CSS).
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **SVG inline ou asset (~4–11 KB, simplificável/minificado em SVG otimizado):** pode ser embutida nos cantos dos blocos da Exposição e ter traçado progressivo sutil (`stroke-dashoffset`) ao entrar no capítulo.
  - **Canvas 3D já na tela:** os contornos dessas curvas conversam diretamente com os **3 patamares topográficos** modelados na Vitrine da TraceFarm e podem aparecer como linhas finas pintadas/projetadas no piso do Quarto ao se transformar em terreno topográfico.
  - **Risco:** zero dependência; evitar peso de GPU deixando em SVG estático no fundo ou linha simples sem refazer `stroke` todo quadro.
- **O que conta ao cliente:** Mostra cuidado de direção de arte que transforma um dado geográfico ("cada lote tem um endereço") em assinatura gráfica própria.

### 5. Paisagem do rodapé (`footer-landscape.svg`)
- **O que faz:** Encerra a página com uma transição contínua do papel claro (`linear-gradient` `#f4f4f4 → transparent`) para silhuetas em camadas de colinas, árvore e celeiro/Casa do Mel em verde-mata até o rodapé `#243535`.
- **Com o que é feito no original:** SVG vetorial puro (`public/images/footer-landscape.svg`, **`34.912 B` / `34,1 KB`**, `viewBox="0 0 2172 724"`, `83` `<path>` em 8 tons: `#233d37`, `#2a433e`, `#324646`, `#3f6459`, `#497366`, `#528072`, `#688d81`, `#27213f`), posicionado em `::before` com ajuste móvel (`32% -2rem`) para não colidir com o logo.
- **Como responde a rolagem, toque e teclado:** Decorativa; em `390 px` reenquadra a árvore e o celeiro.
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **HTML/CSS/SVG (~34 KB ou ~20 KB otimizado via SVGO):** ideal como faixa de horizonte no fechamento (Cap. 6) **ou dividida em 3–4 planos com leve paralaxe no scroll/entrada**, mantendo **zero contatos da TraceFarm** embaixo e usando apenas os CTAs da WhiteRoom.
  - **Canvas 3D já na tela:** inspiração direta para a silhueta de colinas/casa atrás das paredes do Quarto na chegada ou na abertura final.
  - **Risco:** no mobile estreito (`320–390 px`), a versão de produção sofreu sobreposição logo×paisagem (registrada em `fix-internal.md`), fácil de evitar aqui mantendo altura reservada clara.
- **O que conta ao cliente:** Encerra a jornada visual conectando o mundo rural da TraceFarm ao acabamento editorial do site.

### 6. Tipografia em movimento e sistema tipográfico Bitter + Archivo
- **O que faz:** Na entrada da dobra, os 4 blocos textuais (estágio, `H1`, descrição e CTA) emergem em cascata vertical rápida (`0 / 70 / 140 / 210 ms`), revelados de baixo para cima por máscara sem fade frouxo.
- **Com o que é feito no original:** Fontes variáveis auto-hospedadas via `next/font/google` (**Bitter** `wght 100–900` nos títulos; **Archivo** `wght 100–900` + `wdth 62–125` em corpo, botões e metadados; ambos **SIL OFL 1.1**) + keyframe CSS `hero-copy-enter` (`560 ms`, `cubic-bezier(0.16, 1, 0.3, 1)`, `clip-path: inset(0 0 100% 0) → inset(0)` + `translateY(0.6rem → 0)`).
- **Como responde a rolagem, toque e teclado:** Roda uma vez na montagem sob `@media (prefers-reduced-motion: no-preference)`; em movimento reduzido, zera `clip-path` e `transform` instantaneamente.
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **HTML/CSS (~85 KB WOFF2 subset `latin` carregados sob demanda só na rota da Obra):** zero dependência de JS; reproduz 100% a cadência tipográfica e a régua de largura `52–60 ch` da auditoria.
  - **Risco:** nunca carregar Bitter + Archivo no boot do Quarto (`0` bytes extras na home da WhiteRoom); carregar só ao entrar em `/obras/tracefarm/`.
- **O que conta ao cliente:** Prova domínio de hierarquia tipográfica, identidade editorial e respeito a preferências de movimento do sistema operacional.

### 7. Botões, link rastreado, cabeçalho adaptativo e barra móvel coordenada
- **O que faz:** Conjunto de ações com borda fina `1 px`, cantos retos (`0 px`), fundo `#ffe100` (sobre papel inverte para `#ffffff`; nas internas inverte para `#243535` com texto `#ffe100`), seta `→` ou `↗` que desliza `0.2rem` no hover/foco e compressão tátil `scale(0.98)` no clique. No mobile, um dock fixo no rodapé só aparece depois que o botão da dobra sai da tela (`IntersectionObserver`) e some automaticamente quando menu ou cookies abrem (`body[data-menu-open]` / `data-consent-open`).
- **Com o que é feito no original:** CSS Modules + `TrackedScheduleLink.tsx` (que injeta parâmetros UTM só em URL externa e dispara `cta_click` apenas se houver consentimento) + `SiteHeader.tsx` (focus-trap, `Esc`, `ResizeObserver` publicando `--shell-header-h` / `--shell-dock-h` / `--shell-banner-h` no `<html>` para `ShellFocusGuard`). Nas internas, `SecondaryHeader.tsx` usa `<details>` puro sem JS para o menu empurrar a página em vez de cobrir links.
- **Como responde a rolagem, toque e teclado:** Alvos mínimos `44–48 px` (`--control-min: 2.75rem`), anel `:focus-visible` duplo (`3 px` `#ffe100` + `5 px` `#243535`), `aria-describedby` invisível (`"Abre em nova aba."`) em links externos.
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **HTML/CSS (< 3 KB):** reconstruível nativamente como controles da própria Exposição (e como barra de ação viva que troca as camadas de visão ou abre os links).
  - **Risco:** não deixar barras fixas da WhiteRoom e peças da TraceFarm competirem pelo mesmo espaço no `390×844`.
- **O que conta ao cliente:** Mostra rigor de engenharia de interface (foco nunca oculto atrás de barra fixa, menu sem JS nas internas, medição real de altura de barras).

### 8. Acordeão de perguntas frequentes (`<details>` / `<summary>`)
- **O que faz:** Responde 6 objeções reais de cooperativas e investidores em blocos expansíveis limpos, girando o símbolo `+` em `45°` para `×`.
- **Com o que é feito no original:** `<details>` e `<summary>` nativos de HTML sem JavaScript (`InstitutionalFaq.tsx`), animados em CSS puro via `grid-template-rows: 0fr → 1fr` (`400 ms`) + `opacity` (`240 ms`).
- **Como responde a rolagem, toque e teclado:** Nativo de teclado (`Enter`/`Espaço`), leitor de tela e toque (`min-height: 4.25rem` por pergunta).
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **HTML/CSS (< 1 KB):** zero JS; excelente para condensar explicações técnicas (como o SEO/Dev funciona) sem virar parede de texto.
- **O que conta ao cliente:** Demonstra acessibilidade sem dependências desnecessárias e clareza comercial (responder objeções sem esconder limitações).

### 9. Painel de consentimento e controle de cookies (sem envio antes do aceite)
- **O que faz:** Banner horizontal reto no pé da tela com dois botões de mesmo peso visual (**`Aceitar`** e **`Recusar`**, `44 px`), que impede qualquer script/cookie de medição antes da escolha e permite revogar depois pelo rodapé (`CookiePreferencesButton`).
- **Com o que é feito no original:** `ConsentBanner.tsx` + `consent.ts` + `ConsentGatedAnalytics.tsx`: configura `gtag('consent', 'default', { ...denied })`, limita o aceite exclusivamente a `analytics_storage` (mantendo `ad_*` sempre `denied`), e na revogação expira cookies `_ga*`/`_gid`/`_gat*`, seta `window['ga-disable-<GA_ID>'] = true` e desmonta o script.
- **Como responde a rolagem, toque e teclado:** 2ª parada de Tab via link oculto *"Ir para o aviso de cookies"* quando pendente; `Esc` fecha modo de preferências e devolve foco ao botão que o abriu.
- **Como refazer aqui (HTML, CSS, SVG e canvas 3D):**
  - **HTML/CSS/JS leve (~2 KB):** pode ser exibido como **peça interativa demonstrativa ("simulador de consentimento e rede")** onde o visitante clica em Aceitar/Recusar/Revogar e vê em tempo real (localmente, sem chamar Google!) o estado de `analytics_storage`, `ad_storage` e requisições bloqueadas (`0` antes do aceite).
  - **Risco:** deixar rotulado como demonstração local para não confundir com o aviso real de cookies da própria WhiteRoom.
- **O que conta ao cliente:** Prova conformidade técnica e respeito à privacidade do usuário final — raro de se ver explicado de forma testável num portfólio.

### 10. "Formulário sem envio" / Simulador de solicitação de piloto e Ficha de origem `TF-0426`
- **Fato verificado no código e na auditoria:** **O site atual da TraceFarm NÃO possui `<form>` nem `<input>`** (`audit-opus.md`: *"Não há formulário no site"*). O commit `a40c7ce` substituiu um agendador externo pela página `/agendar` com canais diretos (e-mail, telefone e LinkedIn — todos proibidos de exibir na WhiteRoom). O que existe de "ficha de dados" no site é a **Ficha de origem** em `OriginStory.tsx` (cartão branco `1 px` com sombra deslocada `0.35rem`, sinais *Florada / Colheita / Percurso* e selo `"Exemplo"`) + os metadados do lote ilustrativo `TF-0426` (`landing.ts`).
- **Como refazer como peça viva segura aqui:** Se quisermos incluir uma **simulação de solicitação de piloto / emissão de ficha de lote sem envio**, ela é construída como componente HTML/CSS nativo na linguagem exata da Ficha de origem (cantos retos, sombra dura `0.35rem`, selos `"Exemplo"`), onde o visitante escolhe um cenário ilustrativo (ex.: *Florada / Safra / Etapas*) e vê o Passaporte `TF-0426` ser montado ao vivo **sem submissão de rede e sem contatos reais** (`preventDefault()`, zero `fetch`, rótulo explícito *"Simulação demonstrativa — sem envio"*).
- **O que conta ao cliente:** Permite sentir o formulário/ficha funcionando na mão (validação, estados de foco, feedback claro) sem expor dados privados da TraceFarm nem gerar tráfego falso.

---

## Parte 2 — As Quatro Disciplinas (Com Prova no Código, Git e Site no Ar)

### 1. Design
- **Sistema visual e tokens (`src/app/globals.css`):** paleta fechada de 8 papéis semânticos (`--ink-deep: #243535`, `--ink: #324646`, `--paper: #f4f4f4`, `--surface: #ffffff`, `--signal: #ffe100`, `--muted: #5f7171` com contraste ≥ `4,67:1`, `--text-on-dark: #dbe3e1` com `9,84:1`, `--muted-on-dark: #aebeb9` com `6,64:1`), bordas `1 px` em `color-mix` e **cantos retos `0 px`** como decisão consciente de marca (comprovada em `docs/design-audit-2026-11-04/prototype-notes.md`, que registrou a rejeição das 3 variantes `/prototype` arredondadas por parecerem genéricas).
- **Tipografia e grade:** `Bitter` (serifa variável) para títulos e `Archivo` (sans variável com eixo `wdth`) para corpo/rótulos; grid responsivo com largura de leitura calibrada entre **`52,7 ch` e `59,9 ch`** nas internas (`fix-internal.md`), ritmo claro×escuro por dobra (`HeroAtlas` claro → `OriginStory` misto → `SolutionJourney` claro + cartão 07 escuro → `MarketContext` misto → `ScheduleCta` escuro → `SiteFooter` paisagem escura).
- **Estados e acessibilidade:** foco visível de alto contraste (`3 px` `#ffe100` + `5 px` `#243535`), alvos mínimos de `44–48 px` (`--control-min: 2.75rem`), `prefers-reduced-motion` respeitado no CSS global e no Framer Motion, além da auditoria visual em **12+ viewports** (`320×256` até `1920×1080`) nos arquivos locais de `04/11/2026` (`fix-home.md`, `fix-shell.md`, `fix-internal.md`).

### 2. Marketing
- **Para quem (`PRODUCT.md`, `landing.ts`, `llms.txt`):** cooperativas agroindustriais de pequeno e médio porte, produtores e organizações da cadeia agrícola (além de investidores e parceiros estratégicos).
- **Promessa central:** transformar origem rastreável em prova auditável, resumida nas duas frases principais: *"Todo lote tem um endereço. E uma história."* e **"Do produtor local ao produto global."**
- **Ordem da mensagem ("provar antes de prometer", 1 tese por dobra):** (1) Dobra inicial com o objeto físico tátil do passaporte e estágio explícito; (2) Faixa de evidência pública imediata; (3) `01 / O endereço` situando oeste do Paraná e ficha de lote exemplo; (4) `Rastreabilidade em construção` com os 6 elos concretos separados do passo `07` futuro; (5) Reconhecimento público com fonte externa verificável; (6) Equipe fundadora; (7) `02 / Mudança de mercado` ancorada em 4 normas externas (CE 178/2002, GS1 2.0, ISO 22005:2007, GLOBALG.A.P. v6.1); (8) CTA *"Declarar origem é simples. Provar é TraceFarm."*; (9) FAQ quebrando objeções.
- **Chamadas (CTAs):** um destino único de conversão (`/agendar`, com `placement` medido em `header`, `hero`, `dock`, `final`), rotulado na versão local como *"Conversar sobre um piloto"*.
- **O que se decidiu NÃO prometer (prova no git e nos arquivos locais):**
  - Commit `62a950f`: **removeu alegação de blockchain** e alinhou título/descrição aos fatos reais do produto.
  - Commit `4fe47a6`: reposicionou a marca como rastreabilidade para cooperativas com mel como aplicação atual.
  - Commit `107b67b`: removeu chamada de venda/acompanhamento ao consumidor final (o mel não está à venda no site).
  - Arquivos não salvos (`fix-home.md` / `fix-internal.md`): **removeu `"Respondemos em até um dia útil"`** por falta de compromisso operacional confirmado, explicitou nos textos de lote/FAQ que o passaporte exibido é demonstração e manteve a **separação explícita** entre vencedor de hackathon e validação operacional real.

### 3. SEO (e GEO — busca generativa)
- **O que já foi feito e está no ar (`dfadecf`, conferido ao vivo em 25/11/2026):**
  - **Domínio e rastreamento:** redirect permanente `308` de `tracefarm.com.br` para `https://www.tracefarm.com.br/`; `<html lang="pt-BR">`; `robots.txt` (`200`, `User-Agent: * / Allow: /`, aberto a crawlers de IA); `sitemap.xml` (`200`, 6 URLs com `lastmod` derivado do histórico `git log` via `sitemap.ts`, commit `bf6037d`); `/llms.txt` (`200`, commit `d5de48b`) orientando IAs sobre o estágio real e as 6 rotas.
  - **Metadados e URLs próprias (`cb0c04e`, `3a88add`):** além de `/` (`title` 45 chars, `description` 145 chars) e `/agendar` (`title` 37 chars), criou **4 rotas indexáveis voltadas a perguntas reais**: `/rastreabilidade-mel` (329 palavras), `/passaporte-digital-qr-code` (305 palavras), `/rastreabilidade-para-cooperativas` (302 palavras) e `/hackathon-fruit-cultura-2025` (259 palavras) — todas respondendo 200 OK com `canonical` e `og:url` apontando para a própria URL `www`, H1 único, H2s em pergunta, diagrama ou foto e links de fonte externa.
  - **Dados estruturados (JSON-LD conferidos ao vivo):** globais em todas as rotas (`Organization`, `WebSite`, `Service`, 3× `Person`), mais `FAQPage` na home, `Article` (com autoria `Person`, `image` e datas após `3a88add` e `7e04c86`) + `BreadcrumbList` nas 4 páginas temáticas e `ContactPage` em `/agendar`.
- **O que está sendo feito nos 52 arquivos não salvos (estado local de 04/11 + pasta `tracefarm.com.br-audit/`):**
  - **Auditoria e plano vivo (`tracefarm.com.br-audit/`):** registra baseline no Google Search Console (`15/09–24/10/2026`: **14 cliques, 107 impressões, CTR 13,1%, posição média 7,2**, 6 URLs indexadas) e diagnostica pontos de melhoria.
  - **Reforma das 5 rotas internas (`fix-internal.md`):** antes isoladas sem nav nem rodapé completo, as 4 páginas SEO/GEO e `/agendar` ganharam `InternalPageShell`, `SecondaryHeader` (menu, links de volta às seções da home, trilha breadcrumb), `TopicLinks` ligando todas as páginas temáticas entre si e `SiteFooter homeLinks` — multiplicando links internos e melhorando escaneabilidade (`H1 56 px`, `H2 30 px`, coluna `59,9 ch`).
  - **Consistência semântica:** padronização do estágio do projeto em `landing.ts` e `knowledge.ts`.
- **O que ainda falta (registrado em `STATUS-2026-10-26.md` e `ACTION-PLAN.md`, sem invenção):**
  - **Bing Webmaster Tools:** ainda sem verificação (`BingSiteAuth` ausente no DNS, sem meta `msvalidate`), relevante também para busca web em IAs ligadas ao índice Bing.
  - **Reenvio de sitemap no GSC:** foi submetido originalmente pelo host apex; falta reenviar explicitamente `https://www.tracefarm.com.br/sitemap.xml`.
  - **Título da home e `/agendar`:** o `<title>` atual da home (`45` chars) ainda não reforça termos do caso concreto (*"mel"* / *"apicultura"*), e `/agendar` segue raso (`80` palavras medidas hoje, `1` link interno).
  - **Autoridade externa:** falta presença fora do domínio (ex.: vídeo explicativo no YouTube, menções setoriais) e diferenciação de marca frente a homônimos apontados na auditoria. *(Não citamos resultados de venda nem projeções de tráfego inexistentes.)*
- **Velocidade e métricas medidas agora (`25/11/2026`, Chrome headless sobre `https://www.tracefarm.com.br`):**
  - **HTTP direto:** redirect apex `308` em `213 ms`; HTML inicial (`200`, `100.291 B` sem compressão, servido em Brotli `br` na borda Vercel Edge com `X-Nextjs-Prerender: 1`) em `150 ms` a frio e `23–26 ms` em navegação subsequente.
  - **Desktop (`1440×900`):** `TTFB 26 ms`, `FCP 356 ms`, `LCP 356 ms`, `CLS 0`, `75` requisições, **`1.891 KB` transferidos** (`2.669 KB` decodificados), `57` quadros do passaporte baixados em background, altura `10.975 px`, `0` overflow horizontal.
  - **Celular (`390×844`):** `TTFB 23 ms`, `FCP 412 ms`, `LCP 412 ms`, `CLS 0`, `75` requisições, **`1.891 KB` transferidos**, altura `11.997 px`, `0` overflow horizontal; rolagem até `600 px` avança o passaporte para o quadro `43` (desktop `28`) e até `1.400 px` atinge o quadro `56` (desktop `52`).
  - *(Referência de laboratório registrada no histórico do repo: PageSpeed Insights em produção registrou **Desktop `100/100`** com LCP `0,6 s` / TBT `60 ms` e **Mobile `92–95/100`** com LCP `2,8–2,9 s` / TBT `0 ms`, contra `79/100` antes do commit `9259e3d` que priorizou o quadro 0 e adiou o GTM.)*

### 4. Dev
- **Arquitetura:** Next.js `16.2.11` (App Router estático / pré-renderizado), React `19.2.4` com Server Components por padrão (apenas 10 componentes Client para canvas, scroll, header, dock, consentimento e rastreamento), TypeScript `^5` (`strict: true`), `100%` CSS Modules + Custom Properties (sem Tailwind), Framer Motion `^12.42.2` + CSS Scroll-Driven Animations (`animation-timeline: view()`), `next/image` com `sharp 0.35.3`, e `lucide-react` para 3 ícones. **Zero Three.js/WebGL.**
- **Segurança (`next.config.ts`, commit `bf954e3` — conferido nos headers ao vivo):** `Content-Security-Policy` (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'`, `upgrade-insecure-requests`), `Strict-Transport-Security` (`max-age=63072000`), `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` bloqueando câmera, microfone, geolocalização e `browsing-topics`, e escape contra XSS nos blocos JSON-LD (`replace(/</g, "\\u003c")`).
- **Consentimento:** Consent Mode v2 padrão negado (`0` requisições a Google Analytics/GTM medidas ao vivo antes do aceite); na árvore local de `04/11`, aceitação restrita a `analytics_storage`, botão permanente de preferências no rodapé, remoção de cookies `_ga*` e ativação imediata da flag `ga-disable-*`.
- **Acessibilidade e coordenação de barras:** `ShellFocusGuard` + `ResizeObserver` publicando `--shell-header-h`, `--shell-dock-h` e `--shell-banner-h` para impedir que foco de teclado fique atrás de barras fixas (`WCAG 2.4.11`); foco em `Esc` e troca de rota; `prefers-reduced-motion` completo.
- **Testes:** `21` arquivos Vitest (`84` casos contados no código-fonte) cobrindo conteúdo, consentimento, frames, offset de barras e header; e `5` suítes Playwright (`88` casos contados no código-fonte, com `@axe-core/playwright` para WCAG 2.0/2.1/2.2 A/AA). Nas evidências registradas pelos agentes em `04/11` (em dev server): `fix-shell` reportou `32` E2E + `48` Vitest passando; `fix-internal` reportou `179` checagens Playwright aprovadas (`5` puladas intencionalmente); `fix-home` reportou `20` Playwright + `32` Vitest aprovados. *(Esta rodada não executou build nem testes no repo da TraceFarm por restrição estrita de leitura.)*
