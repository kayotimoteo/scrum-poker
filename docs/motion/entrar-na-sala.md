Rascunho — decisões tomadas sem entrevista; revisar com o Kayo

# Entrar na sala

- **Gatilho e propósito** — ao montar a Sala ativa, a entrada indica que a conexão já permite participar.
- **Movimento** — o corpo da Sala entra de 6 px abaixo e opacidade 0,6 em 200 ms com ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. O cabeçalho fica estável. Sem escalonamento.
- **Interrupção** — sair desmonta a entrada imediatamente. Atualizações e reconexões que preservam a tela não repetem a entrada.
- **Movimento reduzido** — corpo visível na posição final desde o primeiro quadro.
- **Desempenho** — apenas uma animação de transform e opacidade, sem medir o layout.
