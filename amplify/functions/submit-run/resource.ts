import { defineFunction, secret } from '@aws-amplify/backend';

// Verifies a finished run by re-scoring its event log with the same engine
// the browser uses, then stores it for share links. Small and short on
// purpose: this is the only code path that writes data.
export const submitRun = defineFunction({
  name: 'submit-run',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 256,
  timeoutSeconds: 5,
  // Lives in the data stack so it can be granted table access without a
  // circular dependency between stacks.
  resourceGroupName: 'data',
  environment: {
    // Salt for the per-visitor limit counters (amplify/functions/shared/limit.ts),
    // an Amplify secret kept in SSM Parameter Store, never in code.
    LIMIT_SALT: secret('LIMIT_SALT'),
    // Kill switch: set to "false" in the Lambda console to stop all writes.
    SUBMIT_ENABLED: 'true',
  },
});
