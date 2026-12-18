const MIN_PLAYERS = 2;
const MAX_PLAYERS = 2;
const GRID_SIZE = 10;
const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const DEFAULT_TURN_MS = 45_000;

const PHASES = Object.freeze({
  PLACEMENT: 'PLACEMENT',
  COMBAT: 'COMBAT',
  GAME_OVER: 'GAME_OVER',
});

const FLEET_SPEC = Object.freeze([
  { id: 'CARRIER', name: 'Carrier', size: 5 },
  { id: 'BATTLESHIP', name: 'Battleship', size: 4 },
  { id: 'CRUISER', name: 'Cruiser', size: 3 },
  { id: 'SUBMARINE', name: 'Submarine', size: 3 },
  { id: 'DESTROYER', name: 'Destroyer', size: 2 },
]);

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  GRID_SIZE,
  COLS,
  DEFAULT_TURN_MS,
  PHASES,
  FLEET_SPEC,
};
