# Roteiro de 5 minutos no celular — Qualidade automática (Rodada 4)

Aparelhos de teste:
- **iPhone 13** (Chrome/Safari, tela 60 Hz, `dpr 3`).
- **Redmi Note 9S** (Chrome no Android, tela 60 Hz, `dpr 2,75` / `2,625`).

> Antes de começar, o orquestrador envia o link de teste (`<URL>`) apontando para a build pronta.

---

## 1. Abrir o site limpo — 1 minuto (`<URL>/`)
1. Abra `<URL>/` em uma aba nova, sem tocar na tela durante a abertura.
2. Observe os **4,3 segundos iniciais** (logo se montando e descida até o Quarto):
   - [ ] A abertura passa lisa, sem engasgar nem piscar branco.
   - [ ] Assim que a câmera para (~4,2 s), a plaqueta da **TraceFarm** e o vidro já ficam nítidos junto do pouso (sem aquele estalido de nitidez atrasado depois de parado).
   - [ ] No **Redmi**, a imagem não treme nem desloca 1 px quando fica nítida.
   - [ ] Deixe parado por 10 s: o celular não esquenta nem fica redesenhando à toa.

## 2. Medir FPS com `?medir` — 1 minuto (`<URL>/?medir`)
1. Abra `<URL>/?medir` e espere o painel aparecer sem mexer na tela.
2. Confira no painel:
   - **Qualidade:** `cheio`.
   - **Sombra:** `4096×4096 · momentos: ativos`.
   - **Contexto / Shader:** `0 perdas · 0 erros de shader`.
3. Toque em **Copiar resultado** e mande na conversa para comparar com o teste anterior (Redmi `32,2 fps`, iPhone 13 `56 fps`).
4. Só no **Redmi**, abra também `<URL>/?medir&sombra=leve`, toque em **Copiar resultado** e mande na conversa (deve mostrar `2048×2048 · momentos: desativados` mesmo parado).

## 3. Navegar pelas 4 Obras (`TraceFarm`, `Clipes`, `PDE`, `SETAC²`) — 2 minutos (`<URL>/`)
1. Volte para `<URL>/`. Toque nas setas da barra inferior, deslize de lado com o dedo (swipe) e arraste a cena soltando o dedo:
   - [ ] **Sem cauda borrada:** assim que a cena parece parada depois de deslizar, tocar na seta ou soltar o arraste, o texto e o vidro ficam nítidos na hora — não ficam borrados por meio segundo esperando terminar.
2. Toque na **TraceFarm** para aproximar, passe para **Clipes**, **PDE**, **SETAC²** e volte ao Quarto:
   - [ ] Em cada voo e troca lateral, o movimento fica fluido e, ao pousar, a Obra volta nítida com sombra macia.
3. No **Redmi Note 9S**, mexa o dedo continuamente por 4–5 segundos (inclusive em movimentos repetidos):
   - [ ] Se a qualidade cair para manter o movimento liso, a câmera **nunca** volta sozinha para a entrada do Quarto.
   - [ ] Durante o movimento, a imagem **não** fica alternando entre nítida e borrada (em movimento a qualidade só desce; só tenta subir 1 degrau no começo de um novo gesto depois de 3 gestos seguidos lisos, no máximo uma vez por visita).
   - [ ] Repare se os ~0,4 s iniciais antes da primeira queda incomodam no Redmi.

## 4. Entrar na Obra, girar o celular e trocar de app — 1 minuto (`<URL>/`)
1. Com a **TraceFarm** aproximada, entre na página dela e role por 3–5 segundos.
2. Volte para o Quarto pelo botão Voltar (ou gesto de voltar):
   - [ ] Volta direto na **TraceFarm** aproximada (não na entrada), sem repetir a abertura da logo e sem tela branca.
3. Bloqueie a tela ou troque de app por 3 segundos e volte:
   - [ ] Volta na mesma Obra, nítida e com sombra macia no pedestal branco.
4. Gire o celular **em pé → deitado → em pé**:
   - [ ] Continua na mesma Obra, nítida, sem pular para a entrada e sem deslocamento de 1 px ao voltar em pé.

---

## O que responder ao final
1. Cole os textos de **Copiar resultado** (`?medir` nos dois celulares e `?medir&sombra=leve` no Redmi).
2. Mande uma captura da **TraceFarm** parada no iPhone 13 e no Redmi Note 9S.
3. Responda rapidinho (Sim/Não):
   - *Ficou borrado depois que a cena já parecia parada ao deslizar ou arrastar?*
   - *Piscou ou ficou trocando de nitidez durante o movimento no Redmi?*
   - *A câmera voltou para a entrada em algum momento?*
   - *Os 0,4 s iniciais antes da queda incomodaram no Redmi?*
