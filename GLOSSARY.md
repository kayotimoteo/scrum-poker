# Scrum Poker

Ferramenta para um time estimar itens de trabalho em tempo real: cada pessoa escolhe uma carta às escondidas e todos veem as escolhas ao mesmo tempo.

## Sala e pessoas

**Sala**:
O espaço compartilhado onde uma estimativa acontece, identificado por um **Código da sala**. Tem um nome, um **Baralho** e uma **Rodada** em andamento.
_Avoid_: room, mesa, sessão

**Código da sala**:
Os 6 caracteres que identificam uma **Sala** e formam o link de convite. Não diferencia maiúsculas de minúsculas e não usa caracteres ambíguos.
_Avoid_: room id, token

**Participante**:
Qualquer pessoa presente numa **Sala**, seja **Votante** ou **Espectador**. Todo Participante pode **Revelar**, abrir **Nova rodada**, trocar o **Item em discussão** e o **Baralho**, e trocar o próprio papel.
_Avoid_: usuário, user, membro, jogador

**Votante**:
O **Participante** que escolhe uma carta na **Rodada**.
_Avoid_: player, participante (no sentido de quem vota)

**Espectador**:
O **Participante** que não vota. Não tem nenhuma permissão a mais que o **Votante**: a única diferença entre os papéis é votar.
_Avoid_: quem conduz, facilitador, SM/PO, spectator

## Rodada

**Rodada**:
Um ciclo de estimativa de um **Item em discussão**: os **Votantes** votam às escondidas até alguém **Revelar**, e termina quando alguém abre a **Nova rodada**.
_Avoid_: round, votação

**Item em discussão**:
O que está sendo estimado na **Rodada**: um texto livre ou um link (Jira, Linear, GitHub…).
_Avoid_: topic, tópico, história, tarefa

**Baralho**:
As cartas que podem ser votadas: a sequência 1, 2, 3, 5, 8, 13, 20, 40, 100, cortada no maior valor escolhido (8, 13, 20, 40 ou 100). Trocar o Baralho zera os votos.
_Avoid_: deck, escala

**Voto**:
A carta que um **Votante** escolheu na **Rodada**. Fica oculto para todos até **Revelar** e pode ser trocado ou desfeito até lá.
_Avoid_: estimativa, valor

**Revelar**:
Mostrar a todos os **Votos** da **Rodada** de uma vez. É sempre manual e é permitido mesmo com **Votantes** pendentes.
_Avoid_: reveal, mostrar cartas, virar

**Nova rodada**:
Zerar todos os **Votos** e recomeçar a votação.
_Avoid_: reiniciar, reset, limpar

## Estado do Votante

**Pendente**:
O **Votante** que ainda não votou e não está em **Já volto** nem **Desconectado**. Um Votante com **Tenho dúvida** também é Pendente.
_Avoid_: pensando, aguardando, waiting

**Tenho dúvida**:
Sinal de um **Votante** de que quer falar antes de votar ou antes da **Nova rodada**.
_Avoid_: doubt, pergunta

**Já volto**:
Sinal de um **Votante** de que saiu por um momento. Ele não conta como **Pendente**.
_Avoid_: away, ausente, AFK

**Desconectado**:
O **Participante** que perdeu a conexão há mais de alguns segundos: o aparelho bloqueou, a aba foi suspensa ou a energia caiu. Continua na **Sala** com o **Voto** que tinha e não conta como **Pendente**. Só sai da Sala clicando em "Sair", quando outro Participante o remove ou quando a Sala expira.
_Avoid_: offline, caiu, saiu

## Resultado

**Consenso**:
O valor mais votado de uma **Rodada** revelada. Quem votou nele está "no consenso"; quem votou longe dele está "fora da curva".
_Avoid_: maioria, moda

**Unanimidade**:
Uma **Rodada** revelada em que todos os **Votos** são iguais e há pelo menos dois. Quem não votou não conta. É o momento celebrado com som e animação próprios.
_Avoid_: consenso (para este caso), todos iguais
