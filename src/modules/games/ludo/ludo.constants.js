const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

const COLORS = [
  { id: 0, name: 'Red', hex: '#ef4444', light: '#fecaca', startOffset: 0 },
  { id: 1, name: 'Green', hex: '#22c55e', light: '#bbf7d0', startOffset: 13 },
  { id: 2, name: 'Yellow', hex: '#eab308', light: '#fef08a', startOffset: 26 },
  { id: 3, name: 'Blue', hex: '#3b82f6', light: '#bfdbfe', startOffset: 39 },
];

// 52-tile outer clockwise perimeter [col, row] on 15x15 grid
const MAIN_TRACK = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0], [8, 0],
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
  [14, 7], [14, 8],
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
  [7, 14], [6, 14],
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  [0, 7], [0, 6],
];

// Home columns (steps 51..55) + Center Goal (step 56)
const HOME_PATHS = [
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
];

const YARD_COORDS = [
  [[2, 2], [3.5, 2], [2, 3.5], [3.5, 3.5]],
  [[10.5, 2], [12, 2], [10.5, 3.5], [12, 3.5]],
  [[10.5, 10.5], [12, 10.5], [10.5, 12], [12, 12]],
  [[2, 10.5], [3.5, 10.5], [2, 12], [3.5, 12]],
];

// 4 colored starts + 4 star squares
const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  COLORS,
  MAIN_TRACK,
  HOME_PATHS,
  YARD_COORDS,
  SAFE_INDICES,
};
