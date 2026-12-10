// Pipeline step before stampRun and guessRun: at most 100 of each per home
// per day, so one home's counts can't be pumped up by a script.
import { util } from '@aws-appsync/utils';

const MAX = 100;

export function request(ctx) {
  const id = ctx.args.id;
  if (typeof id !== 'string' || id.length > 20) util.error('Unknown home', 'BadRequest');
  const day = util.time.nowISO8601().slice(0, 10);
  return {
    operation: 'UpdateItem',
    key: util.dynamodb.toMapValues({ id: `rate-${ctx.info.fieldName}-${id}-${day}` }),
    update: {
      expression: 'ADD #u :one SET #ttl = :ttl',
      expressionNames: { '#u': 'uses', '#ttl': 'ttl' },
      expressionValues: util.dynamodb.toMapValues({ ':one': 1, ':ttl': util.time.nowEpochSeconds() + 172800 }),
    },
    condition: {
      expression: 'attribute_not_exists(#u) OR #u < :max',
      expressionNames: { '#u': 'uses' },
      expressionValues: util.dynamodb.toMapValues({ ':max': MAX }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error('This home has had a lot of visitors today. Try again tomorrow', 'TooMany');
  return {};
}
