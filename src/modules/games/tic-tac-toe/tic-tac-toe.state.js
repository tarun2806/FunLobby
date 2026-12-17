const { BOARD_SIZE, MARKS } = require('./tic-tac-toe.constants');

function createBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(''));
}

function cloneBoard(board) {
  return board.map(row => [...row]);
}

function normalizePlayers(players) {
  if (!players) {
    return [
      { playerId: 'X', name: 'Player 1', mark: 'X' },
      { playerId: 'O', name: 'Player 2', mark: 'O' },
    ];
  }
  if (!Array.isArray(players) || players.length !== 2) {
    throw new Error('Tic Tac Toe requires exactly 2 players.');
  }
  return players.map((p, index) => ({
    playerId: p.playerId || p.id,
    name: p.name || `Player ${index + 1}`,
    mark: p.mark || MARKS[index],
  }));
}

function createInitialState(players) {
  const normalizedPlayers = normalizePlayers(players);
  const firstPlayer = normalizedPlayers.find(p => p.mark === 'X') || normalizedPlayers[0];

  return {
    gameId: 'tic-tac-toe',
    board: createBoard(),
    players: normalizedPlayers,
    currentTurn: firstPlayer.mark,
    currentPlayerId: firstPlayer.playerId,
    status: 'playing',
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    winCells: [],
    lastMove: null,
    moveCount: 0,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players ? normalizePlayers(players) : state.players;
  const fresh = createInitialState(nextPlayers);
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = { createInitialState, createBoard, cloneBoard, normalizePlayers, reset };
