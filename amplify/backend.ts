import { randomBytes } from 'node:crypto';
import { APP_URL } from './appUrl';
import { defineBackend } from '@aws-amplify/backend';
import { Duration, Stack, Tags } from 'aws-cdk-lib';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { EventSourceMapping, FunctionUrlAuthType, StartingPosition } from 'aws-cdk-lib/aws-lambda';
import { BlockPublicAccess, Bucket, EventType, HttpMethods } from 'aws-cdk-lib/aws-s3';
import { LambdaDestination } from 'aws-cdk-lib/aws-s3-notifications';
import { checkPreview } from './functions/check-preview/resource';
import { data } from './data/resource';
import { deleteRun } from './functions/delete-run/resource';
import { designRoom } from './functions/design-room/resource';
import { runStats } from './functions/run-stats/resource';
import { sharePage } from './functions/share-page/resource';
import { submitRun } from './functions/submit-run/resource';

const backend = defineBackend({ data, submitRun, designRoom, sharePage, runStats, deleteRun, checkPreview });

// Every function lives in the data stack (resourceGroupName 'data'), so
// tables, the bucket and functions can reference each other without
// circular dependencies between stacks.
const runTable = backend.data.resources.tables['Run'];
const statsTable = backend.data.resources.tables['Stats'];
// (Stack.of(runTable) would be the table's own nested stack; the functions'
// stack is the data stack itself.)
const dataStack = Stack.of(backend.submitRun.resources.lambda);
const APP_ORIGIN = APP_URL;

// ---- submitRun: verifies and writes runs, hands out preview upload slots
runTable.grantWriteData(backend.submitRun.resources.lambda);
backend.submitRun.addEnvironment('RUN_TABLE_NAME', runTable.tableName);

// ---- per-visitor daily limits (amplify/functions/shared/limit.ts): counters
// live in Stats under a salted IP hash and expire by TTL after two days.
backend.data.resources.cfnResources.amplifyDynamoDbTables['Stats'].timeToLiveAttribute = { attributeName: 'ttl', enabled: true };
// A fresh random salt each deploy (counters just restart), so stored hashes
// can't be matched to IPs by someone who reads this public repo.
const limitSalt = randomBytes(18).toString('base64url');
statsTable.grantWriteData(backend.submitRun.resources.lambda);
backend.submitRun.addEnvironment('STATS_TABLE_NAME', statsTable.tableName);
backend.submitRun.addEnvironment('LIMIT_SALT', limitSalt);
backend.designRoom.addEnvironment('LIMIT_SALT', limitSalt);

// ---- S3: link preview pictures (private; served through share-page)
const shareBucket = new Bucket(dataStack, 'SharePreviews', {
  blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
  enforceSSL: true,
  cors: [{
    allowedMethods: [HttpMethods.POST],
    allowedOrigins: [APP_ORIGIN, 'http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5174'],
    allowedHeaders: ['*'],
  }],
  // previews only matter while links are being shared; judging ends Feb 2027
  lifecycleRules: [{ expiration: Duration.days(400) }],
});
shareBucket.grantPut(backend.submitRun.resources.lambda);
backend.submitRun.addEnvironment('SHARE_BUCKET', shareBucket.bucketName);

// ---- check-preview: each uploaded picture is checked as it lands (S3
// event), and deleted if it isn't a 1200 x 630 PNG or Rekognition flags it
const checker = backend.checkPreview.resources.lambda;
shareBucket.grantRead(checker, 'og/*');
shareBucket.grantDelete(checker, 'og/*');
checker.addToRolePolicy(new PolicyStatement({ actions: ['rekognition:DetectModerationLabels'], resources: ['*'] }));
backend.checkPreview.addEnvironment('CHECK_ENABLED', 'true');
shareBucket.addEventNotification(EventType.OBJECT_CREATED, new LambdaDestination(checker), { prefix: 'og/', suffix: '.png' });

// ---- share-page: /h/<id> preview pages, via a public Lambda Function URL
runTable.grantReadData(backend.sharePage.resources.lambda);
shareBucket.grantRead(backend.sharePage.resources.lambda);
backend.sharePage.addEnvironment('RUN_TABLE_NAME', runTable.tableName);
backend.sharePage.addEnvironment('SHARE_BUCKET', shareBucket.bucketName);
const shareUrl = backend.sharePage.resources.lambda.addFunctionUrl({ authType: FunctionUrlAuthType.NONE });

// ---- run-stats: anonymous totals from the Run table's DynamoDB stream
statsTable.grantWriteData(backend.runStats.resources.lambda);
backend.runStats.addEnvironment('STATS_TABLE_NAME', statsTable.tableName);
const streamPolicy = new PolicyStatement({
  actions: ['dynamodb:DescribeStream', 'dynamodb:GetRecords', 'dynamodb:GetShardIterator', 'dynamodb:ListStreams'],
  resources: [runTable.tableStreamArn!],
});
backend.runStats.resources.lambda.addToRolePolicy(streamPolicy);
const mapping = new EventSourceMapping(dataStack, 'RunStatsStream', {
  target: backend.runStats.resources.lambda,
  eventSourceArn: runTable.tableStreamArn!,
  startingPosition: StartingPosition.LATEST,
  batchSize: 50,
  maxBatchingWindow: Duration.seconds(5),
  retryAttempts: 2,
  bisectBatchOnError: true,
});
// the stream read permission must exist before the mapping is created
const streamGrant = backend.runStats.resources.lambda.role?.node.tryFindChild('DefaultPolicy');
if (streamGrant) mapping.node.addDependency(streamGrant);

// ---- delete-run: the owner removes their home, preview and town entry
runTable.grantReadWriteData(backend.deleteRun.resources.lambda);
statsTable.grantReadWriteData(backend.deleteRun.resources.lambda);
shareBucket.grantDelete(backend.deleteRun.resources.lambda);
backend.deleteRun.addEnvironment('RUN_TABLE_NAME', runTable.tableName);
backend.deleteRun.addEnvironment('STATS_TABLE_NAME', statsTable.tableName);
backend.deleteRun.addEnvironment('SHARE_BUCKET', shareBucket.bucketName);

// ---- design-room: Amazon Bedrock (Nova Lite), plus the daily cap counter
statsTable.grantWriteData(backend.designRoom.resources.lambda);
backend.designRoom.addEnvironment('STATS_TABLE_NAME', statsTable.tableName);
backend.designRoom.resources.lambda.addToRolePolicy(new PolicyStatement({
  actions: ['bedrock:InvokeModel'],
  resources: [`arn:aws:bedrock:${dataStack.region}::foundation-model/amazon.nova-lite-v1:0`],
}));

backend.addOutput({ custom: { sharePageUrl: shareUrl.url } });

// Tag everything so the cost of this project is easy to find.
Tags.of(backend.stack).add('project', 'playprint');
