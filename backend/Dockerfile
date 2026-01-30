# CodeVier Ops Hub Backend Dockerfile
FROM node:20-alpine

# Install curl for Coolify healthchecks
RUN apk add --no-cache curl

WORKDIR /app

# Copy package files first for better layer caching
COPY package*.json ./

# Force NODE_ENV=development during install so devDeps (typescript) are included
RUN NODE_ENV=development npm install

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Remove devDependencies after build
RUN npm prune --omit=dev

# Create uploads directory
RUN mkdir -p /data/uploads /tmp/meeting-uploads

# Set environment variables for runtime
ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3001/health || exit 1

# Start the server
CMD ["node", "dist/server.js"]
