const { RED, BLACK } = require('./checkers.constants');

function isDarkSquare(r, c) {
  return (r + c) % 2 === 1;
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function toSquareNumber(r, c) {
  return r * 4 + Math.floor(c / 2) + 1;
}

function createInitialBoard() {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if (!isDarkSquare(r, c)) continue;
      if (r < 3) {
        board[r][c] = { color: BLACK, isKing: false };
      } else if (r > 4) {
        board[r][c] = { color: RED, isKing: false };
      }
    }
  }
  return board;
}

function getDirections(piece) {
  if (piece.isKing) {
    return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  }
  return piece.color === RED
    ? [[-1, -1], [-1, 1]]
    : [[1, -1], [1, 1]];
}

function getPieceMoves(board, r, c) {
  const piece = board[r]?.[c];
  if (!piece) return { slides: [], jumps: [] };

  const slides = [];
  const jumps = [];
  for (const [dr, dc] of getDirections(piece)) {
    const nr = r + dr;
    const nc = c + dc;
    if (!inBounds(nr, nc)) continue;
    const target = board[nr][nc];
    if (!target) {
      slides.push({ toR: nr, toC: nc, isJump: false });
    } else if (target.color !== piece.color) {
      const jr = nr + dr;
      const jc = nc + dc;
      if (inBounds(jr, jc) && !board[jr][jc]) {
        jumps.push({
          toR: jr,
          toC: jc,
          capturedR: nr,
          capturedC: nc,
          isJump: true,
        });
      }
    }
  }
  return { slides, jumps };
}

function getLegalMovesForPlayer(board, playerColor, lockPos = null) {
  const allJumps = [];
  const allSlides = [];

  if (lockPos) {
    const { jumps } = getPieceMoves(board, lockPos.r, lockPos.c);
    jumps.forEach(m => allJumps.push({ fromR: lockPos.r, fromC: lockPos.c, ...m }));
    return { moves: allJumps, mustCapture: allJumps.length > 0 };
  }

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = board[r][c];
      if (p && p.color === playerColor) {
        const { slides, jumps } = getPieceMoves(board, r, c);
        jumps.forEach(m => allJumps.push({ fromR: r, fromC: c, ...m }));
        slides.forEach(m => allSlides.push({ fromR: r, fromC: c, ...m }));
      }
    }
  }

  if (allJumps.length > 0) {
    return { moves: allJumps, mustCapture: true };
  }
  return { moves: allSlides, mustCapture: false };
}

module.exports = {
  isDarkSquare,
  inBounds,
  toSquareNumber,
  createInitialBoard,
  getPieceMoves,
  getLegalMovesForPlayer,
};
