import { defineFunction } from '@aws-amplify/backend';

// The live game's host side (docs/live-game.md): opens a game and moves it
// from round to round. Joining and answering are AppSync JS resolvers.
export const liveGame = defineFunction({
  name: 'live-game',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 256,
  timeoutSeconds: 5,
  resourceGroupName: 'data',
});
