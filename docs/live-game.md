# Live game: a group plays together, in one room

A host puts a group on a big screen (`?host=CODE`). Everyone joins on their
phone (`?live=CODE`, or the QR code). Each round shows one home from the group
and what its owner said about one game ("They said: careful, 3 of 10"). The
phones ask how the owner really played. When time runs out (or everyone has
answered), the big screen reveals the keepsake's answer and how the room
voted. After the last round: scores, the room's best reader, and the round
that surprised the room most.

It works on any group, including `?g=demo` (the sample players), so it can be
tried with one laptop and one phone.

## Who does what

| Part | Where | Why there |
|---|---|---|
| Pick the rounds (which home, which game) | Host's browser | It already has the group's homes; nothing secret |
| Open a game (code, host key) | `live-game` Lambda | Hashes the host key; per-visitor and daily limits |
| Ask / reveal / end a round | `live-game` Lambda, host key checked | Scores are counted on the server, once per round |
| Join with a name | AppSync JS pipeline (daily cap, write, view) | No Lambda; many phones join at once |
| Answer | AppSync JS pipeline (daily cap, write, view) | No Lambda; many answers at once |
| Live updates | AppSync subscription `onParty(code)` on all three mutations | Big screen and phones stay in step |

The `Party` table has no generated GraphQL operations at all; it is only
reached through these resolvers, which return a public view: names and scores,
how many have answered, never who answered what before the reveal, and never
player ids or the host key hash. Items expire after 12 hours (DynamoDB TTL).

## Privacy

- Names are made from two fixed word lists ("Brave Otter"), picked on the
  phone. No free text, so nothing to moderate and nothing personal.
- The question shows a group home's caption and picture, which everyone with
  the group link can already see. Hidden games are never asked.
- A player's answers are only counted into their score; the game keeps no
  record of them after it expires.

## Limits

- Opening a game: 20 per visitor per day, 500 a day in total.
- Joining: up to 60 players a game, 3,000 joins a day in total.
- Answering: only while a round is open, only once per player per round
  (a second answer replaces the first), 20,000 answers a day in total.

## Known gaps

- A player who knows the home's id could look up the answer before the
  reveal. It is a party game; the question never sends the id to phones.
- The host is trusted with the answer key, since the host's browser picks the
  rounds. The host is the person running the room.
