Rascunho — decisões tomadas sem entrevista; revisar com o Kayo

# Unanimidade

- **Gatilho e propósito** — Revelar dois ou mais Votos iguais destaca a Unanimidade uma vez por Rodada.
- **Movimento** — ao final da entrada da ConsensusScale, o selo aparece com um pequeno aumento de escala de 0,96 para 1. Uma faixa luminosa discreta atravessa o selo uma vez. O selo entra em 220 ms e a faixa leva 480 ms, ambos com ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. Sem escalonamento interno.
- **Interrupção** — Nova rodada ou saída cancela o efeito. Um resultado já revelado ao entrar mostra o selo estático.
- **Movimento reduzido** — selo estático desde a revelação, sem faixa luminosa.
- **Desempenho** — transform e opacidade no selo e no pseudoelemento recortado pelo próprio selo.
