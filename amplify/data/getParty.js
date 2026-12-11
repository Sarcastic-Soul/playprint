// AppSync JavaScript resolver for getParty(code): read a live game (the next
// pipeline step turns it into the public view).
import { util } from '@aws-appsync/utils';

export function request(ctx) {
  if (!util.matches('^[A-HJKMNP-Z]{4}$', ctx.args.code)) util.error('Bad game code', 'BadRequest');
  return { operation: 'GetItem', key: util.dynamodb.toMapValues({ id: ctx.args.code }) };
}

export function response(ctx) {
  if (ctx.error) util.error('Could not read the game', 'ReadFailed');
  return ctx.result;
}
