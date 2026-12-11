# Built with the AWS Amplify skill (AWS Agent Toolkit)

Playprint's backend was built by an AI coding agent with the **AWS Amplify skill** from the AWS Agent Toolkit installed. The skill is a `SKILL.md` plus reference files (`data-backend.md`, `functions-and-api.md`, `geo-pubsub-cdk.md`, `ai.md`, `deployment.md`, ...) that the agent loads before writing Amplify Gen2 code.

Where the skill's guidance shows up in this repo:

| Skill guidance | Where it is in Playprint |
|---|---|
| Gen2 detection, `amplify/` beside `src/`, `amplify_outputs.json` generated and gitignored | Repo layout, [`.gitignore`](../.gitignore), [`src/lib/backend.ts`](../src/lib/backend.ts) works with or without the outputs file |
| Default data auth: `allow.publicApiKey()` when there is no sign-in | [`amplify/data/resource.ts`](../amplify/data/resource.ts): every model and operation, `get`-only reads |
| Custom mutations and queries with `a.handler.function(...)` | `submitRun`, `designRoom`, `removeHome`, `openParty`, `hostParty` |
| JS resolvers with `a.handler.custom({ dataSource, entry })`, including pipelines (an array of handlers) | `stampRun` and `guessRun` are three-step pipelines: [`capDay.js`](../amplify/data/capDay.js), [`capHome.js`](../amplify/data/capHome.js), then the write ([`stampRun.js`](../amplify/data/stampRun.js), [`guessRun.js`](../amplify/data/guessRun.js)). The live game's `joinParty`, `answerParty` and `getParty` are pipelines that end in a data-source-free view step ([`partyView.js`](../amplify/data/partyView.js)). Also the `onStamp` and `onParty` subscriptions, each fed by several mutations ([`onStamp.js`](../amplify/data/onStamp.js), [`onParty.js`](../amplify/data/onParty.js)) |
| `resourceGroupName: 'data'` so a Lambda can use the tables without a circular stack dependency | All seven functions in [`amplify/functions/`](../amplify/functions) |
| CDK escape hatches inside `defineBackend` (grants, extra resources, `addOutput`) | [`amplify/backend.ts`](../amplify/backend.ts): S3 bucket and its event trigger (Rekognition check), Function URL, DynamoDB stream mapping with an SQS dead-letter queue, Bedrock and Rekognition permissions, a CloudWatch dashboard and alarm |
| A model with no generated operations (`.disableOperations([...])`), reached only through custom resolvers | `Party` in [`amplify/data/resource.ts`](../amplify/data/resource.ts) |
| Bedrock model access and the "check Model access" troubleshooting step | `design-room` uses Amazon Nova Lite on demand |
| Deploying without a Git connection: `npx ampx pipeline-deploy` | [`scripts/deploy.sh`](../scripts/deploy.sh) |

Proof screenshot: see the article on AWS Builder Center (the skill listed in the agent, and its files on disk).
