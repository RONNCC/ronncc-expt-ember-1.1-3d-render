# First-10s glTF export: builds both shots in headless Chromium and writes .glb + index.json.
# Build (repo root as context, after the ember3d-first10s image from ./Dockerfile exists):
#   docker build -f sandbox/first10s/export.Dockerfile -t ember3d-first10s-gltf .
# Run: docker run --rm --cpus 4 --memory 6g --shm-size 1g -v ember3d-restore:/restore ember3d-first10s-gltf
FROM ember3d-first10s
COPY src-3d-first10s-sandbox/ ./
ENV FIRST10S_PORT=8962
CMD ["node", "export-gltf.mjs", "--out", "/restore/gltf/first10s"]
