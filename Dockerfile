# ════════════════════════════════════════════════════════════════════════════════
# Stage 1 — Base: common working directory + package manifests
# ════════════════════════════════════════════════════════════════════════════════
FROM node:22-alpine AS base
WORKDIR /app
COPY package*.json ./

# ════════════════════════════════════════════════════════════════════════════════
# Stage 2 — Development: all deps including devDependencies, live-reload via nodemon
# ════════════════════════════════════════════════════════════════════════════════
FROM base AS development
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ════════════════════════════════════════════════════════════════════════════════
# Stage 3 — Production deps: install only runtime dependencies cleanly
# ════════════════════════════════════════════════════════════════════════════════
FROM base AS production-deps
RUN npm ci --omit=dev

# ════════════════════════════════════════════════════════════════════════════════
# Stage 4 — Production: minimal image, non-root user, no devDependencies
# ════════════════════════════════════════════════════════════════════════════════
FROM node:22-alpine AS production
WORKDIR /app

# Create a non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser  -u 1001 -S nodeapp -G nodejs

# Copy production node_modules from the dedicated stage
COPY --from=production-deps --chown=nodeapp:nodejs /app/node_modules ./node_modules

# Copy source code
COPY --chown=nodeapp:nodejs . .

# Create logs directory (File transports write here in production)
RUN mkdir -p logs && chown nodeapp:nodejs logs

USER nodeapp

EXPOSE 3000
CMD ["node", "src/server.js"]
