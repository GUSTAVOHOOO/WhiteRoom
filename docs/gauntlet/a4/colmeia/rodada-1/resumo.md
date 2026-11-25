# Resumo do Gate A4 Colmeia — Rodada 1

Veredito: **PASS** · Triângulos: **252** · Draw calls: **1** · Tamanho: **0.56 MB** (limite 3 MB).

| Critério | Status | Medido |
|---|---|---|
| astro check (0 erros) | **PASS** | exit 0 |
| astro build (0 erros) | **PASS** | exit 0 |
| Regras de código na fonte .ts | **PASS** | 0 violações |
| tools/low-poly/gate.mjs (v0; exceção medida só em tris > 140) | **PASS** | 12 PASS, 1 FAIL (triangulos-e-desenho) |
| Altura (13,0% H) e caixa (10,2×13,0×12,0% H) <= 0,5% | **PASS** | L=10.20% (err 0.00%), A=13.00% (err 0.00%), P=12.00% (err 0.00%) |
| Tampa estritamente plana (nunca inclinada) | **PASS** | ang max=0°, Δy=0.000% H |
| Proporção ninho/melgueira (4,0% vs 2,5% H ≈ 1,60:1) | **PASS** | ninho=3.97% H, melg=2.47% H (1.607:1) |
| Topologia fechada (0 fendas, 0 invertidas, 0 degenerados) | **PASS** | 252 tris, 1 call, 0 bordas/inv/degen |
| Determinismo (2 execuções Node + 2 recargas Web idênticas) | **PASS** | hash=1b730078d4769486, diffWeb=0px |
| Vitrine: 5 colmeias assentadas, dentro do vidro e 0 interpenetrações | **PASS** | 5/5 encaixe, 0 interpenetrações |
| Regressão de cor vs A3 fora da máscara das colmeias/sombras | **PASS** | aproximacao-cor: μ=0.0003/p99=0.0082; aproximacao-cinza: μ=0.0005/p99=0.0102; perto-cor: μ=0.0007/p99=0.0117; perto-cinza: μ=0.0009/p99=0.0133 |
| Sabotagem 1: tampa inclinada reprova no gate | **PASS** | FAIL detectado (ang=8.246°, errAltura=12.3%) |
| Sabotagem 2: ninho e melgueira da mesma altura reprova no gate | **PASS** | FAIL detectado (razão=1:1) |
| Console limpo (0 erros, 0 avisos) | **PASS** | 0 erros, 0 avisos |
| Tamanho total da rodada <= 3 MB | **PASS** | 0.56 MB |
