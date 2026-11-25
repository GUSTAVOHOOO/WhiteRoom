# TraceFarm — Exposição nos Seis Capítulos e Ideias de Demonstração

Proposta atualizada em 25/11/2026 após resposta do dono: **a Exposição funciona como um showroom do SITE institucional da TraceFarm construído pela WhiteRoom**, abrindo com a frase oficial do próprio site (`"Do produtor local ao produto global."`), tratando o hackathon apenas como citação de passagem e respeitando os termos de `GLOSSARY.md` e os tetos de `docs/plano-galeria.md` e `docs/tracefarm/ondas.md`.

---

## 1. Os seis capítulos (texto pronto em português)

### Cap. 1 — Abertura
- **O que aparece na tela:** Quarto já tomado pelo verde profundo `#243535` e linha `#FFE100` vinda do Objeto-símbolo aberto (Passaporte de origem). No topo, o logotipo oficial da TraceFarm (invertido para papel sobre fundo escuro) e a frase de abertura em **Bitter**; fundo sutil com as curvas topográficas de `cta-underlay.svg`.
- **Assets usados:** `logo.png` (versão clara sobre `#243535`), `cta-underlay.svg`, paleta `#243535` + `#FFE100` + `#dbe3e1`, fonte **Bitter** e **Archivo**.
- **Texto pronto:**
  > **Do produtor local ao produto global.**
  > Projetamos o site institucional da TraceFarm para transformar um tema técnico — rastreabilidade e organização documental na cadeia do mel no oeste do Paraná — em uma apresentação clara para cooperativas, parceiros e investidores.

### Cap. 2 — Problema e público
- **O que aparece na tela:** Faixa clara em papel (`#f4f4f4`) com texto `#324646` e dois cartões estruturais de borda reta (`1 px`) lembrando a grade de dossiê do site: de um lado, a dor documental das cooperativas; do outro, por que o site escolheu a história do mel e o Passaporte digital em vez de jargão genérico.
- **Assets usados:** fundo `#f4f4f4`, bordas `--line`, fonte **Bitter** + **Archivo**.
- **Texto pronto:**
  > **O problema que o site precisa explicar em segundos**
  > Uma cooperativa reúne vários produtores sob o mesmo selo. Sem vínculo claro entre apiário, colheita, processamento e documentos, uma única falha coloca toda a carga em risco diante de auditorias e compradores internacionais.
  > Em vez de repetir clichês de software, o site ancora a tese em território real — o oeste do Paraná, onde o projeto também venceu o *Hackathon Fruit Cultura 2025* — e usa um objeto reconhecível por qualquer pessoa, o **Passaporte de origem**, para deixar evidente que procedência verificável não é promessa de rótulo: é base documental organizada, sem substituir auditorias nem certificadores.

### Cap. 3 — Demonstração
- **O que aparece na tela:** Selo fixo visível o tempo todo (**"Lote fictício de demonstração · TF-0426 · Oeste do Paraná"**) acima ou ao lado do módulo interativo *"Do pote ao apiário"*. No celular, botões explícitos **"Interagir"** e **"Sair"** liberam ou devolvem a rolagem da página.
- **Assets usados:** paleta oficial (`#243535`, `#f4f4f4`, `#ffe100`, `#ffffff`), curvas de `cta-underlay.svg`, glifos direcionais (`→`). Nenhum dado real de produtor/cooperativa nem o selo contraditório *"CERTIFIED"* da arte original.
- **Texto pronto:**
  > **Do pote ao apiário: rastreio inverso de demonstração**
  > No site público, o passaporte se abre conforme o visitante rola a página. Aqui dentro da Exposição, você pode percorrer o caminho inverso de um pote ilustrativo (`TF-0426`) — do envase de volta ao apiário no oeste do Paraná — para sentir como documentos soltos viram uma trilha verificável.
  > *Aviso: `TF-0426` é um lote fictício de demonstração; o sistema completo de rastreabilidade da TraceFarm ganhará Exposição própria em etapa futura.*

### Cap. 4 — Identidade visual
- **O que aparece na tela:** Painel interativo/amostra fiel ao design do site: os 4 swatches clicáveis/focáveis com contraste verificado (`#243535` Verde profundo, `#324646` Verde tinta, `#f4f4f4` Papel, `#ffe100` Amarelo sinal), espécime tipográfico comparando **Bitter** (peso editorial nos títulos) e **Archivo** (precisão técnica na leitura e rótulos), amostra dos cantos retos (`0 px`) e do horizonte vetorial do rodapé (`footer-landscape.svg`).
- **Assets usados:** tokens de `globals.css`, fontes **Bitter** e **Archivo** (SIL OFL 1.1), `icon.png` / `logo.png`, `footer-landscape.svg`.
- **Texto pronto:**
  > **Sistema visual de dossiê agrícola**
  > A identidade do site evita verde-neon e cantos arredondados genéricos. **Verde profundo (`#243535`)** e **verde tinta (`#324646`)** remetem ao campo e à impressão oficial; **papel (`#f4f4f4`)** sustenta os blocos de leitura e **amarelo sinal (`#ffe100`)** marca apenas ações e evidências críticas.
  > A serifa **Bitter** dá peso editorial às teses de origem, equilibrada pela sans-serif **Archivo** nas fichas técnicas, enquanto cantos retos e fios de `1 px` reforçam rigor documental.

### Cap. 5 — Como foi feito
- **O que aparece na tela:** Bloco escuro (`#243535`) com resumo objetivo da engenharia do site institucional e das decisões que o tornam rápido, acessível e citável — sem exibir trechos de código nem segredos.
- **Assets usados:** paleta escura `#243535` / `#dbe3e1` / `#ffe100`, **Bitter** + **Archivo**.
- **Texto pronto:**
  > **Engenharia pensada para leitura rápida, acessibilidade e busca**
  > Construímos o site da TraceFarm em **Next.js 16**, **React 19**, **TypeScript** e **CSS Modules** puros (sem dependências visuais pesadas), com seis páginas estáticas focadas em clareza e indexação semântica.
  > Na abertura, o passaporte ganha movimento em **Canvas 2D** sincronizado à rolagem (57 quadros WebP carregados progressivamente com ajuste de `visualViewport` no celular) e recua para um quadro estático quando o visitante prefere movimento reduzido. As demais transições combinam **Framer Motion** e animações CSS nativas ligadas ao scroll, acompanhadas de headers restritivos de segurança (CSP), consentimento prévio antes de carregar analytics, dados estruturados (JSON-LD) e mapa `llms.txt` para mecanismos de busca e IA.

### Cap. 6 — Link do projeto, próxima Obra e contato
- **O que aparece na tela:** Ação externa para abrir o site real da TraceFarm em nova aba, cartão da próxima Obra no Quarto (**PDE Solver Studio**), botão **`Voltar ao Quarto`** (que dispara a Passagem inversa curta) e CTA da WhiteRoom levando para **`/contato/`**.
- **Assets usados:** `logo.png`, ícone `ExternalLink` (ISC / inline SVG), `footer-landscape.svg` como faixa de fechamento sutil, botões em `#ffe100`.
- **Texto pronto:**
  > **Explore o site no ar ou siga pelo Quarto**
  > Visite o site institucional publicado da TraceFarm para navegar pelo passaporte original e pelas páginas técnicas da plataforma.
  > Quer tirar o site ou o produto da sua empresa do papel com esse mesmo cuidado de narrativa, design e código? Fale com a WhiteRoom.
  > [Visitar tracefarm.com.br ↗] · [Falar com a WhiteRoom → `/contato/`] · [Próxima Obra: PDE Solver Studio →] · [Voltar ao Quarto]

---

## 2. Três ideias de Demonstração (pelo menos uma 3D)

Comparativo técnico considerando as metas obrigatórias de `docs/plano-galeria.md` e `docs/tracefarm/ondas.md`:
- `≤ 1,5 MB` baixados até o Quarto utilizável (alvo interno `700 KB`).
- `0` bytes de Three.js no link direto para `/obras/tracefarm/`.
- `0` draw calls/s WebGL em repouso ou lendo a Exposição.
- `≥ 30 fps` no **Xiaomi Redmi Note 9S** e `60 fps` no **iPhone 13** / notebook.

| Critério | Ideia 1 (**Recomendada**): Mapa topográfico "Do pote ao apiário" em Canvas 2D + HTML | Ideia 2 (3D no palco WebGL): Passaporte 3D articulado + trilha luminosa | Ideia 3 (Simulador do site): Scrubber dos quadros WebP + Raio-X do design |
|---|---|---|---|
| **O que o visitante faz** | Escolhe ou navega com clique/toque/teclado (1–4) pelas 4 etapas inversas do lote fictício `TF-0426` (**Pote → Envase → Colheita → Apiário** no oeste do Paraná). Cada parada acende o traço topográfico `#FFE100`, abre a aba correspondente de um mini-passaporte vetorial limpo e mostra os registros ilustrativos do elo. | No celular toca em *"Interagir"* (e *"Sair"* para voltar a rolar; no desktop arrasta/clica 1–4): gira e abre o **Passaporte 3D** do Mini-mundo sobre a mesa verde-mata, alterna as 4 etapas e vê a dobra da capa, a folha interna amarela e uma linha `#FFE100` ligar cada ponto. | Arrasta um controle horizontal ou clica em 4 marcos para simular a abertura por rolagem do passaporte original do site, com opção de ligar um "Raio-X" mostrando tokens de cor, tipografia Bitter/Archivo e estado de movimento reduzido. |
| **Por que só a TraceFarm teria isso** | Conecta diretamente a promessa do site (*"Todo lote tem um endereço"*) ao fluxo inverso da cadeia do mel, sem parecer um dashboard genérico. | Reaproveita o Objeto-símbolo real da Obra (Passaporte dobrável) e a linguagem da Passagem para transformar rastreio em objeto tátil. | Mostra ao vivo a principal assinatura técnica do site da TraceFarm (a abertura do passaporte controlada por scroll). |
| **Custo em KB e quadros/fps** | **~8–12 KB** (script isolado carregado só ao aproximar a seção). **0 bytes de Three** no link direto. Canvas 2D desenha apenas sob interação (`0` draws em repouso; **60 fps** no Redmi Note 9S e iPhone 13). | **~6–10 KB** de script extra quando vindo do Quarto (reusa malha/shader do Passaporte já no `WebGLRenderer`, ~1.200 tris e ~4–6 draw calls só enquanto interage; `0` em repouso; **30–60 fps** no Redmi). Porém **exige uma 2ª implementação em HTML/2D** para cumprir `0` bytes de Three no link direto! | Se usar todos os 57 quadros: **1.533,4 KB** (estoura o teto total do Quarto). Reduzido a 10–12 quadros WebP: ainda custa **~280–350 KB** extras + decodificação de texturas WebP no Redmi (~30–45 fps durante scrub). |
| **Risco** | Baixo: não usa GPU extra nem sofre perda de contexto WebGL; funciona até sem JS/WebGL em versão de leitura linear; pede cuidado de layout em `390 px` para o cartão caber junto ao traçado. | Médio/Alto: risco de manter dois códigos diferentes (3D vindo do Quarto vs. HTML/2D no link direto), disputa de gesto de arraste com a rolagem no celular e aquecimento de GPU no Redmi se o usuário deixar a peça girando. | Alto de peso e asset: estoura fácil o orçamento de KB, consome memória de decodificação no Redmi, e os quadros intermediários originais (`frame-28`) têm texto simulado ilegível além do selo *"CERTIFIED"* em `frame-56`. |

### Recomendação final: **Ideia 1 — Mapa topográfico "Do pote ao apiário" em Canvas 2D + HTML (`TF-0426`)**
- **Por que ela vence:** é a única que atende simultaneamente ao showroom de negócios (*mostra na prática o problema de origem que o site da TraceFarm explica*) e a **todos** os tetos de engenharia da WhiteRoom (`~10 KB`, `0` bytes de Three no link direto, `0` draw calls WebGL na leitura, `60 fps` estáveis no Redmi Note 9S e zero duplicação entre rota direta e vinda do Quarto).
- **Como manter forte sem 3D na Demonstração:** o **3D já brilha com força no Mini-mundo e na Passagem** (onde o Passaporte 3D gira, abre a dobra e espalha o verde pelo Quarto); dentro da Exposição, a Demonstração em Canvas 2D usa exatamente a linguagem cartográfica (`cta-underlay.svg` + traço `#FFE100` + ficha nítida em `#ffffff`), respeitando *"Interagir"*/*"Sair"* no celular e entregando resposta instantânea.
- **Encaixe nos limites de peso do plano (`docs/plano-galeria.md` e `docs/tracefarm/ondas.md`):** a Exposição inteira soma cerca de `~145–180 KB` sob demanda na rota `/obras/tracefarm/` (~`80–110 KB` das fontes Bitter + Archivo OFL em WOFF2 + `12,1 KB` de `logo.png` + `11,2 KB` de `cta-underlay.svg` + `34,1 KB` de `footer-landscape.svg` + `8–12 KB` do módulo da Demonstração em Canvas 2D), com **`0` bytes adicionados ao boot do Quarto** (teto `≤ 1,5 MB`), **`0` bytes de Three no link direto** e **`0` draws/s WebGL** durante a leitura.
