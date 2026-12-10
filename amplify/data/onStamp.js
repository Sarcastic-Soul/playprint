// Subscription handler for onStamp: only deliver stamps for the home the
// visitor is looking at.
import { extensions, util } from '@aws-appsync/utils';

export function request() {
  return {};
}

export function response(ctx) {
  extensions.setSubscriptionFilter(util.transform.toSubscriptionFilter({ id: { eq: ctx.args.id } }));
  return null;
}
