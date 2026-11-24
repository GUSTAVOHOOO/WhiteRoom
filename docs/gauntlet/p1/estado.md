# P1 — Estado do protótipo da entrada no cubo

Protótipo descartável da entrada na WhiteRoom (`/prototipo-p1`), sem alterar a splash (`src/scripts/splash`), layout, componentes ou home.

## Decisões técnicas

- **Troca ortográfica → perspectiva sem salto**: usa `PerspectiveCamera` desde `t = 0` com `fov0` calculado dinamicamente pela altura física em pixels (`0,250°` em 1440×900 dpr1; `0,104°` em 1920×1080 dpr2; `0,301°` em 390×844 dpr3), reproduzindo `deslocamentoX/Y` e `ESCALA_ENQUADRAMENTO_RETRATO` via `setViewOffset` nativo (sem interpolação manual da matriz de projeção). Resultado: desvio máximo **0,109 px físico** e **0% pixelmatch** nos 3 viewports.
- **Dolly zoom e trajetória**: anima `tan(fov/2)` com curva `C²` suave, mantém `h_foco` exponencial e recalcula `near/far` a cada quadro a partir do cubo `[-0,55; +0,55]³`. A câmera permanece no plano diagonal `X = Z` (`yaw = 45°`, `roll = 0°` idênticos), descreve arco acima da quina frontal (`y >= 0,62` sobre `s ∈ [0,516; 0,707]`, folga mínima de sólidos `0,051 u` paisagem / `0,0425 u` retrato) e concentra o levantar da cabeça (`33,37° → 8,0°`) em `t ∈ [1,02; 1,50 s]` com a perspectiva já aberta.
- **HLR e linhas internas**: o SVG do HLR esmaece em `t ∈ [0; 0,12 s]` enquanto `fov <= 0,41°`; linhas finas 3D (`EdgesGeometry` + rodapé) entram suavemente em `t ∈ [0,08; 0,28 s]`.
- **Materiais e piso sem salto**: materiais próprios (`materiais-p1.ts`) são idênticos à splash em `t = 0` e dissolvem `uIgnoraSombraInternaX` e sombras pintadas em `t ∈ [0,22; 0,68 s]`; `uDiscardDireitaR` e `uDiscardOmbroR` desligam em `t = 0,86 s` (fora de quadro). O piso (`#F5F4F0` lit / `#C6C5C1` sombra) nasce invisível em `t = 0` e entra por mistura em `t ∈ [0,20; 0,62 s]`.
- **Limites de continuidade**: um vértice atravessando ~60% da altura em 0,4 s suaves atinge pico ≈ 2.200 px/s; adotamos teto de **3.200 px/s** e **24.000 px/s²** (medido: `1.806 px/s` e `14.212 px/s²` em 1440×900, salto máximo de `30,1 px/quadro` a 60 Hz).
- **Tensão das sombras (padrão vs `?variante=b`)**: mantivemos 1 sol real (`az = 45°`, `el = 52°`) como padrão e entregamos `?variante=b` (sombra projetada desenhada no piso a partir de `w.svg` e `r.svg`, com `fwidth` AA, acompanhando o arco do sol). Custo da `?variante=b`: a sombra no piso deixa de ser projetada fisicamente pelo shadow map das paredes de espessura `0,135` (paredes continuam com shadow map real), mas garante leitura imediata de W e R em paisagem e retrato e prepara fácil coreografia para a hora do dia em Q7.

## Parâmetros finais

| Parâmetro | Valor | Observação |
|---|---|---|
| Duração / espera / pular | `1,5 s` / `0,4 s` / `0,24 s` | Esmaecimento rápido (≤ 300 ms); reduzido usa 0,26 s sem mover câmera |
| Pouso `(x, y, z)` | `(0,305, -0,140, 0,305)` | Folga às paredes W/R = `0,060 u`; `h_olhos = 0,36` da altura |
| Pitch / Yaw / Roll finais | `-8,0°` / `45,0°` / `0,0°` | Pitch monótono (33,37° → 8,0°); yaw e roll constantes |
| FOV final paisagem / retrato | `72°` / `94°` | Enquadra porta, janela e piso (`34,4%` / `39,4%` da altura) |
| Sol splash → Sol final | `(-0,335, 1, 0,26)` → `az 45°, el 52°` | SLERP geodésico; frustum de sombra aperta de `±0,95` para `±0,68` |

## Resumo da varredura numérica (1 sol real + espessura `0,135`)

Testamos `az ∈ [20°..70°]` × `el ∈ [26°..64°]` (e também espessura zero como controle) e câmera `c ∈ [0,22..0,31]`, `y ∈ [-0,36..-0,10]`, `pitch ∈ [7°..10°]`, `fovL ∈ [54°..72°]`, `fovP ∈ [78°..96°]`:

| Sol (az, el) | Modo | W no piso | R no piso | Vales W abertos | Furo R aberto | Sobreposição W∩R | Diagnóstico |
|---|---|---:|---:|---|---|---:|---|
| 45°, 44° | 1 sol real | 47,7% | 44,0% | não (esq=0) | sim (70) | 42% | Piso quase todo cinza; topo cai nas paredes |
| 45°, 48° | 1 sol real | 50,8% | 47,1% | não (esq=0) | fresta (27) | 35% | Melhor compromisso anterior, piso muito escuro |
| **45°, 52°** | **1 sol real (padrão)** | **53,6%** | **51,1%** | **não (esq=0)** | **fresta (23)** | **30%** | **Abre claro no fundo, mas espessura funde W e R** |
| 60°, 50° | 1 sol real | 62,3% | 46,4% | sim | não (0) | 56% | Abre W, fecha totalmente o furo do R |
| 45°, 56° | controle espessura 0 | 62,6% | 60,5% | sim | sim (176) | 31% | Prova que a espessura `0,135` + quina comum bloqueiam 1 sol |
| **45°, 52°** | **`?variante=b` (piso)** | **100,0%** | **100,0%** | **sim** | **sim** | **0%** | **W e R 100% no quadro (`190 px` paisagem / `121 px` retrato)** |

## O que não ficou bom (honesto)

1. **Legibilidade com 1 sol real (`FAIL` honesto no gate)**: com paredes de `0,135` (`13,5%` do cubo) e piso interno `0,73 × 0,73`, não existe direção de um único sol em que W e R tenham simultaneamente >60% no piso e todos os vãos abertos; a coluna da quina frontal funde o pé direito do W com a haste esquerda do R numa grande massa cinza.
2. **Transição de linhas em `t ≈ 0,12 s`**: a troca do contorno grosso HLR (`5,5 px`) para linhas arquitetônicas finas 3D (`1 px`) reduz perceptivelmente o peso do traço no início da abertura de perspectiva (embora aconteça sem deslocamento geométrico).
3. **Coerência parede-piso em `?variante=b`**: na Variante B o piso exibe as letras limpas e centralizadas enquanto a parede direita ainda recebe a sombra diagonal real do R; para Q1/Q2, se adotar a Variante B, vale harmonizar ou suavizar a sombra nas paredes laterais.

## Como rodar

```sh
npm run dev -- --port 4406
# Abrir: http://127.0.0.1:4406/prototipo-p1
# Variantes e captura: ?variante=b  ?t=1.5&congelar&sem-ui  ?camera=topo  ?reduzido=1
node tools/gauntlet/p1-rodada.mjs 1
```
