# P1 — Estado do protótipo da entrada no cubo (Rodada 2)

Protótipo descartável da entrada na WhiteRoom (`/prototipo-p1`), sem alterar `src/scripts/splash`, componentes, layout, home ou `package.json`. Gate da rodada 2 (`docs/gauntlet/p1/rodada-2/resumo.md`): **8/8 PASS**.

## Decisões da Rodada 2

- **Variante C — sombra coreografada oblíqua (novo padrão)**: projeta `w.svg` e `r.svg` com espessura zero a partir dos planos paralelos às paredes W (`+X`) e R (`-Z`), com o mesmo vetor oblíquo de sol `(sx, sz) = max(0,055; 0,075 + 0,28 · L_xz / max(L_y; 0,45))` derivado continuamente de `uDirLuz` (as sombras viajam, giram e se alongam durante a descida e respondem à hora do dia em Q7). Recortada ao piso interno `[-0,365; +0,365]²`, W fica à esquerda e R à direita da diagonal sem se tocar (`0` amostras de sobreposição). `?variante=a` (1 sol real) e `?variante=b` (alinhada à tela) permanecem para comparação.
- **Paredes coerentes e Quarto luminoso**: na Variante C, o shader de parede remove a sombra contraditória das letras nas paredes do fundo e mantém 2 tons duros coerentes com sol atrás do visitante (`az = 47°`, `el = 52°`): `fundo-direita` `#ECEBE7`, `fundo-esquerda` `#E3E2DD`, peitoril `#FFFFFF`, batentes/lintéis e faces internas de W/R `#C6C5C1`, piso `#F6F5F1`.
- **Linhas 3D limpas sem degrau (`LineSegments2`)**: `linhas-p1.ts` extrai arestas de `malha-r-solido` (sem emenda vertical na quina ocre), remove emendas coplanares no topo e nos encontros entre peças e recorta `fundo-direita` pela máscara `pontoEstaADireitaDoR` (eliminando a caixa fantasma à direita do bojo em 0,25 s). Sob o HLR opaco (`t ∈ [0; 0,045 s]`), `LineSegments2` sobe com a espessura exata da logo (`5,5 px` @ 1024²); o HLR some em `0,045..0,115 s` (`fov <= 0,37°`) e a espessura afina continuamente até `1,15 px` em `0,08..0,85 s`. Medição a 60 Hz (`0..0,6 s`, 37 quadros): cobertura de contorno `25.208 → 22.723 → 22.506 → 20.613 px`, maior degrau `8,34%` (limite ≤ 12%).
- **Troca de projeção, trajetória, pular e reduzido**: `PerspectiveCamera` desde `t = 0` (`setViewOffset` nativo, `tan(fov/2)`, `near/far` dinâmicos) mantém desvio **0,109 px físico** e **0% pixelmatch** nos 3 viewports; `yaw Δ = 0°`, `roll Δ = 0°`, pitch/FOV monótonos, folga mínima `0,060 u` (paisagem) / `0,0483 u` (retrato); pular em `243–248 ms` (`0%` diff) e `prefers-reduced-motion` sem movimento de câmera (`0%` diff).

## Parâmetros finais (Variante C + Enquadramento C2)

| Parâmetro | Valor | Observação |
|---|---|---|
| Duração / espera / pular | `1,5 s` / `0,4 s` / `0,24 s` | Reduzido faz esmaecimento em `0,26 s` sem mover câmera |
| Pouso `(x, y, z)` | `(0,305; -0,220; 0,305)` | Olhos em `h = 0,28` da parede; folga de `0,060 u` às paredes W/R |
| Pitch / Yaw / Roll | `33,37° → -7,0°` / `45°` / `0°` | Cabeça levanta em `t ∈ [1,05; 1,50 s]` com perspectiva aberta |
| FOV final paisagem / retrato | `68°` / `80°` | Retrato `14°` menos aberto que na R1 (`94°`), menos deformação |
| Sol splash → Sol final | `(-0,335; 1; 0,26)` → `az 47°, el 52°` | SLERP geodésico; vetor oblíquo C `(sx, sz) = (0,224; 0,235)` |

## Comparação dos 3 candidatos de enquadramento (Variante C, `t = 1,5 s`)

![Comparação dos 3 candidatos de enquadramento](rodada-2/comparacao-enquadramentos.png)

| Candidato | Olho / FOV / Pitch | Paisagem 1440×900 | Retrato 390×844 | Piso / Porta / Janela (1440) | Escolha |
|---|---|---|---|---|---|
| **C1** (`?enquadramento=1`) | `h=0,22` · `62°/76°` · `-8°` | ![](rodada-2/enquadramentos/c1-1440x900.png) | ![](rodada-2/enquadramentos/c1-390x844.png) | `42,8%` / `75%` / `3%` | Descartado: corta quase toda a janela e o topo da porta |
| **C2** (`?enquadramento=2`) | `h=0,28` · `68°/80°` · `-7°` | ![](rodada-2/enquadramentos/c2-1440x900.png) | ![](rodada-2/enquadramentos/c2-390x844.png) | `37,6%` / `93%` / `35%` | **Escolhido**: porta legível, janela reconhecível, espaço amplo sem distorcer |
| **C3** (`?enquadramento=3`) | `h=0,30` · `74°/84°` · `-5,5°` | ![](rodada-2/enquadramentos/c3-1440x900.png) | ![](rodada-2/enquadramentos/c3-390x844.png) | `36,1%` / `100%` / `68%` | Descartado: parede R invade a borda direita e `84°` abre demais o retrato |

*Nota sobre o topo aberto em paisagem*: a `h ∈ [0,20; 0,30]` e `pitch ≈ -7°`, a quina superior traseira (`y = +0,5`) fica a `+36°..+39°` acima do horizonte, exigindo `FOV_v >= 86°` em paisagem — o que deformaria o espaço e encolheria as letras. Priorizamos amplitude limpa e leitura 100% de W/R (em C3 o topo aberto aparece só em retrato).

## Comparativo de legibilidade das 3 variantes (Rodada 2, `t = 1,5 s`)

| Variante | 1440×900 (W / R piso · quadro) | 1920×1080 (W / R piso · quadro) | 390×844 (W / R piso · quadro) | Sobrep. W∩R | Status |
|---|---|---|---|---:|---|
| **C (padrão)** | **100% / 100% · 100% / 100% (`286/277 px`)** | **100% / 100% · 100% / 100% (`344/332 px`)** | **100% / 100% · 100% / 100% (`216/209 px`)** | **0** | **PASS** |
| A (1 sol real) | 54% / 49% · 61% / 71% (vãos fechados) | 54% / 49% · 61% / 71% | 54% / 49% · 42% / 42% | 648 | FAIL |
| B (desenhada) | 100% / 100% · 100% / 100% (`168 px`) | 100% / 100% · 100% / 100% (`202 px`) | 100% / 100% · 97% / 99% (`127 px`) | 0 | PASS |

## O que ainda pode melhorar (honesto)

1. **Topo aberto fora do quadro em paisagem**: com olhos baixos (`h = 0,28`) e `FOV = 68°`, o topo aberto só é visto durante a descida (`t <= 1,1 s`) e fica fora do quadro final em 1440×900/1920×1080 (e mal fora em 390×844 a `80°`).
2. **Faixa da parede interna do R na borda direita em 16:9 (`1920×1080`)**: pela proporção mais larga, a parede cinza do R aparece na lateral direita (~8% da largura), criando leve assimetria em relação à borda esquerda.
3. **Desconexão física sutil nos pés da sombra C**: os pés de W e R começam recuados dentro do piso (`z = 0,09`, `x = 0,09`) em vez de colados ao rodapé das paredes W/R (`0,365`), compromisso necessário para manter 100% das letras dentro do quadro em `68°/80°`.

## Como rodar

```sh
npm run dev -- --port 4406
# Padrão (Variante C, C2): http://127.0.0.1:4406/prototipo-p1
# Comparar: ?variante=a  ?variante=b  ?enquadramento=1|2|3  ?camera=topo  ?t=1.5&congelar&sem-ui
node tools/gauntlet/p1-rodada.mjs 2
```
