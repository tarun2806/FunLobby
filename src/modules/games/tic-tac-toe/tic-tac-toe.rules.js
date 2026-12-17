const { WIN_LINES } = require('./tic-tac-toe.constants');

function checkWin(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line.map(([row, col]) => board[row][col]);
    if (a !== '' && a === b && b === c) return line;
  }
  return null;
}

function checkDraw(board) {
  return board.every(row => row.every(cell => cell !== ''));
}

module.exports = { checkWin, checkDraw };
