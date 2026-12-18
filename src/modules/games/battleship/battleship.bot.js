'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const { GRID_SIZE, PHASES } = require('./battleship.constants');
const { generateRandomFleet } = require('./battleship.rules');

function getActionableBots({ gameState, bots }) {
  if (!gameState || gameState.status !== 'playing') return [];
  if (gameState.phase === PHASES.PLACEMENT) {
    return bots.filter((b) => {
      const p = gameState.players.find((pl) => pl.playerId === b.playerId);
      return p && !p.isReady;
    });
  }
  if (gameState.phase === PHASES.COMBAT) {
    return bots.filter((b) => b.playerId === gameState.currentPlayerId);
  }
  return [];
}

function getUntargetedCells(myShots) {
  const shotSet = new Set((myShots || []).map((s) => `${s.x},${s.y}`));
  const cells = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (!shotSet.has(`${x},${y}`)) cells.push({ x, y });
    }
  }
  return cells;
}

function getTargetNeighbors(myShots, oppShips = []) {
  const shotMap = new Map((myShots || []).map((s) => [`${s.x},${s.y}`, s]));
  const sunkCoords = new Set();
  for (const ship of oppShips || []) {
    if (ship?.isSunk) {
      for (const c of ship.coordinates || []) {
        sunkCoords.add(`${c.x},${c.y}`);
      }
    }
  }
  const unsunkHits = (myShots || []).filter((s) => s.result === 'HIT' && !sunkCoords.has(`${s.x},${s.y}`));
  const candidates = [];

  for (const hit of unsunkHits) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nx = hit.x + dx;
      const ny = hit.y + dy;
      if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
      if (shotMap.has(`${nx},${ny}`)) continue;
      const opposite = shotMap.get(`${hit.x - dx},${hit.y - dy}`);
      const priority = opposite && opposite.result === 'HIT' ? 10 : 1;
      candidates.push({ x: nx, y: ny, priority });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates;
}

function chooseAction({ publicState, difficulty, bot }) {
  if (publicState.phase === PHASES.PLACEMENT) {
    const ships = generateRandomFleet(Boolean(publicState.noTouchRule));
    return { type: 'place-fleet', ships };
  }

  if (publicState.phase !== PHASES.COMBAT) return null;

  const me = (publicState.players || []).find((p) => p.playerId === bot.playerId || p.isYou);
  const opp = (publicState.players || []).find((p) => p.playerId !== (me?.playerId || bot.playerId));
  const myShots = me?.shotsFired || [];
  const untargeted = getUntargetedCells(myShots);
  if (untargeted.length === 0) return null;

  if (difficulty === BOT_DIFFICULTY.EASY) {
    const pick = untargeted[Math.floor(Math.random() * untargeted.length)];
    return { type: 'fire', x: pick.x, y: pick.y };
  }

  const targets = getTargetNeighbors(myShots, opp?.ships || []);
  if (targets.length > 0) {
    return { type: 'fire', x: targets[0].x, y: targets[0].y };
  }

  const parity = untargeted.filter((c) => (c.x + c.y) % 2 === 0);
  const pool = parity.length > 0 ? parity : untargeted;
  if (difficulty === BOT_DIFFICULTY.HARD) {
    pool.sort((a, b) => {
      const da = Math.abs(a.x - 4.5) + Math.abs(a.y - 4.5);
      const db = Math.abs(b.x - 4.5) + Math.abs(b.y - 4.5);
      return da - db;
    });
    const topSlice = pool.slice(0, Math.min(8, pool.length));
    const pick = topSlice[Math.floor(Math.random() * topSlice.length)];
    return { type: 'fire', x: pick.x, y: pick.y };
  }

  const pick = pool[Math.floor(Math.random() * pool.length)];
  return { type: 'fire', x: pick.x, y: pick.y };
}

module.exports = {
  gameId: 'battleship',
  supported: true,
  supportsMultipleBots: false,
  getActionableBots,
  chooseAction,
};
