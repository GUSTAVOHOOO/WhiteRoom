# TraceFarm — Inventário de Assets, Paleta, Fontes e Licenças

Referência conferida na árvore de trabalho local de `C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm` (04/11/2026) e nas capturas do site no ar (`https://www.tracefarm.com.br`) em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-site/`. **Nenhum arquivo é copiado para o git da WhiteRoom nesta etapa.** Permissões concedidas pelo dono em 2026-11-25 (*"pode usar logo, assets, tudo é meu mesmo, eu que fiz, eu deixo"*), respeitando as regras de privacidade e terceiros.

## 1. Logo e ícones de marca

| Asset | Caminho no repo TraceFarm | Formato | Tamanho (dimensões / bytes) | Qualidade | Licença / Origem | Pode usar? | Onde entraria na Exposição |
|---|---|---|---|---|---|---|---|
| Logotipo completo | `src/app/logo.png` | PNG (RGBA) | `1024×312` px · `12,1 KB` (`12.411 B`) | Nítida em fundo claro; para fundo `#243535`, o site aplica inversão para branco | Propriedade TraceFarm (autorizado pelo dono) | **Sim** (pedir SVG original se precisar traço puro sem filtro) | Cap. 1 (abertura, invertida sobre `#243535`), Cap. 4 (amostra de marca) |
| Ícone / marca | `src/app/icon.png` | PNG | `512×512` px · `73,1 KB` (`74.902 B`) | Nítida (folha com marca de verificação, sem texto) | Propriedade TraceFarm (autorizado pelo dono) | **Sim** | Cap. 4 (símbolo reduzido) ou referência no selo |
| Ícone Apple | `src/app/apple-icon.png` | PNG | `180×180` px · `9,3 KB` (`9.536 B`) | Nítida (idêntica ao `icon.png`) | Propriedade TraceFarm (autorizado pelo dono) | **Sim** (redundante com `icon.png`) | Não precisa duplicar |
| Favicon | `src/app/favicon.ico` | ICO (embute `256×256`) | `264,3 KB` (`270.622 B`) | Pesado para favicon; mesmo glifo | Propriedade TraceFarm (autorizado pelo dono) | **Não** (peso desnecessário; usar `icon.png` se precisar) | Não entra |
| Capa OpenGraph dinâmica | `src/app/opengraph-image.tsx` | TSX (`ImageResponse` PNG) | `1200×630` px gerado | Legível, porém usa paleta antiga (`#f3efe4`/`#1e3b2a`/`#d9b629`) | Código próprio do site | **Não** (trecho/paleta antiga desatualizada) | Não entra |

## 2. Paleta oficial do site (verificada em `src/app/globals.css`)

| Token no site | Hex | Uso principal no site da TraceFarm | Pode usar? | Onde entraria na Exposição |
|---|---|---|---|---|
| `--ink-deep` | `#243535` | Fundo dos blocos escuros (faixas, painéis de Origem e Mercado, CTA final, rodapé) | **Sim** | Fundo principal do Quarto transformado e blocos escuros (Cap. 1, 4, 5, 6) |
| `--ink` | `#324646` | Texto principal sobre claro, bordas fortes, logo e marcas de etapa | **Sim** | Texto sobre faixas claras e amostra de paleta (Cap. 2, 3, 4) |
| `--paper` | `#f4f4f4` | Fundo claro padrão da página | **Sim** | Faixas claras de leitura (Cap. 2, 3, 4) |
| `--surface` | `#ffffff` | Superfície de cartões de ficha/evidência | **Sim** | Cartões do dossiê/Demonstração (Cap. 3, 4) |
| `--signal` | `#ffe100` | Acento único: CTAs primários, linha de progresso, sublinhados e destaques | **Sim** | Linha da Passagem, botões, marcadores e destaques (Cap. 1–6) |
| `--muted` | `#5f7171` | Texto secundário sobre `--paper` (contraste 4,67:1) | **Sim** | Legendas e notas sobre claro (Cap. 2, 3, 5) |
| `--text-on-dark` | `#dbe3e1` | Corpo de texto sobre `#243535` (contraste 9,84:1) | **Sim** | Texto principal sobre blocos escuros (Cap. 1, 5, 6) |
| `--muted-on-dark` | `#aebeb9` | Texto secundário sobre `#243535` (contraste 6,64:1) | **Sim** | Metadados e legendas sobre escuro (Cap. 1, 5, 6) |
| Derivados por transparência (`--line`, `--line-on-dark`) | `color-mix` 22% (`--ink`) / 24% (`--text-on-dark`) | Fios divisórios estruturais de `1 px` | **Sim** | Divisórias entre capítulos e cartões |
| Paleta legada (`opengraph-image.tsx`) | `#f3efe4`, `#1e3b2a`, `#d9b629`, `#456451` | Apenas imagem de compartilhamento antiga | **Não** | Descartar na Exposição (usar paleta oficial de `globals.css`) |

*(Observação sobre o Mini-mundo no Quarto: `docs/pranchas/tracefarm.md` usa a paleta low-poly de 20 cores com verde-mata `#27553b` nas peças 3D para evitar conflito com o teal da SETAC², mantendo a paleta oficial `#243535` / `#324646` / `#f4f4f4` / `#ffe100` intacta dentro da Exposição, conforme `docs/decisoes-galeria.md`.)*

## 3. Fontes tipográficas (verificadas em `layout.tsx`, `font-data.json` e registro oficial Google Fonts)

| Família | Origem / Autoria | Licença conferida | Pesos e eixos usados no site | Peso estimado (WOFF2 Latin) | Pode usar? | Onde entraria na Exposição |
|---|---|---|---|---|---|---|
| **Bitter** | Google Fonts (`next/font/google`), por Sol Matas / Huerta Tipográfica | **SIL Open Font License 1.1 (OFL-1.1)** (confirmada; permite uso comercial e auto-hospedagem sem alterar o nome reservado) | Variável `wght` 100–900 (`display: swap`), usada em peso `500` nos títulos (`h1`–`h4`) | ~35–55 KB (subset `latin` auto-hospedado só na rota `/obras/tracefarm/`) | **Sim** | Títulos dos 6 capítulos e amostra tipográfica (Cap. 1–6) |
| **Archivo** | Google Fonts (`next/font/google`), por Héctor Gatti / Omnibus-Type | **SIL Open Font License 1.1 (OFL-1.1)** (confirmada; uso comercial e auto-hospedagem livres) | Variável `wght` 100–900 + `wdth` 62–125, usada em corpo (400), rótulos (600–700) e destaques | ~35–55 KB (subset `latin` auto-hospedado só na rota `/obras/tracefarm/`) | **Sim** | Corpo de texto, rótulos e fichas da Exposição (Cap. 1–6) |

## 4. Ilustrações, fotos, ícones, animações, vídeo e 3D

| Tipo | Asset / Caminho | Formato | Tamanho (dimensões / bytes) | Qualidade | Licença / Origem | Pode usar? | Onde entraria na Exposição |
|---|---|---|---|---|---|---|---|
| Ilustração SVG | `public/images/cta-underlay.svg` | SVG (22 `<path>`) | `415×355` viewBox · `11,2 KB` (`11.508 B`) | Vetorial limpa; linhas topográficas em `#FFE100` (22% opacidade) | Autoral do site (autorizada pelo dono) | **Sim** | Fundo decorativo sutil no Cap. 1 ou Cap. 3 (Demonstração) |
| Ilustração SVG | `public/images/footer-landscape.svg` | SVG (85 `<path>`) | `2172×724` viewBox · `34,1 KB` (`34.912 B`) | Vetorial nítida; colinas, árvore e abrigo rural em tons `#233D37`–`#688D81` | Autoral do site (autorizada pelo dono) | **Sim** | Fechamento visual do Cap. 6 ou detalhe no Cap. 4 |
| Foto de evento | `public/hackathon-photo.webp` | WebP | `1024×682` px · `49,6 KB` (`50.760 B`) | Boa resolução, porém mostra 5 pessoas (inclusive organizador/terceiro) segurando cheque e bandeira estudantil | Foto de evento com terceiros e pessoas identificáveis | **Não** — **motivo:** foto com pessoas e marcas de terceiros no palco, sem cessão verificada de imagem, além de o hackathon ser apenas citação de passagem | Não entra |
| Retratos da equipe (3 arquivos) | `public/<retrato-cofundador-1..3>.webp` *(nomes civis omitidos por regra de privacidade)* | WebP | `1000×1250` (`271,0 KB`), `1200×1500` (`208,0 KB`), `746×933` (`70,6 KB`) | Alta resolução (2 acima da meta de 60 KB no README do site) | Retratos pessoais dos cofundadores (`README.md` registra que permissões de retrato são externas) | **Não** — **motivo:** fotos com pessoas identificáveis e nomes civis vinculados; política da WhiteRoom proíbe nomes de pessoas/clientes na Obra TraceFarm | Não entra |
| Ícones UI | `lucide-react` v1.26.0 (`Menu`, `X`, `ExternalLink`) | SVG inline via React | < 1 KB cada | Vetorial nítida | **ISC License** (verificada em `node_modules/lucide-react/LICENSE`) | **Sim** (exportar só os glifos SVG estáticos se precisar, sem instalar React) | Navegação/links externos da Exposição (Cap. 6) |
| Glifos tipográficos | `→`, `↗`, `←`, `+` (inline) | Texto / CSS | 0 KB | Nativa da fonte | Parte de `Archivo` / Unicode | **Sim** | Botões internos (`→`), externos (`↗`) e controles da Demonstração |
| Sequência animada | `public/passport-frames/frame-00.webp` a `frame-56.webp` (57 quadros) | WebP | `1280×720` px · `1.533,4 KB` total (`22,2` a `51,1 KB`/quadro) | `frame-00` e `frame-56` nítidos; quadros do meio (`frame-28`) exibem texto simulado ilegível na página dobrando; `frame-56` traz selo *"TRACEFARM CERTIFIED"* | Gerada para o site da TraceFarm (autorizada pelo dono) | **Não copiar os 57 quadros** — **motivo:** `1,53 MB` estoura todo o orçamento da WhiteRoom (`≤ 1,5 MB`), quadros intermediários têm artefatos de texto e `frame-56` tem selo *"CERTIFIED"* conflitante com a ressalva legal | No máximo usar `frame-00.webp` (`51,1 KB`) ou capa vetorial como referência visual; ficha interna deve ser redesenhada limpa em HTML/Canvas |
| Imagem do passaporte aberto | `public/images/cta-passport.webp` | WebP | `620×920` px · `64,9 KB` (`66.472 B`) | Muito nítida; mostra lote fictício `TF-0426` (`Santa Helena / PR`), QR e 3 eventos, mas inclui selo *"TRACEFARM CERTIFIED"* | Gerada para o site da TraceFarm (autorizada pelo dono) | **Perguntar / Usar só como referência** — **motivo:** exibe *"TRACEFARM CERTIFIED"* (apontado na auditoria P1-6 do próprio site como contraditório com *"não substitui certificadores"*) e cita `Santa Helena / PR` (dono pediu *"citar só o oeste do Paraná"*) | Inspiração para a ficha da Demonstração redesenhada (Cap. 3) |
| Vídeos | *Nenhum vídeo no repositório* | — | — | — | Conferido em `src/` e `public/` | — | N/A |
| Modelos / cenas 3D no site TraceFarm | *Nenhum 3D/WebGL no site da TraceFarm* | — | — | — | O site da TraceFarm usa apenas Canvas 2D + CSS + Framer Motion | — | O 3D da Obra (Vitrine, Mini-mundo e Passaporte na Passagem) é construído do zero pela WhiteRoom em Three.js |

## 5. Capturas externas do site no ar (fora do git)
- Pasta local: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-site/` (19 capturas PNG inspecionadas em `1440×900` e `390×844` + `metrics.json`: hero fechado/aberto, menu mobile, rodapé, home cheia com imagens carregadas, `/agendar` e as 4 páginas de conhecimento). Servem de referência visual interna e não vão para o git.
