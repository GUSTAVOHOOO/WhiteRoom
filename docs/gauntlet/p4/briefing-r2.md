# P4, rodada 2: a base fria estraga a comparação

Veja `rodada-1/roteiro-resultado-390x844.png`: a "Base (início frio)" deu 38 fps e 19,3 ms por cena; a mesma base no fim deu 86 fps e 10,5 ms. O veredito ("vermelho, não chegou em 30 fps com 20k") e todo o "O que pesou mais" usam a fria, e por isso se contradizem com "30 fps até 40 mil triângulos". No celular isso daria a resposta errada.

## Conserte
1. **Aquecimento sem nota:** antes de medir, desenhe todas as variantes (com e sem sombra, 2048, 4096, com e sem vidro, mundos, dpr) e espere a compilação e o ritmo estabilizarem (por exemplo, três janelas seguidas de 0,5 s com variação de até 10%, com teto de 12 s). Mostre "Aquecendo".
2. **Base repetida:** a base é medida no começo (já quente), a cada 4 degraus e no fim. Cada fator é comparado com a **interpolação das duas bases vizinhas**. O veredito usa a mediana das bases. Mostre a dispersão das bases; se passar de 15%, o cartão diz "medida instável" em amarelo, em vez de verde ou vermelho.
3. **Calor** é a última base contra a primeira base quente.
4. **Coerência:** o teto informado é monotônico (se 20k reprova, 40k não pode ser o teto); quando os dados não forem monotônicos, diga isso. Nada de "60 fps até abaixo de 5 mil": escreva "nem com 5 mil chegou a 60 fps".
5. O total continua até cerca de 3 min; se precisar, encurte cada degrau e diga a duração.
6. O texto para copiar leva os números crus de todas as bases e degraus em linhas curtas (cabe no WhatsApp).

## Gate
Acrescente: 3 execuções seguidas em CPU 4x dão o **mesmo veredito**, e a mesma ordem nos dois fatores que mais pesam; a dispersão das bases aparece. Sabotagem: pule o aquecimento e mostre o FAIL (primeira base contra a mediana). A máquina está carregada com outros workers: se a instabilidade vier daí, o cartão tem de mostrar "instável", e isso conta como certo.

Regrave os prints em `docs/gauntlet/p4/rodada-2/`, atualize o estado.md, commit. Porta 4412, 1 navegador, derrube tudo no fim. Nunca faça push. worker_done: hash, tabela, duração, dispersão das bases nas 3 execuções.
