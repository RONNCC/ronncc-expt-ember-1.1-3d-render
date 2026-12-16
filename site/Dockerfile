# Build/verify image for the GitHub Pages viewer: node + the living-world deps (for recording the tape) + chromium (for checks).
# Context is src/living so only its package.json is copied: docker build -t pagesviewer -f site/Dockerfile src/living
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-dejavu-core fonts-noto-cjk ca-certificates git \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /deps
COPY package.json ./
RUN npm install --no-audit --no-fund
