# TraceFarm "Entrar no Produto" — Rodada 2 (Mudança de Foco de Conteúdo)

- **Branch:** `GUSTAVOHOOO/galeria-tracefarm-produto`
- **Base anterior:** `53c3b5c` (r1b)
- **Mecânica, rolagem e morph:** preservados intactos (0 alterações em `exposicao-scroll.ts`, `passagem-tracefarm.ts`, `roteador.ts` e peças 3D da Vitrine).
- **Fidelidade da fonte somente leitura:** `C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm` intacto (`git status --porcelain | wc -l` = **52** antes e depois).

## 1. Mudança de foco

A página da Exposição TraceFarm deixa de tratar o mel como assunto principal e passa a apresentar a TraceFarm como **plataforma de rastreabilidade para qualquer produto agrícola, do produtor local ao produto global**. O mel aparece exclusivamente:
1. Como um exemplo ilustrativo entre outras culturas no dossiê fictício (`Ex.: frutas, café ou mel`), sem afirmar clientes existentes;
2. Como o piloto operacional atual no FAQ (`nosso primeiro caso em campo`);
3. Na 4ª posição da árvore de páginas reais já publicadas no ar (`/rastreabilidade-mel`, rotulada como `Caso piloto hoje`), mantendo fidelidade estrita às 4 URLs reais de `www.tracefarm.com.br`.

## 2. Tabela completa de textos e elementos visuais alterados (antes → depois)

| Área | Antes (`53c3b5c`) | Depois (r2) | Fonte em `tracesite` |
|---|---|---|---|
| Abertura · Eyebrow | `Site institucional · Lote fictício TF-0426` | `Rastreabilidade agrícola · Lote fictício TF-0426` | `PRODUCT.md` ("rastreabilidade, organização documental e certificação agrícola") + `landing.ts` L159 (`TF-0426`) |
| Abertura · Descrição | `A TraceFarm organiza origem, lotes e evidências do mel de cooperativas no oeste do Paraná — nascida de um hackathon e construída para comprovar cada etapa.` | `Plataforma de rastreabilidade para qualquer produto agrícola: organiza origem, lotes e evidências de cooperativas e produtores em um dossiê verificável.` | `PRODUCT.md` L13 + `landing.ts` L261 (`faq[0]`), L271 (`faq[2]`) + orientação do dono |
| Passaporte · Subtítulo | `Lote fictício de demonstração · Oeste do Paraná` | `Lote fictício de demonstração · Cadeia agrícola` | `PRODUCT.md` L9 ("organizações da cadeia agrícola") + `landing.ts` L162 |
| Passaporte · Campo 2 | `Florada` / `Exemplo: nativas da região` | `Cultura` / `Ex.: frutas, café ou mel` | Ilustração genérica multi-cultura sem afirmar clientes (regra 2 do pedido) |
| Passaporte · Ícone capa | `<svg class="tf-pp-hex">` (hexágono de favo `#ffe100`) | `<svg class="tf-pp-mark">` (selo quadrado de verificação `#ffe100`, 0 px) | Remoção de ícone exclusivo de mel/favo alinhada ao logo documento+check (`ExposicaoTraceFarm.astro`) |
| Passaporte · Rodapé capa | `Lote TF-0426 · Oeste do Paraná` | `Lote TF-0426 · Exemplo` | `landing.ts` L159, L162 (e alinhado à capa 3D `LOTE TF-0426 · EXEMPLO`) |
| Caminho · Título H2 | `Seis etapas conectadas, do apiário ao dossiê.` | `Seis etapas conectadas, da origem ao dossiê.` | `landing.ts` L175 ("Origem e produtor"), L195 ("Dossiê digital"), L261 ("da origem ao consumidor") |
| Marketing · Corte 2 | `<s>Venda direta de mel</s> foco em cooperativas` | `<s>Venda direta ao consumidor</s> foco em cooperativas e produtores` | `landing.ts` L271 (`faq[2]`) + L286 (`faq[5]`) |
| Etapa 01 · Texto | `A propriedade e quem responde pelo mel entram identificados desde o primeiro registro.` | `A propriedade e quem responde pela produção entram identificados desde o primeiro registro.` | `landing.ts` L176 + `knowledge.ts` L120 ("de onde veio, quem produziu") |
| Etapa 02 · Título + texto | `Cadastro do apiário` / `O lugar exato onde as abelhas trabalham entra no mapa como dado verificável.` | `Cadastro da área produtiva` / `O local exato de produção — talhão, pomar ou unidade rural — entra no mapa como dado verificável.` | `landing.ts` L180 ("entra no mapa — porque terroir não é decoração, é dado") + `PRODUCT.md` L31 |
| Etapa 03 · Texto | `Cada colheita ganha identidade própria. Não existe mel genérico: existe este lote.` | `Cada colheita ou safra ganha identidade própria. Não existe produto genérico: existe este lote.` | `landing.ts` L85 ("safra"), L184, L261 ("um produto") |
| Etapa 04 · Título + texto | `Processamento e envase` / `Cada passagem do favo ao pote fica registrada na mesma linha do tempo.` | `Processamento e embalagem` / `Cada passagem da colheita à embalagem fica registrada na mesma linha do tempo.` | `landing.ts` L127 (`GS1 2.0`: "Recebimento, embalagem, transporte e expedição") + L188 |
| FAQ 0 (`O que é a TraceFarm?`) | `Plataforma de rastreabilidade para cooperativas que reúne origem, documentos e qualidade de cada lote em um registro verificável, aplicada hoje à cadeia do mel no oeste do Paraná.` | `Plataforma de rastreabilidade para qualquer produto agrícola: reúne origem, documentos e qualidade de cada lote em um registro verificável para cooperativas, produtores e cadeias agroindustriais.` | `PRODUCT.md` L13 + `landing.ts` L261, L271 |
| FAQ 1 (`Em que estágio...`) | `Em piloto com cooperativa de apicultores no oeste do Paraná. O projeto venceu um hackathon regional de inovação em 2025 — reconhecimento público que não substitui validação em escala.` | `Em piloto operacional na cadeia do mel com uma cooperativa no oeste do Paraná — nosso primeiro caso em campo. Venceu o Hackathon Fruit Cultura 2025, reconhecimento que não substitui validação em escala.` | `landing.ts` L91–93, L261, L266 (`Hackathon Fruit Cultura 2025`) |
| FAQ 2 (`Lote TF-0426...`) | `Não. O passaporte TF-0426 é demonstração ilustrativa e não há venda direta de mel no site. Dados reais entram apenas após autorização.` | `Não. O passaporte TF-0426 é demonstração ilustrativa do formato de registro — não há venda direta de produtos no site. Dados reais entram apenas após autorização.` | `landing.ts` L81, L281, L286 |
| SEO · Ordem e descrições das 4 páginas reais | 1. `/rastreabilidade-mel` · 2. `/passaporte-digital-qr-code` · 3. `/rastreabilidade-para-cooperativas` · 4. `/hackathon-fruit-cultura-2025` | 1. `/rastreabilidade-para-cooperativas` · 2. `/passaporte-digital-qr-code` · 3. `/hackathon-fruit-cultura-2025` (setor frutícola) · 4. `/rastreabilidade-mel` (`Caso piloto hoje: rastreabilidade na cadeia do mel.`) | `knowledge.ts` (4 URLs reais preservadas sem invenção; reordenadas para tirar mel do 1º destaque) |
| SEO · SERP descrição e sitelinks | `... — hoje aplicada ao mel.` / `Rastreabilidade do mel`, `Passaporte QR code`, `Para cooperativas`, `Perguntas frequentes` | `Plataforma de rastreabilidade agrícola para cooperativas e produtores: origem, lotes e evidências em passaporte digital com QR code.` / `Para cooperativas`, `Passaporte QR code`, `Hackathon Fruit Cultura`, `Perguntas frequentes` | `layout.tsx` L30–32 + `PRODUCT.md` L13 + `knowledge.ts` |
| Painel · Norma 02 (`GS1 2.0`) | `Recebimento, envase e expedição como eventos críticos.` | `Recebimento, embalagem, transporte e expedição como eventos críticos.` | `landing.ts` L127 (texto fiel à norma GS1 2.0 no site) |
| Painel · Ficha TF-0426 | `Oeste do Paraná · Florada nativa · 6 eventos registrados` | `Oeste do Paraná · Origem agrícola · 6 eventos registrados` | `landing.ts` L75, L161 + remoção de "Florada" |
| CSS · Comentário horizonte | `/* A paisagem (colinas, árvore, Casa do Mel)... */` | `/* A paisagem rural (colinas, árvore, galpão)... */` | `footer-landscape.svg` (paisagem rural genérica de lavoura, árvore, galpão e colinas do site real) |

## 3. Controle de busca (`mel|abelha|favo|colmeia|apícola`)

Comparação sobre o texto visível renderizado em `<main>` de `dist/obras/tracefarm/index.html`:

| Métrica | `53c3b5c` (r1b) | Nova versão (r2) |
|---|---|---|
| Regex literal `mel\|abelha\|favo\|colmeia\|apícola` | **12** (`mel`: 10, `abelha`: 1, `favo`: 1) | **4** (`mel`: 4, `abelha`: 0, `favo`: 0, `colmeia`: 0, `apícola`: 0) |
| Busca semântica ampliada (+ `apiário`, `apicultores`, `florada`, `pote`) | **18** | **4** (`apiário`: 0, `apicultores`: 0, `florada`: 0, `pote`: 0) |
| Ícones/SVGs exclusivos de mel na página | **1** (hexágono `.tf-pp-hex`) | **0** |

**Onde ficou cada uma das 4 ocorrências restantes e por quê:**
1. **Passaporte interno (`Cultura`)**: `Ex.: frutas, café ou mel` — citado como um exemplo ilustrativo entre outras culturas agrícolas.
2. **FAQ 1 (`Em que estágio o projeto está hoje?`)**: `Em piloto operacional na cadeia do mel com uma cooperativa no oeste do Paraná — nosso primeiro caso em campo.` — fato real do piloto em andamento (fidelidade à fonte).
3. **SEO · Lista de páginas publicadas (4º item, URL)**: `/rastreabilidade-mel` — URL real atualmente no ar em `www.tracefarm.com.br` (não inventamos rotas inexistentes).
4. **SEO · Lista de páginas publicadas (4º item, legenda)**: `Caso piloto hoje: rastreabilidade na cadeia do mel.` — descreve a 4ª página real já rotulada como caso piloto atual.

## 4. Metamorfoses e orçamento de peso

- **Contagem de palavras por metamorfose (limite ≤ 24, sem caixas nem botões):**
  - `01 · Design`: **22 palavras**
  - `02 · Marketing`: **20 palavras**
  - `03 · SEO`: **21 palavras**
  - `04 · Dev`: **19 palavras**
- **Peso gzip (limite +2 KB sobre 92,4 KB):**
  - Ativos TraceFarm (`tracefarm-produto.css` 6.666 B + `cta-underlay.svg` 2.387 B + `footer-landscape.svg` 6.212 B + fontes 69.162 B + `exposicao-scroll` 2.882 B + `passagem-tracefarm` 7.332 B): **92,42 KB** (**+3 B** vs `53c3b5c`).
  - `dist/obras/tracefarm/index.html` gzip: **12.282 B** (**+71 B** vs `12.211 B` em `53c3b5c`).

## 5. Provas técnicas (porta 4532 · Chrome D3D11)

Arquivos completos: [`relatorio.json`](./capturas/relatorio.json), [`rolagem-depois-r2.json`](./capturas/rolagem-depois-r2.json), [`folha-20-momentos.png`](./capturas/folha-20-momentos.png).

- **Build & Check:** `astro check` (0 erros, 0 avisos) + `astro build` (8 páginas em 2,78 s).
- **Link direto (`/obras/tracefarm/`):** **0 B** de Three.js, `hasCanvasWebgl: false`, 0 erros de console/página, `0 px` overflow.
- **Rolagem por ato (`aprovado: true`):**
  - Desktop `wheel 100 px`: `hero/journey/seo/panel = 3,09%` (meta ≤ 3,5%), `footer = 9,66%`.
  - Desktop trackpad `20×8 px`: `hero/journey/seo/panel = 4,94%` (meta ≤ 5,5%), `footer = 15,46%`.
  - Mobile swipe `120 px`: `hero/journey/seo/panel = 5,08%` (meta ≤ 5,5%), `footer = 12,36%`.
  - Teclado: `PageDown = 787 px`, `Space = 787 px`.
- **FPS:** Desktop morph **119,8 fps**, Desktop rolagem **117,7 fps**, Mobile CPU 4× morph **30,3 fps**, Mobile CPU 4× rolagem **91,4 fps**.
- **Parado / Layout / Acessibilidade:** `0 rAF` parado (`idleRafCount: 0`, `idleRafAfterSettle: false` desktop e mobile), `0 px` overflow (40 pontos desktop + 20 pontos mobile), `handoffDeltaPx: 0`, **10/10 voltas** (`leakedOverlays: 0`, `contextoId: 1`), **sem JS** legível (`H1` presente, 5 seções, 5 `<details>`, 0 px overflow), **movimento reduzido** limpo (`scrollAtivoClass: false`, `3819 px`, 0 px overflow).

## 6. Peças 3D da Vitrine afetadas (fora de escopo — não alteradas) e recomendações

Nenhuma das cinco peças 3D aprovadas em `src/scripts/quarto/vitrines/mini-mundos/tracefarm.ts` foi alterada. Dois pontos ficam registrados para decisão futura do dono:

1. **Capa do Passaporte 3D vs HTML no handoff do Ato 2:** a textura 2D da capa do Passaporte 3D (`criarTexturaCapaPassaporte`, `tracefarm.ts` L537–552) ainda desenha o hexágono `#ffe100` no canto inferior esquerdo, enquanto o Passaporte HTML da página trocou o hexágono pelo selo quadrado de verificação `#ffe100`. O alinhamento geométrico segue `0 px`, mas há uma sutil troca de ícone no crossfade `t=0,88..0,96`. **Recomendação:** se o dono liberar ajuste na textura da capa 3D em rodada futura, substituir o hexágono pelo mesmo selo quadrado de verificação.
2. **Colmeias Langstroth e Casa do Mel no Mini-mundo:** as 4 colmeias e a Casa do Mel seguem representando o caso em campo atual (cadeia do mel). No estado atual em bloco cinza neutro (sem pintura), lêem como equipamento rural de campo sem conflitar com o título da Vitrine (`Terreno e passaporte de origem`). **Recomendação:** ao colorir o Mini-mundo, decidir se ele permanece deliberadamente como retrato do piloto real de hoje (mel) — mantendo coerência com o FAQ — ou se evolui para módulos agrícolas variados.
