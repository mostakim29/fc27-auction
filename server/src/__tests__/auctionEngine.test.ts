import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { io as ioClient, Socket } from 'socket.io-client';
import { AuctionDB } from '../db.js';
import { AuctionEngine } from '../auctionEngine.js';
import { parseCsvToPlayers } from '../csvImporter.js';
import { createAuctionServer } from '../index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BUNDLED_CSV = path.resolve(__dirname, '..', '..', '..', 'data', 'fc27_players.csv');

test('Max-bid reserve guard enforces mandatory squad slots', () => {
  const db = new AuctionDB(':memory:');
  const engine = new AuctionEngine(db, () => {});
  try {
    db.updateConfig({ startingBudget: 100, minSquadSize: 5, maxSquadSize: 8, minBasePrice: 10 });
    const managers = db.getManagers();
    const mgr = managers[0];

    // With 0 players bought and minSquadSize=5, must reserve 4 * 10 = 40M -> max bid is 60M
    const snap = engine.getSnapshot();
    const mPub = snap.managers.find((m) => m.id === mgr.id)!;
    assert.equal(mPub.maxAllowedBid, 60);

    db.insertPlayers(
      [
        {
          eaPlayerId: '1',
          name: 'Test Star',
          position: 'ST',
          alternatePositions: '',
          ovr: 91,
          realClub: 'Real Madrid',
          league: 'LALIGA',
          nationality: 'France',
          gender: "Men's Football",
          tier: 'Marquee',
          basePrice: 50,
          pace: 95,
          shooting: 92,
          passing: 82,
          dribbling: 92,
          defending: 35,
          physicality: 80,
          skillMoves: 5,
          weakFoot: 4,
          preferredFoot: 'Right',
          playstyles: 'Quick Step+',
        },
      ],
      true
    );

    const p = db.getPlayers()[0];
    assert.equal(engine.nominatePlayer(p.id, true).ok, true);

    // Trying to bid 65M (> 60M maxAllowedBid) should fail
    const over = engine.placeBid(mgr.id, 65);
    assert.equal(over.ok, false);
    assert.match(over.error ?? '', /max bid/i);

    // Bidding 60M should succeed
    const valid = engine.placeBid(mgr.id, 60);
    assert.equal(valid.ok, true);
  } finally {
    engine.destroy();
    db.close();
  }
});

test('Undo last bid and revert last sale restore state and refund budget', () => {
  const db = new AuctionDB(':memory:');
  const engine = new AuctionEngine(db, () => {});
  try {
    const [m1, m2] = db.getManagers();
    const initialBudget = m1.budgetRemaining;

    db.insertPlayers(
      [
        {
          eaPlayerId: '2',
          name: 'Midfield Maestro',
          position: 'CM',
          alternatePositions: '',
          ovr: 89,
          realClub: 'FC Barcelona',
          league: 'LALIGA',
          nationality: 'Spain',
          gender: "Men's Football",
          tier: 'Marquee',
          basePrice: 30,
          pace: 82,
          shooting: 80,
          passing: 91,
          dribbling: 90,
          defending: 75,
          physicality: 74,
          skillMoves: 4,
          weakFoot: 4,
          preferredFoot: 'Right',
          playstyles: 'Tiki Taka+',
        },
      ],
      true
    );

    const p = db.getPlayers()[0];
    engine.nominatePlayer(p.id, true);
    assert.equal(engine.placeBid(m1.id, 30).ok, true);
    assert.equal(engine.placeBid(m2.id, 35).ok, true);

    // Undo m2's bid -> should return to m1 at 30
    assert.equal(engine.undoLastBid().ok, true);
    let snap = engine.getSnapshot();
    assert.equal(snap.currentBid, 30);
    assert.equal(snap.currentBidderId, m1.id);

    // Hammer sold -> m1 loses 30M
    assert.equal(engine.finalizeActiveLot().ok, true);
    snap = engine.getSnapshot();
    assert.equal(snap.config.status, 'SOLD');
    assert.equal(db.getManagerById(m1.id)!.budgetRemaining, initialBudget - 30);

    // Revert sale -> m1 refunded, player back in QUEUED
    assert.equal(engine.revertLastSale().ok, true);
    assert.equal(db.getManagerById(m1.id)!.budgetRemaining, initialBudget);
    assert.equal(db.getPlayerById(p.id)!.status, 'QUEUED');
  } finally {
    engine.destroy();
    db.close();
  }
});

test('Bundled FC27 CSV dataset parses UTF-8 names and filters accurately', () => {
  assert.equal(fs.existsSync(BUNDLED_CSV), true, 'data/fc27_players.csv should exist');
  const csv = fs.readFileSync(BUNDLED_CSV, 'utf8');
  const topMen = parseCsvToPlayers(csv, { gender: "Men's Football", minOvr: 88, maxPlayers: 50 }, 5);
  assert.ok(topMen.length >= 10, 'Expected at least 10 Men 88+ OVR players');
  assert.ok(
    topMen.some((p) => p.name.includes('Mbappé') || p.name.includes('Haaland')),
    'Expected Mbappé or Haaland in top men pool'
  );
  assert.ok(topMen.every((p) => p.ovr >= 88 && p.gender === "Men's Football"));
});

test('10-concurrent-client WebSocket simultaneous bidding race-condition test', async () => {
  const { server, db, engine } = createAuctionServer(':memory:');

  // Ensure 10 managers exist
  while (db.getManagers().length < 10) {
    const n = db.getManagers().length + 1;
    db.createManager(`Manager ${n}`, `Club ${n}`, `${1000 + n}`);
  }
  const managers = db.getManagers();

  db.insertPlayers(
    [
      {
        eaPlayerId: '231747',
        name: 'Kylian Mbappé',
        position: 'ST',
        alternatePositions: 'LW',
        ovr: 91,
        realClub: 'Real Madrid',
        league: 'LALIGA EA SPORTS',
        nationality: 'France',
        gender: "Men's Football",
        tier: 'Marquee (88+)',
        basePrice: 50,
        pace: 96,
        shooting: 91,
        passing: 80,
        dribbling: 92,
        defending: 29,
        physicality: 76,
        skillMoves: 5,
        weakFoot: 4,
        preferredFoot: 'Right',
        playstyles: 'Quick Step+',
      },
    ],
    true
  );

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const url = `http://127.0.0.1:${addr.port}`;

  const sockets: Socket[] = [];
  try {
    // Connect & authenticate all 10 managers
    for (const m of managers) {
      const s = ioClient(url, { transports: ['websocket'] });
      sockets.push(s);
      await new Promise<void>((resolve, reject) => {
        s.on('connect', () => {
          s.emit('auth:manager', { managerId: m.id, pin: m.pin }, (res: { ok: boolean }) => {
            if (res.ok) resolve();
            else reject(new Error('Auth failed'));
          });
        });
      });
    }

    // Start bidding on Mbappé (basePrice 50)
    const p = db.getPlayers()[0];
    assert.equal(engine.nominatePlayer(p.id, true).ok, true);

    // All 10 managers simultaneously fire a 50M opening bid at the exact same millisecond!
    const results = await Promise.all(
      sockets.map(
        (s) =>
          new Promise<{ ok: boolean; error?: string }>((resolve) => {
            s.emit('bid:place', { amount: 50 }, (res: { ok: boolean; error?: string }) => resolve(res));
          })
      )
    );

    const winners = results.filter((r) => r.ok);
    const rejected = results.filter((r) => !r.ok);
    assert.equal(winners.length, 1, 'Exactly ONE manager should win the simultaneous 50M bid');
    assert.equal(rejected.length, 9, 'The other 9 simultaneous 50M bids must be rejected');

    // Now fire staggered higher bids (55, 60, 65) from different managers concurrently
    const round2 = await Promise.all([
      new Promise<{ ok: boolean }>((r) => sockets[0].emit('bid:place', { amount: 55 }, r)),
      new Promise<{ ok: boolean }>((r) => sockets[1].emit('bid:place', { amount: 60 }, r)),
      new Promise<{ ok: boolean }>((r) => sockets[2].emit('bid:place', { amount: 65 }, r)),
    ]);
    assert.ok(round2.some((r) => r.ok));

    const snap = engine.getSnapshot();
    assert.ok(snap.currentBid >= 55 && snap.currentBid <= 65);
    assert.equal(engine.finalizeActiveLot().ok, true);
    assert.equal(db.getPlayerById(p.id)!.status, 'SOLD');
  } finally {
    sockets.forEach((s) => s.disconnect());
    engine.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});
