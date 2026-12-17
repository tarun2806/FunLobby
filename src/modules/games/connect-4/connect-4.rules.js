const { ROWS, COLS } = require('./connect-4.constants');

function getAvailableRow(board, col) {
  if (!Array.isArray(board) || col < 0 || col >= COLS) return -1;
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (board[r][col] === '') return r;
  }
  return -1;
}

function checkWin(board, lastRow = null, lastCol = null, mark = null) {
  if (!Array.isArray(board) || board.length !== ROWS) return null;

  const directions = [
    [[0, 1], [0, -1]],
    [[1, 0], [-1, 0]],
    [[1, 1], [-1, -1]],
    [[1, -1], [-1, 1]],
  ];

  const checkCell = (r, c, targetMark) => {
    for (const [d1, d2] of directions) {
      const line = [[r, c]];
      for (const [dr, dc] of [d1, d2]) {
        let nr = r + dr;
        let nc = c + dc;
        while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && board[nr][nc] === targetMark) {
          line.push([nr, nc]);
          nr += dr;
          nc += dc;
        }
      }
      if (line.length >= 4) return line;
    }
    return null;
  };

  if (lastRow !== null && lastCol !== null && mark) {
    return checkCell(lastRow, lastCol, mark);
  }

  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const cell = board[r][c];
      if (!cell) continue;
      const win = checkCell(r, c, cell);
      if (win) return win;
    }
  }
  return null;
}

function checkDraw(board) {
  if (!Array.isArray(board) || !board[0]) return false;
  return board[0].every(cell => cell !== '');
}

module.exports = { getAvailableRow, checkWin, checkDraw };
