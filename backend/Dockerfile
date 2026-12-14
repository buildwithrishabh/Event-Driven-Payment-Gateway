# 1. Base Image (Lightweight & Secure)
FROM node:20-alpine

# 2. Set working directory
WORKDIR /usr/src/app

# 3. Copy package files first to leverage Docker layer caching
COPY package*.json ./

# 4. Install production dependencies
RUN npm ci --omit=dev

# 5. Copy application source code
COPY . .

# 6. Prepare logs directory with non-root ownership
RUN mkdir -p logs && chown -R node:node /usr/src/app

# 7. Set environment to production
ENV NODE_ENV=production

# 8. Expose the API port
EXPOSE 3000

# 9. Run as non-root user for security
USER node

# 10. Container healthcheck for API service (overridden by worker in compose)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# 11. Start the HTTP API server
CMD ["node", "src/server.js"]
