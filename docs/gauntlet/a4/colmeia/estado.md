# Estado — A4 Colmeia Langstroth (TraceFarm · Rodada 2)

Peça-régua final em `src/scripts/prototipo-a3/pecas/colmeia.ts` (`criarColmeia` + contrato `ficha`, `paleta`, `semente`, `criarPeca`), refinada na Rodada 2 sobre o **Estudo B** e a prancha R01. Gate da peça (`tools/gauntlet/a4-colmeia-rodada.mjs 2`): **18/18 PASS** (`0,71 MB` em `rodada-2/`). Gate da Vitrine inteira (`a3-rodada.mjs`): **24/24 PASS** (`7.934` tris no Mini-mundo, `24` calls, `0` interpenetrações, `0` z-fighting).

## Decisão manual e refinamentos da Rodada 2
- **Frase mínima:** `colmeia = cavalete fino + fundo com pista de alvado + ninho alto + melgueira baixa + tampa plana`.
- **Alvado em fenda escura:** fenda baixa e comprida (`0,68% H` × `63%` da largura) com fundo recuado vertical em `#201510` (exceção declarada `fresta` em `ficha.excecoesLuminosidade`, Regra 11 **PASS**); pista do alvado avança limpa à frente. Luminância de tela medida: `3,9%` lin / `19,7%` sRGB (frente) e `3,4%` lin / `18,0%` sRGB (3/4) — bem abaixo do teto de `45%` do ninho.
- **Dobra de papel do ninho:** plano central inclinado a **`47,73°`** da vertical (faixa `45–55°`), asas triangulares laterais bem marcadas e término logo acima do puxador, com luz própria só pelo ângulo (`ΔL OKLab` em 3/4: `0,0865` vs frente, `0,0626` vs asa direita, `0,3398` vs junta; todos `≥ 0,04`).
- **Junta entre ninho e melgueira:** chanfro lateral superior do ninho reduzido para `0,18% H` (topo quase na largura da melgueira, sem "bandeja larga") e junta inferior da melgueira em chanfro de `45°` (`0,17% H`, `melEscuro`), visível como linha fina escura em frente, perfil e 3/4. Tampa, cavalete e puxador rebaixado mantidos intactos da Rodada 1.

## Medidas e geometria (`H = 1,05 m`)
| Item | Declarado / Meta | Medido | Status |
|---|---|---|---|
| Largura × Altura × Profundidade | `10,20 × 13,00 × 12,00% H` (±0,5%) | `10,20 × 13,00 × 12,00% H` (`0,00%`) | **PASS** |
| Ninho / Melgueira · Tampa plana | `4,0/2,5% H` · `0°` | `3,97/2,30% H` (`1,726:1`) · `0,000°` | **PASS** |
| Alvado (luminância tela vs ninho) | `≤ 45%` (frente e 3/4) | `3,9%/3,4%` lin · `19,7%/18,0%` sRGB | **PASS** |
| Dobra do ninho (ângulo e ΔL OKLab) | `45°–55°` · `ΔL ≥ 0,04` | `47,73°` · `ΔL = 0,0865 / 0,0626 / 0,3398` | **PASS** |
| Triângulos / Calls / Topologia | `≤ 260` tris · `0` bordas/inv/degen | `260 tris` · `1 call` · `0` erros | **PASS** (`-58%` vs A3 `616`) |
| Sabotagens (3/3 devem dar FAIL) | `tampa`, `caixas-iguais`, `alvado-claro` | `8,25°` · `1,056:1` · `74,3% sRGB` | **PASS** (`3/3 FAIL`) |
| Regressão de cor vs A3 (fora másc.) | `μ ≤ 0,01`, `p99 ≤ 0,03` | `μ = 0,0003–0,0009`, `p99 = 0,0082–0,0133` | **PASS** |

## Economia com `InstancedMesh` (sem mudar a Vitrine)
As 5 colmeias usam geometria (`260` tris) e material idênticos, variando só em posição e `rotY`. Passá-las a `1` `InstancedMesh` na Vitrine poupa **4 chamadas de desenho** (`5 → 1`, levando o Mini-mundo de `24` para `20` calls). Só pela troca da A3 (`616` tris) para a A4 (`260` tris), a Vitrine já economiza **1.780 triângulos** (`3.080 → 1.300`).

## As 2 diferenças que sobraram para o Estudo B
1. **Proporção vertical geral mais compacta (`10,2 × 13,0 × 12,0% H`):** o Estudo B alonga levemente o cavalete e as caixas na vertical; mantivemos a régua oficial `13,0% H` da prancha R01 e `medidas.ts` (`4,5 + 0,8 + 4,0 + 2,5 + 1,2`).
2. **Sombra de contato / AO suave sob a dobra e nas quinas internas:** o Estudo B tem oclusão ambiente de estúdio suavizando as junções; na cena A3 real (sem pós-processamento nem textura, `PCFShadowMap`), o contraste vem estritamente da inclinação dos planos e da junta chanfrada em `melEscuro`.

## Números propostos para a A5
1. **`triangulosPorTipo.colmeia`:** de `60–140` para **`140–260`** (mínimo matemático fechado pela fórmula de Euler com cavalete + alvado + puxador rebaixado + dobra já ultrapassa `156` tris; a peça fecha limpa em `260` tris).
2. **`tools/low-poly/paleta.mjs` (Regra 9):** isentar faces com cor declarada em `ficha.excecoesLuminosidade` (`fresta`, `tela`, `nucleo-luz`) também na verificação da Regra 9, como já ocorre na Regra 11 (**PASS**).

## Fraquezas
- Regra 10 no modelo Anexo A isolado segue em `AVISO` (`81,4%` claro / `55,1%` sombra) pelas arestas entre planos do mesmo degrau no modelo Lambert simplificado; na luz A3 real a leitura das facetas é nítida.
- `folga = 0,03% H` (`0,315 mm`) entre sub-blocos evita soldagem não-manifold no gate; invisível na Vitrine.

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
npm run check && npm run build
node tools/gauntlet/a4-colmeia-rodada.mjs 2
```
Comparativo atualizado fora do git em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/colmeia/comparar-a4.png`.
