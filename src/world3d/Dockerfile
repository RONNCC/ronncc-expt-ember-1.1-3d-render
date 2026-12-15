# Static viewer for the three.js scene: three + http-server only (puppeteer-core is for capture, not viewing).
# Build (repo root):  docker build -t ember3d-viewer src/world3d
# Run:                docker run -d --name ember3d-viewer -p 8932:8932 ember3d-viewer
FROM node:22-alpine
WORKDIR /srv
# No package.json yet, so only three is installed (not puppeteer-core).
RUN npm install --no-save --no-package-lock --no-audit --no-fund three@0.187 \
 && npm install -g --no-audit --no-fund http-server@14 \
 && mkdir fonts
COPY *.html *.js ./
EXPOSE 8932
# -c-1: no caching, so edits/mounted fonts show on reload.
CMD ["http-server", "/srv", "-p", "8932", "-c-1"]
