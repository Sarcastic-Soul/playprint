// Pipeline step before stampRun and guessRun: a daily ceiling across the
// whole site, so a script can't run up the bill. Counts live on the Stats
// table and DynamoDB deletes them after two days (TTL).
import { util } from '@aws-appsync/utils';

/** Daily ceiling per operation (answers come 8 a game per player, so more of those). */
const MAX = { stampRun: 3000, guessRun: 3000, joinParty: 3000, answerParty: 20000 };

export function request(ctx) {
  const day = util.time.nowISO8601().slice(0, 10);
  return {
    operation: 'UpdateItem',
    key: util.dynamodb.toMapValues({ id: `cap-${ctx.info.fieldName}-${day}` }),
    update: {
      expression: 'ADD #u :one SET #ttl = :ttl',
      expressionNames: { '#u': 'uses', '#ttl': 'ttl' },
      expressionValues: util.dynamodb.toMapValues({ ':one': 1, ':ttl': util.time.nowEpochSeconds() + 172800 }),
    },
    condition: {
      expression: 'attribute_not_exists(#u) OR #u < :max',
      expressionNames: { '#u': 'uses' },
      expressionValues: util.dynamodb.toMapValues({ ':max': MAX[ctx.info.fieldName] || 3000 }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error('Playprint is very busy today. Try again tomorrow', 'TooMany');
  return {};
}
