# Teste em celular real (2026-11-25)

Site de teste: main + Q2 (`c6857de`) + P3 + P4, por túnel temporário. Resultados colados pelo dono.

## iPhone 13 (dono), Chrome no iOS
| Teste | Montagem | Descida | Observação |
|---|---|---|---|
| Chegada padrão (4096 + momentos) | 59,9 fps, pior 22 ms (155 quadros) | 56 fps, pior 77 ms (100 quadros) | dpr 3, canvas 1170x1998, 0 perdas de contexto, 0 erros de shader |

### P4, carga com 4 Mini-mundos (102 s, 390x666, dpr da tela 3)
Veredito do próprio teste: amarelo, medida instável (dispersão das bases 46,1%, calor +38,2% da base 1 para a 5). O fps não caiu em nenhum degrau.

| Degrau | ms por cena | fps | p95 (ms) |
|---|---|---|---|
| Base 1 / 2 / 3 / 4 / 5 | 3,2 / 2,9 / 3,3 / 3,2 / 4,4 | 59,9 | 17,0 |
| Só o Quarto | 1,5 | 59,9 | 17,0 |
| 5 mil / 10 mil / 40 mil triângulos por mundo | 2,7 / 2,9 / 3,0 | 59,9 | 17,0 |
| 10 / 50 chamadas | 3,0 / 2,8 | 60,0 / 59,9 | 17,0 |
| Sem vidro | 3,0 | 59,9 | 17,0 |
| Sombra 2048 / sem sombra | 2,9 / 2,3 | 59,9 | 17,0 |
| dpr 1 / 1,5 / 3 | 1,6 / 1,7 / 8,0 | 59,9 | 17,0 / 17,0 / 18,0 |
| Câmera andando | 3,5 | 59,9 | 17,0 |

0 perdas de contexto; memória e relógio da GPU indisponíveis no iOS. Leitura: no iPhone 13, triângulos, chamadas e vidro quase não pesam; o que pesa é a resolução (dpr 3 custa 5 vezes o dpr 1). Quem decide os tetos é o Redmi.

### P3, rotas: só o modo automático até agora
APROVADO: 20 de 20 idas e voltas, mesmo contexto WebGL do começo ao fim, 0 perdas, pior quadro 46 ms, 0 quadros acima de 100 ms, splash não repetiu. Navigation API nativa, Chrome no iOS. Não cobre (eventos zerados): bfcache, aba oculta, rotação e o gesto de voltar. O roteiro guiado e a pergunta da tela branca faltam.

## Redmi Note 9S (Caio)
Ainda sem resultado.
