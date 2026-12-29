import express from 'express';
import cors from 'cors';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import { AuctionDB } from './db.js';
import { AuctionEngine } from './auctionEngine.js';
import { CloudAutoSync } from './cloudSync.js';
import { getBundledDatasetMeta, parseCsvToPlayers } from './csvImporter.js';
import { resolvePlayerAssets } from './playerImages.js';
import { SpecialtyFilter } from './playerTraits.js';
import { SmartImportOptions } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'auction.db');
const BUNDLED_CSV_PATH = path.join(DATA_DIR, 'fc27_players.csv');
const CLIENT_DIST = path.join(ROOT_DIR, 'client', 'dist');

export function createAuctionServer(dbPath = DB_PATH) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: '*' },
  });

  const db = new AuctionDB(dbPath);
  const cloudSync = new CloudAutoSync(db);
  const engine = new AuctionEngine(db, (snapshot) => {
    io.emit('state:update', snapshot);
    cloudSync.scheduleSave();
  });

  // Helper to verify host PIN on admin routes
  function requireHost(req: express.Request, res: express.Response, next: express.NextFunction) {
    const pin = String(req.headers['x-host-pin'] ?? req.body?.hostPin ?? '');
    if (pin !== db.getConfig().hostPin) {
      res.status(401).json({ error: 'Invalid Host PIN' });
      return;
    }
    next();
  }

  // --- Public API routes ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: Date.now() });
  });

  app.get('/api/state', (_req, res) => {
    res.json(engine.getSnapshot());
  });

  app.get('/api/players', (req, res) => {
    const status = req.query.status as 'QUEUED' | 'ACTIVE' | 'SOLD' | 'UNSOLD' | undefined;
    const managerId = req.query.managerId ? Number(req.query.managerId) : undefined;
    const tier = req.query.tier ? String(req.query.tier) : undefined;
    res.json(db.getPlayers({ status, managerId, tier }));
  });

  app.get('/api/players/:id/image', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ imageUrl: null, clubBadgeUrl: null, leagueBadgeUrl: null });
      return;
    }
    const assets = await resolvePlayerAssets(db, id);
    res.json(assets);
  });

  app.get('/api/dataset/meta', (_req, res) => {
    res.json(getBundledDatasetMeta(BUNDLED_CSV_PATH));
  });

  // Auth verification
  app.post('/api/auth/host', (req, res) => {
    const pin = String(req.body?.pin ?? '');
    if (pin === db.getConfig().hostPin) {
      res.json({ ok: true });
    } else {
      res.status(401).json({ ok: false, error: 'Incorrect Host PIN' });
    }
  });

  app.post('/api/auth/manager', (req, res) => {
    const managerId = Number(req.body?.managerId);
    const pin = String(req.body?.pin ?? '');
    const mgr = db.getManagerById(managerId);
    if (!mgr) {
      res.status(404).json({ ok: false, error: 'Manager not found' });
      return;
    }
    if (mgr.pin !== pin) {
      res.status(401).json({ ok: false, error: 'Incorrect Manager PIN' });
      return;
    }
    res.json({ ok: true, manager: { id: mgr.id, name: mgr.name, clubName: mgr.clubName, color: mgr.color } });
  });

  // --- Host Admin API routes ---
  app.get('/api/admin/managers', requireHost, (_req, res) => {
    res.json(db.getManagers());
  });

  app.put('/api/admin/config', requireHost, (req, res) => {
    const patch = req.body ?? {};
    const updated = db.updateConfig({
      name: patch.name,
      startingBudget: patch.startingBudget !== undefined ? Number(patch.startingBudget) : undefined,
      minSquadSize: patch.minSquadSize !== undefined ? Number(patch.minSquadSize) : undefined,
      maxSquadSize: patch.maxSquadSize !== undefined ? Number(patch.maxSquadSize) : undefined,
      minBasePrice: patch.minBasePrice !== undefined ? Number(patch.minBasePrice) : undefined,
      timerSeconds: patch.timerSeconds !== undefined ? Number(patch.timerSeconds) : undefined,
      antiSnipeThreshold: patch.antiSnipeThreshold !== undefined ? Number(patch.antiSnipeThreshold) : undefined,
      antiSnipeReset: patch.antiSnipeReset !== undefined ? Number(patch.antiSnipeReset) : undefined,
      bidIncrements: Array.isArray(patch.bidIncrements) ? patch.bidIncrements.map(Number) : undefined,
      hostPin: patch.newHostPin ? String(patch.newHostPin) : undefined,
    });
    engine.broadcast();
    res.json({ ok: true, config: updated });
  });

  app.post('/api/admin/managers', requireHost, (req, res) => {
    const { name, clubName, pin, color } = req.body ?? {};
    if (!name || !clubName || !pin) {
      res.status(400).json({ error: 'Name, clubName, and pin are required.' });
      return;
    }
    const created = db.createManager(String(name), String(clubName), String(pin), color ? String(color) : undefined);
    engine.broadcast();
    res.json({ ok: true, manager: created });
  });

  app.put('/api/admin/managers/:id', requireHost, (req, res) => {
    const id = Number(req.params.id);
    const updated = db.updateManager(id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Manager not found' });
      return;
    }
    engine.broadcast();
    res.json({ ok: true, manager: updated });
  });

  app.delete('/api/admin/managers/:id', requireHost, (req, res) => {
    const id = Number(req.params.id);
    const ok = db.deleteManager(id);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete a manager who already owns sold players.' });
      return;
    }
    engine.broadcast();
    res.json({ ok: true });
  });

  // Smart import from bundled FC27 dataset
  app.post('/api/admin/import/bundled', requireHost, (req, res) => {
    if (!fs.existsSync(BUNDLED_CSV_PATH)) {
      res.status(404).json({ error: 'Bundled fc27_players.csv not found in data/ folder.' });
      return;
    }
    const opts: SmartImportOptions = {
      gender: req.body?.gender ?? "Men's Football",
      minOvr: Number(req.body?.minOvr ?? 82),
      maxOvr: Number(req.body?.maxOvr ?? 99),
      leagues: Array.isArray(req.body?.leagues) ? req.body.leagues : [],
      maxPlayers: Number(req.body?.maxPlayers ?? 300),
      replaceExisting: Boolean(req.body?.replaceExisting ?? true),
    };
    const csvContent = fs.readFileSync(BUNDLED_CSV_PATH, 'utf8');
    const cfg = db.getConfig();
    const players = parseCsvToPlayers(csvContent, opts, cfg.minBasePrice);
    const count = db.insertPlayers(players, opts.replaceExisting);
    const skippedDuplicates = players.length - count;
    engine.broadcast();
    res.json({ ok: true, importedCount: count, skippedDuplicates });
  });

  // Custom CSV text upload
  app.post('/api/admin/import/csv', requireHost, (req, res) => {
    const csvText = String(req.body?.csvText ?? '');
    if (!csvText.trim()) {
      res.status(400).json({ error: 'CSV content is empty.' });
      return;
    }
    const opts: Partial<SmartImportOptions> = {
      gender: req.body?.gender ?? 'ALL',
      minOvr: Number(req.body?.minOvr ?? 0),
      maxOvr: Number(req.body?.maxOvr ?? 99),
      leagues: Array.isArray(req.body?.leagues) ? req.body.leagues : [],
      maxPlayers: Number(req.body?.maxPlayers ?? 500),
      replaceExisting: Boolean(req.body?.replaceExisting ?? false),
    };
    const cfg = db.getConfig();
    const players = parseCsvToPlayers(csvText, opts, cfg.minBasePrice);
    const count = db.insertPlayers(players, Boolean(opts.replaceExisting));
    const skippedDuplicates = players.length - count;
    engine.broadcast();
    res.json({ ok: true, importedCount: count, skippedDuplicates });
  });

  // Add single player manually
  app.post('/api/admin/players', requireHost, (req, res) => {
    const p = req.body ?? {};
    if (!p.name || !p.position || !p.ovr) {
      res.status(400).json({ error: 'Name, position, and OVR are required.' });
      return;
    }
    db.insertPlayers(
      [
        {
          eaPlayerId: null,
          name: String(p.name),
          position: String(p.position).toUpperCase(),
          alternatePositions: String(p.alternatePositions ?? ''),
          ovr: Number(p.ovr),
          realClub: String(p.realClub ?? ''),
          league: String(p.league ?? ''),
          nationality: String(p.nationality ?? ''),
          gender: String(p.gender ?? "Men's Football"),
          tier: String(p.tier ?? 'Custom'),
          basePrice: Number(p.basePrice ?? db.getConfig().minBasePrice),
          pace: Number(p.pace ?? 75),
          shooting: Number(p.shooting ?? 75),
          passing: Number(p.passing ?? 75),
          dribbling: Number(p.dribbling ?? 75),
          defending: Number(p.defending ?? 75),
          physicality: Number(p.physicality ?? 75),
          skillMoves: Number(p.skillMoves ?? 3),
          weakFoot: Number(p.weakFoot ?? 3),
          preferredFoot: String(p.preferredFoot ?? 'Right'),
          playstyles: String(p.playstyles ?? ''),
        },
      ],
      false
    );
    engine.broadcast();
    res.json({ ok: true });
  });

  app.delete('/api/admin/players/:id', requireHost, (req, res) => {
    const ok = db.deletePlayer(Number(req.params.id));
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete an ACTIVE or SOLD player.' });
      return;
    }
    engine.broadcast();
    res.json({ ok: true });
  });

  app.post('/api/admin/unsold/requeue', requireHost, (req, res) => {
    const discount = Number(req.body?.discountPercent ?? 0);
    const count = db.requeueUnsoldPlayers(discount);
    engine.broadcast();
    res.json({ ok: true, requeuedCount: count });
  });

  app.post('/api/admin/reset', requireHost, (_req, res) => {
    db.resetAuctionProgress();
    engine.reopenLobby();
    res.json({ ok: true });
  });

  // Full auction backup & restore (protects against Render free-tier restarts)
  app.get('/api/admin/backup', requireHost, (_req, res) => {
    const backup = db.exportBackup();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="fc27-auction-backup.json"`);
    res.json(backup);
  });

  app.post('/api/admin/restore', requireHost, (req, res) => {
    try {
      db.restoreBackup(req.body);
      db.deduplicatePlayers();
      engine.broadcast();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore backup' });
    }
  });

  // Post-auction FC27 transfer checklist toggle (Host or any Manager can tick off transfers)
  app.patch('/api/players/:id/transfer', (req, res) => {
    const id = Number(req.params.id);
    const transferred = Boolean(req.body?.transferred);
    const updated = db.setPlayerTransferred(id, transferred);
    if (!updated) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    io.emit('transfer:updated', { playerId: id, transferred });
    cloudSync.scheduleSave();
    res.json({ ok: true, player: updated });
  });

  // --- Socket.IO Real-Time Handlers ---
  io.on('connection', (socket) => {
    let authedManagerId: number | null = null;
    let isHost = false;

    socket.emit('state:update', engine.getSnapshot());

    socket.on('auth:manager', (payload: { managerId: number; pin: string }, cb?: (res: unknown) => void) => {
      const mgr = db.getManagerById(Number(payload?.managerId));
      if (!mgr || mgr.pin !== String(payload?.pin ?? '')) {
        cb?.({ ok: false, error: 'Invalid Manager credentials' });
        return;
      }
      if (authedManagerId !== null && authedManagerId !== mgr.id) {
        engine.setManagerConnected(authedManagerId, socket.id, false);
      }
      authedManagerId = mgr.id;
      engine.setManagerConnected(mgr.id, socket.id, true);
      cb?.({ ok: true, manager: { id: mgr.id, name: mgr.name, clubName: mgr.clubName, color: mgr.color } });
    });

    socket.on('auth:host', (payload: { pin: string }, cb?: (res: unknown) => void) => {
      if (String(payload?.pin ?? '') === db.getConfig().hostPin) {
        isHost = true;
        cb?.({ ok: true });
      } else {
        cb?.({ ok: false, error: 'Invalid Host PIN' });
      }
    });

    socket.on('bid:place', (payload: { amount: number }, cb?: (res: unknown) => void) => {
      if (authedManagerId === null) {
        cb?.({ ok: false, error: 'Please sign in as a Manager to bid.' });
        return;
      }
      const res = engine.placeBid(authedManagerId, Number(payload?.amount));
      cb?.(res);
    });

    // Host live controls
    socket.on('host:nominate', (payload: { playerId: number; autoStart?: boolean }, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.nominatePlayer(Number(payload?.playerId), Boolean(payload?.autoStart)));
    });

    socket.on(
      'host:draw_random',
      (
        payload: { tier?: string; position?: string; specialty?: SpecialtyFilter; autoStart?: boolean },
        cb?: (res: unknown) => void
      ) => {
        if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
        cb?.(
          engine.drawRandomPlayer(
            payload?.tier,
            Boolean(payload?.autoStart),
            payload?.position,
            payload?.specialty
          )
        );
      }
    );

    socket.on('host:start_bidding', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.startBidding());
    });

    socket.on('host:pause', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.pauseBidding());
    });

    socket.on('host:resume', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.resumeBidding());
    });

    socket.on('host:undo_bid', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.undoLastBid());
    });

    socket.on('host:force_close', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.finalizeActiveLot());
    });

    socket.on('host:revert_last_sale', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.revertLastSale());
    });

    socket.on('host:complete', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.completeAuction());
    });

    socket.on('host:reopen', (_payload: unknown, cb?: (res: unknown) => void) => {
      if (!isHost) { cb?.({ ok: false, error: 'Host auth required' }); return; }
      cb?.(engine.reopenLobby());
    });

    socket.on('disconnect', () => {
      if (authedManagerId !== null) {
        engine.setManagerConnected(authedManagerId, socket.id, false);
      }
    });
  });

  // Serve built React frontend on the same port (single-port production mode)
  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  return { app, server, io, db, engine, cloudSync };
}

function getLocalIPs(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

// Start directly when run as main module
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const PORT = Number(process.env.PORT ?? 3000);
  const { server, db, cloudSync } = createAuctionServer(DB_PATH);
  (async () => {
    if (cloudSync.isEnabled()) {
      await cloudSync.restoreOnStartup();
    }
    const removedDups = db.deduplicatePlayers();
    if (removedDups > 0) {
      console.log(`[Startup] Cleaned up ${removedDups} duplicate player entries.`);
      cloudSync.scheduleSave();
    }
    server.listen(PORT, '0.0.0.0', () => {
      console.log('\n=================================================');
      console.log('  FC27 LIVE TOURNAMENT AUCTION SERVER RUNNING');
      console.log('=================================================');
      console.log(`  Local:    http://localhost:${PORT}`);
      for (const ip of getLocalIPs()) {
        console.log(`  Wi-Fi:    http://${ip}:${PORT}`);
      }
      console.log(`  Auto Cloud Sync: ${cloudSync.isEnabled() ? 'ENABLED (GitHub Gist)' : 'Local SQLite only'}`);
      console.log('=================================================\n');
    });
  })();
}
