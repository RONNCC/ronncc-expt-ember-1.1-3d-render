# Living world tests

CI: `.github/workflows/living-tests.yml` runs on every push/PR touching `src/living/**`
(runner `blacksmith-2vcpu-ubuntu-2404` only). Two jobs:

- `test`: `npm install` + `npm test` (`node --test test/*.test.mjs`).
- `determinism`: `node record.mjs --seconds 10` twice; the two `sha256=` tape hashes must match.

There is no `package-lock.json` here, so CI uses `npm install` with the npm cache keyed on `package.json`.

## Run locally in Docker

From the repo root (unit tests only, no chromium needed):

```sh
docker run --rm --cpus 2 --memory 4g --name living-test-1 \
  -v "$PWD/src/living:/src:ro" node:22-bookworm-slim \
  bash -c 'cp -r /src /w && cd /w && npm install --no-audit --no-fund && npm test'
```

Determinism check (same container recipe):

```sh
docker run --rm --cpus 2 --memory 4g --name living-det-1 \
  -v "$PWD/src/living:/src:ro" node:22-bookworm-slim \
  bash -c 'cp -r /src /w && cd /w && npm install --no-audit --no-fund >/dev/null &&
    a=$(node record.mjs --seconds 10 --out out/a | sed -n "s/.*sha256=//p") &&
    b=$(node record.mjs --seconds 10 --out out/b | sed -n "s/.*sha256=//p") &&
    echo "$a $b" && test -n "$a" && test "$a" = "$b"'
```

Full image with chromium (for render/screenshot work), using `sandbox/living/Dockerfile`:

```sh
docker build -f sandbox/living/Dockerfile -t living .
docker run --rm --cpus 2 --memory 4g --name living-test-2 living   # runs npm test
```

Validate the workflow:

```sh
docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest -no-color
```
