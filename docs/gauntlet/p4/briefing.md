# P4: carga com quatro Mini-mundos densos (protótipo descartável)

Você é o construtor da P4. Trabalhe só nesta worktree (nasceu da branch da Q1 com a `main` mergeada). Nunca faça push. Protótipo **descartável**: a resposta é um número, não uma arte. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/plano-galeria.md`: "Metas"
2. `docs/decisoes-galeria.md`: "Celulares de teste", "P2 aprovada"
3. `docs/guia-low-poly.md`, seção 3
4. `src/scripts/palco/` e `src/scripts/quarto/` (Q1) e `git show GUSTAVOHOOO/galeria-p2-composicoes:src/scripts/prototipo-p2/composicoes.ts` (posições da composição C)

## A pergunta
O teto de **20 mil triângulos e 25 chamadas por Mini-mundo**, com 4 no Quarto real, dá 30 fps no Redmi Note 9S e 60 no iPhone 13? Se não, qual teto dá, e o que pesa: triângulos, chamadas, vidro, a sombra do Quarto (4-MSM e mapa 4096) ou o dpr? Você não tem os aparelhos: prepare um teste que o dono, que não é técnico, faça em 3 minutos.

## O que construir
- `/prototipo-p4/`: o Quarto da Q1 (módulos de produção, sem alterá-los) com 4 Vitrines na composição C, cada uma com vidro de 5 painéis, sombra projetada e um Mini-mundo falso denso, facetado e determinístico: terreno, massas, peças repetidas e um Objeto-símbolo. Triângulos e chamadas ajustáveis por parâmetro, com a mesma distribuição que um mundo real (poucas malhas grandes, várias médias, instâncias).
- `/prototipo-p4/teste/`: página do dono. Letra grande, um botão "Começar", cerca de 2 min e meio, aviso de "não mexa no celular". Escada automática, um fator por vez sobre a base: só a sala; 4 mundos a 5, 10, 20 e 40 mil triângulos; 10, 25 e 50 chamadas; vidro sim e não; sombra 4096 com momentos, 2048 sem momentos, sem sombra; dpr 1, 1,5, 2 e 3; pose parada e câmera andando (a aproximação do visitante), um mundo animado e os outros pausados. No fim repete o primeiro degrau, para achar perda por calor.
- **Medida que não se engana com o vsync:** além do tempo entre quadros (média, p95, pior, engasgos acima de 50 ms), meça a folga desenhando a cena N vezes no mesmo quadro até passar de 33 ms, e sincronize com `readPixels` de 1 px ou `fenceSync`; use `EXT_disjoint_timer_query_webgl2` quando existir. Diga no estado.md o que cada número garante e o que não garante.
- Resultado em português: verde ou vermelho por linha, "o que pesou mais", GPU, memória, perdas de contexto; botão "Copiar resultado" e uma imagem simples para print. Funciona se a aba for para segundo plano no meio (recomeça o degrau).

## Gate (`tools/gauntlet/p4-rodada.mjs`, porta 4412, build de produção)
Cada cenário desenha os triângulos e as chamadas que diz (`renderer.info`, erro até 2%), duas execuções com buffers idênticos, a escada inteira roda sozinha em Chromium 390x844 dpr 2,75 com CPU 4x, 0 erros de console e de contexto, memória estável, resultado copiado legível. Sabote (triângulos declarados e não desenhados; sombra não trocada) e mostre os FAIL. Os fps do computador não valem como resposta: diga isso.

## Entrega
`docs/gauntlet/p4/estado.md` (até 80 linhas), prints do roteiro e da cena em 390x844 e 1440x900 em `docs/gauntlet/p4/rodada-1/` (até 4 MB). Check e build com 0 erros.

## Limites
Só `src/pages/prototipo-p4/`, `src/scripts/prototipo-p4/`, `tools/gauntlet/p4-rodada.mjs`, `docs/gauntlet/p4/`. Sem dependência nova. Não abra túnel: quem abre é o orquestrador. Máquina compartilhada com outros workers: 1 servidor, 1 navegador, derrube tudo no fim (pelo PID da porta, nunca `taskkill` por nome). Instale antes: `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%. Commit em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; o que o teste no aparelho vai responder; duração do roteiro; as 3 maiores fraquezas da medida.
