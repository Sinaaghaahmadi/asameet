# Asameet web app — production image (Next.js standalone output)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/asameet/package.json apps/asameet/package.json
COPY apps/asatalk/package.json apps/asatalk/package.json
COPY packages/auth/package.json packages/auth/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_APP_URL=https://asameet.online
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx turbo run build --filter=asameet

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=builder /app/apps/asameet/public ./apps/asameet/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/asameet/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/asameet/.next/static ./apps/asameet/.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "apps/asameet/server.js"]
