#!/bin/sh
# Vercel ignore command: exit 1 to build, exit 0 to skip.
# main deploys only when the commit message contains prod-build.
# dev deploys only when the commit message contains dev-build.

ref="$VERCEL_GIT_COMMIT_REF"
msg="$VERCEL_GIT_COMMIT_MESSAGE"

echo "Branch: $ref"
echo "Commit: $msg"

if [ "$ref" = "main" ] && printf '%s' "$msg" | grep -q 'prod-build'; then
  echo "Building production."
  exit 1
fi

if [ "$ref" = "dev" ] && printf '%s' "$msg" | grep -q 'dev-build'; then
  echo "Building dev."
  exit 1
fi

echo "Skipping build. Include prod-build on main or dev-build on dev to deploy."
exit 0
