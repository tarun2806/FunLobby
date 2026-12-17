const COLORS = Object.freeze(['red', 'blue', 'green', 'yellow']);
const VALUES = Object.freeze(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2']);
const SPECIAL = Object.freeze(['wild', 'wild_draw4']);
const CARD_POINTS = Object.freeze({
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 20,
  reverse: 20,
  draw2: 20,
  wild: 50,
  wild_draw4: 50,
});
const HAND_SIZE = 7;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;
const TARGET_SCORE = 500;
const UNO_PENALTY_CARDS = 2;

module.exports = {
  COLORS,
  VALUES,
  SPECIAL,
  CARD_POINTS,
  HAND_SIZE,
  MIN_PLAYERS,
  MAX_PLAYERS,
  TARGET_SCORE,
  UNO_PENALTY_CARDS,
};
