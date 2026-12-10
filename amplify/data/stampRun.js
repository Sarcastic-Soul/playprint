// AppSync JavaScript resolver for stampRun: adds 1 to one stamp count on a
// run. The stamp must be one of a fixed set, and the run must exist (the
// counts map is created by submitRun, so old runs without it are refused).
import { util } from '@aws-appsync/utils';

const STAMPS = ['wave', 'heart', 'cozy', 'wow', 'sun'];

export function request(ctx) {
  const { id, stamp } = ctx.args;
  if (!STAMPS.includes(stamp)) util.error('Unknown stamp', 'BadRequest');
  return {
    operation: 'UpdateItem',
    key: util.dynamodb.toMapValues({ id }),
    update: {
      expression: 'ADD stamps.#k :one SET updatedAt = :now',
      expressionNames: { '#k': stamp },
      expressionValues: util.dynamodb.toMapValues({ ':one': 1, ':now': util.time.nowISO8601() }),
    },
    condition: { expression: 'attribute_exists(id) AND attribute_exists(stamps)' },
  };
}

export function response(ctx) {
  if (ctx.error) util.error('Could not leave a stamp', 'StampFailed');
  // id is returned so the onStamp subscription can filter by home
  return { id: ctx.args.id, stamps: ctx.result.stamps };
}
