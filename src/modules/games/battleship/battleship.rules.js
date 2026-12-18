const { GRID_SIZE, COLS, FLEET_SPEC } = require('./battleship.constants');

function formatCoord(x, y) {
  return `${COLS[x] || '?'}${y + 1}`;
}

function validatePlacement(ships, noTouchRule = false) {
  if (!Array.isArray(ships) || ships.length !== FLEET_SPEC.length) {
    return { ok: false, code: 'INVALID_FLEET', message: 'Must place all 5 ships.' };
  }

  const specById = new Map(FLEET_SPEC.map(s => [s.id, s]));
  const seenIds = new Set();
  const occupied = new Set();
  const normalizedShips = [];

  for (const ship of ships) {
    if (!ship || typeof ship.id !== 'string' || !specById.has(ship.id) || seenIds.has(ship.id)) {
      return { ok: false, code: 'INVALID_SHIP', message: 'Invalid or duplicate ship class.' };
    }
    const spec = specById.get(ship.id);
    seenIds.add(ship.id);

    if (!Array.isArray(ship.coordinates) || ship.coordinates.length !== spec.size) {
      return { ok: false, code: 'INVALID_SIZE', message: `${spec.name} must occupy ${spec.size} cells.` };
    }

    const coords = ship.coordinates.map(c => ({ x: c?.x, y: c?.y }));
    for (const c of coords) {
      if (!Number.isInteger(c.x) || !Number.isInteger(c.y) || c.x < 0 || c.x >= GRID_SIZE || c.y < 0 || c.y >= GRID_SIZE) {
        return { ok: false, code: 'OUT_OF_BOUNDS', message: `${spec.name} is out of bounds.` };
      }
      const key = `${c.x},${c.y}`;
      if (occupied.has(key)) {
        return { ok: false, code: 'OVERLAP', message: `${spec.name} overlaps another ship.` };
      }
      occupied.add(key);
    }

    const xs = coords.map(c => c.x);
    const ys = coords.map(c => c.y);
    const sameX = xs.every(x => x === xs[0]);
    const sameY = ys.every(y => y === ys[0]);
    if (!sameX && !sameY) {
      return { ok: false, code: 'DIAGONAL_SHIP', message: `${spec.name} must be strictly horizontal or vertical.` };
    }

    const sortedAxis = (sameX ? ys : xs).slice().sort((a, b) => a - b);
    for (let i = 1; i < sortedAxis.length; i += 1) {
      if (sortedAxis[i] !== sortedAxis[i - 1] + 1) {
        return { ok: false, code: 'NON_CONTIGUOUS', message: `${spec.name} segments must be contiguous.` };
      }
    }

    normalizedShips.push({
      id: spec.id,
      name: spec.name,
      size: spec.size,
      coordinates: coords,
      hits: 0,
      isSunk: false,
    });
  }

  if (occupied.size !== 17) {
    return { ok: false, code: 'OVERLAP', message: 'Fleet must occupy exactly 17 cells.' };
  }

  if (noTouchRule) {
    const shipCellOwner = new Map();
    normalizedShips.forEach((s) => {
      s.coordinates.forEach(c => shipCellOwner.set(`${c.x},${c.y}`, s.id));
    });
    for (const s of normalizedShips) {
      for (const c of s.coordinates) {
        for (let dx = -1; dx <= 1; dx += 1) {
          for (let dy = -1; dy <= 1; dy += 1) {
            const owner = shipCellOwner.get(`${c.x + dx},${c.y + dy}`);
            if (owner && owner !== s.id) {
              return { ok: false, code: 'SHIPS_TOUCHING', message: 'Ships cannot touch under No-Touch rule.' };
            }
          }
        }
      }
    }
  }

  return { ok: true, ships: normalizedShips };
}

function generateRandomFleet(noTouchRule = false) {
  const occupied = new Set();
  const ships = [];

  for (const spec of FLEET_SPEC) {
    let placed = false;
    for (let attempt = 0; attempt < 250 && !placed; attempt += 1) {
      const horiz = Math.random() < 0.5;
      const startX = Math.floor(Math.random() * (horiz ? GRID_SIZE - spec.size + 1 : GRID_SIZE));
      const startY = Math.floor(Math.random() * (horiz ? GRID_SIZE : GRID_SIZE - spec.size + 1));
      const coords = [];
      let valid = true;

      for (let i = 0; i < spec.size; i += 1) {
        const x = horiz ? startX + i : startX;
        const y = horiz ? startY : startY + i;
        if (occupied.has(`${x},${y}`)) {
          valid = false;
          break;
        }
        if (noTouchRule) {
          for (let dx = -1; dx <= 1 && valid; dx += 1) {
            for (let dy = -1; dy <= 1 && valid; dy += 1) {
              if (occupied.has(`${x + dx},${y + dy}`)) valid = false;
            }
          }
        }
        coords.push({ x, y });
      }

      if (valid) {
        coords.forEach(c => occupied.add(`${c.x},${c.y}`));
        ships.push({ id: spec.id, name: spec.name, size: spec.size, coordinates: coords, hits: 0, isSunk: false });
        placed = true;
      }
    }
  }

  return ships;
}

function processShot(attacker, defender, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) {
    return { ok: false, code: 'OUT_OF_BOUNDS', message: 'Target coordinate is out of bounds.' };
  }
  if (attacker.shotsFired.some(s => s.x === x && s.y === y)) {
    return { ok: false, code: 'ALREADY_TARGETED', message: 'Coordinate already targeted.' };
  }

  let hitShip = null;
  for (const ship of defender.ships) {
    if (ship.coordinates.some(c => c.x === x && c.y === y)) {
      hitShip = ship;
      break;
    }
  }

  let result = 'MISS';
  let sunkShip = null;
  if (hitShip) {
    hitShip.hits += 1;
    if (hitShip.hits >= hitShip.size) {
      hitShip.isSunk = true;
      result = 'SUNK';
      sunkShip = {
        id: hitShip.id,
        name: hitShip.name,
        size: hitShip.size,
        coordinates: hitShip.coordinates.map(c => ({ ...c })),
        isSunk: true,
      };
    } else {
      result = 'HIT';
    }
  }

  const record = { x, y, result, ...(sunkShip ? { sunkShip } : {}), timestamp: Date.now() };
  attacker.shotsFired.push(record);
  defender.shotsReceived.push({ ...record });

  const allSunk = defender.ships.every(s => s.isSunk);
  return { ok: true, result, sunkShip, allSunk, coordLabel: formatCoord(x, y) };
}

module.exports = {
  formatCoord,
  validatePlacement,
  generateRandomFleet,
  processShot,
};
