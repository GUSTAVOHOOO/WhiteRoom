# P2 — Três composições do Quarto em blocos cinza (Rodada 1)

Protótipo descartável (`/prototipo-p2`) sobre a entrada aprovada da P1 (`sala=planta`, `borda=macia`, `projetor=espesso`: 9,66 × 9,66 m, H 5,71 m, olhos 1,60 m, FOV 64°/78°, sol az 51° / el 41°). Gate `node tools/gauntlet/p2-rodada.mjs 1`: **11/11 PASS**, 0 erros de console/WebGL, 5,83 MB em capturas.

## As três composições (em uma frase)

- **A — Arco (`?comp=a`):** semicírculo clássico em pedestais uniformes (`0,70 m`) que evolui a régua da P1 com as 4 Obras equilibradas ao redor das manchas de sol e a porta livre à esquerda.
- **B — Obra em primeiro plano (`?comp=b`):** TraceFarm maior (`1,15×`, `H = 1,21 m`) e próxima em plinto baixo (`0,44 m`), cercada pelo maior vazio luminoso do piso, com as outras 3 Obras recuadas em pedestais altos (`0,82–0,88 m`).
- **C — Caminho até a porta (`?comp=c`):** percurso em curva assimétrica que parte da TraceFarm baixa (`0,36 m`) à direita e sobe em escada de alturas (`0,60 → 0,80 → 1,02 m`) até enquadrar a porta de Contato.

![Comparação lado a lado de A, B e C](rodada-1/folha-comparacao.png)

## Medidas da chegada, espaço, luz e custo

| Composição | Vidro TraceFarm (1440 · 390) | Mín. vidro 1440 (4 Obras) | Oclusão máx. 1440 | Passagem mín. (4 · 7) | Manchas W/R | Porta / Janela | Folga viagens (4 · 7) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **A — Arco** | 211,5 · 153,0 px | 143,2 px (SETAC²) | 6,0% | 1,43 · 1,25 m | 64,6% | 100% / 100% | 0,448 · 0,378 m |
| **B — Primeiro plano** | **266,5 · 192,8 px** | 132,4 px (SETAC²) | **0,0%** | 1,27 · 1,22 m | **78,7%** | 100% / 100% | 0,458 · 0,392 m |
| **C — Caminho à porta** | 221,6 · 160,4 px | 141,1 px (SETAC²) | 4,5% | 1,42 · 1,23 m | 60,4% | 100% / 100% | 0,452 · 0,353 m |

- **Custo (1440×900):** `74` draw calls (4 Obras) e `110` draw calls (7 Vitrines), abaixo do teto de `120`. Quadro mediano: `0,8 ms` em P2 (4 Obras) e `1,0 ms` (7 Vitrines) vs `1,2 ms` na P1 aprovada (`-33,3%`, dentro de `≤ +30%`).
- **Viagens e enquadramento:** todas as viagens (chegada↔Obra, Obra→Obra e interrupção a 45%) passam folga `≥ 0,25 m` (mín. real `0,353 m`), chegam a `0,0°` de frente com margem exata de `6,5%` (faixa `5–8%`) e salto de velocidade `0,000` na interrupção.
- **Sabotagem (prova negativa):** oclusão sabotada (PDE atrás da TraceFarm) mediu `100,0%` (`> 15%` → **FAIL**); colisão sabotada (Clipes no caminho) mediu folga `-0,399 m` (`< 0,25 m` → **FAIL**).
- **Base baixa vs pedestal:** pedestal (`0,44–0,88 m`) venceu visualmente no desktop e no celular — eleva os Mini-mundos à linha do olhar e preenche melhor o quadro vertical; base baixa deixa o piso mais aberto, mas assenta demais os volumes no chão.

## Luminância média por Vitrine (1440×900 sRGB) e luz própria

| Obra | A (sRGB · sol geo) | B (sRGB · sol geo) | C (sRGB · sol geo) | Precisa de luz própria? |
|---|---:|---:|---:|---|
| TraceFarm | 182,6 · 0% | 195,8 · 0% | 193,5 · 0% | **Sim** (fica na sombra azulada do W/R) |
| PDE Solver Studio | 172,9 · 0% | 169,6 · 11% | 175,1 · 7% | **Sim** (sombra quase total na lateral esq.) |
| SETAC² 2026 | 195,2 · 100% | 212,1 · 100% | 198,9 · 100% | **Não** (100% em sol direto do topo aberto) |
| Clipes | 178,3 · 30% | 187,8 · 33% | 192,8 · 4% | **Sim** (luz rasante parcial do R) |

Nenhuma Vitrine fica no escuro (piso `169,6 sRGB`), mas apenas a SETAC² recebe sol direto pleno; TraceFarm, PDE e Clipes se beneficiam de iluminação própria discreta dentro da Vitrine na fase de arte.

## Recomendação: Composição B — Obra em primeiro plano (com pedestal)

Em menos de 2 segundos a **B** responde às três perguntas do objetivo: (1) silhuetas e proporções deixam óbvio que há 4 Obras diferentes sem nenhuma encostar visualmente na outra (`0,0%` de oclusão); (2) a TraceFarm impõe hierarquia imediata (`266,5 px` em paisagem e `192,8 px` inteira em retrato, com plinto mais baixo e largo); (3) preserva o maior respiro de galeria do conjunto (`78,7%` das manchas de sol do W e do R à vista) e escala sem amontoar com `?futuras` (7 Vitrines).

## Três maiores fraquezas (honesto)

1. **TraceFarm nasce fora do sol direto (`0%`) em A, B e C:** para alcançar `≥ 200 px` em paisagem e caber inteira no retrato sem mudar o sol aprovado da P1 (`az 51°`, `el 41°`, `projetor=espesso`), a Obra principal ocupa a faixa frontal sombreada pelo W/R; precisará de luz própria de Vitrine para liderar também em contraste luminoso.
2. **Em B com 7 Vitrines (`?futuras`), a 5ª Obra aparece vista através do vidro da TraceFarm:** embora a passagem fique em `1,22 m` e a 5ª Obra fique longe no fundo, sua silhueta se alinha atrás do vidro frontal da TraceFarm em paisagem — na fase de 7 Vitrines, vale deslocar a 5ª Obra ~0,45 m para a esquerda.
3. **Faixa inferior do retrato (`390×844`) ainda termina em piso frio sombreado:** aproximar a TraceFarm resolveu o vazio do centro-baixo do celular, mas os últimos ~20% de altura abaixo do plinto continuam sobre a sombra do tronco do W/R sem recorte de sol.

## Como rodar

```sh
npm run dev -- --port 4408 --host 127.0.0.1
# Padrão: http://127.0.0.1:4408/prototipo-p2
# Opções: ?comp=a|b|c  ?futuras  ?base=pedestal|baixa  ?sem-entrada  ?limpo  ?camera=topo  ?reduzido
node tools/gauntlet/p2-rodada.mjs 1
```
