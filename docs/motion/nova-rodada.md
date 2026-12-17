Rascunho — decisões tomadas sem entrevista; revisar com o Kayo

# Nova rodada

- **Gatilho e propósito** — a troca do identificador da Rodada reabre a votação, inclusive ao trocar o Baralho.
- **Movimento** — os indicadores da grade e o progresso no celular reaparecem a partir de 4 px abaixo e opacidade 0,65. A entrada dura 160 ms com ease-out `cubic-bezier(0.23, 1, 0.32, 1)`, sem escalonamento. O resultado sai imediatamente.
- **Interrupção** — uma nova transição descarta o efeito anterior. A pessoa pode votar assim que a Rodada abre.
- **Movimento reduzido** — indicadores e progresso atualizados imediatamente.
- **Desempenho** — apenas transform e opacidade em regiões sem controles interativos.
