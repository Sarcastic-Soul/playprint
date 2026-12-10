import { defineFunction } from '@aws-amplify/backend';

// Keeps anonymous totals (runs, homes per land, stamps) from the Run table's
// DynamoDB stream, so the app can show real usage without tracking anyone.
export const runStats = defineFunction({
  name: 'run-stats',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 128,
  timeoutSeconds: 10,
  resourceGroupName: 'data',
});
