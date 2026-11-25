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

## Redmi Note 9S (Caio), Chrome 157, Adreno 618, canvas 1080x2013 (dpr 2,75)
| Chegada da Q2 (sala vazia) | Montagem | Descida |
|---|---|---|
| Padrão (4096 + momentos) | 58,7 fps, pior 33,5 ms | **32,2 fps**, pior 83,5 ms |
| Sombra leve (2048 sem momentos) | 56,8 fps, pior 50,3 ms | **38,6 fps**, pior 83,5 ms |

0 perdas de contexto e 0 erros de shader nas duas.

### P4, carga com 4 Mini-mundos (111 s)
Veredito: amarelo, medida instável (dispersão 37,7%; calor +7,8%, estável). Tetos pelo teste: 30 fps até 10 mil triângulos (não monotônico); 60 fps em nenhum.

| Degrau | ms por cena | fps | p95 (ms) |
|---|---|---|---|
| Base 1 / 2 / 3 / 4 / 5 | 40,5 / 28,4 / 40,0 / 40,6 / 43,6 | 42,3 / 41,6 / 42,5 / 42,8 / 42,9 | 33,5 |
| Só o Quarto | 27,9 | 41,8 | 33,5 |
| 5 mil / 10 mil / 40 mil triângulos por mundo | 30,9 / 28,6 / 31,6 | 43,2 / 42,5 / 34,9 | 33,5 |
| 10 / 50 chamadas | 29,6 / 47,5 | 41,9 / 42,7 | 33,5 |
| Sem vidro | 41,3 | 42,5 | 33,5 |
| Sombra 2048 / **sem sombra** | 37,2 / 16,9 | 42,8 / **59,9** | 33,5 / 16,8 |
| **dpr 1 / 1,5** / 3 | 35,7 / 33,3 / 73,4 | **59,9 / 59,9** / 22,4 | 16,8 / 16,8 / 50,2 |
| Câmera andando | 43,8 | 44,6 | 33,5 |

### P3, rotas: roteiro guiado APROVADO, 6 de 6
Abrir, entrar na TraceFarm, gesto de voltar, cliques rápidos, tela bloqueada, girar e desvirar: mesmo contexto WebGL do começo ao fim, 0 perdas, pior quadro 66,9 ms, splash não repetiu (tela oculta 1 vez, 6 rotações). Ninguém olhou se o canvas ficou branco: conferir na versão final.

## Leitura e proposta (quinto orquestrador)
- **Pixels e sombra mandam; triângulo, chamada e vidro quase não pesam.** O Redmi faz 60 fps com dpr 1,5 e 42 no dpr da base. Só a sala vazia já custa 28 dos 30 a 40 ms.
- **Teto do Mini-mundo:** manter 20 mil triângulos e 25 chamadas (a 40 mil o fps cai 18%).
- **Qualidade adaptativa, em vez de um padrão pior para todos:** em movimento, dpr limitado (2 e, se os quadros passarem de 20 ms, 1,5); parado, um quadro só em dpr cheio, que não custa fps. A sombra leve rendeu só 20% e não mexe no pior quadro: fica como último degrau, não como padrão.
- A chegada do Redmi passa a meta de 30 fps por pouco e **sem Vitrines**: a qualidade adaptativa é obrigatória antes de lançar, e a home com Vitrines tem de ser medida de novo nele.
- P3 libera a Q5.
