# Amah Live: Next.js + Socket.IO on one port. Runs on Node 22 regardless of the host's Node version.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG APP_URL=https://live.amah.ai
# A new id for every deploy: a browser still holding an older build reloads the page instead of
# failing to load it (Next.js version skew protection). Kept at runtime so the server knows it too.
ARG DEPLOYMENT_ID=local
ENV APP_URL=$APP_URL NEXT_TELEMETRY_DISABLED=1 NEXT_DEPLOYMENT_ID=$DEPLOYMENT_ID
RUN npx prisma generate && npm run build:widget && npx next build
ENV NODE_ENV=production PORT=3100
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:3100/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "tsx", "server.ts"]
