# Playprint

Playprint turns 90 seconds of play into a self-portrait, with science behind every brushstroke.

You rate yourself on four one-tap sliders, then play four tiny games. Each game is a short version of a classic behavioral science task. Your moves build a pocket world, a small voxel island, and every part of it links back to what you did and the research behind it.

| Game | What you do | Based on | Builds |
|---|---|---|---|
| Pump It | Pump 5 balloons, cash out before each pops | Balloon Analogue Risk Task | The peaks |
| Bomb Squad | Tap the fruit, never the bomb | Go/No-Go task | Tidy rows or a scattered meadow |
| Split the Pot | Split 10 coins with a simulated player | Ultimatum game | The light and the bridge |
| The Stuck Lock | Try a lock, stop whenever you like | Persistence on unsolvable tasks | The windmill and the weather |

Results compare how you *say* you act with how you *play*. Each card shows the moment it came from, a fixed reference point from published research, and its citation. It is for fun and reflection, not a personality test or a diagnosis.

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
- Backend (planned): AWS Amplify Gen2, serverless only.

## License

MIT
