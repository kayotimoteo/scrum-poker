Rascunho — decisões tomadas sem entrevista; revisar com o Kayo

# Revelar

- **Gatilho e propósito** — quando o snapshot da Rodada aberta passa a revelado, as cartas viram para associar cada Voto ao Votante antes de destacar o resultado agregado.
- **Movimento** — as cartas com Voto giram 180° no eixo Y em 200 ms, na ordem da grade. O escalonamento é de 35 ms para as primeiras oito cartas. As demais viram junto da oitava. As métricas entram após a última carta, e a ConsensusScale entra 40 ms depois. Cada entrada sobe 6 px e ganha opacidade em 180 ms. Todos os movimentos usam ease-out `cubic-bezier(0.23, 1, 0.32, 1)`.
- **Interrupção** — Nova rodada cancela a sequência e abre a votação imediatamente. Quem entra com o resultado já revelado vê o estado final. Atualizações na mesma Rodada não reiniciam a sequência.
- **Movimento reduzido** — cartas, métricas e escala aparecem imediatamente.
- **Desempenho** — as faces ocupam a mesma célula e só transform e opacidade são interpolados. O limite de atraso mantém o resultado rápido em Salas grandes.
