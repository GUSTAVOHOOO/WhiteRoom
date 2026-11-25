# Crítica — Q5 (Rodada 1, 2026-11-25)

Nota: **6/10** (reprovado).

- Pico real da página na ida-0: 108,2 ms no gate (desktop, 4x), 79,27 ms no trace isolado, contra 12,0 ms na ida-1. 60,63 ms em Layout: 6 chamadas `InlineNode::ShapeTextIncludingFirstLine` na `ExposicaoCasca` e no `#wr-anuncio`, na primeira pintura. Não é a máquina nem o `scrollbar-gutter`.
- `/?quarto=parado`: voltar de `/obras/tracefarm/` acerta `mudaModoEspecialQuery` e pula `evento.intercept()`; vira traverse no mesmo documento sem reload: a URL muda e a Exposição fica presa, palco pausado, sem `wr:navegacao-fim`. Foi isso que travou o script por 20 min (não há laço na página). O `estado.md` diz que houve reload: está errado.
- `garantirERetomarQuarto` depois do `await` não checa aborto (`encerrarAbortado` pula a restauração se `seq != navegacaoSeq`). `pageshow` persisted não cancela a Passagem em curso.
- Na integração com a Q4, o `replaceWith(<main>)` desanexa o `<ul data-quarto-obras>` em que o `teclado.ts` da Q4 escuta.
- Gate: as 4 sabotagens são tautologias ou mocks (a 3 devolve literalmente `true`); bfcache e aba oculta são disparados artificialmente; a rotação volta a `1440x900` antes do `goBack`; `__wrIniciarJanela` zera `__wrUltimoRaf` e ignora o primeiro delta.
- `q1` bloqueado por falta de `%TEMP%/wr-p1-ref-capturas/resumo.json`, igual na base; `q3` 11/12 igual à base; `t6` mesmas 2 falhas da base.
- Também: `redimensionamentoPendente` escrito e nunca lido em `palco.ts` (hint ts 6133): redimensionar durante a pausa se perde?
