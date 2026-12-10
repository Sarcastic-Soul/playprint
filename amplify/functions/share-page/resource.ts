import { defineFunction } from '@aws-amplify/backend';
import { APP_URL } from '../../appUrl';

// Link previews: chat apps (WhatsApp, Discord, Slack) do not run JavaScript,
// so a share link needs server-made <meta> tags to show that person's home.
// Served at /h/<id> (an Amplify Hosting rewrite to this function's URL).
export const sharePage = defineFunction({
  name: 'share-page',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 256,
  timeoutSeconds: 5,
  resourceGroupName: 'data',
  environment: {
    APP_URL: `${APP_URL}/`,
  },
});
