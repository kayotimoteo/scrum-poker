Rascunho — decisões tomadas sem entrevista; revisar com o Kayo

# Votar

- **Gatilho e propósito** — escolher outra carta por clique ou atalho destaca a tecla imediatamente e confirma o Voto no próprio tile. O servidor continua sendo a fonte do Voto confirmado.
- **Movimento** — a tecla selecionada sobe até 4 px e assenta em 120 ms com ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. O indicador do próprio tile ou da própria linha entra de 2 px abaixo, com opacidade de 0,65 a 1, em 120 ms. Sem escalonamento.
- **Interrupção** — a transição da tecla retoma da posição atual. Uma nova escolha substitui a animação do indicador. Desfazer o Voto atualiza a interface imediatamente.
- **Movimento reduzido** — seleção e indicador mudam de imediato, sem deslocamento.
- **Desempenho** — CSS interpola transform e opacidade. A seleção semântica e visual é aplicada no mesmo render do Voto otimista.
