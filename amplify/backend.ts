import { defineBackend } from '@aws-amplify/backend';
import { Tags } from 'aws-cdk-lib';
import { data } from './data/resource';
import { submitRun } from './functions/submit-run/resource';

const backend = defineBackend({ data, submitRun });

// The Lambda writes runs straight to the Run table (same stack, see
// resourceGroupName in its resource file).
const runTable = backend.data.resources.tables['Run'];
runTable.grantWriteData(backend.submitRun.resources.lambda);
backend.submitRun.addEnvironment('RUN_TABLE_NAME', runTable.tableName);

// Tag everything so the cost of this project is easy to find.
Tags.of(backend.stack).add('project', 'playprint');
