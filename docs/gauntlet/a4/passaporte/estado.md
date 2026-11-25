# Estado — A4 Passaporte de origem (Objeto-símbolo · TraceFarm · Rodada 3)

Peça final em [`src/scripts/prototipo-a3/pecas/passaporte.ts`](../../../../src/scripts/prototipo-a3/pecas/passaporte.ts) (`criarPassaporte` + contrato seção 4: `ficha`, `paleta`, `semente`, `criarPeca`). Assinatura, selo botânico 8×, tipografia `#FFF4D2`, cores, lombada, miolo e dobradiça preservados intactos da Rodada 2 (`1d59e09`). Na Rodada 3 o corte em bisel foi removido por inteiro (**canto reto** como na capa real) e o recuo da folha amarela ajustado para leitura limpa pela lateral da abertura (13°) e pela aresta superior. Gate da peça (`a4-passaporte-rodada.mjs 3`): **22/22 PASS** (os 20 itens da R2 — sem item prévio do corte, com folha visível ≥ A3 e pasta ≤ 2 MB — mais `cantos iguais` e sabotagem `corte de volta`; `1,006 MB ≤ 2 MB`, 0 erros de console, 4/4 sabotagens detectadas).

## Decisão manual e refinamentos da Rodada 3 (canto reto)
- **Frase mínima:** `passaporte = capa verde-mata dobrada em lombada vincada + miolo aparente + assinatura vetorial`.
- **Canto reto sem código morto:** `CORTE_CANTO_BISEL`, parâmetro `corteBisel`, `corteFolha`, `userData.corteCantoBisel` e menções na `ficha` removidos; `criarContornoRetangular` gera os 4 cantos idênticos com o mesmo chanfro fino da capa (`0,50% H`, desvio `0,0000% H ≤ 0,1% H`).
- **Folha interna `#FFE100` (só recuo ajustado):** `recuoFolhaX = -0,22% H`, `recuoFolhaTopo = -0,08% H`, `recuoFolhaBase = 0,14% H` (dobrada a `7,8°`, zero penetração). Lida como fita limpa pela abertura de `13°` e por cima, superando o protótipo A3 aprovado nas três câmeras.
- **Aresta superior conferida em tamanho cheio (`rodada-3/isolado-topo-cor.png`):** capa frontal (`13°`), folha amarela (`7,8°`), dois cadernos creme (`3,2°` e `0°`) e contracapa (`0°`) em degraus claros, sem z-fighting; `geoNucleoVinco` elevado a `meiaH - 0,12% H` (dentro do plano das capas) eliminou a microfresta de fundo no topo do vinco.
- **Comparativo externo (`comparar-a4.png`):** câmera 3/4 reajustada (`rot = [0,07, 0,06, -0,095]`, `dir = [0,29, 0,26, 0,92]`) na mesma proporção e ângulo do `estudo-b.png`, eliminando o achatamento aparente do texto.

## Medidas e verificação (`H = 1,05 m`)
| Critério | Meta | Medido | Status |
|---|---|---|---|
| Altura / Largura / Espessura | 34 / 24 / 4,5% H (±0,5%) | 34,08 / 24,11 / 4,50% H (`0,24 / 0,46 / 0%`) | **PASS** |
| Cantos iguais (4 cantos capa e folha) | Desvio ≤ 0,1% H · sem código morto | Capa `0,0000% H`, folha `0,0000% H`, limpo | **PASS** |
| Topologia (fechada) | 0 bordas/não-manifold/invert./deg. | 0 bordas, 0 não-manifold, 0 invert., 0 deg. | **PASS** |
| Orçamento peça / Vitrine | ≤ 7.000 / ≤ 1.200 / 2 calls · ≤ 20k/25 | 6.780 / 812 / 2 calls · 15.206 / 25 (`vão 8,00%`) | **PASS** |
| Contornos vs capa (9 elementos) | Média ≤ 0,4% · Máx ≤ 1,2% H_capa | Pior média `0,251%` · Pior máx `1,112%` | **PASS** |
| Folha `#FFE100` visível (frente / 3/4 / aprox.) | ≥ A3 (`13.076 / 49.355 / 612 px`) | **13.281 / 52.418 / 643 px** (R2: `5.387 / 34.926 / 403`) | **PASS** |
| Texto `#FFF4D2` / Cor na Vitrine | Creme vivo `L ≥ 0,90` · ΔE ≤ 0,02 | `L = 0,9118` · Capa `0,0108`, lomb. `0,0171` | **PASS** |
| Nitidez dpr 1..3 / Regressão A3 | 0 cintilação · 0 fora da máscara | `0/0/0` px, var `0,043%` · perto `μ = 0,0008` | **PASS** |
| Sabotagens (selo R1 / +3% / folha / corte) | 4/4 reprovam | R1 `2,595%` · +3% `2,988%` · folha `0` · corte `2,5456% H` | **PASS** |
| Pasta `rodada-3/` | ≤ 2 MB | `1,006 MB` (`21` arquivos) | **PASS** |

## Área visível da folha amarela (mesmas câmeras, oclusão Z-buffer real)
| Câmera | Protótipo A3 aprovado | R2 antes (com corte) | R3 depois (canto reto) |
|---|---|---|---|
| Frente (`1536×1536`) | `13.076 px` (`1,053%` livro) | `5.387 px` (`0,440%`) | **`13.281 px`** (`1,068%`) |
| Três quartos (`1536×1536`) | `49.355 px` (`4,972%` livro) | `34.926 px` (`3,523%`) | **`52.418 px`** (`5,280%`) |
| Aproximação Vitrine (`1440×900`) | `612 px` (`3,868%` livro) | `403 px` (`2,540%`) | **`643 px`** (`4,045%`) |

## Diferenças restantes para o estudo B (e por quê)
1. **Canto reto na capa e na folha (decisão do dono):** substitui o bisel 45° do estudo B para seguir fielmente a capa real (`04-capa-original-tracefarm.png`).
2. **Contracapa reta contínua com núcleo no vinco:** elimina o recorte ambíguo da contracapa do estudo B, sem fresta de fundo nem interpenetração.
3. **Selo botânico fiel ao relevo real:** segue o traço fino completo da capa original (48 segs, ramos em S, nervuras, base curva e recorte na borda direita).

## Gate low-poly (v0) e 2 números propostos para a A5
Resultado honesto em [`rodada-3/relatorio-low-poly.md`](rodada-3/relatorio-low-poly.md): **8 PASS · 4 FAIL · 2 AVISO · 1 HUMANO** (mesmo perfil da R2: `6.780` tris na completa, `5,5%` em `3°–12°` pelo anel 48 segs, `ΔL ≤ 0,1072` por `#FFF4D2` vs `#d8d0c1`, faceta `0,07% H` das letras de 1,4 mm). Propostas para a A5 mantidas: (1) aceitar `paleta.luz` na Regra 9 com `excecoesLuminosidade` + `texto-vetorial`; (2) elevar `triangulosPorTipo['objeto-simbolo'].max` para `7.000` com `texto-vetorial` (mantendo `simplificada = 812 ≤ 1.200` tris no Quarto).

## Como rodar
```sh
npm run check && npm run build
node tools/gauntlet/a4-passaporte-rodada.mjs 3
```
