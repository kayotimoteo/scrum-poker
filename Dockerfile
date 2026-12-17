FROM oven/bun:1.4.5 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1.4.5-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATABASE_PATH=/data/scrum-poker.sqlite
RUN mkdir -p /data && chown bun:bun /data
COPY --from=build /app/.output ./.output
USER bun
VOLUME ["/data"]
EXPOSE 3000
CMD ["bun", ".output/server/index.mjs"]
