# WebSocket (positions) on EC2, iPhone Safari, and mobile APK

Socket.IO runs on **trade-ai-api** port **4000**, namespace `/positions`.

## Web (including iPhone Safari)

1. Open the site as `http://<EC2_PUBLIC_IP>:3000` (same host the env expects).
2. **AWS Security Group**: allow inbound **TCP 4000** (not only 3000).
3. API `.env`: `WEB_ORIGIN=http://<EC2_PUBLIC_IP>:3000`
4. Web PM2 (`ecosystem.config.cjs`):
   - `TRADEAI_API_URL=http://127.0.0.1:4000` (server-side proxy)
   - `TRADEAI_PUBLIC_API_URL=http://<EC2_PUBLIC_IP>:4000`
5. Rebuild & upload **full** `release-web/`, then `pm2 restart trade-ai-web`.
6. Hard refresh on the phone (or private tab). DevTools should show  
   `ws://<EC2_IP>:4000/socket.io/…` — **not** `127.0.0.1:4000`.

If the page is **HTTPS** but the API is **HTTP**, the browser blocks WebSocket (mixed content). Use HTTP for both or terminate TLS on nginx for both 3000 and 4000.

## Mobile (APK / Expo)

1. `EXPO_PUBLIC_API_URL` must be the **live API** URL the phone can reach, e.g.  
   `http://<EC2_PUBLIC_IP>:4000` — not `localhost`, not an expired Cloudflare tunnel.
2. Rebuild APK after changing `.env` (`npm run apk:release`).
3. Port **4000** must be reachable from the phone network (mobile data / Wi‑Fi).
4. Optional: `EXPO_PUBLIC_SOCKET_URL` if Socket.IO must use a different host than REST.

REST and WebSocket use the same API base; tunnels must support WebSocket upgrade.