# Roteiro de 5 minutos em celular real — Qualidade automática (Rodada 2)

Alvos obrigatórios (conforme `docs/decisoes-galeria.md`):
- **Redmi Note 9S (Caio)** — Chrome no Android (`dpr 2,75` / `2,625`, Adreno 618). Define os tetos e valida DPR fracionário.
- **iPhone 13 (dono)** — Chrome/Safari no iOS (`dpr 3`). Valida nitidez em `dpr` cheio, sombra suave parado e ausência de piscada.

> **Importante:** o tempo medido na máquina compartilhada não substitui este roteiro. Antes de rodar, o orquestrador sobe a build (`dist/`) em túnel temporário e envia o link base (`<URL>`).

---

## Passo 1 — Chegada limpa (1 min, link `<URL>/`)
1. Abrir `<URL>/` numa aba nova (sem parâmetros, sem recarregar no meio).
2. Olhar os **4,3 s iniciais** (montagem da logo + descida no Quarto até o header terminar):
   - [ ] A logo entra sem troca de nitidez ou salto no meio da descida (`dpr 2` constante na entrada).
   - [ ] Nenhuma piscada branca ou tela transparente na passagem da splash para o Quarto nem ao parar.
3. Depois de pousar (~0,07 s após o fim do header, 1 quadro único em `dpr` cheio):
   - [ ] A plaqueta da **TraceFarm** e as bordas do vidro ficam nítidas (`dpr 3` no iPhone 13; `2,75` no Redmi).
   - [ ] No **Redmi**, não há deslocamento de 1 px na cena nem nas linhas ao pousar em DPR fracionário.
   - [ ] Deixar parado 10 s: o aparelho não esquenta nem redesenha (`0` desenhos/s).

## Passo 2 — Chegada com `?medir` (1,5 min, link `<URL>/?medir`)
1. Abrir `<URL>/?medir` e **não tocar na tela** até o painel aparecer.
2. Conferir no painel:
   - **DPR:** `tela 3 · WebGL 3 (mov. 2)` no iPhone 13; `tela 2.75 · WebGL 2.75 (mov. 2)` no Redmi.
   - **Qualidade:** degrau exibido (`cheio`).
   - **Sombra:** `4096×4096 · momentos: ativos`.
   - **Contexto / Shader:** `0 perdas · 0 erros de shader`.
3. Tocar em **Copiar resultado** e colar na conversa.
4. Comparar com `docs/gauntlet/celulares/resultados.md`:
   - **Redmi Note 9S (referência anterior sem Vitrines):** descida estava em `32,2 fps` (pior `83,5 ms`). Com as 4 Vitrines e `dpr 2` na descida, verificar fluidez (`>= 30 fps`) e ausência de engasgo.
   - **iPhone 13 (referência anterior):** descida estava em `56 fps` (pior `77 ms`). Verificar ganho próximo a `60 fps` e redução do pior quadro.

## Passo 3 — Comparação com sombra leve forçada (0,5 min, link `<URL>/?medir&sombra=leve`)
1. Abrir `<URL>/?medir&sombra=leve` apenas no **Redmi Note 9S**.
2. Confirmar que o parâmetro mantém prioridade absoluta mesmo parado: painel mostra `Sombra leve (2048 · sem momentos)` e `2048×2048 · momentos: desativados`.
3. Tocar em **Copiar resultado** e colar.

## Passo 4 — Rotas, pausa da Exposição e rotação (1 min, link `<URL>/`)
1. Em `<URL>/`, entrar na Obra **TraceFarm** (pela navegação do Quarto ou menu).
2. Rolar a Exposição por 3–5 s: verificar rolagem suave (canvas 3D pausado em `0` desenhos/s).
3. Usar o botão **Voltar** / gesto de voltar:
   - [ ] Volta ao Quarto sem repetir a splash, sem tela branca, parado em `dpr` cheio e sombra suave (`4096` + momentos).
4. Girar o aparelho (**retrato → paisagem → retrato**):
   - [ ] Em paisagem (`celular deitado`), o modo adaptativo segue ativo, sem perda de contexto nem deslocamento de 1 px ao voltar a retrato.

## Passo 5 — Movimento contínuo após ligação Q4 → `sinalizarMovimento` (1 min)
*(Executar assim que `navegacao/index.ts` chamar `quarto.sinalizarMovimento(true/false)` na integração final.)*
1. Arrastar a câmera / viajar entre Vitrines continuamente por ~4 s no **Redmi Note 9S**, fazendo pausas curtas de dedo (`~0,1–0,4 s`) no meio do arraste:
   - [ ] Pausas de dedo e engasgos isolados não derrubam a qualidade.
   - [ ] Se houver lentidão sustentada (`> 20 ms`), cai suavemente para `dpr 1,5` (e `2048` só se persistir `> 28 ms`), sem piscar nem fazer zigue-zague.
   - [ ] Se ficar fluido de novo por `>= 2 s` durante o arraste, recupera 1 degrau (no máx. 1 por sessão).
   - [ ] **Ao soltar o dedo e parar:** em menos de `0,25 s` desenha `1` quadro em `dpr` cheio **e restaura a sombra suave `4096` com momentos** (sem serrilhado na sombra do pedestal branco), parando em `0` desenhos/s.
2. Girar a tela no meio de um arraste e soltar:
   - [ ] Não trava em `dpr` reduzido nem com sombra `2048` depois de parar.

---

## O que devolver ao orquestrador
1. Texto copiado de `?medir` (Redmi Note 9S e iPhone 13) e de `?medir&sombra=leve` (Redmi).
2. Captura de tela do Quarto parado na TraceFarm (`iPhone 13` e `Redmi Note 9S`) confirmando plaqueta nítida e penumbra suave no pedestal.
3. Resposta rápida (Sim/Não): *piscou? pulou 1 px no Redmi ao parar? sombra ficou serrilhada no pedestal ao parar? mudou resolução no meio da entrada?*
