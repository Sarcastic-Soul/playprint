import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { deleteRun } from '../functions/delete-run/resource';
import { designRoom } from '../functions/design-room/resource';
import { liveGame } from '../functions/live-game/resource';
import { submitRun } from '../functions/submit-run/resource';

// No accounts: anyone can play and share. Runs are only written by the
// submitRun Lambda, which verifies the run first; stampRun can only add to
// the visitor stamp counts. The public API key can
// read a single run by id (for share links) but cannot list or change runs.
// Stats are only written by the run-stats Lambda (from the Run table stream).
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
      /** The owner chose to list this home in the town (random visits). */
      listed: a.boolean(),
      /** A group code (cs101) the owner added this home to, or none. */
      group: a.string(),
    })
    .authorization((allow) => [allow.publicApiKey().to(['get'])]),

  /** Anonymous totals, one item with id "global". Read-only for the public. */
  Stats: a
    .model({
      runs: a.integer(),
      homes: a.integer(),
      stamps: a.integer(),
      meadow: a.integer(),
      beach: a.integer(),
      desert: a.integer(),
      jungle: a.integer(),
      mountain: a.integer(),
      snow: a.integer(),
      designs: a.integer(),
      /** Visitors who guessed how an owner played. */
      guesses: a.integer(),
      /** On the global item: anonymous "said vs played" counts per game (see src/lib/crowd.ts). */
      svp: a.json(),
      /** On the "town" item: ids of homes their owners listed, oldest first. */
      town: a.string().array(),
    })
    .authorization((allow) => [allow.publicApiKey().to(['get'])]),

  /**
   * A live game (docs/live-game.md). No generated operations at all: it is
   * only reached through the party resolvers below, which return PartyView.
   */
  Party: a
    .model({
      group: a.string(),
      hostHash: a.string(),
      phase: a.string(),
      round: a.integer(),
      total: a.integer(),
      question: a.json(),
      reveal: a.json(),
      recap: a.json(),
      players: a.json(),
      answers: a.json(),
    })
    .disableOperations(['queries', 'mutations', 'subscriptions'])
    .authorization((allow) => [allow.publicApiKey()]),

  /** What everyone may see of a live game (see partyView in src/lib/party.ts). */
  PartyView: a.customType({
    code: a.string().required(),
    group: a.string(),
    phase: a.string(),
    round: a.integer(),
    total: a.integer(),
    question: a.json(),
    reveal: a.json(),
    recap: a.json(),
    players: a.json(),
    answered: a.integer(),
  }),

  OpenPartyResult: a.customType({
    code: a.string(),
    /** Secret for hostParty; the host's browser keeps it, the server stores only its hash. */
    hostKey: a.string(),
    error: a.string(),
  }),

  SubmitResult: a.customType({
    id: a.string(),
    verified: a.boolean().required(),
    error: a.string(),
    /** Presigned S3 POST ({ url, fields }) for the share preview picture. */
    upload: a.json(),
    /** Secret for removeHome; the browser keeps it, the server stores only its hash. */
    ownerKey: a.string(),
    /** The group the home was added to (null if none, or the name was refused). */
    group: a.string(),
  }),

  DeleteResult: a.customType({
    ok: a.boolean().required(),
    error: a.string(),
  }),

  // The owner (the browser holding the key from submitRun) deletes a home:
  // the run, its preview picture and its place in the town.
  // (not "deleteRun": Amplify already generates that name for the Run model)
  removeHome: a
    .mutation()
    .arguments({ id: a.id().required(), key: a.string().required() })
    .returns(a.ref('DeleteResult'))
    .handler(a.handler.function(deleteRun))
    .authorization((allow) => [allow.publicApiKey()]),

  StampResult: a.customType({
    id: a.id().required(),
    stamps: a.json(),
  }),

  DesignResult: a.customType({
    /** { house?: {...}, items?: [{ id, zone, color? }] } chosen from the catalog only. */
    design: a.json(),
    error: a.string(),
  }),

  submitRun: a
    .mutation()
    .arguments({
      log: a.json().required(),
      caption: a.string(),
      shown: a.boolean().array(),
      home: a.json(),
      listed: a.boolean(),
      group: a.string(),
    })
    .returns(a.ref('SubmitResult'))
    .handler(a.handler.function(submitRun))
    .authorization((allow) => [allow.publicApiKey()]),

  // A visitor leaves a stamp from a fixed set (no free text, nothing to moderate).
  // A JavaScript resolver adds 1 to the count straight in DynamoDB.
  stampRun: a
    .mutation()
    .arguments({ id: a.id().required(), stamp: a.string().required() })
    .returns(a.ref('StampResult'))
    // a pipeline: site-wide daily cap, per-home daily cap, then the write
    .handler([
      a.handler.custom({ dataSource: a.ref('Stats'), entry: './capDay.js' }),
      a.handler.custom({ dataSource: a.ref('Stats'), entry: './capHome.js' }),
      a.handler.custom({ dataSource: a.ref('Run'), entry: './stampRun.js' }),
    ])
    .authorization((allow) => [allow.publicApiKey()]),

  // A visitor guessed how the owner played (before seeing the keepsakes).
  // Only the score is kept, added to counters next to the stamps.
  guessRun: a
    .mutation()
    .arguments({ id: a.id().required(), right: a.integer().required(), asked: a.integer().required() })
    .returns(a.ref('StampResult'))
    // a pipeline: site-wide daily cap, per-home daily cap, then the write
    .handler([
      a.handler.custom({ dataSource: a.ref('Stats'), entry: './capDay.js' }),
      a.handler.custom({ dataSource: a.ref('Stats'), entry: './capHome.js' }),
      a.handler.custom({ dataSource: a.ref('Run'), entry: './guessRun.js' }),
    ])
    .authorization((allow) => [allow.publicApiKey()]),

  // Live stamps and guesses: anyone looking at a home sees them arrive, filtered to that home.
  onStamp: a
    .subscription()
    .for([a.ref('stampRun'), a.ref('guessRun')])
    .arguments({ id: a.id().required() })
    .handler(a.handler.custom({ entry: './onStamp.js' }))
    .authorization((allow) => [allow.publicApiKey()]),

  // ---- the live game: a host's big screen and everyone's phones
  openParty: a
    .mutation()
    .arguments({ group: a.string().required() })
    .returns(a.ref('OpenPartyResult'))
    .handler(a.handler.function(liveGame))
    .authorization((allow) => [allow.publicApiKey()]),

  // The host opens a round, reveals it (scored on the server) or ends the game.
  hostParty: a
    .mutation()
    .arguments({ code: a.string().required(), key: a.string().required(), step: a.json().required() })
    .returns(a.ref('PartyView'))
    .handler(a.handler.function(liveGame))
    .authorization((allow) => [allow.publicApiKey()]),

  // A phone joins with a name made from two fixed word lists (a number).
  joinParty: a
    .mutation()
    .arguments({ code: a.string().required(), pid: a.string().required(), name: a.integer().required() })
    .returns(a.ref('PartyView'))
    .handler([
      a.handler.custom({ dataSource: a.ref('Stats'), entry: './capDay.js' }),
      a.handler.custom({ dataSource: a.ref('Party'), entry: './joinParty.js' }),
      a.handler.custom({ entry: './partyView.js' }),
    ])
    .authorization((allow) => [allow.publicApiKey()]),

  // A phone answers the open round.
  answerParty: a
    .mutation()
    .arguments({ code: a.string().required(), pid: a.string().required(), round: a.integer().required(), level: a.integer().required() })
    .returns(a.ref('PartyView'))
    .handler([
      a.handler.custom({ dataSource: a.ref('Stats'), entry: './capDay.js' }),
      a.handler.custom({ dataSource: a.ref('Party'), entry: './answerParty.js' }),
      a.handler.custom({ entry: './partyView.js' }),
    ])
    .authorization((allow) => [allow.publicApiKey()]),

  getParty: a
    .query()
    .arguments({ code: a.string().required() })
    .returns(a.ref('PartyView'))
    .handler([
      a.handler.custom({ dataSource: a.ref('Party'), entry: './getParty.js' }),
      a.handler.custom({ entry: './partyView.js' }),
    ])
    .authorization((allow) => [allow.publicApiKey()]),

  // Everyone in a game sees joins, answer counts and the host's steps live.
  onParty: a
    .subscription()
    .for([a.ref('hostParty'), a.ref('joinParty'), a.ref('answerParty')])
    .arguments({ code: a.string().required() })
    .handler(a.handler.custom({ entry: './onParty.js' }))
    .authorization((allow) => [allow.publicApiKey()]),

  // "Describe your dream room": Bedrock picks things from our catalog only;
  // the browser then places them with the same rules as the builder.
  designRoom: a
    .query()
    .arguments({
      prompt: a.string().required(),
      biome: a.string().required(),
      where: a.string().required(),
    })
    .returns(a.ref('DesignResult'))
    .handler(a.handler.function(designRoom))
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
