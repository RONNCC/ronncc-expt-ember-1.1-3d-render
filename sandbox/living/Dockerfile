# Debian chromium: Alpine chromium lacked WebGL (swiftshader) in earlier tests.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium ffmpeg fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium CHROME_PATH=/usr/bin/chromium
WORKDIR /app/src/living
COPY src/living/package.json ./
RUN npm install --no-audit --no-fund
COPY src/living/ ./
CMD ["npm", "test"]
