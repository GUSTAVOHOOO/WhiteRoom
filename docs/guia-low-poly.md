# Guia de estilo low-poly — WhiteRoom (v0)

> **Versão 0 (ponto de partida).** Todos os limites numéricos ficam em [`tools/low-poly/limites.mjs`](../tools/low-poly/limites.mjs) e serão calibrados em A4/A5 nas 5 peças da TraceFarm (**árvore, colmeia, pedra, abrigo e passaporte**). Termos seguem [`GLOSSARY.md`](../GLOSSARY.md).

**Unidade de escala (`H`).** `H` = altura interna do vidro da Vitrine. Na câmera de aproximação, meta de `H ≈ 750 px` CSS (desktop 1080 px de altura, quadro `825×750`) e `H ≈ 310 px` (celular 390 px de largura, quadro `341×310`, vidro `1,1×` mais largo que alto).

## 1. Direção aprovada pelo dono

- **Corrente:** facetado de escultura, papel dobrado e miniatura de museu.
- **Natureza vs. fabricado:** natureza é facetada (`flatShading: true` ou normais planas por face); objeto fabricado é liso com **1 chanfro fino** (`0,3–0,8% H`; enquanto a A5 não decidir o conflito com a Regra 6, usar o **chanfro útil de `0,5–0,8% H`**). Lei das quatro Obras.
- **Texto e marca reais nas peças** (ex.: capa do passaporte): permitidos como **plano vetorial** (exceção da Regra 1).
- **Pós-processamento:** proibido na aprovação de forma e cor; depois, no máximo um brilho leve à noite, se o celular aguentar.
- **Escuros:** `#0f1012` apaga as facetas (varia só `0,013` em L a 42°). Modelar a partir de grafite claro (`L ≥ 0,28`, perto de `#2a2c31`); preto e branco puros só em fresta, tela e núcleo de luz.
- **Cor dominante de cada Mini-mundo** (a marca original continua intacta na Exposição):
  - **TraceFarm:** oliva e mel.
  - **Clipes:** grafite clareado com laranja.
  - **PDE Solver Studio:** índigo, com mapa de calor na superfície.
  - **SETAC² 2026:** teal (`#008080`) e cinza (`#c0c0c0`), com o amarelo (`#f5c802`) só na marca.

### Em aberto (não assumir sem o dono)
- Hex oficial do índigo (PDE).
- Método numérico e equação real da peça do PDE.
- Calibração dos números v0 nas 5 peças da TraceFarm (A4/A5) e teto final de chamadas de desenho no celular (medir em P4 com `renderer.info`).

## 2. Regras (v0)

| # | Regra | Número v0 | Quem verifica |
|---|---|---|---|
| 1 | **Sem contorno, textura, gradiente ou transparência não declarada** (exceções: plano vetorial de texto/marca e pixel `NearestFilter` dentro de tela) | `0` `Line*`, `0` `.map`/texturas, `0` gradiente por vértice | Gate automático + revisão de código |
| 2 | **Silhueta** legível em preto na câmera do Quarto | 4 de 5 pessoas descrevem o assunto | Gate gera PNGs + captura + pessoa |
| 3 | **Natureza facetada; fabricado liso com 1 chanfro** | Natureza exige `flatShading` ou normais iguais à normal da face (`< 3°`); chanfro `0,3–0,8% H` (**chanfro útil `0,5–0,8% H`** enquanto a A5 não decidir) | Gate automático (sombreamento em natureza) + revisão de código + pessoa |
| 4 | **Ângulos e orientação entre facetas vizinhas** (coplanares `< 3°` fundem em 1 faceta) | `≤ 5%` das arestas entre `3°` e `12°`; mediana `20–45°` só em natureza; `0` fendas em peça fechada; `0` arestas com winding inconsistente e `0` cascas fechadas com volume negativo (salvo peça aberta com `DoubleSide`) | Gate automático |
| 5 | **Três tamanhos de faceta** (método abaixo) | Alvo `60/30/10%` da área em G/M/P (**AVISO** até A5); razão maior/menor `< 2,5×` é **FAIL** em natureza com `≥ 24` facetas (Erro proibido nº 1) e **AVISO** em fabricado ou `< 24` facetas | Gate automático |
| 6 | **Tamanho mínimo de detalhe** (caixa projetada na aproximação) | Identidade `≥ 2% H` (15 px / 6 px); textura `≥ 0,8% H` (6 px / 2,5 px, removível no celular); **nada `< 0,5% H`** (**chanfro útil `0,5–0,8% H`** até A5 decidir) | Gate automático (piso `0,5% H`) + revisão |
| 7 | **Paleta do Mini-mundo** em arquivo único | `5–7` famílias × `3` degraus + `1` acento + `1` luz; `≤ 24` cores-base | Gate automático |
| 8 | **Degraus do mesmo material** (OKLCH) | `ΔL 0,06–0,12` (sempre obrigatório) e `Δmatiz 6–20°` (claro → quente, escuro → frio); para croma quase zero (`< 0,01`, ex.: `#c0c0c0`), `Δmatiz` vira **AVISO** (matiz da sombra vem da luz, Regra 13) | Gate automático |
| 9 | **Variação por face** (OKLCH) | `ΔL ±0,02–0,035`, `Δmatiz ±4–8°`, `Δcroma ±0,01`, por **grupos de 2–4 faces vizinhas** (proibido por triângulo isolado) | Gate automático |
| 10 | **Contraste entre faces vizinhas visíveis** | `ΔE OKLab ≥ 0,02` (claro) e `≥ 0,015` (sombra) em `90%` das arestas do 1º plano | Gate (modelo Anexo A = AVISO) + captura na cena real |
| 11 | **Luminosidade de material** (OKLCH) | `0,28 ≤ L ≤ 0,94` (exceções declaradas: `fresta`, `tela`, `nucleo-luz`) | Gate automático |
| 12 | **Acento da Obra** perto do foco | `5–10%` dos pixels do Mini-mundo | Captura + pessoa |
| 13 | **Luz do Mini-mundo** | `1` direcional (sombra dura), `1` hemisférica, `≤ 3` locais sem sombra; sombra com matiz, `L ≥ 0,18` | Revisão de código + captura |
| 14 | **Sem pós-processamento** na aprovação | Captura oficial sempre com pós desligado | Captura + pessoa |
| 15 | **Determinismo por semente fixa** | Buffers idênticos em 2 execuções e independentes da ordem; sem `MathUtils.seededRandom` global nem `Math.random` | Gate automático |
| 16 | **Movimento** | `≤ 3` simultâneos, ciclo `≥ 4 s`, pausa em `prefers-reduced-motion` | Captura + teste de cena |
| 17 | **Cinza antes de cor** | Aprovar forma em material cinza único com a luz final antes de colorir | Captura + pessoa |
| 18 | **Ficha com autoria** por peça-chave | `≥ 1` decisão manual explícita + frase mínima (`"peça = X + Y"`) | Gate automático (presença) + pessoa (qualidade) |
| 19 | **Objeto-símbolo** | Descrito por 1 operação (dobrar, cortar, soltar), legível em 3 ângulos | Gate gera 3 silhuetas + pessoa |
| 20 | **Originalidade** | Nada reconhecível de terceiros (cena, marca, paleta assinada, banco pronto) | Revisão contra referências + pessoa |

**Método da Regra 5 (60/30/10 e razão maior/menor):** soldam-se vértices (`1e-4`), fundem-se triângulos coplanares (`< 3°` no mesmo plano) em facetas e toma-se `a_ref = percentil 95` das áreas das facetas. Classifica-se **G** (`≥ 40%` de `a_ref`), **M** (`15–40%`) e **P** (`< 15%`), somando a área de cada classe (banda v0: G `40–80%`, M `10–50%`, P `2–30%`). Na v0, a distribuição `60/30/10` gera **AVISO** até calibração em A5; já `razão maior/menor < 2,5×` reprova (**FAIL**) em peças de `natureza` com pelo menos `24` facetas (`minFacetasParaReguaFirme`) por caracterizar densidade uniforme (Erro proibido nº 1), e gera **AVISO** em peças menores ou `fabricado`.

## 3. Orçamento de triângulos e chamadas de desenho

| Peça (`ficha.tipo`) | Faixa | Peça (`ficha.tipo`) | Faixa |
|---|---|---|---|
| `pedra-p` / `pedra-g` | 8–20 / 24–60 | `construcao-pequena` | 300–900 |
| `copa-p` / `copa-g` | 20–60 / 80–160 | `maquina` (ou monitor) | 80–300 |
| `tronco` (com galhos) | 40–120 | `cabo` | 60–100 |
| `tufo` / `flor` | 4–12 / 8–16 | `agua` | 150–500 |
| `colmeia` (ou módulo) | 60–140 | `terreno` (com corte) | 800–2.000 |
| `superficie-matematica` | 288–800 | `objeto-simbolo` | 150–1.200 |
| `fumaca` (conjunto) | 100–400 | **Teto do Mini-mundo** | **≤ 20.000 tris; ≤ 25 chamadas de desenho** |

- **Degenerados:** `0` tolerados (área `≤ 1e-10` ou aresta `≤ 1e-7` reprovam). `InstancedMesh` conta como `1` chamada de desenho.
- **LOD:** no celular, mesma geometria das massas sem tufos/flores de textura (Regra 6); no Quarto, só massas e Objeto-símbolo.

## 4. Contrato da peça, ordem segura e como rodar o gate

Todo módulo de peça ESM exporta:
- `ficha`: `{ id, nome, tipo, categoria: 'natureza' | 'fabricado', fechada, alturaH, fraseMinima, decisaoManual, excecoesLuminosidade?, excecoesTransparencia?, excecoesMaterial? }`
- `paleta`: `{ familias: [{ nome, degraus: [claro, medio, escuro] }], acento?, luz?, escopo? }`
- `semente` (opcional; padrão `ficha.id`)
- `criarPeca(semente)`: função pura que retorna `THREE.Object3D` (`Mesh`, `Group` ou `InstancedMesh`) com geometria e material configurados (`flatShading: true` em natureza, ou normais iguais à normal da face).

**Ordem segura de geração (evita fendas e estado global):**
1. Criar PRNG local por peça (`criarPrng(semente)`, semente = `obra/peça/índice`). Nunca usar `Math.random()` nem `THREE.MathUtils.seededRandom()`.
2. Apagar `uv` e `normal` → garantir malha indexada/soldada (`mergeVertices`, tol `1e-4`) → aplicar deslocamentos e decisões manuais **antes** de separar vértices.
3. Chamar `toNonIndexed()` → aplicar atributo `color` igual nos 3 vértices de cada triângulo, por grupos de 2–4 faces vizinhas (`vertexColors: true`). Em `InstancedMesh`, guardar variação relativa no vértice e cor da família na instância.
4. Reunir por material (`mergeGeometries`) para conter chamadas de desenho.

**Rodar o gate (Node puro, sem navegador):**
```sh
node tools/low-poly/gate.mjs <caminho-do-modulo.mjs> [--saida <pasta>]
```
Gera `relatorio.json`, `relatorio.md` (com `PASS` / `FAIL` / `AVISO` / `HUMANO`) e 12 PNGs de silhueta em preto (`quarto` e `aproximacao` × `desktop` e `celular` × 3 ângulos). Retorna código `0` só quando há `0` `FAIL`.

## 5. Erros proibidos (não entregar peça assim)

1. Triangular tudo com a mesma densidade (esfera subdividida, grade uniforme — razão `< 2,5×` em natureza com `≥ 24` facetas reprova).
2. Ruído de cor sorteado por triângulo isolado ou gradiente dentro do triângulo.
3. Facetar objeto fabricado (liso + 1 chanfro fino, sem deslocamento aleatório) ou suavizar natureza (`flatShading: false` com normais suaves).
4. Primitiva crua sem decisão manual (cone, cubo, icosaedro sem corte/achatamento) ou faces/cascas invertidas.
5. Clichê de banco pronto (pinheiro de 3 cones, pedra cinza genérica, casinha de telhado vermelho).
6. Paleta genérica (verde/azul/marrom padrão) ou sombra em cinza neutro sem matiz na luz.
7. Contorno (`Line*`), textura fotográfica (`.map`), bloom ou pós-processamento para "salvar" a forma.
8. Espalhamento uniforme, tudo na mesma escala ou ilha flutuante fora da base da Vitrine.
9. Densidade de triângulos discrepante (`> 2×` entre peças vizinhas, salvo Objeto-símbolo).
10. Objeto que só ilustra o tema em vez da ação do projeto; animação genérica de flutuar e girar.
11. Repetir a mesma receita geométrica nas 4 Obras.

## 6. Fluxo de aprovação

1. **Cinza antes de cor:** modelar volumes e validar forma/silhueta em material cinza único com a luz final antes de aplicar paleta.
2. **Protótipo em Three.js:** montar volumes e composição na Vitrine e passar pelo gate automático (`0` FAIL).
3. **Captura → Codex:** capturar o protótipo e gerar estudo estilizado, uma peça por vez (estudo interno; nunca vai para o site).
4. **Dono aprova:** revisão visual do dono (com alvo no estudo conceitual + este guia) antes de fechar.
5. **Código e SVG finais:** implementar a peça final em código (Blender só como exceção, ADR 0002), rodar o gate e aprovar antes do merge.
