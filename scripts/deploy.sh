#!/usr/bin/env bash
# Deploy Playprint to AWS Amplify (backend + hosting) without a Git
# connection. Usage:
#   AMPLIFY_APP_ID=<app id> AWS_PROFILE_NAME=<profile> scripts/deploy.sh [backend|frontend|all]
# Needs: AWS credentials for the profile, Node 22+, npm ci done.
set -euo pipefail

APP_ID="${AMPLIFY_APP_ID:?set AMPLIFY_APP_ID}"
PROFILE="${AWS_PROFILE_NAME:?set AWS_PROFILE_NAME}"
REGION="${AWS_REGION:-us-east-1}"
BRANCH="${BRANCH:-main}"
WHAT="${1:-all}"
WORK="${TMPDIR:-/tmp}/playprint-deploy"
mkdir -p "$WORK"
cd "$(dirname "$0")/.."

aws_() { aws "$@" --profile "$PROFILE" --region "$REGION"; }

if [[ "$WHAT" == backend || "$WHAT" == all ]]; then
  echo "== Backend (AppSync, DynamoDB, Lambda)"
  # pipeline-deploy has no --profile flag, so the profile is scoped to this
  # one process only.
  CI=1 AWS_PROFILE="$PROFILE" AWS_REGION="$REGION" npx ampx pipeline-deploy --branch "$BRANCH" --app-id "$APP_ID"
fi

if [[ "$WHAT" == frontend || "$WHAT" == all ]]; then
  echo "== Frontend"
  [[ -f amplify_outputs.json ]] || npx ampx generate outputs --app-id "$APP_ID" --branch "$BRANCH" --profile "$PROFILE"
  npm run build
  (cd dist && rm -f "$WORK/site.zip" && zip -qr "$WORK/site.zip" .)
  read -r JOB_ID URL < <(aws_ amplify create-deployment --app-id "$APP_ID" --branch-name "$BRANCH" --query '[jobId,zipUploadUrl]' --output text)
  curl -sS --fail -X PUT -H 'Content-Type: application/zip' --upload-file "$WORK/site.zip" "$URL" -o /dev/null
  aws_ amplify start-deployment --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB_ID" --query 'jobSummary.status' --output text
  for _ in $(seq 1 60); do
    STATUS=$(aws_ amplify get-job --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB_ID" --query 'job.summary.status' --output text)
    [[ "$STATUS" == SUCCEED || "$STATUS" == FAILED || "$STATUS" == CANCELLED ]] && break
    sleep 5
  done
  echo "Job $JOB_ID: $STATUS"
  echo "URL: https://$BRANCH.$APP_ID.amplifyapp.com"
  [[ "$STATUS" == SUCCEED ]]
fi
