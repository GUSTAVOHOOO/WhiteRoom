# Guia low-poly v1 — Resumo para aprovação do dono

As cinco peças da TraceFarm passaram na crítica (8,8/10), mas quatro delas ainda falhavam no validador automático v0 por limites provisórios do guia. Esta proposta (v1) ajusta **só** esses pontos com exceções estreitas — **nada foi afrouxado no geral** e tudo que o v0 pegava de errado (esfera lisa, preto puro, ruído, fenda, versões reprovadas) continua reprovando.

## O que muda no v1 (e por quê)

1. **Chanfro único em fabricados (`0,50–0,80% H`):** fecha o conflito do v0 (`0,3%` vs mínimo `0,5%`). *Exemplo:* Casa, Colmeia e Passaporte já usam `0,50–0,58% H`; os marcos antigos (`0,16–0,30%`) serão corrigidos na fase 4.
2. **Tipo `arvore` (`180–420` triângulos) + dobra orgânica (`≤ 20%` entre `3°–12°`, mediana `25–45°`):** o v0 não tinha o tipo árvore inteira e barrava transições suaves do tronco torcido. *Exemplo:* o Ipê (`340` tris, `17,7%`, mediana `37,3°`) passa; esfera subdividida (`>90%`) e pedra antiga `5351062` (`58°`) seguem reprovando.
3. **Cor oficial de luz (`#FFF4D2`) reconhecida pelo validador (até `10%` da área):** corrige um bug do v0 que ignorava a própria cor de luz da paleta. *Exemplo:* janela da Casa (`2,5%`) e texto creme do Passaporte (`0,23%`) passam; pintar a peça inteira de claro reprova.
4. **Exceção `parede-caiada` (`L ≤ 0,955`, só construções):** permite o reboco claro `#F2EEE4` (`L = 0,9495`) que você pediu na Casa do Mel, sem liberar branco puro `#FFFFFF` (`L = 1,0`).
5. **Exceção `fenda-escura` (mesma família, `L ≥ 0,28`, até `5%` da área):** permite escurecer o marrom da paleta no alvado da Colmeia (`#4a2c1d`, `0,38%` da área) sem usar preto puro nem cor fora da paleta.
6. **Teto da `colmeia` / objeto médio chanfrado (`60–280` triângulos):** o teto v0 (`140`) era menor que o mínimo fechado para cavalete + caixas chanfradas + puxador. *Exemplo:* a Colmeia fecha em `256` tris (1 chamada para as 5 instâncias).
7. **Classe `objeto-simbolo` com texto vetorial (`≤ 6.000` tris de perto, `≤ 1.200` de longe, `≤ 3` chamadas, `≤ 8%` em `3–12°`, letra `≥ 0,08% H`):** acomoda o relevo real da capa do Passaporte (`5.260` / `1.192` tris, `3` chamadas, `0,10% H`) mantendo a Vitrine inteira dentro do teto (`11.040 / 20.000` tris e `21 / 25` chamadas). Sem texto vetorial, o teto segue `1.200` tris.

## Verificação
- **5/5 peças da TraceFarm:** PASS no gate v1 e **32/32 PASS** no gate unificado da Vitrine.
- **Sabotagens:** todas as 11 do v0, as 13 novas (logo depois de cada novo limite) e as versões reprovadas (`f5d1e51`, `d2accf6`, pedra `5351062`) continuam **FAIL**.

**Decisão:** você aprova o guia v1 com estes números para valer nas próximas fases?
