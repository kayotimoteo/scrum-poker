# Scrum Poker

A tool for estimating work as a team in real time. Each voter chooses a card privately, and the team sees the votes together at the reveal.

## Rooms and people

**Room**

The shared space for estimating work. It has a name, a deck, and an active round. A room code identifies it.

_Avoid_ “table” and “session.”

**Room code**

The six case-insensitive characters that identify a room and form its invitation link. The alphabet excludes ambiguous characters.

_Avoid_ “room ID” and “token.”

**Participant**

Anyone in the room, including voters and spectators. Every participant can change their own role. Only spectators can start a new round.

**Voter**

A participant who chooses a card in the round. Use “participant” when referring to both roles.

**Spectator**

A participant who follows the round and can reveal votes, edit the topic, and change the deck.

_Avoid_ “facilitator” and job titles such as “Scrum Master” for this role.

## Rounds

**Round**

One estimation cycle for a topic. Voters choose cards privately until a spectator reveals them. Opening the next round ends the current one.

**Topic**

The work being estimated. It can be free text or a link to a service such as Jira, Linear, or GitHub.

**Deck**

The voting cards. The sequence is 1, 2, 3, 5, 8, 13, 20, 40, 100, ending at the chosen maximum of 8, 13, 20, 40, or 100. Changing the deck clears all votes.

**Vote**

The card a voter chooses. A vote stays private until the reveal and can be changed or cleared before then.

**Reveal**

Show all votes in the round at once. A spectator triggers the reveal manually and can proceed while votes are pending.

**New round**

Clear all votes and reopen voting. Use “New round” for the action label.

## Voter status

**Pending**

A connected voter who is present and has yet to vote, or who has a question. Away and disconnected voters are excluded from the pending count.

**I have a question**

A voter signals that they want to speak before voting. Available only while voting is open.

**Be right back**

A voter signals that they have stepped away. The app uses “away” in compact labels. Away voters do not count as pending.

**Disconnected**

A participant whose device lost its connection beyond the grace period. They retain their place and vote and do not count as pending. They remain in the room until they leave, another participant removes them, or the room expires.

## Results

**Consensus**

The card with the most votes in a revealed round when there is a single winner. Votes for that card are in consensus. Votes at least two positions away in the deck are outliers.

**Unanimity**

A revealed round with at least two votes, all for the same card. Only cast votes count. Unanimity has its own sound and animation.
