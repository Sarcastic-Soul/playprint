// AppSync JavaScript resolver for joinParty(code, pid, name): a phone joins a
// live game. The name is a number for two fixed word lists ("Brave Otter"),
// so there is no free text. A player who joins again keeps their score.
import { util } from '@aws-appsync/utils';

const ADJECTIVES = 24;
const ANIMALS = 24;
const MAX_PLAYERS = 60;

export function request(ctx) {
  const { code, pid, name } = ctx.args;
  if (!util.matches('^[A-HJKMNP-Z]{4}$', code)) util.error('Bad game code', 'BadRequest');
  if (!util.matches('^[A-Za-z0-9]{24}$', pid)) util.error('Bad player', 'BadRequest');
  if (name < 0 || Math.floor(name / 100) >= ADJECTIVES || name % 100 >= ANIMALS) util.error('Bad name', 'BadRequest');
  return {
    operation: 'UpdateItem',
    key: util.dynamodb.toMapValues({ id: code }),
    update: {
      expression: 'SET #pl.#pid = if_not_exists(#pl.#pid, :p), updatedAt = :now',
      expressionNames: { '#pl': 'players', '#pid': pid },
      expressionValues: util.dynamodb.toMapValues({ ':p': { n: name, s: 0 }, ':now': util.time.nowISO8601() }),
    },
    condition: {
      expression: 'attribute_exists(id) AND #ph <> :end AND (attribute_exists(#pl.#pid) OR size(#pl) < :max)',
      expressionNames: { '#ph': 'phase', '#pl': 'players', '#pid': pid },
      expressionValues: util.dynamodb.toMapValues({ ':end': 'end', ':max': MAX_PLAYERS }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error('That game is full, over, or not there', 'JoinFailed');
  return ctx.result;
}
