# Tools lane: critic.mjs + tools/w3src/dbg*.mjs + src/world3d/harness.mjs in headless Chromium (SwiftShader WebGL).
# Build from repo root:  docker build -f sandbox/tools/Dockerfile -t ember3d-tools .
# Run (example):         docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-tools \
#                          node src/world3d/harness.mjs --times 3,38 --out /restore/tools/stillsX --port 8955
FROM zenika/alpine-chrome:with-puppeteer
WORKDIR /app
COPY --chown=chrome:chrome src/world3d src/world3d
COPY --chown=chrome:chrome tools tools
# Noto Sans CJK (upstream, SIL OFL) — fetched at build, never committed.
RUN cd src/world3d && npm install --no-audit --no-fund --omit=dev puppeteer-core@^26.1.0 three@^0.187.0 \
 && mkdir -p fonts && for f in Regular Bold; do \
      wget -q -O fonts/NotoSansCJK-$f.ttc https://github.com/notofonts/noto-cjk/raw/Sans2.004/Sans/OTC/NotoSansCJK-$f.ttc; done \
 && ln -s /app/src/world3d/node_modules /app/tools/node_modules
ENV WORLD_CHROME=/usr/bin/chromium-browser WORLD_GPU=swiftshader WORLD_PORT=8955
ENTRYPOINT []
CMD ["node", "tools/critic.mjs", "--smoke", "--out", "/restore/tools/critic-smoke"]
