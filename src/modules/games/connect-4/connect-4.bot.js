'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');

const ROWS = 6;
const COLS = 7;
const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];

function getAvailableRow(board, col) {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (!board[r][col]) return r;
  }
  return -1;
}

function getValidCols(board) {
  const cols = [];
  for (const c of COL_ORDER) {
    if (getAvailableRow(board, c) !== -1) cols.push(c);
  }
  return cols;
}

function hasFour(board, mark) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      if (board[r][c] === mark && board[r][c + 1] === mark && board[r][c + 2] === mark && board[r][c + 3] === mark) {
        return true;
      }
    }
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      if (board[r][c] === mark && board[r + 1][c] === mark && board[r + 2][c] === mark && board[r + 3][c] === mark) {
        return true;
      }
    }
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      if (board[r][c] === mark && board[r + 1][c + 1] === mark && board[r + 2][c + 2] === mark && board[r + 3][c + 3] === mark) {
        return true;
      }
    }
  }
  for (let r = 3; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      if (board[r][c] === mark && board[r - 1][c + 1] === mark && board[r - 2][c + 2] === mark && board[r - 3][c + 3] === mark) {
        return true;
      }
    }
  }
  return false;
}

function scoreWindow(w, aiMark, oppMark) {
  let ai = 0;
  let opp = 0;
  let empty = 0;
  for (const cell of w) {
    if (cell === aiMark) ai++;
    else if (cell === oppMark) opp++;
    else empty++;
  }
  if (ai === 4) return 10000;
  if (opp === 4) return -10000;
  if (ai === 3 && empty === 1) return 12;
  if (ai === 2 && empty === 2) return 3;
  if (opp === 3 && empty === 1) return -14;
  if (opp === 2 && empty === 2) return -2;
  return 0;
}

function evaluateBoard(board, aiMark, oppMark) {
  let score = 0;
  for (let r = 0; r < ROWS; r++) {
    if (board[r][3] === aiMark) score += 4;
    else if (board[r][3] === oppMark) score -= 4;
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], aiMark, oppMark);
    }
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], aiMark, oppMark);
    }
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]], aiMark, oppMark);
    }
  }
  for (let r = 3; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]], aiMark, oppMark);
    }
  }
  return score;
}

function findImmediateWinningCol(board, mark) {
  for (const col of getValidCols(board)) {
    const r = getAvailableRow(board, col);
    board[r][col] = mark;
    const won = hasFour(board, mark);
    board[r][col] = null;
    if (won) return col;
  }
  return -1;
}

function alphabeta(board, depth, alpha, beta, maximizing, aiMark, oppMark) {
  if (hasFour(board, aiMark)) return { score: 100000 + depth };
  if (hasFour(board, oppMark)) return { score: -100000 - depth };

  const validCols = getValidCols(board);
  if (validCols.length === 0) return { score: 0 };
  if (depth === 0) return { score: evaluateBoard(board, aiMark, oppMark) };

  if (maximizing) {
    let bestScore = -Infinity;
    let bestCol = validCols[0];
    for (const col of validCols) {
      const r = getAvailableRow(board, col);
      board[r][col] = aiMark;
      const { score } = alphabeta(board, depth - 1, alpha, beta, false, aiMark, oppMark);
      board[r][col] = null;
      if (score > bestScore) {
        bestScore = score;
        bestCol = col;
      }
      alpha = Math.max(alpha, bestScore);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  }

  let bestScore = Infinity;
  let bestCol = validCols[0];
  for (const col of validCols) {
    const r = getAvailableRow(board, col);
    board[r][col] = oppMark;
    const { score } = alphabeta(board, depth - 1, alpha, beta, true, aiMark, oppMark);
    board[r][col] = null;
    if (score < bestScore) {
      bestScore = score;
      bestCol = col;
    }
    beta = Math.min(beta, bestScore);
    if (alpha >= beta) break;
  }
  return { col: bestCol, score: bestScore };
}

function chooseEasy(board) {
  const valid = getValidCols(board);
  if (valid.length === 0) return -1;
  if (Math.random() < 0.35 && valid.includes(3)) return 3;
  return valid[Math.floor(Math.random() * valid.length)];
}

function chooseMedium(board, aiMark, oppMark) {
  const winCol = findImmediateWinningCol(board, aiMark);
  if (winCol !== -1) return winCol;

  const blockCol = findImmediateWinningCol(board, oppMark);
  if (blockCol !== -1) return blockCol;

  const valid = getValidCols(board);
  if (valid.length === 0) return -1;

  let bestCol = valid[0];
  let bestScore = -Infinity;
  for (const col of valid) {
    const r = getAvailableRow(board, col);
    board[r][col] = aiMark;
    const score = evaluateBoard(board, aiMark, oppMark);
    board[r][col] = null;
    if (score > bestScore) {
      bestScore = score;
      bestCol = col;
    }
  }
  return bestCol;
}

function chooseHard(board, aiMark, oppMark) {
  const winCol = findImmediateWinningCol(board, aiMark);
  if (winCol !== -1) return winCol;
  const blockCol = findImmediateWinningCol(board, oppMark);
  if (blockCol !== -1) return blockCol;

  const res = alphabeta(board, 5, -Infinity, Infinity, true, aiMark, oppMark);
  if (res.col !== undefined) return res.col;
  const valid = getValidCols(board);
  return valid.length ? valid[0] : -1;
}

function chooseAction({ publicState, difficulty, bot }) {
  const board = publicState.board.map((r) => [...r]);
  const aiMark = bot.mark || publicState.currentTurn || 'Y';
  const oppMark = aiMark === 'R' ? 'Y' : 'R';

  let col = -1;
  if (difficulty === BOT_DIFFICULTY.EASY) col = chooseEasy(board);
  else if (difficulty === BOT_DIFFICULTY.HARD) col = chooseHard(board, aiMark, oppMark);
  else col = chooseMedium(board, aiMark, oppMark);

  if (col < 0) return null;
  return {
    col,
    expectedVersion: publicState.version,
  };
}

module.exports = {
  gameId: 'connect-4',
  supported: true,
  supportsMultipleBots: false,
  chooseAction,
};
