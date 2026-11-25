# Roteiro de 5 minutos em celular real — Qualidade automática

Alvos obrigatórios (conforme `docs/decisoes-galeria.md`):
- **Redmi Note 9S (Caio)** — Chrome no Android (`dpr 2,75`, Adreno 618). Define os tetos.
- **iPhone 13 (dono)** — Chrome no iOS (`dpr 3`). Valida nitidez em `dpr` cheio e ausência de piscada.

> **Importante:** o tempo medido na máquina compartilhada não substitui este roteiro. Antes de rodar, o orquestrador sobe a build (`dist/`) em túnel temporário e envia o link base (`<URL>`).

---

## Passo 1 — Chegada limpa (1 min, link `<URL>/`)
1. Abrir `<URL>/` numa aba nova (sem parâmetros, sem recarregar no meio).
2. Olhar os **4,3 s iniciais** (montagem da logo + descida no Quarto até o header terminar):
   - [ ] A logo entra sem troca de nitidez ou salto no meio da descida (`dpr 2` constante na entrada).
   - [ ] Nenhuma piscada branca ou tela transparente na passagem da splash para o Quarto nem ao parar.
3. Depois de pousar (~0,1 s após o fim do header):
   - [ ] A plaqueta da **TraceFarm** e as bordas do vidro ficam visivelmente nítidas (quadro único em `dpr` cheio: `3` no iPhone 13, `2,75` no Redmi).
   - [ ] Deixar parado 10 s: o aparelho não esquenta nem redesenha.

## Passo 2 — Chegada com `?medir` (1,5 min, link `<URL>/?medir`)
1. Abrir `<URL>/?medir` e **não tocar na tela** até o painel aparecer.
2. Conferir no painel:
   - **DPR:** `tela 3 · WebGL 3 (mov. 2)` no iPhone 13; `tela 2.75 · WebGL 2.75 (mov. 2)` no Redmi.
   - **Qualidade:** degrau exibido (ex.: `cheio`).
   - **Sombra:** `4096×4096 · momentos: ativos` (padrão; só cai para `2048` em movimento sustentado > 28 ms).
   - **Contexto / Shader:** `0 perdas · 0 erros de shader`.
3. Tocar em **Copiar resultado** e colar na conversa.
4. Comparar com `docs/gauntlet/celulares/resultados.md`:
   - **Redmi Note 9S (referência anterior sem Vitrines):** descida estava em `32,2 fps` (pior `83,5 ms`). Agora com as 4 Vitrines e `dpr 2` na descida, verificar se mantém fluidez (>= 30 fps) e sem engasgo.
   - **iPhone 13 (referência anterior):** descida estava em `56 fps` (pior `77 ms`). Verificar se sobe perto de `60 fps` e reduz pior quadro.

## Passo 3 — Comparação com sombra leve forçada (1 min, link `<URL>/?medir&sombra=leve`)
1. Abrir `<URL>/?medir&sombra=leve` apenas no **Redmi Note 9S**.
2. Confirmar que o parâmetro continua tendo prioridade: painel mostra `Sombra leve (2048 · sem momentos)` e `2048×2048 · momentos: desativados`.
3. Tocar em **Copiar resultado** e colar.

## Passo 4 — Rotas e pausa da Exposição (1 min, link `<URL>/`)
1. Em `<URL>/`, entrar na Obra **TraceFarm** (pelo Menu de Obras ou link da lista).
2. Rolar a Exposição por 3–5 s: verificar rolagem suave (canvas 3D pausado em `0` desenhos/s).
3. Usar o botão **Voltar** do navegador / gesto de voltar:
   - [ ] Volta ao Quarto sem repetir a splash, sem tela branca e com a plaqueta nítida em `dpr` cheio.
4. Repetir ida e volta 1 vez e girar a tela (retrato → paisagem → retrato):
   - [ ] Sem perda de contexto, sem linhas mais grossas/finas que o normal.

## Passo 5 — Movimento contínuo após Q4 (0,5 min, quando Q4 estiver junta)
1. Arrastar a câmera / viajar entre Vitrines continuamente por ~3 s no Redmi Note 9S:
   - [ ] Durante o arraste não pisca, não pula câmera e a espessura das linhas permanece estável.
   - [ ] Se os quadros passarem de `20 ms`, cai suavemente para `dpr 1,5` sem zigue-zague; ao soltar o dedo, em menos de `0,25 s` desenha 1 quadro nítido em `dpr` cheio e para.

---

## O que devolver ao orquestrador
1. Texto copiado de `?medir` (Redmi Note 9S e iPhone 13) e de `?medir&sombra=leve` (Redmi).
2. Captura de tela do Quarto parado na TraceFarm (`390×844 dpr 3` no iPhone 13) confirmando plaqueta nítida.
3. Resposta rápida (Sim/Não): *piscou? mudou resolução no meio da entrada? tela branca ao voltar da Obra?*
