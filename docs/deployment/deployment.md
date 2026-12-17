# FunLobby Deployment Guide

## Hosting Topology

FunLobby uses Socket.IO 4 with stateful WebSocket connections and in-memory `Map` rooms. Standard serverless functions (such as Vercel Functions) cannot maintain persistent in-memory Socket.IO rooms.

- **Backend**: Persistent Node.js 22 hosting (`render.yaml`, `npm start`, health check `GET /health`).
- **Frontend**: Either served directly by the Node.js backend (`public/`), or deployed as static assets on Vercel (`vercel.json` sets `"framework": null` to disable Express serverless auto-detection, runs `npm run build:static`, and serves `public/` with `PUBLIC_SOCKET_URL` pointing to the persistent backend's HTTPS URL).

## Environment Variables

See `.env.example` for all supported variables (`PORT`, `NODE_ENV`, `ALLOWED_ORIGINS`, `PUBLIC_SOCKET_URL`, `TRUST_PROXY`, `WAITING_ROOM_TTL_MS`, `RECONNECT_GRACE_MS`, `MAX_SOCKET_BUFFER_BYTES`, `PING_INTERVAL_MS`, `PING_TIMEOUT_MS`, `LOG_LEVEL`).
