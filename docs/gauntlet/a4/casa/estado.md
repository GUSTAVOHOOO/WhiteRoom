# Estado — A4 Casa do Mel (`abrigo.ts`)

Peça final em `src/scripts/prototipo-a3/pecas/abrigo.ts` (`criarAbrigo` + contrato seção 4: `ficha`, `paleta`, `semente`, `criarPeca`). Gate da peça (`tools/gauntlet/a4-casa-rodada.mjs`): **15/15 PASS** (0,90 MB em `rodada-1/`, 2/2 sabotagens reprovando). Vitrine inteira (`a3-rodada.mjs`): **24/24 PASS** (`8.882` tris, `23` chamadas, `0` interpenetrações, `0` z-fighting). Comparativo externo salvo em `ideias/estudos/tracefarm/abrigo/comparar-a4.png`.

## Decisão manual e medidas (`H = 1,05 m`)
- **Frase:** `abrigo = volume limpo sobre base elevada + fresta ventilada + telhado leve largo + janela acesa`.
- **Decisão manual:** dois volumes a prumo sobre laje elevada em 6 pilaretes (beneficiamento caiado claro com quinas verticais em 90° + recepção em madeira terra recuada 1,2% H com porta na chegada da trilha); fresta ventilada contínua com 8 apoios cortados no ângulo da cobertura; telhado único quase plano (3,9°) em folha com chanfro 45° em meia-esquadria e beiral de espessura constante (3% H); janela alta de 3 folhas com peitoril mel-escuro e plano de luz `#FFF4D2`.
- **Orçamento:** **356 triângulos** (meta 300–900; antes 1.188), **2 chamadas de desenho** (`abrigo-estrutura` + `abrigo-janela-luz`; antes 3), `0` degenerados, `0` fendas, `0` faces invertidas, `0` não-manifold.
- **Caixa e folgas:** `32,00 × 26,00 × 23,95% H` (erros `0% / 0% / 0,215% ≤ 0,5%`); base em `y = 0`; folga vidro `6,50% H` e copa do ipê `24,83% H` (`≥ 2% H`).
- **Fresta e telhado:** vão aberto `65,4%` frente / `81,0%` lateral; desvio do plano superior `0,000% H` (`≤ 0,2% H`), espessura de canto `2,09% H` (`Δ = 0,04% H`). Sabotagens: fresta fechada (`0%` livre -> **FAIL**) e canto do telhado `-2% H` (`desvio = 0,667% H`, `Δ = 1,28% H` -> **FAIL**).
- **Regressão de cor vs A3 R3 (máscara só da Casa + sombra):** `2,58%` (aproximação) e `5,70%` (perto); fora da máscara `μ ≤ 0,00092`, `p99 ≤ 0,01239` (**PASS** nas 4 vistas).

## Diferenças para o Estudo A (e por quê)
1. **Beiral esquerdo com espessura constante (`2,09% H`, `Δ = 0,04% H`):** corrige o defeito apontado no briefing (no Estudo A o canto esquerdo afinava quase até zero).
2. **Parede caiada levemente menos branca (`#e6dfd1`, `L = 0,894`):** respeita o teto de Regra 9 (`ΔL +0,034 ≤ 0,035` sobre `pedra-abrigo[0]` `#d8d0c1`) e Regra 11 (`L ≤ 0,94`), sem usar cor fora da família.
3. **Sem sombra de contato suave sob os pilaretes na isolada:** a peça isolada usa a luz dura oficial da A3 sem piso nem pós-processamento; na Vitrine a sombra pousa no Patamar 3.

## Números e ajustes propostos para a A5
1. **`tools/low-poly/paleta.mjs:233` (Regra 9 — único FAIL v0 no `gate.mjs`):** `coresBaseSemLuz` remove `paleta.luz` (`#FFF4D2`), fazendo as 6 facetas de `abrigo-janela-luz` (já aceitas na Regra 11 via `excecoesLuminosidade: nucleo-luz`) falharem na Regra 9 (`ΔL = 0,1072`, `ΔH = 8,92°`). Propor isentar facetas declaradas como `nucleo-luz` (ou incluir `paleta.luz` na lista de cores-base da Regra 9).
2. **Regra 5 (`tamanhos-facetas`, AVISO):** em arquitetura fabricada com planos grandes e frisos/apoios, a área ficou `79,8 / 6,2 / 14,0%` (`G/M/P`). Manter a régua 60/30/10 apenas informativa em `fabricado` na A5.
3. **Regra 10 (`contraste-faces-vizinhas`, AVISO):** lado claro passou (`94,2% ≥ 90%`), mas na sombra do modelo Anexo A deu `66,7%` porque blocos ortogonais têm pares de faces na mesma orientação/cor; calibrar banda de sombra para peças `fabricado`.

## Fraquezas residuais
- A parede caiada `#e6dfd1` fica um fio mais neutra que o reboco quase branco da foto de referência R03 (limitada pelo `ΔL ≤ 0,035` da Regra 9 sobre `#d8d0c1`); se a A5 abrir um degrau caiado na paleta, a leitura fica ainda mais solar.
- Em silhueta preta de 3/4 a 20° de elevação, o beiral de `3% H` quase cobre a fresta por perspectiva (a fresta aparece nítida em frente, perfil e nas vistas sombreadas).

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
node tools/gauntlet/a4-casa-rodada.mjs 1
npx rolldown src/scripts/prototipo-a3/pecas/abrigo.ts --format esm --external three -o node_modules/.cache/a4-casa-gate/abrigo.mjs
node tools/low-poly/gate.mjs node_modules/.cache/a4-casa-gate/abrigo.mjs
```
