# glTF-export sandbox: exports every camera shot S01..S18 of src/world3d/scene.html as a binary glTF
# (src/world3d/export-gltf.mjs + export-gltf-page.js: three's GLTFExporter in headless Chromium/SwiftShader).
# Build (repo root): docker build -t ember3d-gltf --build-arg REF=<sha before 2026-12-28> sandbox/gltf
# Run:               docker run --rm --name ember3d-gltf --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-gltf
# Output:            /restore/gltf/world3d/S<NN>.glb, index.json, export-details.json, REPO_SHA
FROM zenika/alpine-chrome:with-puppeteer
USER root
RUN apk add --no-cache git curl
ARG REPO=https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render
# The last main with src/world3d at this path; it is archive/src/world3d since.
ARG REF=853ded10d79044973eed3a00d505216a6b86ceba
RUN git clone -q "$REPO" /opt/ember/repo \
 && git -C /opt/ember/repo checkout -q "$REF" \
 && git -C /opt/ember/repo rev-parse HEAD > /opt/ember/REPO_SHA
WORKDIR /opt/ember/repo/src/world3d
# gltf-validator (Khronos reference validator) is only needed by the export check, so it stays out of package.json
RUN npm install --no-audit --no-fund && npm install --no-save --no-audit --no-fund gltf-validator@2.0.0-dev.3.10 && sh fetch-fonts.sh
ENV OUT=/restore/gltf/world3d
EXPOSE 8961
ENTRYPOINT ["sh", "-c", "mkdir -p \"$OUT\" && cp /opt/ember/REPO_SHA \"$OUT/REPO_SHA\" && exec node export-gltf.mjs --out \"$OUT\" --port 8961 --gpu swiftshader --chrome /usr/bin/chromium-browser \"$@\"", "--"]
