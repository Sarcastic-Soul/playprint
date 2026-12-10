import { defineFunction } from '@aws-amplify/backend';

// Checks every uploaded share picture (S3 og/<id>.png) as it lands: it must
// be a real 1200 x 630 PNG, and Amazon Rekognition must find nothing unsafe
// in it. Anything else is deleted, and the link falls back to the default
// picture. The browser makes these pictures, so the server can't trust them.
export const checkPreview = defineFunction({
  name: 'check-preview',
  entry: './handler.ts',
  runtime: 22,
  memoryMB: 256,
  timeoutSeconds: 15,
  resourceGroupName: 'data',
});
