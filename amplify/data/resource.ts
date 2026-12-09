import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { submitRun } from '../functions/submit-run/resource';

// No accounts: anyone can play and share. Runs are only written by the
// submitRun Lambda, which verifies the run first; stampRun can only add to
// the visitor stamp counts. The public API key can
// read a single run by id (for share links) but cannot list or change runs.
const schema = a.schema({
  Run: a
    .model({
      engineVersion: a.integer().required(),
      seed: a.string().required(),
      log: a.json().required(),
      result: a.json().required(),
      caption: a.string(),
      shown: a.boolean().array(),
      home: a.json(),
      /** Visitor stamp counts, e.g. { wave: 3, heart: 1 }. Only stampRun changes them. */
      stamps: a.json(),
    })
    .authorization((allow) => [allow.publicApiKey().to(['get'])]),

  SubmitResult: a.customType({
    id: a.string(),
    verified: a.boolean().required(),
    error: a.string(),
  }),

  submitRun: a
    .mutation()
    .arguments({
      log: a.json().required(),
      caption: a.string(),
      shown: a.boolean().array(),
      home: a.json(),
    })
    .returns(a.ref('SubmitResult'))
    .handler(a.handler.function(submitRun))
    .authorization((allow) => [allow.publicApiKey()]),

  // A visitor leaves a stamp from a fixed set (no free text, nothing to moderate).
  // A JavaScript resolver adds 1 to the count straight in DynamoDB.
  stampRun: a
    .mutation()
    .arguments({ id: a.id().required(), stamp: a.string().required() })
    .returns(a.json())
    .handler(a.handler.custom({ dataSource: a.ref('Run'), entry: './stampRun.js' }))
    .authorization((allow) => [allow.publicApiKey()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'apiKey',
    // Longest allowed. Covers the hackathon judging period (to Feb 2027).
    apiKeyAuthorizationMode: { expiresInDays: 365 },
  },
});
