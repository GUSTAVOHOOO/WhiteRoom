# Q8 — Crítica da Rodada 2 (FAIL 8,0)

FAIL (8,0/10; PASS exige >=8,5 sem falha óbvia ao dono). Auditou a71304d..a7e307b, simulou merge com 6a9af92, rodou q8-rodada.mjs 2 e bateria própria em 6 viewports (1440x900, 1103x848, 390x844 dpr3, 844x390 dpr3, 720x450, 320x568). A versão simples em HTML é digna da galeria e AlternadorModo.astro é ponto único fácil de mover.

Falhas:
1. [Grave] AlternadorModo está só em index.astro:21 fora de `<main id=wr-conteudo>`, e roteador.ts:508 só troca `<main>`: entrando direto (ou reload) em `/obras/tracefarm/`, `/contato/` ou `/404/` e voltando ao Quarto (Voltar/logo/Esc), `[data-btn-modo-simples]` não existe no DOM (`btnSimplesNoDom=false`).
2. [UX celular] global.css:380-382 esconde `.wr-btn-simples` em `<=639,98px` com Obra aproximada; em 390x844 há 0 px2 de colisão no topo esq. (y=65..109 vs minY>=111), e em 320x568 fica texto solto sobre a aresta da sala.
3. [Menor] navegacao/index.ts:317-329,360-369,412-419: `voltarAoQuarto(false)` com histórico e `ehReduzido()` completa o fade (~220 ms) sem resolver `pendPop` (de 4ea7185); `modo-simples.ts:86-92` tira `?simples=1` antes de baixar `modo-quarto`.

Falhas antigas corrigidas na causa: reduzido ao vivo OK; WebGL perdido/?simples/rede OK; contraste 7,72:1 e print OK.
Gate q8-rodada.mjs 2: PASS 9/9 (controle 4ea7185 reprova 5/5, 7/7 sabotagens reais, 0 erros de console).
Merge (`git merge-tree a7e307b 6a9af92`): `navegacao/index.ts` auto-mescla; 2 conflitos em `index.astro` e `navbar.ts` (6a9af92 remove FraseInicial/IDIOMAS_DISPONIVEIS).
Bytes: +1.897 B gz 3D vs 4ea7185 (<=2.000 B).
Sem conferir: q6-rodada.mjs, integra-rodada.mjs e celulares físicos.
