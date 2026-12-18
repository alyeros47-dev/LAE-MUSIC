# Temporary read-only design inspection: no database, provider SDK or credentials.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
COPY scripts/creator-inspection-server.cjs scripts/gospel-inspection-server.cjs scripts/studio-inspection-fixture.cjs scripts/artist-inspection-fixture.cjs scripts/prepaid-inspection-fixture.cjs scripts/ambassador-inspection-fixture.cjs ./scripts/
COPY tests/partner-accounting-browser-fixture.cjs ./tests/partner-accounting-browser-fixture.cjs
COPY tests/fixtures/offline-tone.mp3 ./tests/fixtures/offline-tone.mp3
COPY lib ./lib
COPY config ./config
COPY data ./data
COPY music-prompt-studio.html ./
COPY web ./web
USER node
ENV PORT=10000
EXPOSE 10000
CMD ["node","scripts/creator-inspection-server.cjs"]
