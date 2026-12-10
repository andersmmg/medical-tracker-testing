# Notes for agents

## Version bumps

Bump the version with npm only:

```sh
npm version patch --no-git-tag-version
```

This updates `package.json` and `package-lock.json` together and keeps the lockfile valid.

Never edit the version strings with `sed` or a text replace. That edit broke `package-lock.json` at 0.6.38: it dropped a comma and `npm ci` then failed.

After a bump, run `npm ci` to confirm the lockfile still installs.

`npm run check:lockfile` fails if `package-lock.json` is not valid JSON. The Dockerfile runs it before `npm ci`.
