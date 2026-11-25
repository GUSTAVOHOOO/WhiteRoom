# TraceFarm — Inventário de Assets, Capturas, Paleta, Fontes e Licenças

Referência conferida na árvore local (`C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm`, só leitura) e nas capturas em DPR 2 do site no ar (`https://www.tracefarm.com.br`, sem aviso de cookies) geradas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-exposicao/capturas/`. **Nenhum arquivo binário é copiado para o git da WhiteRoom nesta etapa.** Permissões concedidas pelo dono em 2026-11-25 (*"pode usar tudo de asset, design, tudo mesmo"*), mantidas as proibições de privacidade, terceiros e selo `"CERTIFIED"`.

---

## 1. Logo e ícones de marca

| Asset | Caminho no repo TraceFarm | Formato | Tamanho (dimensões / bytes) | Qualidade | Licença / Origem | Pode usar? | Onde entra na Exposição |
|---|---|---|---|---|---|---|---|
| Logotipo completo | `src/app/logo.png` | PNG (RGBA) | `1024×312` px · `12,1 KB` (`12.411 B`) | Nítida em fundo claro; invertida para claro sobre `#243535` | Propriedade TraceFarm (autorizado) | **Sim** | Cap. 1 (abertura), Cap. 3 (capa do Passaporte) e Cap. 6 (fechamento) |
| Ícone / marca | `src/app/icon.png` | PNG | `512×512` px · `73,1 KB` (`74.902 B`) | Nítida (folha com marca de verificação) | Propriedade TraceFarm (autorizado) | **Sim** | Opcional (não carregado na Exposição atual para poupar 73 KB) |
| Ícone Apple | `src/app/apple-icon.png` | PNG | `180×180` px · `9,3 KB` | Redundante com `icon.png` | Propriedade TraceFarm (autorizado) | **Não precisa** | Não entra |
| Favicon | `src/app/favicon.ico` | ICO | `264,3 KB` | Pesado para favicon | Propriedade TraceFarm (autorizado) | **Não** | Não entra |
| Capa OpenGraph dinâmica | `src/app/opengraph-image.tsx` | TSX | `1200×630` gerado | Paleta antiga desatualizada | Código próprio | **Não** | Não entra |

---

## 2. Paleta oficial do site (`src/app/globals.css`)

| Token | Hex | Uso na Exposição | Pode usar? |
|---|---|---|---|
| `--ink-deep` | `#243535` | Fundo dos capítulos escuros (Cap. 1, 3, 5, 6) | **Sim** |
| `--ink` | `#324646` | Texto principal e bordas nos capítulos claros (Cap. 2, 4) | **Sim** |
| `--paper` | `#f4f4f4` | Fundo claro de leitura (Cap. 2, 4) | **Sim** |
| `--surface` | `#ffffff` | Folha direita do Passaporte (Cap. 3) e moldura das pranchas | **Sim** |
| `--signal` | `#ffe100` | Acento único: régua, abas ativas, CTA principal e marcadores | **Sim** |
| `--muted` | `#5f7171` | Legendas e notas sobre claro (contraste 4,67:1) | **Sim** |
| `--text-on-dark` | `#dbe3e1` | Corpo de texto sobre `#243535` (contraste 9,84:1) | **Sim** |
| `--muted-on-dark` | `#aebeb9` | Metadados e colofão sobre escuro (contraste 6,64:1) | **Sim** |
| `--line` / `--line-on-dark` | `22%–26%` | Fios estruturais de `1 px` com cantos retos (`0 px`) | **Sim** |

*(O Mini-mundo no Quarto segue a paleta low-poly de 20 cores de `docs/pranchas/tracefarm.md`, preservando a paleta oficial intacta dentro da Exposição.)*

---

## 3. Fontes tipográficas

| Família | Origem / Licença | Pesos usados | Peso estimado (WOFF2 Latin) | Pode usar? | Onde entra |
|---|---|---|---|---|---|
| **Bitter** | Google Fonts · **SIL OFL 1.1** (confirmada) | `400`, `500`, `600` (títulos) | `~42 KB` (subset `latin` auto-hospedado só em `/obras/tracefarm/`) | **Sim** | Títulos dos Cap. 1–6 |
| **Archivo** | Google Fonts · **SIL OFL 1.1** (confirmada) | `400`, `500`, `600`, `700` (corpo, legendas, botões) | `~43 KB` (subset `latin` auto-hospedado só em `/obras/tracefarm/`) | **Sim** | Corpo, rótulos e colofão (Cap. 1–6) |

---

## 4. Ilustrações, fotos, ícones, quadros e 3D

| Tipo | Asset | Formato / Peso | Pode usar? | Motivo / Uso na Exposição |
|---|---|---|---|---|
| Ilustração SVG | `public/images/cta-underlay.svg` | SVG · `11,2 KB` | **Sim** | Curvas topográficas sutis no fundo do Cap. 1 |
| Ilustração SVG | `public/images/footer-landscape.svg` | SVG · `34,1 KB` | **Sim** | Faixa de horizonte rural no fechamento do Cap. 6 (sem contatos) |
| Glifos UI | `←`, `→`, `↗` | Texto / Unicode · `0 KB` | **Sim** | Botões e controles de navegação (Cap. 1–6) |
| Foto de evento | `public/hackathon-photo.webp` | WebP · `49,6 KB` | **Não** | Mostra 5 pessoas e marcas de terceiros no palco |
| Retratos da equipe (3) | `public/<retrato-1..3>.webp` | WebP · `549,6 KB` | **Não** | Pessoas identificáveis e nomes civis (proibidos) |
| 57 quadros do passaporte | `public/passport-frames/frame-00..56.webp` | WebP · `1.533,4 KB` | **Não copiar a sequência** | Estoura o orçamento (`1,53 MB`), texto borrado no meio (`frame-24..34`) e selo proibido `"CERTIFIED"` em `frame-56` |
| Passaporte do CTA | `public/images/cta-passport.webp` | WebP · `64,9 KB` | **Não** | Contém `"Santa Helena / PR"` e selo proibido `"TRACEFARM CERTIFIED"` |

---

## 5. Capturas reais do site usadas na Exposição (DPR 2, medidas em AVIF e WebP)

Todas capturadas ao vivo de `https://www.tracefarm.com.br` em DPR 2 (`2880×1800` desktop e `780×1688` celular), com o aviso de cookies dispensado e conferidas em tamanho cheio contra todas as proibições (zero contato, zero pessoa, zero cooperativa, zero código, zero `"CERTIFIED"`). Arquivos de trabalho em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-exposicao/capturas/`.

| Captura (ID) | Origem no site no ar | Origem DPR 2 | Exportação (`px`) | **AVIF** (`q=58`) | **WebP** (`q=82`) | Usa na Exposição? | Capítulos onde entra |
|---|---|---|---|---|---|---|---|
| `hero-fechado-1440` | `/` · dobra inicial (`quadro 00`) | `2880×1800` | `1440×900` | **`34,8 KB`** | `52,2 KB` | **Sim (Desktop)** | Cap. 1 (principal), Cap. 3 (Folha 01) |
| `hero-fechado-390` | `/` · dobra inicial celular (`quadro 00`) | `780×1688` | `780×1688` | **`42,8 KB`** | `64,0 KB` | **Sim (Ambos)** | Cap. 1 (celular), Cap. 3 (Folha 04), Cap. 5 |
| `jornada-1440` | `/#solucao` · *"Do produtor local ao produto global."* | `2880×1800` | `1440×900` | **`48,5 KB`** | `64,2 KB` | **Sim (Desktop)** | Cap. 2 (solução), Cap. 3 (Folha 02) |
| `jornada-390` | `/#solucao` · jornada no celular | `780×1688` | `780×1688` | **`59,9 KB`** | `78,6 KB` | **Sim (Celular)** | Cap. 2 (celular), Cap. 3 (Folha 02 celular) |
| `mercado-1440` | `/#tese` · *"02 / Mudança de mercado"* | `2880×1800` | `1440×900` | **`52,9 KB`** | `73,0 KB` | **Sim (Desktop)** | Cap. 2 (passagem), Cap. 3 (Folha 03) |
| `mercado-390` | `/#tese` · mudança de mercado no celular | `780×1688` | `780×1688` | **`44,6 KB`** | `71,7 KB` | **Sim (Ambos)** | Cap. 5 (par de celular), Cap. 3 (Folha 03 celular) |
| `lupa-tipografia` | Recorte 2× de `/` (Bitter + fio `#ffe100` + botão) | `1320×1020` | `1100×850` | **`26,3 KB`** | `38,9 KB` | **Sim (Ambos)** | Cap. 4 (Lupa 01) |
| `lupa-contraste` | Recorte 2× de `/#tese` (`#243535` × `#ffffff`) | `2440×1470` | `1440×868` | **`55,8 KB`** | `77,0 KB` | **Sim (Ambos)** | Cap. 4 (Lupa 02) |
| `passaporte-q00` | Recorte 2× do Passaporte fechado (`quadro 00`) | `1120×1180` | `900×948` | **`32,6 KB`** | `45,3 KB` | **Sim (Ambos)** | Cap. 5 (abertura `0%`) |
| `passaporte-q13` | Recorte 2× do Passaporte abrindo (`quadro 13`) | `1120×1180` | `900×948` | **`13,6 KB`** | `17,7 KB` | **Sim (Ambos)** | Cap. 4 (Lupa 03 desktop), Cap. 5 (abertura `25%`) |

*(Capturas descartadas da Exposição por violarem regras ou enquadramento: `home-hero-aberto` / `frame-56` por exibirem `"CERTIFIED"` e `"Santa Helena / PR"`; `home-menu-mobile` e `home-rodape` por exibirem e-mail/telefone; `/agendar` e páginas de artigo por exibirem contatos/nomes de autores; seção `#equipe` e `#validacao` por fotos com pessoas.)*

---

## 6. Peso total por capítulo (ativos novos carregados em cada dobra)

Cada captura já baixada em capítulo anterior é reaproveitada do cache do navegador (`0 KB` extras). Entrega recomendada: `<picture>` com **AVIF** prioritário e fallback **WebP**, `loading="lazy"` nos Cap. 2–6.

| Capítulo | Ativos novos — Desktop (`1440×900`) | Desktop AVIF / WebP | Ativos novos — Celular (`390×844`) | Celular AVIF / WebP |
|---|---|---|---|---|
| **Base da rota** | Fontes **Bitter + Archivo** (WOFF2 Latin) | `~85,0 KB` / `~85,0 KB` | Fontes **Bitter + Archivo** (WOFF2 Latin) | `~85,0 KB` / `~85,0 KB` |
| **Cap. 1 — Abertura** | `hero-fechado-1440` + `logo.png` + `cta-underlay.svg` | **`58,1 KB`** / `75,5 KB` | `hero-fechado-390` + `logo.png` + `cta-underlay.svg` | **`66,1 KB`** / `87,3 KB` |
| **Cap. 2 — Solução e público** | `jornada-1440` + `mercado-1440` | **`101,4 KB`** / `137,2 KB` | `jornada-390` | **`59,9 KB`** / `78,6 KB` |
| **Cap. 3 — Demonstração** | `hero-fechado-390` + script folha (`~10 KB`) *(reusa 3 telas)* | **`52,8 KB`** / `74,0 KB` | Script folha (`~10 KB`) *(reusa telas móveis)* | **`~10,0 KB`** / `~10,0 KB` |
| **Cap. 4 — Identidade (Lupa)** | `lupa-tipografia` + `lupa-contraste` + `passaporte-q13` | **`95,7 KB`** / `133,6 KB` | `lupa-tipografia` + `lupa-contraste` | **`82,1 KB`** / `115,9 KB` |
| **Cap. 5 — Como foi feito** | `passaporte-q00` + `mercado-390` *(reusa `q13` e `hero-390`)* | **`77,2 KB`** / `117,0 KB` | `passaporte-q00` + `passaporte-q13` + `mercado-390` | **`90,8 KB`** / `134,7 KB` |
| **Cap. 6 — Fechamento** | `footer-landscape.svg` *(reusa `logo.png`)* | **`34,1 KB`** / `34,1 KB` | `footer-landscape.svg` *(reusa `logo.png`)* | **`34,1 KB`** / `34,1 KB` |
| **Total da Exposição (sem duplicar)** | 9 capturas (`351,9 KB` AVIF) + marca (`57,4`) + fontes + JS | **`~504 KB` AVIF** (`~656 KB` WebP) | 7 capturas (`275,6 KB` AVIF) + marca (`57,4`) + fontes + JS | **`~428 KB` AVIF** (`~546 KB` WebP) |

- **Custo no boot do Quarto:** **`0` bytes** (tudo carregado sob demanda ao entrar em `/obras/tracefarm/`).
- **Custo de Three.js no link direto:** **`0` bytes**.
