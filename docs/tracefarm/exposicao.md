# TraceFarm — Exposição nos Seis Capítulos e Demonstração (Rodada 2)

A Exposição coloca **o próprio site institucional da TraceFarm** (`https://www.tracefarm.com.br`, versão publicada) no centro do Quarto transformado: telas reais em DPR 2, em tamanho de leitura, sem janela falsa de navegador, sem sombra e sem moldura genérica de celular — emolduradas apenas por fios de `1 px`, cantos retos (`0 px`), paleta oficial (`#243535`, `#324646`, `#f4f4f4`, `#ffffff`, `#ffe100`) e tipografia **Bitter + Archivo**.

Pranchas visuais de conferência (fora do git): `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-exposicao/folha.png` (12 telas em `1440×900` e `390×844` + `cap-1.html` a `cap-6.html`).

**Regras respeitadas em todos os capítulos:** nenhum segredo, contato (e-mail/telefone), nome de pessoa, nome de produtor ou cooperativa, foto com pessoas, trecho de código, dado real ou selo `"CERTIFIED"` (por isso a abertura do passaporte mostra os quadros `00` e `13`, nunca o quadro `56` nem `cta-passport.webp`). Termos conforme [`GLOSSARY.md`](../../GLOSSARY.md).

---

## 1. Os seis capítulos

### Cap. 1 — Abertura
- **Uma ideia:** A primeira tela real do site apresenta a TraceFarm em um olhar.
- **Tela exata que aparece:** Dobra inicial publicada de `/` em `https://www.tracefarm.com.br` sem aviso de cookies (`hero-fechado-1440` no desktop; `hero-fechado-390` no celular): logotipo, barra reta, título *"Todo lote tem um endereço. E uma história."*, botão `#ffe100` e o Passaporte de origem fechado (`quadro 00`). Ocupa cerca de 65% da largura útil sobre fundo `#243535`, com `logo.png` invertido e traço discreto de `cta-underlay.svg` atrás da coluna de texto.
- **Texto pronto (35 palavras):**
  > **Do produtor local ao produto global.**
  > Projetamos o site institucional da TraceFarm: uma primeira dobra que apresenta rastreabilidade do mel no oeste do Paraná sem jargão. O passaporte na tela se abre com a rolagem.
- **Movimento:** A prancha entra assentando do verde profundo vindo da Passagem (`0,45 s`, sem rebote); em repouso, `0` desenhos WebGL/s.
- **Versão de celular (`390×844`):** Barra superior em linha única (`← Quarto` · `01 / 06 · Abertura`), título e texto compactos acima e captura inteira `hero-fechado-390` abaixo, mantendo o Passaporte completo visível na primeira tela.
- **Sem JS e movimento reduzido:** Prancha já montada em HTML com `<picture>` (`loading="eager"`, `fetchpriority="high"`), `h1` recebe foco na navegação; em `prefers-reduced-motion`, sem deslocamento de entrada.
- **Peso estimado:** `58,1 KB` em AVIF (`75,5 KB` em WebP) na captura + marca (`34,8 KB` desktop / `42,8 KB` celular + `12,1 KB` `logo.png` + `11,2 KB` `cta-underlay.svg`) + `~85 KB` das fontes **Bitter + Archivo** (carregadas uma vez só na rota `/obras/tracefarm/`).

### Cap. 2 — Solução, problema e público
- **Uma ideia:** O site mostra a cadeia do mel na grade antes de pedir confiança — resolvendo o dilema de cooperativas que dividem um mesmo selo. *(Solução antes do problema.)*
- **Tela exata que aparece:** Sobre papel `#f4f4f4`, duas telas reais lado a lado em proporção `16:10`: à esquerda (`52%`), a seção `#solucao` (`jornada-1440`, *"Do produtor local ao produto global."* com os 6 elos e linha `#ffe100`); à direita (`48%`), a passagem para a seção `#tese` (`mercado-1440`, *"02 / Mudança de mercado"*, painel escuro `#243535` encontrando os quatro marcos normativos sobre `#ffffff`). A menção *"Vencedor do Hackathon Fruit Cultura 2025"* está comprovada na página pública do site (`/` e `/hackathon-fruit-cultura-2025`, com link à notícia oficial da Coopavel).
- **Texto pronto (40 palavras):**
  > **A cadeia na tela, antes da promessa.**
  > O site organiza seis etapas do apiário ao dossiê para cooperativas e investidores, onde um elo solto compromete toda a carga. Vencedor do Hackathon Fruit Cultura 2025, explica o processo sem vender certificação.
- **Movimento:** Rolagem nativa; ao entrar no campo de visão, o fio amarelo sobre o título percorre da esquerda para a direita em CSS (`0,35 s`). `0` desenhos WebGL/s.
- **Versão de celular (`390×844`):** Coluna única com o texto acima e a captura vertical real `jornada-390` (título, selos de estágio e trilha `01–02` em leitura direta, com `mercado-390` reservado ao Cap. 5).
- **Sem JS e movimento reduzido:** Imagens estáticas em `<picture>` (`loading="lazy"`), ordem de leitura preservada no DOM; fio amarelo já traçado em `prefers-reduced-motion`.
- **Peso estimado:** Desktop `101,4 KB` em AVIF (`137,2 KB` WebP: `jornada-1440` + `mercado-1440`); Celular `59,9 KB` em AVIF (`78,6 KB` WebP: `jornada-390`).

### Cap. 3 — Demonstração
- **Uma ideia:** Folhear o próprio site da TraceFarm impresso nas páginas duplas do Passaporte de origem aberto.
- **Tela exata que aparece:** Sobre fundo `#243535`, o **Passaporte de origem** aberto em página dupla com abas `01 Abertura`, `02 Jornada`, `03 Mercado` e `04 Bolso` mais controles `← Ant.` / `Próx. →` e selo permanente **`Ilustrativo · TF-0426`** (`Oeste do Paraná`). A folha esquerda traz a capa interna verde-mata; a folha direita imprime em tamanho legível a captura real do site correspondente à aba ativa (`hero-fechado-1440` / `jornada-1440` / `mercado-1440` / `hero-fechado-390`, sem selo `"CERTIFIED"` e sem dados reais).
- **Texto pronto (39 palavras):**
  > **Folheie o site no Passaporte.**
  > Quatro folhas duplas reúnem as telas principais sobre o suporte da Obra: abertura, jornada, evidências e celular. Vindo do Quarto, as páginas dobram em 3D; no link direto, o mesmo caderno abre em HTML.
- **Movimento:** Vindo do Quarto (WebGL ativo), o Passaporte 3D reaproveitado gira a folha sobre a lombada em `0,45 s` e **para o loop ao assentar** (`0` desenhos/s em repouso). No link direto, troca em HTML/CSS com dobra leve em `rotateY` (`0,35 s`), sem WebGL.
- **Versão de celular (`390×844`):** Botões explícitos **`Interagir`** e **`Sair`** (conforme `docs/decisoes-galeria.md`) liberam ou devolvem a rolagem da página; abas `01–04` e `← Ant.` / `Próx. →` permitem folhear por toque sem disputar gesto vertical, usando as capturas verticais `390×844` na folha.
- **Sem JS e movimento reduzido:** Sem JS, as quatro abas funcionam via `<input type="radio">` / âncoras HTML com o mesmo desenho editorial; em `prefers-reduced-motion`, a troca entre folhas ocorre por corte seco/esmaecimento sem dobra 3D.
- **Peso estimado:** Reaproveita `hero-fechado-1440`, `jornada-1440` e `mercado-1440` dos Cap. 1–2 (`0 KB` duplicados). Custo incremental: `hero-fechado-390` (`42,8 KB` AVIF / `64,0 KB` WebP no desktop; já em cache no celular) + script isolado da Demonstração (`~10 KB` gzip) = **`52,8 KB` AVIF** (`74,0 KB` WebP) no desktop e **`~10 KB`** no celular. **`0` bytes de Three.js no link direto.**

### Cap. 4 — Identidade visual
- **Uma ideia:** Chegar a lupa 2× sobre detalhes reais do site — tipografia, encontro de contraste e acabamento do Passaporte.
- **Tela exata que aparece:** Sobre papel `#f4f4f4`, faixa compacta com os quatro hex oficiais (`#243535`, `#324646`, `#f4f4f4`, `#ffe100`) seguida de tríptico de recortes reais em DPR 2 (sem peças inventadas): **Lupa 01** (`lupa-tipografia`: **Bitter 500**, fio `#ffe100` e botão de canto `0 px`), **Lupa 02** (`lupa-contraste`: emenda `#243535` × `#ffffff` e fios `1 px` em `02 / Mudança de mercado`) e **Lupa 03** (`passaporte-q13`: relevo botânico, hexágono e fita do Passaporte entreaberto).
- **Texto pronto (37 palavras):**
  > **Dossiê de campo, visto de perto.**
  > Sem verde-neon nem cantos arredondados: papel claro, verde profundo e fios de 1 px dão rigor documental. Bitter assina os títulos; Archivo organiza dados; o amarelo marca só ação e prova.
- **Movimento:** Estático na leitura (`0` desenhos/s); foco/hover nos quatro hex da régua copia ou realça o token sem alterar layout.
- **Versão de celular (`390×844`):** Régua dos 4 hex em largura total + **Lupa 01** e **Lupa 02** empilhadas em leitura cheia (`passaporte-q13` já aparece logo no Cap. 5, evitando redundância no celular).
- **Sem JS e movimento reduzido:** 100% HTML/CSS estático; contraste verificado (≥ 4,67:1 em todo texto).
- **Peso estimado:** Desktop `95,7 KB` AVIF (`133,6 KB` WebP: `lupa-tipografia` + `lupa-contraste` + `passaporte-q13`); Celular `82,1 KB` AVIF (`115,9 KB` WebP: `lupa-tipografia` + `lupa-contraste`).

### Cap. 5 — Como foi feito
- **Uma ideia:** A abertura do passaporte acompanhando a rolagem e a firmeza da leitura no celular, sem virar lista de siglas.
- **Tela exata que aparece:** Sobre `#243535`, quatro pranchas alinhadas em duas duplas: à esquerda, a abertura real do Passaporte na rolagem (`passaporte-q00` em `0%` → `passaporte-q13` em `25%`, recortes limpos sem fatiar o topo e sem o selo proibido `"CERTIFIED"`); à direita, duas telas reais de celular lado a lado sem moldura genérica (`hero-fechado-390` e `mercado-390`). Abaixo, colofão técnico de uma linha com a ficha autorizada (`ficha.md`): *Next.js 16 · React 19 · TypeScript · CSS Modules · Canvas 2D · Framer Motion · WCAG AA · CSP · Consent Mode v2 · JSON-LD · llms.txt*.
- **Texto pronto (40 palavras):**
  > **Leve no bolso, preciso na rolagem.**
  > Na abertura, 57 quadros em Canvas 2D acompanham o scroll e recuam para imagem fixa com movimento reduzido. Seis rotas estáticas em Next.js e CSS puro mantêm contraste AA, segurança restritiva e busca estruturada.
- **Movimento:** Estático na leitura (`0` desenhos/s); a sequência `0% → 25%` mostra o gesto do Canvas 2D sem carregar os 1,53 MB dos 57 quadros originais.
- **Versão de celular (`390×844`):** Grade 2×2 enxuta: linha superior com `0% · Quadro 00` e `25% · Quadro 13`; linha inferior com `390×844 · Hero` e `390×844 · Mercado`; colofão em duas linhas curtas no pé.
- **Sem JS e movimento reduzido:** 100% HTML/CSS estático; leitura e ficha técnica intactas sem script.
- **Peso estimado:** Desktop `77,2 KB` AVIF (`117,0 KB` WebP: `passaporte-q00` + `mercado-390`; reaproveita `passaporte-q13` do Cap. 4 e `hero-fechado-390` do Cap. 3). Celular `90,8 KB` AVIF (`134,7 KB` WebP: `passaporte-q00` + `passaporte-q13` + `mercado-390`; reaproveita `hero-fechado-390` do Cap. 1).

### Cap. 6 — Link do projeto, próxima Obra e contato
- **Uma ideia:** Abrir o site publicado, seguir para a próxima Obra no Quarto ou falar com a WhiteRoom.
- **Tela exata que aparece:** Faixa superior em largura total com a paisagem rural oficial do rodapé (`footer-landscape.svg`, enquadrando colinas, árvore e Casa do Mel, sem nenhum contato da TraceFarm). Abaixo, sobre `#243535`: à esquerda, logotipo invertido, título, convite direto e dois botões retos (`Visitar tracefarm.com.br ↗` em `#ffe100` abrindo em nova aba; `Falar com a WhiteRoom →` para `/contato/`); à direita, dois blocos de navegação da galeria (`Próxima Obra · PDE Solver Studio →` e `← Voltar ao Quarto`).
- **Texto pronto (31 palavras):**
  > **Veja o site no ar ou continue no Quarto.**
  > Navegue pelo passaporte publicado em tracefarm.com.br. Quer construir o site ou produto da sua empresa com o mesmo rigor? Fale com a WhiteRoom.
- **Movimento:** Botão `← Voltar ao Quarto` dispara a Passagem inversa curta (`~0,9 s`, sem recarregar a chegada); em repouso, `0` desenhos WebGL/s.
- **Versão de celular (`390×844`):** Horizonte em faixa de `115 px` enquadrando a árvore e a Casa do Mel, seguido pelos dois CTAs em largura cheia e pelos dois blocos de retorno/próxima Obra.
- **Sem JS e movimento reduzido:** Links HTML nativos (`target="_blank" rel="noopener noreferrer"` no site externo; navegação direta para `/contato/`, `/obras/pde-solver-studio/` e `/`); em `prefers-reduced-motion`, retorno por esmaecimento.
- **Peso estimado:** `34,1 KB` (`footer-landscape.svg`; `logo.png` já em cache do Cap. 1).

### Resumo de peso total da Exposição (medido em `sharp`)
- **Desktop (`1440×900`, 9 capturas únicas + 3 ativos de marca + fontes + script Demo):** **`~504 KB` em AVIF** (`~656 KB` em WebP), sendo **`~143 KB` na dobra inicial** (Cap. 1 + fontes).
- **Celular (`390×844`, 7 capturas únicas + 3 ativos de marca + fontes + script Demo):** **`~428 KB` em AVIF** (`~546 KB` em WebP).
- **Boot do Quarto:** **`0` bytes adicionados** (tudo carregado sob demanda na rota `/obras/tracefarm/`).
- **Link direto (`/obras/tracefarm/`):** **`0` bytes de Three.js** e **`0` desenhos WebGL/s**.

---

## 2. Demonstração recomendada e duas alternativas

### Recomendada — **Folhear o site no Passaporte** *(3D vindo do Quarto · mesmo desenho em HTML no link direto)*
- **Como funciona:** As quatro telas-chave do site (`Abertura`, `Jornada`, `Mercado` e `Bolso`) são impressas como páginas duplas dentro do **Passaporte de origem** aberto — o próprio Objeto-símbolo da Obra. O visitante folheia com clique, toque (`Interagir` / `Sair` no celular) ou teclado (`←` `→` e `1–4`).
- **Mesmo desenho nas duas rotas:** Vindo do Quarto, o Passaporte 3D já compilado no `WebGLRenderer` recebe as capturas sob demanda e dobra a folha sobre a lombada (`~1.400` triângulos, `5–6` draw calls só durante os `0,45 s` da virada, **`0` desenhos em repouso**, `30–60 fps` no **Redmi Note 9S** e `60 fps` no **iPhone 13**). No link direto, sem WebGL ou sem JS, o mesmo layout de página dupla (capa verde-mata + lombada + página branca com abas `#ffe100`) roda em HTML/CSS puro com **`0` bytes de Three.js**.
- **Por que vence:** Exibe **o site que a WhiteRoom projetou** sobre um suporte físico do mundo da Obra — em vez de simular o software agrícola futuro da TraceFarm — reaproveita as capturas já baixadas na Exposição (`~10 KB` de script) e cumpre 100% dos tetos no celular.

### Alternativa 1 — Mapa 2D *"Do pote ao apiário"* (`TF-0426`, proposta da rodada 1)
Um módulo em Canvas 2D onde o visitante clica em quatro etapas inversas (*Pote → Envase → Colheita → Apiário*) sobre curvas topográficas. Pesa pouco (`~10 KB`, `0` bytes de Three, `60 fps`), porém conta o **produto agrícola futuro** da TraceFarm em vez do **site** que a WhiteRoom construiu. Mistura o escopo desta Obra com a 5ª Obra planejada (sistema de rastreabilidade) e deixa o visitante sem interagir com nenhuma tela real do site.

### Alternativa 2 — Scrubber dos 57 quadros WebP originais + modo Raio-X
Um controle deslizante que reproduz a animação de abertura do passaporte original sobreposta por camadas de tokens de cor e fonte. Além de repetir literalmente um componente do site em vez de situá-lo no suporte da Obra, custa `280 KB` a `1.533 KB` extras em quadros WebP (pesando na decodificação do Redmi Note 9S) e esbarra nos artefatos de texto ilegível nos quadros intermediários (`frame-24..34`) e no selo proibido `"CERTIFIED"` em `frame-56`.
