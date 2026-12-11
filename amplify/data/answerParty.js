// AppSync JavaScript resolver for answerParty(code, pid, round, level): a
// player's answer for the open round. Only joined players, only while the
// round is open and before its time runs out; answering again replaces it.
import { util } from '@aws-appsync/utils';

const GRACE_MS = 2000;

export function request(ctx) {
  const { code, pid, round, level } = ctx.args;
  if (!util.matches('^[A-HJKMNP-Z]{4}$', code)) util.error('Bad game code', 'BadRequest');
  if (!util.matches('^[A-Za-z0-9]{24}$', pid)) util.error('Bad player', 'BadRequest');
  if (round < 1 || round > 8 || level < 0 || level > 2) util.error('Bad answer', 'BadRequest');
  return {
    operation: 'UpdateItem',
    key: util.dynamodb.toMapValues({ id: code }),
    update: {
      expression: 'SET #ans.#rk.#pid = :level',
      expressionNames: { '#ans': 'answers', '#rk': `r${round}`, '#pid': pid },
      expressionValues: util.dynamodb.toMapValues({ ':level': level }),
    },
    condition: {
      expression: '#ph = :ask AND #round = :r AND attribute_exists(#pl.#pid) AND #q.#ends > :late',
      expressionNames: { '#ph': 'phase', '#round': 'round', '#pl': 'players', '#pid': pid, '#q': 'question', '#ends': 'ends' },
      expressionValues: util.dynamodb.toMapValues({ ':ask': 'ask', ':r': round, ':late': util.time.nowEpochMilliSeconds() - GRACE_MS }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error('Too late for this round', 'AnswerClosed');
  return ctx.result;
}
