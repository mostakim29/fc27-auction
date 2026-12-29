# FC27 Live Tournament Auction

A real-time multiplayer player auction web app for **8–10 friends** hosting an EA Sports FC 27 tournament, built with React, Node.js, Socket.IO, and Node's built-in SQLite (`node:sqlite`).

## Features
- **Simultaneous Real-Time Bidding**: WebSocket-powered live stage with atomic bid validation, anti-snipe countdown timer, quick-bid buttons, and sound effects.
- **Equal Budget & Max-Bid Reserve Guard**: Automatically prevents managers from overspending before filling their minimum required squad size.
- **Bundled Official FC27 Dataset (`data/fc27_players.csv`)**: 19,789 FC27 players (sourced from `LakshmiKanth11/EA_FC_ANALYSIS`) with a 1-click Smart Pool Builder (filter by Men's/Women's, Min OVR, Top Leagues, Max Players) + custom CSV upload.
- **Authentic FC27 Player Cards**: Shows `OVR`, `POS`, `PAC/SHO/PAS/DRI/DEF/PHY`, `Skill Moves`, `Weak Foot`, `PlayStyles`, `Club`, and `Nationality`.
- **Host Command Center**: Nominate or Draw Random by tier, Pause/Resume, Undo Last Bid, Hammer Sold/Unsold, Revert Last Sale, and Re-queue Unsold with discount.
- **Post-Auction FC27 Transfer Helper**: Group drafted players by their **Original FC27 Club** with live synced checkboxes, CSV export, and WhatsApp/Discord summary copy.
- **Big Screen TV View**: Read-only broadcast view for casting to a TV or projector.

## Quick Start (Zero Cost, No Credit Card)

### Option A: Free Cloud Deploy on Render.com (Recommended — \$0, No Credit Card)
1. Push this folder to a free **GitHub** repository.
2. Go to [render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service**) → connect your GitHub repo.
3. Render automatically reads `render.yaml` (Node 24, Free plan, single-port React + Socket.IO build). Click **Apply / Create Web Service**.
4. Share your permanent `https://fc27-live-auction.onrender.com` link with all 8–10 friends!

### Option B: Same Room (Wi-Fi / LAN)
Double-click **`start-auction.bat`**. Share the printed `http://192.168.x.x:3000` link with friends on the same Wi-Fi.

### Option C: Local PC + Free Cloudflare Tunnel
1. One-time install of `cloudflared` (free, no account, no card):
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
2. Double-click **`start-public.bat`**.
3. Copy the `https://....trycloudflare.com` URL and drop it in your group chat!

## Default Credentials
- **Host Password**: Configured on the server (or via `HOST_PIN` environment variable)
- **Default Managers**: `Manager 1` to `Manager 8` with PINs `1001` to `1008` (rename them to your friends & FC27 clubs in Rules & Managers).
