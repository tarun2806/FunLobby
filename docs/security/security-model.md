# FunLobby Security Model

- **Session Authentication**: Server issues random `playerId` (`p_...`) and `sessionToken` (`st_...`), storing only the SHA-256 hash of `sessionToken` and verifying with `crypto.timingSafeEqual`. `sessionToken` is redacted from logs and never included in broadcasts or snapshots.
- **Input Validation**: All socket payloads must pass `isPlainObject`, player names disallow HTML brackets and control chars, room codes enforce `^[A-Z0-9]{6}$`, and `maxHttpBufferSize` caps socket frames at 16 KB.
- **Rate Limiting**: Per-socket and per-IP sliding-window rate limiting protects `create-room`, `join-room`, `reconnect-room`, `make-move`, `request-rematch`, and global socket floods.
- **HTTP Hardening & CORS**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `Content-Security-Policy` (`script-src 'self'`), and explicit `ALLOWED_ORIGINS` CORS (wildcard `*` rejected in `production`).
