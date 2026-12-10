import { defineFunction } from '@aws-amplify/backend';

// Deletes a home for its owner: checks the owner key against the stored
// hash, then removes the run, its S3 preview and its town entry.
export const deleteRun = defineFunction({
  name: 'delete-run',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 256,
  timeoutSeconds: 5,
  resourceGroupName: 'data',
});
