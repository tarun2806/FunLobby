'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');

const LINES = [
  [[0, 0], [0, 1], [0, 2]],
  [[1, 0], [1, 1], [1, 2]],
  [[2, 0], [2, 1], [2, 2]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 1], [1, 1], [2, 1]],
  [[0, 2], [1, 2], [2, 2]],
  [[0, 0], [1, 1], [2, 2]],
  [[0, 2], [1, 1], [2, 0]],
];

function getEmptyCells(board) {
  const cells = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (!board[r][c]) cells.push({ row: r, col: c });
    }
  }
  return cells;
}

function checkWinnerMark(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    const v = board[a[0]][a[1]];
    if (v && v === board[b[0]][b[1]] && v === board[c[0]][c[1]]) {
      return v;
    }
  }
  return null;
}

function findImmediateWin(board, mark) {
  for (const { row, col } of getEmptyCells(board)) {
    board[row][col] = mark;
    const won = checkWinnerMark(board) === mark;
    board[row][col] = null;
    if (won) return { row, col };
  }
  return null;
}

function minimax(board, isMax, aiMark, oppMark, depth) {
  const winner = checkWinnerMark(board);
  if (winner === aiMark) return 10 - depth;
  if (winner === oppMark) return depth - 10;

  const empty = getEmptyCells(board);
  if (empty.length === 0) return 0;

  let best = isMax ? -Infinity : Infinity;
  for (const { row, col } of empty) {
    board[row][col] = isMax ? aiMark : oppMark;
    const score = minimax(board, !isMax, aiMark, oppMark, depth + 1);
    board[row][col] = null;
    best = isMax ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

function chooseEasy(board, aiMark) {
  const empty = getEmptyCells(board);
  if (empty.length === 0) return null;
  if (Math.random() < 0.25) {
    const win = findImmediateWin(board, aiMark);
    if (win) return win;
  }
  return empty[Math.floor(Math.random() * empty.length)];
}

function chooseMedium(board, aiMark, oppMark) {
  const win = findImmediateWin(board, aiMark);
  if (win) return win;

  const block = findImmediateWin(board, oppMark);
  if (block) return block;

  const priority = [
    [1, 1],
    [0, 0], [0, 2], [2, 0], [2, 2],
    [0, 1], [1, 0], [1, 2], [2, 1],
  ];
  for (const [r, c] of priority) {
    if (!board[r][c]) return { row: r, col: c };
  }
  return null;
}

function chooseHard(board, aiMark, oppMark) {
  const empty = getEmptyCells(board);
  if (empty.length === 0) return null;
  if (empty.length === 9) return { row: 1, col: 1 };

  let bestScore = -Infinity;
  let bestMoves = [];

  for (const move of empty) {
    board[move.row][move.col] = aiMark;
    const score = minimax(board, false, aiMark, oppMark, 0);
    board[move.row][move.col] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function chooseAction({ publicState, difficulty, bot }) {
  const board = publicState.board.map((r) => [...r]);
  const aiMark = bot.mark || publicState.currentTurn || 'O';
  const oppMark = aiMark === 'X' ? 'O' : 'X';

  let picked = null;
  if (difficulty === BOT_DIFFICULTY.EASY) picked = chooseEasy(board, aiMark);
  else if (difficulty === BOT_DIFFICULTY.HARD) picked = chooseHard(board, aiMark, oppMark);
  else picked = chooseMedium(board, aiMark, oppMark);

  if (!picked) return null;
  return {
    row: picked.row,
    col: picked.col,
    expectedVersion: publicState.version,
  };
}

module.exports = {
  gameId: 'tic-tac-toe',
  supported: true,
  supportsMultipleBots: false,
  chooseAction,
};
