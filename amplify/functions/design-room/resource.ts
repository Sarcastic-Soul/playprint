import { defineFunction, secret } from '@aws-amplify/backend';

// "Describe your dream room": asks Amazon Bedrock to pick things from the
// Playprint catalog for a short text prompt. The model can only answer with
// catalog ids (a forced tool call with enums); the browser places them with
// the builder's own rules, and the server checks the final home on share.
export const designRoom = defineFunction({
  name: 'design-room',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 256,
  timeoutSeconds: 20,
  resourceGroupName: 'data',
  environment: {
    // Salt for the per-visitor limit counters (amplify/functions/shared/limit.ts),
    // an Amplify secret kept in SSM Parameter Store, never in code.
    LIMIT_SALT: secret('LIMIT_SALT'),
    // Kill switch: set to "false" in the Lambda console to turn the feature off.
    AI_ENABLED: 'true',
    MODEL_ID: 'amazon.nova-lite-v1:0',
    // Most AI requests per UTC day, for the whole app.
    DAILY_CAP: '300',
  },
});
