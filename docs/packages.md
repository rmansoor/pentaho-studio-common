<!-- SPDX-FileCopyrightText: 2027 CrossWalk Data
     SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary -->
# studio-common in GitHub Packages

Since CWBA-1320, every push to `main` deploys the tested jar to this repository's own GitHub Packages Maven registry
(job `packages` in `.github/workflows/studio-common.yml`):

| | |
|---|---|
| Coordinates | `org.pentaho.studio:studio-common:<VERSION>`, where `VERSION` is the file at the root (`X.Y.Z-SNAPSHOT`) |
| Registry URL | `https://maven.pkg.github.com/rmansoor/pentaho-studio-common` |
| Package page | https://github.com/rmansoor/pentaho-studio-common/packages |
| What | the jar the `build` job tested, with a generated pom that has **no dependencies** (the jar compiles against the server's own jars; at run time the server or the plugin that bundles it provides everything) |
| Not there | releases (`X.Y.Z`): only snapshots go to the registry. The first release to the registry is a separate story and needs the user's yes. The `@studio/common` web source is not a Maven artifact: builds that need it still check out this repository. |

The rolling `snapshot` pre-release (same jar, with its `.sha256`) stays as it is.

## Reading it from another repository

GitHub Packages asks for a token even for a public package, and another repository's workflow `GITHUB_TOKEN` cannot be
relied on to read this repository's Maven packages. A consumer therefore needs:

1. **A token**: a personal access token (classic) of an account that can see `rmansoor/pentaho-studio-common`, with the
   single scope **`read:packages`**. Nothing else: not `repo`, not `write:packages`. Fine-grained tokens do not work with
   the Maven registry.
2. **A repository secret** holding it: **`PACKAGES_READ_TOKEN`**, the name `rmansoor/pentaho-platform` already uses for the
   same kind of token (Settings > Secrets and variables > Actions > New repository secret). One token can be stored in
   several repositories.
3. **A Maven server entry** whose id matches the repository id below. In CI, `actions/setup-java` writes it:

   ```yaml
   - uses: actions/setup-java@v5
     with:
       distribution: temurin
       java-version: '21'
       server-id: studio-common
       server-username: GITHUB_ACTOR          # names of environment variables, not values
       server-password: PACKAGES_READ_TOKEN
   - name: Build
     env:
       PACKAGES_READ_TOKEN: ${{ secrets.PACKAGES_READ_TOKEN }}
     run: mvn -B -ntp verify
   ```

   Or by hand in `settings.xml` (on a laptop: `~/.m2/settings.xml`, with the token in the environment, never in the file):

   ```xml
   <servers>
     <server>
       <id>studio-common</id>
       <username>${env.GITHUB_ACTOR}</username>
       <password>${env.PACKAGES_READ_TOKEN}</password>
     </server>
   </servers>
   ```

4. **The repository and the dependency** in the consumer's `pom.xml` (or in a profile of `settings.xml`):

   ```xml
   <repositories>
     <repository>
       <id>studio-common</id>
       <url>https://maven.pkg.github.com/rmansoor/pentaho-studio-common</url>
       <releases><enabled>false</enabled></releases>
       <snapshots><enabled>true</enabled></snapshots>
     </repository>
   </repositories>

   <dependency>
     <groupId>org.pentaho.studio</groupId>
     <artifactId>studio-common</artifactId>
     <version>0.9.0-SNAPSHOT</version>   <!-- this repository's VERSION -->
   </dependency>
   ```

   A settings file with a `*` mirror (as `rmansoor/pentaho-platform`'s CI has) must leave this id out: `mirrorOf` `*,!studio-common`.

### Check that a token works

```sh
export GITHUB_ACTOR=<account> PACKAGES_READ_TOKEN=<the read:packages token>
mvn -B -ntp -s <settings.xml with the server entry> org.apache.maven.plugins:maven-dependency-plugin:3.8.1:get \
  -DremoteRepositories=studio-common::default::https://maven.pkg.github.com/rmansoor/pentaho-studio-common \
  -Dartifact=org.pentaho.studio:studio-common:0.9.0-SNAPSHOT -Dtransitive=false
```

`401 Unauthorized` means the token is missing, expired or lacks `read:packages`; `Could not find artifact` after a
successful login means that version has not been deployed (check `VERSION` on `main` and the package page).

## The private Studio repositories

`pentaho-studio-models` and `pentaho-studio-pipelines` are private, and every Actions minute there is billed. They were
**not changed** by CWBA-1320 and keep building studio-common from its source (they also need the `@studio/common` web
source, which only a checkout gives). If one of them switches its jar to the registry later, in one reviewed push:

- add the secret `PACKAGES_READ_TOKEN` (above) to that repository;
- replace its "Install the studio-common jar" step (`mvn install` in `pentaho-studio-common/java`) with the server entry and
  repository above, and keep the checkout of this repository for the web source;
- pin the version to this repository's `VERSION` on the branch it builds against, as the build does today.

Public Studio repositories (dashboards, reporting, analytics-studio) follow the same steps; they pay nothing for CI minutes
but need the same token, because the registry asks for one.
