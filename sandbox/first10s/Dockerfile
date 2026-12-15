# First-10s three.js sandbox restore: runner + capture + ffmpeg compare.
# Build (repo root as context):
#   docker build -f sandbox/first10s/Dockerfile -t ember3d-first10s .
# Run: see sandbox/first10s/REPORT.md (mount -v ember3d-restore:/restore).
FROM zenika/alpine-chrome:with-puppeteer
USER root
RUN apk add --no-cache ffmpeg
WORKDIR /usr/src/app
# three r187 = latest on npm when the sandbox build ran (2026-12-11); the sister world3d build pins ^0.187.0.
RUN npm install --no-save --no-audit --no-fund three@0.187.0
COPY src-3d-first10s-sandbox/ ./
ENV FIRST10S_PORT=8952
CMD ["node", "render.mjs", "--out", "/restore/first10s/frames"]
