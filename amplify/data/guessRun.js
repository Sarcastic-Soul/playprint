// AppSync JavaScript resolver for guessRun: a visitor guessed how the owner
// played, then saw the answers. Adds their score to the home's counters (no
// names, no individual guesses): guessers + 1, guessRight + right, guessAsked + asked.
// The counters live in the same map as the stamps, so onStamp delivers both live.
import { util } from '@aws-appsync/utils';

export function request(ctx) {
  const { id, right, asked } = ctx.args;
  // GraphQL Int already guarantees whole numbers; check the ranges
  if (asked < 1 || asked > 4) util.error('Bad guess count', 'BadRequest');
  if (right < 0 || right > asked) util.error('Bad guess score', 'BadRequest');
  return {
    operation: 'UpdateItem',
    key: util.dynamodb.toMapValues({ id }),
    update: {
      expression: 'ADD stamps.#n :one, stamps.#r :right, stamps.#a :asked SET updatedAt = :now',
      expressionNames: { '#n': 'guessers', '#r': 'guessRight', '#a': 'guessAsked' },
      expressionValues: util.dynamodb.toMapValues({ ':one': 1, ':right': right, ':asked': asked, ':now': util.time.nowISO8601() }),
    },
    condition: { expression: 'attribute_exists(id) AND attribute_exists(stamps)' },
  };
}

export function response(ctx) {
  if (ctx.error) util.error('Could not save the guesses', 'GuessFailed');
  return { id: ctx.args.id, stamps: ctx.result.stamps };
}
