# Roteiro de 5 minutos em celular real — Qualidade automática (Rodada 3)

Alvos obrigatórios (conforme `docs/decisoes-galeria.md`):
- **Redmi Note 9S (Caio)** — Chrome no Android (`60 Hz`, `dpr 2,75` / `2,625`, Adreno 618). Define os tetos, valida DPR fracionário, recuperação a `60 Hz` e janela de `400 ms`.
- **iPhone 13 (dono)** — Chrome/Safari no iOS (`60 Hz`, `dpr 3`). Valida pouso em `dpr` cheio junto da parada da câmera, nitidez da plaqueta, sombra suave parado e ausência de piscada.

> **Importante:** o tempo medido na máquina compartilhada não substitui este roteiro. Antes de rodar, o orquestrador sobe a build (`dist/`) em túnel temporário e envia o link base (`<URL>`).

---

## Passo 1 — Chegada limpa e pouso em `dpr` cheio (1 min, link `<URL>/`)
1. Abrir `<URL>/` numa aba nova (sem parâmetros, sem recarregar no meio).
2. Olhar os **4,3 s iniciais** (montagem da logo + descida no Quarto até o header terminar):
   - [ ] A logo e a descida rodam lisas em `dpr 2` constante, sem troca no meio do movimento nem piscada branca.
   - [ ] Quando a câmera e o Passaporte pousam (`4,22 s`), o `dpr` cheio (`3` no iPhone 13; `2,75` no Redmi) entra **1 quadro depois**, junto do pouso (sem estalido atrasado `~190 ms` depois da cena já parada).
   - [ ] A plaqueta da **TraceFarm** e as bordas do vidro ficam nítidas e, no **Redmi**, não há deslocamento de 1 px em DPR fracionário.
   - [ ] Deixar parado 10 s: o aparelho não esquenta nem redesenha (`0` desenhos/s).

## Passo 2 — Chegada com `?medir` e `?medir&sombra=leve` (1,5 min)
1. Abrir `<URL>/?medir` e **não tocar na tela** até o painel aparecer.
2. Conferir no painel:
   - **DPR:** `tela 3 · WebGL 3 (mov. 2)` no iPhone 13; `tela 2.75 · WebGL 2.75 (mov. 2)` no Redmi.
   - **Qualidade:** `cheio`.
   - **Sombra:** `4096×4096 · momentos: ativos`.
   - **Contexto / Shader:** `0 perdas · 0 erros de shader`.
3. Tocar em **Copiar resultado** e colar na conversa, comparando com `docs/gauntlet/celulares/resultados.md` (Redmi `32,2 fps` / pior `83,5 ms`; iPhone 13 `56 fps` / pior `77 ms`).
4. Apenas no **Redmi Note 9S**, abrir `<URL>/?medir&sombra=leve`, confirmar prioridade absoluta (`2048×2048 · momentos: desativados` mesmo parado), tocar em **Copiar resultado** e colar.

## Passo 3 — Navegação real (Q4 ligada a `sinalizarMovimento`), Obras aproximadas e recuperação a `60 Hz` (1,5 min, link `<URL>/`)
1. Tocar na **TraceFarm** para aproximar a Obra; em seguida navegar para **Clipes**, **PDE**, **SETAC²** e voltar ao Quarto (repetir com setas da barra móvel e swipe lateral):
   - [ ] Durante cada voo e troca lateral, o movimento é fluido (`dpr <= 2`); ao pousar, a Obra volta nítida em `dpr` cheio e sombra `4096` com momentos.
   - [ ] **Verificação crítica (Item 1):** mesmo se a qualidade cair para `dpr 1,5` ou `sombra-leve` (`2048`) com uma Obra aproximada ou no meio do voo, **a câmera nunca volta para a visão geral de chegada**.
   - [ ] Ao fazer uma pinça de 2 dedos no meio de um arraste ou cancelar um voo clicando em outra Obra no meio do caminho, a câmera assenta nítida em `dpr` cheio ao parar (não fica travada borrada).
2. No **Redmi Note 9S**, fazer movimentos contínuos por ~4–5 s (inclusive com pausas curtas de dedo de `0,1–0,4 s`):
   - [ ] Pausas curtas de dedo e engasgos isolados não derrubam a qualidade.
   - [ ] Sob lentidão real (`> 20 ms` sustentado por `400 ms` — `8` quadros se estiver a `50 ms`), cai para `dpr 1,5` (e `2048` só se persistir `> 28 ms` por `500 ms`) sem piscar nem fazer zigue-zague; julgar se os `400 ms` iniciais parecem rápidos o bastante.
   - [ ] Quando o aparelho voltar a rodar fluido a **`60 Hz`** (`~16,7 ms`) por `>= 2 s`, recupera 1 degrau (no máx. 1 por sessão).
   - [ ] **Ao parar:** em menos de `0,25 s` desenha `1` quadro em `dpr` cheio e **restaura a sombra suave `4096` com momentos** (sem serrilhado no pedestal branco).

## Passo 4 — Exposição (Passagem), troca de app (`visibilitychange`) e rotação (1 min, link `<URL>/`)
1. Com a **TraceFarm** aproximada, entrar na Exposição e rolar por 3–5 s (canvas 3D pausado em `0` desenhos/s).
2. Usar **Voltar** / gesto de voltar:
   - [ ] Volta à **TraceFarm** aproximada (não à visão geral) sem repetir splash, sem tela branca, nítida em `dpr` cheio e sombra `4096` + momentos.
3. Bloquear a tela / trocar de app por 3 s (inclusive logo após soltar um movimento) e voltar:
   - [ ] Retorna na mesma Obra/pose, com `dpr` cheio e sombra `4096` + momentos (nunca preso em `2048`).
4. Girar **retrato → paisagem → retrato** com uma Obra aproximada (e também no meio de um voo/arraste):
   - [ ] Mantém a Obra aproximada sem voltar à chegada, sem perda de contexto e sem deslocamento de 1 px ao voltar a retrato.

---

## O que devolver ao orquestrador
1. Texto copiado de `?medir` (Redmi Note 9S e iPhone 13) e de `?medir&sombra=leve` (Redmi).
2. Captura de tela da **TraceFarm** aproximada parada (`iPhone 13` e `Redmi Note 9S`) confirmando nitidez e penumbra suave no pedestal.
3. Resposta rápida (Sim/Não): *notou estalido de nitidez depois do pouso? a câmera pulou para a chegada em alguma troca de qualidade? pulou 1 px no Redmi ao parar? os 400 ms iniciais no Redmi incomodaram?*
