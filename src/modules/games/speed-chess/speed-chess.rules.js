const { TIME_PRESETS, DEFAULT_TIME_CONTROL, MARKS } = require('./speed-chess.constants');

function createInitialBoard() {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  const backRank = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c += 1) {
    board[0][c] = { type: backRank[c], color: 'b' };
    board[1][c] = { type: 'p', color: 'b' };
    board[6][c] = { type: 'p', color: 'w' };
    board[7][c] = { type: backRank[c], color: 'w' };
  }
  return board;
}

function cloneBoard(board) {
  return board.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function findKing(board, color) {
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') return { r, c };
    }
  }
  return null;
}

function isSquareAttacked(board, targetR, targetC, byColor) {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const r = targetR + pawnDir;
    const c = targetC + dc;
    if (inBounds(r, c)) {
      const p = board[r][c];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  const knightJumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  for (const [dr, dc] of knightJumps) {
    const r = targetR + dr;
    const c = targetC + dc;
    if (inBounds(r, c)) {
      const p = board[r][c];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = targetR + dr;
      const c = targetC + dc;
      if (inBounds(r, c)) {
        const p = board[r][c];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

function isInCheck(board, color) {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king.r, king.c, color === 'w' ? 'b' : 'w');
}

function applyMoveRaw(board, move) {
  const { from, to } = move;
  const piece = board[from.r][from.c];
  if (move.enPassant) {
    board[from.r][to.c] = null;
  }
  board[to.r][to.c] = piece;
  board[from.r][from.c] = null;
  if (move.promotion) {
    board[to.r][to.c] = { type: move.promotion, color: piece.color };
  }
  if (move.castle === 'K') {
    board[from.r][5] = board[from.r][7];
    board[from.r][7] = null;
  } else if (move.castle === 'Q') {
    board[from.r][3] = board[from.r][0];
    board[from.r][0] = null;
  }
}

function generatePseudoMoves(state, r, c) {
  const piece = state.board[r][c];
  if (!piece) return [];
  const moves = [];
  const { type, color } = piece;
  const enemy = color === 'w' ? 'b' : 'w';

  if (type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    const promoRow = color === 'w' ? 0 : 7;

    if (inBounds(r + dir, c) && !state.board[r + dir][c]) {
      moves.push({ from: { r, c }, to: { r: r + dir, c }, promotion: r + dir === promoRow ? 'q' : null });
      if (r === startRow && !state.board[r + 2 * dir][c]) {
        moves.push({ from: { r, c }, to: { r: r + 2 * dir, c }, doublePawn: true });
      }
    }

    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (target && target.color === enemy) {
        moves.push({ from: { r, c }, to: { r: nr, c: nc }, capture: true, promotion: nr === promoRow ? 'q' : null });
      } else if (state.enPassant && state.enPassant.r === nr && state.enPassant.c === nc) {
        moves.push({ from: { r, c }, to: { r: nr, c: nc }, capture: true, enPassant: true });
      }
    }
  }

  if (type === 'n') {
    const jumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (const [dr, dc] of jumps) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target || target.color === enemy) {
        moves.push({ from: { r, c }, to: { r: nr, c: nc }, capture: Boolean(target) });
      }
    }
  }

  if (type === 'b' || type === 'r' || type === 'q') {
    const dirs = [];
    if (type === 'b' || type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (type === 'r' || type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = state.board[nr][nc];
        if (!target) {
          moves.push({ from: { r, c }, to: { r: nr, c: nc } });
        } else {
          if (target.color === enemy) {
            moves.push({ from: { r, c }, to: { r: nr, c: nc }, capture: true });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  }

  if (type === 'k') {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const target = state.board[nr][nc];
        if (!target || target.color === enemy) {
          moves.push({ from: { r, c }, to: { r: nr, c: nc }, capture: Boolean(target) });
        }
      }
    }

    const homeRow = color === 'w' ? 7 : 0;
    if (r === homeRow && c === 4 && !isInCheck(state.board, color)) {
      const canK = color === 'w' ? state.castling.wK : state.castling.bK;
      if (canK && !state.board[homeRow][5] && !state.board[homeRow][6]) {
        if (!isSquareAttacked(state.board, homeRow, 5, enemy) && !isSquareAttacked(state.board, homeRow, 6, enemy)) {
          moves.push({ from: { r, c }, to: { r: homeRow, c: 6 }, castle: 'K' });
        }
      }
      const canQ = color === 'w' ? state.castling.wQ : state.castling.bQ;
      if (canQ && !state.board[homeRow][3] && !state.board[homeRow][2] && !state.board[homeRow][1]) {
        if (!isSquareAttacked(state.board, homeRow, 3, enemy) && !isSquareAttacked(state.board, homeRow, 2, enemy)) {
          moves.push({ from: { r, c }, to: { r: homeRow, c: 2 }, castle: 'Q' });
        }
      }
    }
  }

  return moves;
}

function getLegalMovesForSquare(state, r, c) {
  const piece = state.board[r][c];
  if (!piece || piece.color !== state.turn) return [];
  const pseudo = generatePseudoMoves(state, r, c);
  const legal = [];
  for (const move of pseudo) {
    const testBoard = cloneBoard(state.board);
    applyMoveRaw(testBoard, move);
    if (!isInCheck(testBoard, piece.color)) {
      legal.push(move);
    }
  }
  return legal;
}

function getAllLegalMoves(state, color = state.turn) {
  const all = [];
  const savedTurn = state.turn;
  state.turn = color;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        all.push(...getLegalMovesForSquare(state, r, c));
      }
    }
  }
  state.turn = savedTurn;
  return all;
}

function buildSAN(move, piece, isCapture) {
  if (move.castle === 'K') return 'O-O';
  if (move.castle === 'Q') return 'O-O-O';
  const files = 'abcdefgh';
  const dest = `${files[move.to.c]}${8 - move.to.r}`;
  if (piece.type === 'p') {
    const prefix = isCapture ? `${files[move.from.c]}x` : '';
    const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
    return `${prefix}${dest}${promo}`;
  }
  return `${piece.type.toUpperCase()}${isCapture ? 'x' : ''}${dest}`;
}

function isInsufficientMaterial(board) {
  const pieces = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = board[r][c];
      if (p && p.type !== 'k') pieces.push(p);
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && (pieces[0].type === 'b' || pieces[0].type === 'n')) return true;
  return false;
}

function normalizePlayers(players) {
  if (!Array.isArray(players) || players.length !== 2) {
    throw new Error('Speed Chess requires exactly 2 players.');
  }
  return players.map((p, index) => ({
    playerId: p.playerId || p.id,
    name: p.name || `Player ${index + 1}`,
    mark: p.mark || MARKS[index],
  }));
}

function createInitialState(players, config = {}) {
  const presetKey = TIME_PRESETS[config?.timeControl] ? config.timeControl : DEFAULT_TIME_CONTROL;
  const preset = TIME_PRESETS[presetKey];
  const baseMs = Number.isInteger(config?.baseMs) ? config.baseMs : preset.baseMs;
  const normalized = normalizePlayers(players);

  return {
    gameId: 'speed-chess',
    board: createInitialBoard(),
    players: normalized,
    turn: 'w',
    currentTurn: 'w',
    currentPlayerId: normalized.find(p => p.mark === 'w')?.playerId || normalized[0].playerId,
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    fullMoveNumber: 1,
    history: [],
    captured: { w: [], b: [] },
    lastMove: null,
    timeControl: presetKey,
    baseMs,
    clocks: { w: baseMs, b: baseMs },
    incrementMs: preset.incrementMs,
    lastTurnStartedAt: Date.now(),
    status: 'playing',
    winner: null,
    winnerPlayerId: null,
    winnerName: null,
    winReason: null,
    version: 0,
  };
}

function reset(state, players) {
  const nextPlayers = players ? normalizePlayers(players) : state.players;
  const fresh = createInitialState(nextPlayers, { timeControl: state.timeControl, baseMs: state.baseMs });
  fresh.version = (state && Number.isInteger(state.version)) ? state.version + 1 : 0;
  Object.assign(state, fresh);
  return state;
}

module.exports = {
  createInitialState,
  reset,
  cloneBoard,
  isInCheck,
  getLegalMovesForSquare,
  getAllLegalMoves,
  applyMoveRaw,
  buildSAN,
  isInsufficientMaterial,
};
