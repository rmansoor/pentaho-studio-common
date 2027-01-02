#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2027 CrossWalk Data
# SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary
# Deploys an already built studio-common jar with its pom to this repository's GitHub Packages (CWBA-1320):
#   org.pentaho.studio:studio-common at https://maven.pkg.github.com/<owner>/<repo>
# Nothing is rebuilt: the jar is the one the build job tested. See docs/packages.md for the consumer side.
#
# The pom deployed with it is a generated one with no dependencies, not java/pom.xml: that pom compiles against the
# server's jars as system-scope dependencies with paths on the build machine, which a consumer's Maven tries (and fails)
# to resolve. Everything the jar needs at run time comes from the server or from the plugin that bundles it.
#
#   deploy-package.sh <jar> <pom> [--dry-run]
#
# Needs a Maven server `github` in settings.xml (actions/setup-java with server-id: github writes it, reading
# GITHUB_ACTOR and GITHUB_TOKEN) and a token with packages: write. The pom's version must match the jar's file name.
# With --dry-run it prints what it would deploy and deploys nothing.
set -euo pipefail

jar=${1:?usage: deploy-package.sh <jar> <pom> [--dry-run]}
pom=${2:?usage: deploy-package.sh <jar> <pom> [--dry-run]}
dry=${3:-}
# PACKAGES_URL overrides the target, e.g. file:///tmp/repo to try it without a token.
url=${PACKAGES_URL:-https://maven.pkg.github.com/${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}}

[ -f "$jar" ] || { echo "::error::No jar at $jar"; exit 1; }
[ -f "$pom" ] || { echo "::error::No pom at $pom"; exit 1; }
jar=$(cd "$(dirname "$jar")" && pwd)/$(basename "$jar")
pom=$(cd "$(dirname "$pom")" && pwd)/$(basename "$pom")

# The project's own groupId, artifactId and version (the first of each, outside <parent>; this pom has no parent).
field() { sed -n "s:^  <$1>\(.*\)</$1>.*:\1:p" "$pom" | head -1; }
group=$(field groupId); artifact=$(field artifactId); version=$(field version)
[ -n "$group" ] && [ -n "$artifact" ] && [ -n "$version" ] || { echo "::error::Could not read groupId/artifactId/version from $pom"; exit 1; }
case "$(basename "$jar")" in
  "$artifact-$version.jar") ;;
  *) echo "::error::$jar is not $artifact-$version.jar: the pom and the jar are from different versions"; exit 1 ;;
esac

echo "$group:$artifact:$version -> $url"
{ echo "GitHub Packages: \`$group:$artifact:$version\` to $url"; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
if [ "$dry" = --dry-run ]; then
  echo "Dry run: nothing deployed."
  exit 0
fi

# deploy-file needs no project: run it outside the checkout, so the repository's own pom and its plugins stay out of it.
cd "${RUNNER_TEMP:-/tmp}"
mvn -B -ntp org.apache.maven.plugins:maven-deploy-plugin:3.1.2:deploy-file \
  -Dfile="$jar" -DgroupId="$group" -DartifactId="$artifact" -Dversion="$version" -Dpackaging=jar -DgeneratePom=true \
  -DrepositoryId=github -Durl="$url"
