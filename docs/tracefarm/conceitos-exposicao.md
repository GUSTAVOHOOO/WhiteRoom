# TraceFarm — Três Conceitos de Exposição (O Quarto Que Se Transforma)

Reconstrução conceitual da Exposição conforme a direção do dono (25/11/2026) e os termos de [`GLOSSARY.md`](../../GLOSSARY.md): **zero prints, zero fotos, zero iframe**. O Quarto branco vazio da WhiteRoom se transforma nas próprias peças vivas e na linguagem do sistema da TraceFarm, expondo as quatro disciplinas da empresa (**Design, Marketing, SEO e Dev**) dentro do mesmo objeto.

**Limites do projeto considerados (sem alterá-los):**
- **`0` bytes de Three.js no link direto** (`/obras/tracefarm/`): a Exposição inteira funciona em HTML/CSS/SVG nativos sem depender de WebGL.
- **`0` desenhos WebGL/s em repouso:** depois que a Passagem ou qualquer gesto 3D assenta, o `Palco` para o loop contínuo.
- **`≥ 30 fps` no Redmi Note 9S** e `60 fps` no iPhone 13/notebook; **`≤ 1,5 MB`** até o Quarto utilizável.
- **Conteúdo sempre em HTML** (legível sem JS, sem WebGL e com movimento reduzido); botões **`Interagir`** e **`Sair`** na Demonstração no celular.

---

## Conceito 1 — "O Quarto Vira o Atlas + 4 Lentes na Mesma Peça" *(Recomendado)*

### A ideia em três linhas
Ao entrar na Obra, o Passaporte abre e o Quarto branco assume exatamente a grade, os fios de `1 px`, as curvas topográficas e a alternância `#f4f4f4` × `#243535` do site da TraceFarm. Em vez de prints, o visitante manipula peças reconstruídas ao vivo (Passaporte dobrável, Caminho de 6 etapas, Painel claro/escuro, Acordeão FAQ e Simulador de consentimento/ficha `TF-0426` sem envio). Um seletor fixo de **4 Lentes (`Design` · `Marketing` · `SEO` · `Dev`)** sobre as peças vivas revela como cada área da WhiteRoom construiu exatamente o mesmo componente.

### Do clique na Vitrine até a última tela (passo a passo)
1. **Passagem (clique na Vitrine ou no Menu de Obras — `1,8 s` 1ª vez / `1,0 s` repetida):**
   - **Passaporte:** a capa verde-mata (`#27553b`, canto reto, assinatura vetorial fiel sem o selo restrito de certificação) gira `180°` na dobradiça (`dobradica-capa`) saindo de cima do vidro.
   - **Piso:** uma linha `#ffe100` nasce da aresta do vidro, percorre o chão claro `#f4f4f4` e desenha os contornos das curvas topográficas (`cta-underlay.svg`).
   - **Paredes e teto:** os uniformes do shader do Quarto (`materiais.ts`) transicionam as paredes laterais para `#243535` enquanto a abertura do teto emoldura o selo `"Do produtor local ao produto global."`. Ao assentar, o loop WebGL zera (`0` draws/s) atrás do HTML.
2. **Cap. 1 — Abertura (o que foi feito e para quem):** sobre o Quarto transformado, a tipografia Bitter + Archivo entra em cascata vertical (`hero-copy-enter`), ao lado do **Passaporte vivo dobrável** e do botão reto `#ffe100`. Em 5 segundos o visitante entende que a WhiteRoom projetou a presença digital B2B de uma plataforma de rastreabilidade para cooperativas no oeste do Paraná (citando apenas de passagem o Hackathon Fruit Cultura 2025).
3. **Cap. 2 e 3 — O Caminho vivo + As 4 Lentes (Demonstração):** em vez de foto da seção `#solucao`, **o Caminho das 6 etapas (`01` Origem → `06` Dossiê + cartão escuro `07` futuro)** aparece reconstruído em HTML interativo. O visitante clica ou usa `←` `→` nas etapas; cada etapa acende o trecho correspondente da trilha em S e a janela da Casa do Mel no fundo 3D (quando veio do Quarto) e atualiza a ficha do lote ilustrativo `TF-0426`. Logo acima do Caminho está a barra das **4 Lentes** sobre a mesma peça:
   - **Lente Design:** destaca ao vivo os tokens (`#f4f4f4`, `#243535`, `#ffe100`, canto `0 px`), a alternância claro↔escuro, a régua de leitura `59,9 ch` e o acordeão `<details>` sem JS.
   - **Lente Marketing:** acende anotações sobre o próprio Caminho explicando *por que* provar território antes de prometer exportação, como o texto evita promessa não verificada (sem blockchain nem venda direta) e para onde o CTA conduz o dono de cooperativa.
   - **Lente SEO:** revela no mesmo bloco o `<title>` real, a pergunta de busca que originou cada uma das **4 rotas indexáveis** (`/rastreabilidade-mel`, `/passaporte-digital-qr-code`, `/rastreabilidade-para-cooperativas`, `/hackathon-fruit-cultura-2025`), o bloco `JSON-LD` (`Service`, `Article`, `FAQPage`) e o `/llms.txt` que buscadores/IAs leem — separando com honestidade **o que já está no ar** do **refinamento de navegação interna em curso (52 arquivos locais)** e **do que falta** (Bing Webmaster, sitemap `www`, título da home).
   - **Lente Dev:** exibe a arquitetura Next.js 16 estática, os headers de segurança (`CSP`, `HSTS`), a velocidade medida (`FCP/LCP`, `CLS 0`) e um **Simulador sem envio** de consentimento + solicitação de piloto (`Aceitar`/`Recusar`/`Revogar` em tempo real mostrando `0` chamadas externas antes do aceite).
4. **Cap. 4 e 5 — Painel claro/escuro & Engenharia tátil:** o painel de `02 / Mudança de mercado` reaparece ao vivo com os 4 marcos normativos clicáveis (CE 178/2002, GS1 2.0, ISO 22005, GLOBALG.A.P.) + a Ficha de origem `TF-0426` e o FAQ `<details>` funcional.
5. **Cap. 6 — Fechamento:** a paisagem vetorial (`footer-landscape.svg`, sem contatos privados) forma a barra do horizonte sobre `#243535`, com **`Visitar tracefarm.com.br ↗`**, **`Falar com a WhiteRoom →`**, **`Próxima Obra · PDE Solver Studio →`** e **`← Voltar ao Quarto`** (Passagem inversa curta de `~0,9 s`).

### Celular (`390×844`)
- Rolagem vertical natural da Exposição (sem prender tela).
- As 4 Lentes viram 4 botões retos de largura cheia (`44 px` de altura) logo acima do Caminho vertical `01–06`.
- Na Demonstração (Passaporte vivo + Caminho + Simulador), botões explícitos **`Interagir`** e **`Sair`** protegem o scroll vertical contra toques acidentais.

### Link direto, sem JS, sem WebGL e movimento reduzido
- **Link direto (`/obras/tracefarm/`):** carrega apenas HTML + CSS + SVG + JS leve das Lentes/Demo (**`0` bytes de Three.js**); o Passaporte usa folha dupla em CSS `rotateY` no mesmo desenho vetorial.
- **Sem JS:** todos os 6 capítulos, o Caminho `01–06`, o FAQ `<details>` e as 4 Lentes funcionam via âncoras / `<input type="radio">` em CSS puro (`0` conteúdo escondido).
- **Movimento reduzido:** sem `clip-path` animado nem dobra 3D; Lentes e etapas alternam com corte limpo.

### Como serve às próximas Obras (sistemas e não sites)
- **Sistema de rastreabilidade (5ª Obra):** o Quarto vira painel de lotes; as 4 Lentes leem um lote vivo (`Design` de tabela/QR, `Marketing/Operação` de cooperativa, `Descoberta/Confiança` do consumidor no QR, `Dev` de modelo de dados e auditoria).
- **PDE Solver Studio:** o Quarto vira malha numérica; as 4 Lentes mostram a mesma onda 2D sob `Design` (mapa de cor), `Domínio/Marketing` (por que engenheiro usa), `Documentação/SEO` (exemplos indexáveis) e `Dev` (JS em Web Worker a 60 fps).
- **SETAC²:** o Quarto vira desktop retrô; as 4 Lentes abrem janelas do próprio sistema explicando estética retrô, comunicação de evento, indexação de programação e engenharia sem biblioteca pesada.
- **Clipes:** o Quarto vira timeline grafite+laranja; as 4 Lentes explicam a mesma barra de corte sob UX de edição, proposta para criadores, SEO de páginas públicas e pipeline de vídeo.

### Peso, quadros e risco
- **Peso extra na rota:** ~`85 KB` WOFF2 (Bitter+Archivo OFL) + ~`35 KB` SVGs otimizados (`cta-underlay` + `footer-landscape` sem contato) + `~12 KB` JS gzip das Lentes/Demo = **`~132 KB` totais** (bem abaixo dos `~504 KB` da rodada 2 com prints, e **`0` bytes no boot do Quarto**).
- **Quadros:** `0` draws/s em repouso; Passagem de `1,8 s` reaproveita geometria + uniformes já pré-aquecidos (`30+ fps` no Redmi Note 9S, `60 fps` no iPhone 13).
- **Risco:** manter o texto das 4 Lentes curto (≤ 45 palavras por lente) para não transformar a Exposição em manual técnico cansativo.

### Quatro momentos (Conceito 1)
```text
[1. QUARTO BRANCO]          [2. PASSAGEM (1,8 s)]       [3. EXPOSICAO + 4 LENTES]     [4. FECHAMENTO]
+------------------+        +------------------+        +------------------------+    +------------------+
|  []  Passaporte  |  --->  |  Capa abre 180°  |  --->  | [Design][Mkt][SEO][Dev]| -> |  /\_/\ Paisagem  |
|  [Vitrine TF]    |        |  Fio #FFE100     |        | 01--02--03--04--05--06 |    |  [Site] [Contato]|
|  Piso branco     |        |  Paredes -> #2435|        | Passaporte vivo TF-0426|    |  <- Voltar Quarto|
+------------------+        +------------------+        +------------------------+    +------------------+
```

---

## Conceito 2 — "O Piso Vira a Página (Rolagem Contínua no Quarto Desdobrado)"

### A ideia em três linhas
Aqui a rolagem do visitante dirige continuamente a transformação espacial: conforme desce, o Quarto se desdobra de cena fechada em faixa editorial contínua, o Passaporte 3D abre exatamente como no hero original da TraceFarm (só que em geometria leve, sem os 57 WebP) e os painéis claro/escuro avançam fisicamente sobre o chão. Ao lado da faixa central de peças vivas, uma coluna de "Raio-X do Projeto" vai trocando automaticamente entre Design, Marketing, SEO e Dev conforme cada bloco entra na tela.

### Passo a passo (do clique até a última tela)
1. **Passagem:** O Passaporte gira à frente enquanto as paredes W e R se abrem para as laterais, revelando um corredor infinito de papel `#f4f4f4` com as curvas topográficas pintadas no piso.
2. **Abertura (0–25% de rolagem):** Rolar abre as duas folhas da malha 3D do Passaporte no centro (substituindo o Canvas 2D de 57 quadros) enquanto a tipografia em cascata entra à esquerda.
3. **Caminho e Disciplinas (25–75%):** O chão recebe em relevo/SVG a linha amarela do Caminho `01–06`; cada etapa cruzada no scroll ativa o trecho correspondente no terreno e mostra à direita o cartão da disciplina dominante (*etapas 1–2: Marketing/território; 3–4: Design/sistema; 5: SEO/4 URLs + schema; 6–7: Dev/segurança + performance*).
4. **Painel claro/escuro e Fechamento (75–100%):** Um bloco `#243535` sobe pelo piso com os 4 marcos legais e o simulador sem envio; ao fim, o horizonte `footer-landscape.svg` fecha a cena em 3 planos de profundidade.

### Celular, link direto, sem JS/WebGL e movimento reduzido
- **Celular:** A coluna lateral de Raio-X cai para cartões entre as seções; a Demonstração exige `Interagir` / `Sair`.
- **Link direto / Sem WebGL / Sem JS / Movimento reduzido:** Cai para páginas HTML empilhadas com CSS `animation-timeline: view()` (ou blocos estáticos em movimento reduzido), `0` bytes de Three.js.

### Como serve às próximas Obras
- Rolar por dentro da malha da **PDE** vai deformando a superfície numérica no piso; em **Clipes**, a rolagem atua como um *scrub* de timeline cortando clipes no chão; em **SETAC²**, o scroll alterna janelas abertas no monitor.

### Peso, quadros, risco e choque com os limites do projeto
- **Peso:** ~`130–160 KB` extras (fontes + SVGs + geometria leve).
- **Conflito explícito com os limites (`decisoes-galeria.md` e `plano-galeria.md`):**
  1. **Regra "0 desenho em repouso" vs. fluidez:** embora pare o `Palco` quando o scroll para, **durante toda a rolagem** a cena 3D inteira (Quarto + Passaporte + terreno) precisa redesenhar quadro a quadro. No **Redmi Note 9S**, P4 mostrou que só o Quarto vazio já leva `~28 ms` por quadro: redesenhar 3D junto com DOM scrollando tende a cair abaixo dos **`30 fps` exigidos**.
  2. **Assimetria com o "0 byte de Three no link direto":** quem entra pelo link direto vê outra página (CSS puro), quebrando a unidade de que a Exposição é idêntica pelas duas entradas.
  - **O que custaria mudar:** para viabilizar o 3D contínuo no scroll a 30+ fps no Redmi, seria preciso liberar redução agressiva de `dpr` (`1.0`), desligar sombras dinâmicas durante a rolagem e aceitar experiências distintas entre entrada pelo Quarto e link direto.

### Quatro momentos (Conceito 2)
```text
[1. QUARTO]                 [2. PAREDES ABREM]          [3. SCROLL ABRE PASSAPORTE]   [4. HORIZONTE NO CHAO]
+------------------+        +------------------+        +------------------------+    +------------------+
|  W [Vitrine] R   |  --->  | <W   Corredor  R>|  --->  | [Hero]   /Passaporte\  | -> |  Painel #243535  |
|                  |        |  Curvas no piso  |        |  01--02--03  | Raio-X  |    |  /\_/\ Paisagem  |
+------------------+        +------------------+        +------------------------+    +------------------+
```

---

## Conceito 3 — "Bancada Operacional da WhiteRoom (O Quarto Vira Protótipo Vivo + 4 Paredes)"

### A ideia em três linhas
Em vez de uma página vertical corrida, o Quarto se transforma na própria **bancada de trabalho do produto**: no centro fica a interface HTML funcional reconstruída da TraceFarm (Passaporte `TF-0426`, Caminho `01–06`, Simulador de consentimento e ficha de piloto sem envio), e as **4 faces do Quarto ao redor** funcionam como os quatro pilares da WhiteRoom (`Parede 1: Design`, `Parede 2: Marketing`, `Parede 3: SEO`, `Parede 4: Dev`). O visitante usa o sistema vivo no centro e gira para a parede de cada disciplina quando quer ver como ela foi feita.

### Passo a passo (do clique até a última tela)
1. **Passagem:** A Vitrine desce até virar uma mesa `#243535` com filete `#ffe100`; o Passaporte pousa aberto como controle principal e as 4 paredes do Quarto assumem quadros contrastantes claro/escuro com curvas topográficas nos cantos.
2. **Centro vivo (uso livre):** O visitante alterna as 6 etapas da cadeia, ativa/desativa o modo claro↔escuro, abre o FAQ `<details>` e testa o simulador de consentimento (vendo o bloqueio real de medição antes do aceite).
3. **4 Paredes / Modos de Visão:** Clicar em *Design*, *Marketing*, *SEO* ou *Dev* gira a câmera (ou alterna o painel em foco): *Design* projeta a grade e os tokens `#243535`/`#ffe100`/`Bitter`; *Marketing* marca as dobras com setas de tese e o que foi cortado; *SEO* sobrepõe o mapa das 6 URLs, `/llms.txt` e blocos `JSON-LD` reais; *Dev* exibe CSP, headers HTTP e contagem de testes.
4. **Saída:** A Parede do fundo traz a paisagem do rodapé (`footer-landscape.svg`), o link externo do site, a próxima Obra e a porta para falar com a WhiteRoom.

### Celular, link direto, sem JS/WebGL e movimento reduzido
- **Celular:** A bancada espacial vira um painel central + 4 abas fixas (`Design / Mkt / SEO / Dev`) com botões `Interagir`/`Sair`.
- **Link direto / Sem WebGL / Sem JS / Movimento reduzido:** Abas CSS (`<input type="radio">`) exibindo o mesmo painel central e as 4 fichas técnicas sem giro 3D (`0` bytes de Three).

### Como serve às próximas Obras
- **PDE:** simulador numérico no centro; 4 paredes mostram interface de parâmetros, público engenheiro, docs e cálculo no Worker.
- **SETAC²:** desktop retrô no centro; 4 paredes mostram linguagem visual, divulgação do evento, página pública e código sem dependências.
- **Clipes:** editor de timeline no centro; 4 paredes mostram UI escura, proposta para criadores, SEO de landing e arquitetura desktop/web.

### Peso, quadros, risco e choque com os limites do projeto
- **Peso:** `~135 KB` (fontes + SVGs + JS da bancada/abas).
- **Quadros:** `0` draws/s parado (só gira ao clicar numa parede, `~0,6 s`).
- **Conflito explícito com os limites (`decisoes-galeria.md`):**
  - **Regra da seção `Exposição` (ordem fixa dos 6 capítulos) + `Movimento e toque` (rolagem normal no celular):** transformar a Exposição inteira numa bancada sem capítulos sequenciais rompe a ordem combinada (*abertura → problema/público → Demonstração → identidade → como foi feito → fechamento*) e força o usuário de celular a navegar por abas em vez de rolagem natural, além de exigir duas arquiteturas mentais (3D giratório no Quarto vs. abas planas no link direto).
  - **O que custaria mudar:** exigiria revisar `decisoes-galeria.md` (seção `Exposição`) trocando o fluxo linear de 6 capítulos por um modelo de "estação com 4 quadrantes" em todas as Obras.

### Quatro momentos (Conceito 3)
```text
[1. QUARTO]                 [2. MESA CENTRAL]           [3. GIRO PARA 4 PAREDES]      [4. PAREDE DE SAIDA]
+------------------+        +------------------+        +------------------------+    +------------------+
|    [Vitrine]     |  --->  |  [Sistema Vivo]  |  --->  | [Parede Design]        | -> | /\_/\  Paisagem  |
|                  |        |  Passaporte/01-06|        | [Parede Mkt] [SEO][Dev]|    | [tracefarm] [CTA]|
+------------------+        +------------------+        +------------------------+    +------------------+
```

---

## Recomendação e Decisões que São do Dono

### Conceito recomendado: **Conceito 1 — "O Quarto Vira o Atlas + 4 Lentes na Mesma Peça"**
1. **Entrega literalmente o que foi pedido em 25/11:** o Quarto branco vazio assume a pele e o traço da TraceFarm sem uma única foto ou print; o visitante usa o **Caminho de 6 etapas**, o **Passaporte vivo**, o **painel claro/escuro**, o **FAQ** e o **simulador sem envio** diretamente na tela.
2. **Une as 4 disciplinas no mesmo objeto:** em vez de separar "seção de SEO" ou "lista de Dev", o seletor **4 Lentes** faz o cliente enxergar *como desenhamos, como posicionamos, como o Google/IA lê e como programamos* em cima da **mesma peça**.
3. **É o único dos três 100% compatível com todos os tetos e regras atuais:** respeita a ordem dos 6 capítulos (`decisoes-galeria.md`), garante **`0` bytes de Three no link direto** com desenho equivalente, mantém **`0` draws/s em repouso** e roda leve no **Redmi Note 9S (`≥ 30 fps`)** e no **iPhone 13 (`60 fps`)** com apenas `~132 KB` extras sob demanda.

### As duas maiores dúvidas que são do dono
1. **Como nomear a 3ª Lente nas próximas Obras que são softwares fechados (PDE, SETAC², Clipes, Rastreabilidade)?**
   Na TraceFarm (site institucional), a 3ª Lente é claramente **SEO** (com URLs temáticas, `JSON-LD`, `/llms.txt` e auditoria real). Quando a Obra for um sistema ou software sem site público focado em busca, você prefere manter 4 lentes fixas trocando *"SEO"* por **"Descoberta / Distribuição"** (ou **"Produto & Aquisição"**), ou mostrar *"SEO"* apenas nas Obras que têm frente web?
2. **Exibir o retrato honesto do SEO em curso (52 arquivos locais) ou esperar o próximo deploy da TraceFarm?**
   Na TraceFarm existem duas fotografias reais hoje: o que já está no ar (`dfadecf`, com 6 URLs, `llms.txt`, `JSON-LD` e headers) e o que está sendo feito na auditoria/reforma local (`tracefarm.com.br-audit/` + 52 arquivos não salvos corrigindo internas e documentando pendências como Bing e título da home). Na Lente SEO da WhiteRoom, você prefere mostrar essa **evolução honesta em 3 colunas (*No ar · Em andamento · Próximo passo*)** — o que prova transparência técnica rara — ou mostrar somente o que estiver publicado no ar na data do lançamento da WhiteRoom?
