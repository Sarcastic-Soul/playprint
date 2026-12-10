// Where the app is hosted. scripts/deploy.sh sets PLAYPRINT_APP_URL from the
// Amplify app id and branch, so a fork deploys with its own address; the
// default is this project's live app.
export const APP_URL = (process.env.PLAYPRINT_APP_URL ?? 'https://main.dcm7xr6mh0a1c.amplifyapp.com').replace(/\/+$/, '');
