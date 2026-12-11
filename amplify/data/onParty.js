// Subscription handler for onParty: only deliver updates for the game this
// screen or phone is in.
import { extensions, util } from '@aws-appsync/utils';

export function request() {
  return {};
}

export function response(ctx) {
  extensions.setSubscriptionFilter(util.transform.toSubscriptionFilter({ code: { eq: ctx.args.code } }));
  return null;
}
