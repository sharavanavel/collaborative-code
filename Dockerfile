# Stage 1: Build React + Monaco frontend
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# Stage 2: Production Node.js server (serves API, Socket.IO, and frontend/dist on ONE URL)
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# Install runtimes & compilers so Python, C, C++, Java, and JavaScript all work out of the box
# (For large multi-tenant production deployments, set EXECUTION_MODE=judge0 instead.)
RUN apk add --no-cache python3 gcc g++ musl-dev openjdk17-jdk \
    && ln -sf /usr/bin/python3 /usr/bin/python

COPY backend/package*.json ./backend/
RUN npm install --prefix backend --omit=dev

COPY backend/src ./backend/src
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

EXPOSE 5000
CMD ["node", "backend/src/server.js"]
