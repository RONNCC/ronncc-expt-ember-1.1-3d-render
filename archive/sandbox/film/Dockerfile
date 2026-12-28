# Film-restore sandbox: re-renders the full 122.767 s / 3683-frame v2.0.0-rebuild film from git
# (src/world3d/render.mjs, headless Chromium + SwiftShader WebGL), encodes it like the release and
# compares against the release asset with ffmpeg ssim/psnr.
# Build (repo root): docker build -t ember3d-film --build-arg REF=<sha before 2026-12-28> sandbox/film
# Run:               docker run --rm --name ember3d-film --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-film
FROM zenika/alpine-chrome:with-puppeteer
USER root
RUN apk add --no-cache ffmpeg git curl
ARG REPO=https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render
# The last main with src/world3d at this path; it is archive/src/world3d since.
ARG REF=853ded10d79044973eed3a00d505216a6b86ceba
RUN git clone -q "$REPO" /opt/ember/repo \
 && git -C /opt/ember/repo checkout -q "$REF" \
 && git -C /opt/ember/repo rev-parse HEAD > /opt/ember/REPO_SHA
WORKDIR /opt/ember/repo/src/world3d
RUN npm install --no-audit --no-fund && sh fetch-fonts.sh
COPY restore-film.sh /usr/local/bin/restore-film.sh
EXPOSE 8951
ENTRYPOINT ["sh", "/usr/local/bin/restore-film.sh"]
