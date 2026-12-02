# PTC Akola ERP — web server image.
#
# One container serves the shared application; the browser, the Windows app and
# the macOS app all open this same address, so every device works on one database.
#
#   docker compose up -d --build
#
# The SQLite database lives on the mounted volume (/data), not in the image.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
RUN npx prisma generate

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3001 \
    HOSTNAME=0.0.0.0

COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY package.json next.config.ts ./
COPY prisma ./prisma

RUN mkdir -p /data && chown -R node:node /data /app
USER node

EXPOSE 3001

# Create or update the schema, seed the catalogue and developer seat on first run,
# then serve. Safe to restart at any time.
CMD ["sh", "-c", "npx prisma db push --skip-generate && node prisma/bootstrap.js && npm start"]
