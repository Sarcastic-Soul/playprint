# Playprint

**Introduce yourself with a home, not a bio.** Rate yourself, play four tiny games (90 seconds), and your play picks your island and leaves a keepsake from each game in your yard. Build the house, send the link, and friends visit to see what your play said about you, and leave a stamp.

[![CI](https://github.com/Sarcastic-Soul/playprint/actions/workflows/ci.yml/badge.svg)](https://github.com/Sarcastic-Soul/playprint/actions/workflows/ci.yml)

- **Live app:** https://main.dcm7xr6mh0a1c.amplifyapp.com
- **Demo video (2:22):** https://youtu.be/QSH2X6MwTNg
- **Article (AWS Builder Center):** [Building Playprint](https://builder.aws.com/project/3NMXSbhuKgzukeS0lM885rsGeYw/building-playprint-a-90-second-game-that-turns-how-you-play-into-a-home-you-can-share-on-aws-amplify-gen-2)
- **Try it in 10 seconds:** [the example home](https://main.dcm7xr6mh0a1c.amplifyapp.com/?example), [the town](https://main.dcm7xr6mh0a1c.amplifyapp.com/?town), [a demo group](https://main.dcm7xr6mh0a1c.amplifyapp.com/?g=demo) (press **Play live with the room** for the live game), [every land, house and keepsake](https://main.dcm7xr6mh0a1c.amplifyapp.com/?gallery)
- **Category:** Personal Expression (AWS Amplify Your Ideas competition)

[![Watch the 2-minute demo video on YouTube](docs/img/video.jpg)](https://youtu.be/QSH2X6MwTNg)

*Click the picture to watch the 2:22 demo video.*

## Who it is for

Anyone joining a new group (a class, a team, a club or a group chat) who is asked to "introduce yourself". Writing a bio is awkward and a selfie says little. A Playprint link is a small place people can walk around: an island your play chose, a house you built, and four keepsakes that show how you actually played next to how you said you would. No account, no personal data.

**An example.** A teaching assistant has 40 first-year students who won't speak in week one. They make the group code `cs101` and post one link. Each student plays for 90 seconds and builds a home. Classmates guess how each other played before the keepsakes answer, and the group page gives the class something to talk about that isn't anyone's grades: *"5 of 6 kept more coins than they said."* Nobody shares a name, a photo or an email.

## For judges: a 2-minute tour

1. [`?example`](https://main.dcm7xr6mh0a1c.amplifyapp.com/?example): press **Show me**, and the keepsakes arrive one by one (*"They said careful. Their balloons say bold."*). Then switch between Home, Island and Inside.
2. [`?g=demo`](https://main.dcm7xr6mh0a1c.amplifyapp.com/?g=demo): a group page, built from labelled sample players. Press **Play live with the room** on a laptop, scan the QR code with your phone, and play a few rounds of the live game: the big screen shows a home and what its owner said, your phone guesses how they really played.
3. Press **Play** on the [start page](https://main.dcm7xr6mh0a1c.amplifyapp.com/), play the four games (watch for the lock's twist), pick a land, build, and share.
4. Open your share link on a phone. You first guess how the owner played each game, then leave a stamp. A sign appears by the front door on the first screen, live.
5. [`?stats`](https://main.dcm7xr6mh0a1c.amplifyapp.com/?stats): the totals update a few seconds later, through the DynamoDB stream. Once 20 players have shared, it also shows how everyone rated themselves next to how they played (only the games each owner chose to show, and never for fewer than 20 people).

## How it works

1. **Say.** Rate yourself on four one-tap sliders (how careful, how patient, how fair, how persistent).
2. **Play.** Four tiny games, each a short version of a classic behavioral science task:

   | Game | What you do | Based on | Keepsake in your yard |
   |---|---|---|---|
   | Pump It | Pump balloons, cash out before they pop | Balloon Analogue Risk Task | 1, 2 or 3 balloons |
   | Bomb Squad | Tap the fruit, never the bomb | Go/No-Go task | A fruit bowl, with bombs if you tapped them |
   | Split the Pot | Split 10 coins with a simulated player | Ultimatum game | Coin stacks, kept or given away |
   | The Stuck Lock | Try a lock, stop whenever you like | Persistence on unsolvable tasks | A padlock with 1, 3 or 6 tried keys |

3. **Pick a land.** Your play offers three of six lands (meadow, beach, desert, jungle, mountain, snow): bold pumping raises mountains, warm offers bring the beach, tidy tapping makes the desert. See [docs/home.md](docs/home.md).
4. **Build.** Pick a house and colors, then place things outside and furniture inside. Or type what you want ("a cozy reading corner with a cat") and Amazon Bedrock suggests things from the catalog.
5. **See what your play said.** The keepsakes arrive in your yard one at a time: *"You said careful. Your balloons say bold."* The Stuck Lock gets its own twist screen first (it was built never to open).
6. **Share.** The link shows a picture of your home in WhatsApp, Discord or Slack. Visitors first guess how you played each game, then see the keepsake that answers it (only their score is kept, as a "friends got 60% right" line on your page). They can look inside and leave a stamp, which appears live as a small sign by your front door. You can also list your home in the town, so people can visit it at random.
7. **Groups.** A class or team makes a group code (`?g=cs101`). Everyone who plays from that link can add their home, and the group page shows all the homes plus what the group's play says together, as counts only: *"5 of 6 kept more coins than they said."* Try [the demo group](https://main.dcm7xr6mh0a1c.amplifyapp.com/?g=demo), made of labelled sample players.
8. **Play it live, together.** From a group page, the host puts a game on a projector or shared screen. Everyone joins on their phone by QR code or a 4-letter code, with a name made from two fixed word lists ("Brave Otter"). Each round shows one home from the group and what its owner said about one game; phones guess how they really played, the big screen reveals the keepsake's answer and how the room voted, and the game ends with scores, the room's best reader and its biggest surprise. Made for the first week of a class or a team's first meeting. Design notes: [docs/live-game.md](docs/live-game.md).

Sound and music are made in code with WebAudio, with no audio files. Small sounds go with each game, and a calm loop plays on every page. On the live game's big screen, an upbeat loop plays in the lobby and a clock ticks through each round, faster in the last 5 seconds; the phones play no music, so a room full of them never clashes. Two buttons in the top corner of every page switch the music and the sound effects on and off separately, like in a game.

![A home with keepsakes in the yard, each tagged with what the play said](docs/img/home-keepsakes.png)

| Keepsakes: one per game, three versions each | "Describe it": Bedrock picks from the catalog | Link preview made for each home |
|---|---|---|
| ![Keepsakes](docs/img/keepsakes.png) | ![Builder](docs/img/builder-describe-it.png) | ![Link preview](docs/img/link-preview.png) |

Results compare how you *say* you act with how you *play*. Each result card shows the moment it came from, a fixed reference point from published research, and the citation ([docs/research](docs/research/README.md)). It is for fun and reflection, not a personality test or a diagnosis.

## Architecture (serverless, AWS Amplify Gen2)

```mermaid
flowchart LR
  B["Browser<br/>React + three.js"] -- "GraphQL (API key)" --> A["AWS AppSync"]
  A -- submitRun --> L1["Lambda: submit-run<br/>re-scores the play log"]
  L1 --> R[("DynamoDB: Run")]
  L1 -. "presigned POST" .-> B
  B -- "preview PNG" --> S3[("S3: share previews")]
  S3 -- "S3 event" --> L5["Lambda: check-preview"] --> RK["Amazon Rekognition<br/>moderation"]
  A -- "stampRun, guessRun<br/>(JS pipeline resolvers)" --> R
  A -. "onStamp, onParty subscriptions" .-> B
  A -- "openParty, hostParty" --> L6["Lambda: live-game"] --> P[("DynamoDB: Party<br/>12-hour TTL")]
  A -- "joinParty, answerParty<br/>(JS pipeline resolvers)" --> P
  A -- designRoom --> L2["Lambda: design-room"] --> BR["Amazon Bedrock<br/>Nova Lite"]
  R -- "DynamoDB stream" --> L3["Lambda: run-stats"] --> ST[("DynamoDB: Stats + town")]
  C["Chat apps"] -- "/h/&lt;id&gt;" --> H["Amplify Hosting"] -- rewrite --> L4["Lambda Function URL:<br/>share-page"]
  L4 --> R
  L4 --> S3
```

| Service | Its job here |
|---|---|
| **Amplify Hosting + Gen2** | Hosts the app; the whole backend is TypeScript in [`amplify/`](amplify/). A hosting rewrite sends `/h/<id>` to the share-page Lambda. |
| **AWS AppSync** | One GraphQL API with a public key. The key can read a single home by id but cannot list, edit or delete. |
| **AWS Lambda: delete-run** | The owner deletes their home: it checks the owner key against the stored hash, then removes the run, its S3 picture, and its town and group entries. |
| **AWS Lambda: submit-run** | The only code path that writes homes. It **re-runs the same TypeScript scoring engine** ([`src/engine`](src/engine)) on the play log, so a result must come from a possible play of these games, and it can't be edited after the fact. (It can't prove the person played honestly; nothing without accounts can.) It also checks the home: the land must be one the play offered, every item must fit where the builder allows, and every keepsake must match the verified play. |
| **AppSync JS pipeline resolvers + subscription** | `stampRun` and `guessRun` run without a Lambda, as three steps: a daily cap for the whole site, a daily cap for each home (100 each), then an atomic DynamoDB counter. `onStamp` pushes new stamps live to anyone viewing that home. |
| **Live game: Lambda live-game + JS pipelines + subscription** | The host's browser picks the rounds from the group's homes. The `live-game` Lambda opens a game (a 4-letter code, and a host key it only keeps as a hash) and runs the host's steps, scoring each round once on the server. Joining and answering are AppSync JS pipelines (daily cap, conditional write, public view), so 60 phones answering at once never touch Lambda. `onParty` pushes every join, answer count and step to the big screen and all phones. The `Party` table has no generated operations at all: every read goes through a view that hides player ids, the host key hash and who answered what. Games expire after 12 hours (DynamoDB TTL). |
| **Amazon S3** | Stores each home's 1200×630 link preview, drawn in the browser and uploaded through a 5-minute, size-capped presigned POST. |
| **S3 event + Lambda: check-preview + Amazon Rekognition** | The browser draws the preview, so the server can't trust it. Every upload is checked as it lands: it must be a real 1200×630 PNG, and Rekognition `DetectModerationLabels` must find nothing unsafe. Anything else is deleted, and the link falls back to the default picture. |
| **Lambda Function URL: share-page** | Serves `/h/<id>` with that home's title and picture in the Open Graph tags, because chat apps don't run JavaScript. It then sends people on to the app. |
| **Amazon Bedrock (Nova Lite)** | "Describe it" in the builder. A forced tool call whose JSON schema only allows catalog ids, our zones and palette colors. The server filters the answer again, and the browser places items with the builder's own rules. |
| **DynamoDB Streams + Lambda: run-stats** | Keeps anonymous totals (homes per land, stamps, guesses, AI designs), "said vs played" counts per game, the town list and each group's list. Shown at [`?stats`](https://main.dcm7xr6mh0a1c.amplifyapp.com/?stats). No cookies, no tracking. Deleted homes come off the totals, a retried batch can't list a home twice, and records that keep failing go to an SQS dead-letter queue instead of being lost. |
| **Amazon CloudWatch** | One `playprint` dashboard (AppSync requests and errors, Lambda invocations, errors and p90 duration) and an alarm on Lambda errors, all defined in [`amplify/backend.ts`](amplify/backend.ts). |

The engine, land generator and placement rules are plain TypeScript shared by the browser and the Lambdas, so what you see is exactly what the server checked.

## Cost

- **What it cost so far:** $0.00 for December 2026 (AWS Cost Explorer, whole account). Everything stays inside free tiers.
- **What drives the cost at scale:**
  - AppSync: about $4 per million requests.
  - Lambda: free tier, 256 MB and 5 s timeouts.
  - DynamoDB: on-demand.
  - Bedrock Nova Lite: about $0.0002 per design.
- **Guards:**
  - Input size caps on every write.
  - Daily caps for the whole site: 1,000 saved homes, 300 AI designs, 3,000 stamps and 3,000 guesses. Each home also takes at most 100 stamps and 100 guesses a day. Live games: 500 a day (20 per visitor), 60 players a game, 3,000 joins and 20,000 answers a day.
  - Per-visitor daily limits (20 AI designs, 40 saved homes). Visitors are counted by a salted hash of their IP that DynamoDB deletes after two days; the IP itself is never stored. The IP is read as AppSync's CloudFront edge passes it on (`<client-added>, <caller>, <edge>`), so adding a fake `X-Forwarded-For` doesn't skip the limit. This was tested against the live API.
  - The account allows at most 10 Lambda copies running at once, a hard ceiling on Lambda spend.
  - Kill switches: `SUBMIT_ENABLED`, `AI_ENABLED` and `CHECK_ENABLED` on the Lambdas.
  - AWS Budgets alerts on the account (set up outside this repo).
- **Ruled out:** No EC2, no always-on servers. No WAF either: it costs about $6 a month with no traffic, more than the app has cost so far. The daily caps above bound the cost instead. The one remaining gap is that refused requests are still AppSync requests (about $4 per million), so a determined script could cost a few dollars before anyone noticed.

## Honest limits

- Each game is a 90-second snapshot of one day. It's a mirror for reflection, not a measurement of who you are.
- No accounts, so **Delete my home** works from the browser that shared it: that browser holds a secret owner key, and the server keeps only its hash. On another device you can't delete it yourself.
- Group pages are open to anyone with the group link, like a shared doc link.
- In the live game the host's browser holds the answers (it picks the rounds), and a player who found the home on the group page could look up its keepsakes. It is a party game; phones are never sent which home a round is about.
- Captions and group codes get a short word filter, not real moderation (preview pictures do get Rekognition). Listing is opt-in, and visitors can only leave fixed stamps, never free text.
- AI suggestions use rough zones ("back-left"), so sometimes an item doesn't fit; the builder says which.
- The 3D views need WebGL. Without JavaScript the page shows a text summary.
- Tested in desktop Chrome and at phone widths, not on a wide range of real devices.

## Built with the AWS Amplify skill (AWS Agent Toolkit)

The backend was built with an AI coding agent using the AWS Amplify skill. It shaped:
- the Gen2 data schema and its public API key rules;
- custom mutations, the subscription and the JS resolver;
- putting functions in the data stack (`resourceGroupName: 'data'`) to avoid stack cycles;
- the deploy path with `ampx pipeline-deploy`.

Details: [docs/built-with-amplify-skill.md](docs/built-with-amplify-skill.md).

## Run locally

```sh
npm install
npm run dev        # http://localhost:5173 (works without a backend)
npm test           # 600+ tests: engine, games, home rules, Lambdas
npm run build
```

Without `amplify_outputs.json` (it's gitignored), the app runs fully in the browser; sharing, AI design, the town and stats say they are off. To run with your own backend:

```sh
npx ampx sandbox   # deploys a personal copy to your AWS account and writes amplify_outputs.json
npm run dev
```

Needs Node 22+ and AWS credentials for the sandbox. Dev previews: `?dev=builder&biome=beach`, `?dev=land`, `?gallery`.

## Deploy

```sh
AMPLIFY_APP_ID=<app id> AWS_PROFILE_NAME=<aws profile> scripts/deploy.sh all   # backend + hosting, no Git connection needed
```

The script runs `ampx pipeline-deploy` for the backend, setting the app address from the app id and branch. It then writes the hosting rewrite that sends `/h/<id>` to the share-page Lambda, using the Function URL from `amplify_outputs.json`, and uploads the built site as a zip with `create-deployment`. A fork deploys with no hand edits. `amplify.yml` is ready if the app is later connected to this repo for automatic builds.

## License

MIT
