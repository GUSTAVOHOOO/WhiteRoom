# Estado — A4 Passaporte de origem (Objeto-símbolo · TraceFarm · Rodada 2)

Peça final em [`src/scripts/prototipo-a3/pecas/passaporte.ts`](../../../../src/scripts/prototipo-a3/pecas/passaporte.ts) (`criarPassaporte` + contrato seção 4: `ficha`, `paleta`, `semente`, `criarPeca`). Corpo do livro preservado intacto da Rodada 1; assinatura refeita em zoom 8× sobre `04-capa-original-tracefarm.png`. Gate da peça (`a4-passaporte-rodada.mjs 2`): **20/20 PASS** (`1,166 MB ≤ 3 MB`, 0 erros de console, 3/3 sabotagens detectadas). Vitrine completa (`a3-rodada.mjs`): **23/24 PASS** (`0` interpenetrações nos 27 sólidos, `15.222` tris, `25` draw calls, `vão = 8,00% H`), falhando apenas a regressão de cor vs R2 em `aproximacao` pela troca do próprio Passaporte.

## Decisão manual e refinamentos da Rodada 2
- **Frase mínima:** `passaporte = capa verde-mata dobrada em lombada vincada + miolo aparente + assinatura vetorial`.
- **Corpo do livro (intocado):** canto em bisel 45° (`CORTE_CANTO_BISEL = 3,6% H`, chanfro `0,50% H`), folha interna `#FFE100` dobrada a 7,8°, dois cadernos creme (`#d8d0c1`), contracapa reta (`#0b3c2d`) e capa frontal no grupo separado `dobradica-capa` (`13°`).
- **Selo botânico 8×:** anel circular verdadeiro (`48` segs, ajustado ao relevo real e recortado rente à borda direita sem fendas nem degenerados), duas folhas superiores (`10` segs/lado) nascendo do caule central com nervuras, ramos em S, folhas laterais com nervuras, base em curva e traço superior, em relevo chapado sutil (`#466f49`).
- **Tipografia creme `#FFF4D2` e curvas lisas:** texto claro em `PALETA_V0.luz` (`excecoesLuminosidade`) com compensação difusa fosca restrita aos vértices creme (`rgb(244,235,204)`, `L = 0,9392`), mantendo capa `#27553b`, lombada `#0b3c2d` e `2` draw calls. Bojos subdivididos (`≥ 12` segs em `Passaporte de origem`, `≥ 8` no resto); `traceFarm` e `RASTREABILIDADE COMPROVADA` na largura natural da capa. `completa = 6.796` tris (`≤ 7.000`); `simplificada = 828` tris (`≤ 1.200`, faixas + selo + hexágono legíveis no Quarto).

## Medidas e verificação (`H = 1,05 m`)
| Critério | Meta | Medido | Status |
|---|---|---|---|
| Altura / Largura / Espessura | 34 / 24 / 4,5% H (±0,5%) | 34,00 / 24,00 / 4,50% H | **PASS** |
| Topologia (fechada) | 0 bordas/não-manifold/invert./deg. | 0 bordas, 0 não-manifold, 0 invert., 0 deg. | **PASS** |
| Orçamento peça / Vitrine | ≤ 7.000 / ≤ 1.200 / 2 calls · ≤ 20k/25 | 6.796 / 828 / 2 calls · 15.222 / 25 | **PASS** |
| Contornos vs capa (9 elementos) | Média ≤ 0,4% · Máx ≤ 1,2% H_capa | Pior média `0,251%` · Pior máx `1,112%` | **PASS** |
| Texto `#FFF4D2` / Cor na Vitrine | Creme vivo `L ≥ 0,90` · Capa/lomb. ΔE ≤ 0,02 | `L = 0,9392` · Capa `0,0106`, lomb. `0,0171` | **PASS** |
| Nitidez dpr 1..3 / Regressão A3 | 0 cintilação · 0 fora da máscara | `0/0/0` px, var `0,044%` · perto `μ = 0,0008` | **PASS** |
| Sabotagens (selo R1 / +3% / folha) | 3/3 reprovam | R1 `0,862%/2,595%` · +3% `2,988%` · folha `0` tris | **PASS** |

**Desvios por contorno (`% H_capa`, limite média `0,4%` / máx `1,2%`):** `docIcon` `0,106% / 0,351%`, `traceFarm` `0,082% / 0,351%`, `yellowBar` `0,127% / 0,351%`, `Passaporte` `0,096% / 0,393%`, `deOrigem` `0,086% / 0,351%`, `RASTREABILIDADE` `0,113% / 0,556%`, `COMPROVADA` `0,173% / 0,556%`, `hexagon` `0,155% / 0,527%`, `seloBotanico` `0,251% / 1,112%`. Sobreposição 4× fora do git em `.../estudos/tracefarm/passaporte/sobreposicao-capa-4x.png`.

## As 2 diferenças que sobraram para o estudo B (e por quê)
1. **Contracapa reta com núcleo interno no vinco:** o estudo B recorta a contracapa perto da lombada; aqui ela é reta e contínua com núcleo no vinco (zero fresta de fundo e zero interpenetração).
2. **Selo botânico e bisel fiéis à capa real (`04-capa-original-tracefarm.png`):** em vez do selo simplificado do estudo B, o selo segue o traço fino completo da marca real (recorte na borda direita, ramos em S, folhas laterais, base em curva e traço superior) e o bisel (`3,6% H`) preserva a margem real da capa.

## Gate low-poly (v0) e 2 números propostos para a A5
Resultado honesto em [`rodada-2/relatorio-low-poly.md`](rodada-2/relatorio-low-poly.md): **8 PASS · 4 FAIL · 2 AVISO · 1 HUMANO** (PASS em contrato, topologia fechada, sombreamento, paleta, luminosidade via `excecoesLuminosidade`, Regra 1 e determinismo; FAIL nos 2 números propostos abaixo + `angulos` `5,5%` em `3°–12°` pelos 48 segs do anel e `silhueta` faceta lateral `0,07% H` das letras de 1,4 mm).
1. **Regra 9 (`variacao-cor-face`) com `PALETA_V0.luz` (`#FFF4D2`):** hoje `tools/low-poly/paleta.mjs` remove `paleta.luz` de `coresBaseSemLuz`, gerando `FAIL ΔL ≤ 0,1072` ao comparar `#FFF4D2` contra `#d8d0c1`; propor aceitar `paleta.luz` como cor-base válida quando `excecoesLuminosidade` + `texto-vetorial` estão declarados.
2. **`triangulosPorTipo['objeto-simbolo'].max` (`1.200` → `7.000` com `texto-vetorial`):** `completa` usa `6.796` tris (`2` draw calls) para manter glifos lisos (≥ 12 segs/bojo) e selo 48 segs; `simplificada` fica em `828 ≤ 1.200` tris para o Quarto e a Vitrine total em `15.222 ≤ 20.000` tris.

## Como rodar
```sh
npm run check && npm run build
node tools/gauntlet/a4-passaporte-rodada.mjs 2
# Comparativo e sobreposição 4x externos: .../estudos/tracefarm/passaporte/{comparar-a4,sobreposicao-capa-4x}.png
```
