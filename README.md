# Playprint

Playprint turns 90 seconds of play into a place to live: half a playful personality test, half a build-your-own-home game.

You rate yourself on four one-tap sliders, then play four tiny games. Each game is a short version of a classic behavioral science task. Your moves shape a voxel island, and every part of it links back to what you did and the research behind it. Then your play offers you three lands (meadow, beach, desert, jungle, mountain or snow). You pick one, build a house on it, and furnish it inside and out. Share the link and friends can walk around your home as a little character and leave a stamp.

| Game | What you do | Based on | Builds |
|---|---|---|---|
| Pump It | Pump 5 balloons, cash out before each pops | Balloon Analogue Risk Task | The peaks |
| Bomb Squad | Tap the fruit, never the bomb | Go/No-Go task | Tidy rows or a scattered meadow |
| Split the Pot | Split 10 coins with a simulated player | Ultimatum game | The light and the bridge |
| The Stuck Lock | Try a lock, stop whenever you like | Persistence on unsolvable tasks | The windmill and the weather |

The same play also picks which lands you are offered: bold pumping raises mountains, warm offers bring the beach, tidy tapping makes the desert. See [docs/home.md](docs/home.md).

Results compare how you *say* you act with how you *play*. Each card shows the moment it came from, a fixed reference point from published research, and its citation. It is for fun and reflection, not a personality test or a diagnosis.

**Live:** https://main.dcm7xr6mh0a1c.amplifyapp.com (example result: [?example](https://main.dcm7xr6mh0a1c.amplifyapp.com/?example))

**Status:** work in progress for the AWS Amplify Your Ideas hackathon.

## Research

Every claim and scoring rule is documented with citations in [docs/research](docs/research/README.md).

## Run locally

```sh
npm install
npm run dev     # app at http://localhost:5173
npm test        # engine and scoring tests
npm run build
```

## How it is built

- React, TypeScript and Vite.
- three.js voxel scenes rendered at low resolution, mapped to an 8-color palette with Bayer dithering.
- `src/engine`: pure TypeScript scoring. Each game is scored from its event log only, so a result can be replayed and checked on the server.
- `src/home`: the home builder. Land generation per biome, a library of voxel houses, furniture and props, placement and walking rules (`design.ts`, shared with the server) and the 3D builder and visit views.
- Backend: AWS Amplify Gen2, serverless only (`amplify/`).
  - AppSync GraphQL API with a public API key. No accounts, no personal data.
  - `submitRun` mutation runs a Lambda that re-scores the event log with the same `src/engine` code and rejects logs that could not come from real play. It also checks the home: the land must be one the play offered, and every item must be placed where the builder allows. Then it stores the run in DynamoDB.
  - `stampRun` mutation is an AppSync JS resolver that adds one visitor stamp (wave, love it, cozy, wow, sunny) with an atomic DynamoDB counter. No Lambda.
  - Share links (`?w=<id>`) read one run by id. The public key cannot list, edit or delete runs.
  - Cost guards: small Lambda (256 MB, 5 s), input size caps, on-demand DynamoDB, a `SUBMIT_ENABLED` kill switch, and an account budget alarm.

## Deploy

```sh
# Backend (AppSync, DynamoDB, Lambda) and hosting, no Git connection needed
AMPLIFY_APP_ID=<app id> AWS_PROFILE_NAME=<aws profile> scripts/deploy.sh all
```

`amplify.yml` is ready if the Amplify app is later connected to this repo for automatic builds.

## License

MIT
