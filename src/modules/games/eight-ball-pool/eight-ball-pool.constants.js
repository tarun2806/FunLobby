/**
 * 8-Ball Pool constants — table geometry, physics tuning, ball palette, and states.
 */
'use strict';

const TABLE_WIDTH = 1040;
const TABLE_HEIGHT = 560;
const RAIL = 48;
const POCKET_RADIUS = 23;
const BALL_RADIUS = 13.5;

const FRICTION = 0.9885;
const STOP_SPEED = 0.06;
const WALL_RESTITUTION = 0.82;
const BALL_RESTITUTION = 0.96;
const SUBSTEPS = 8;
const MAX_SIM_FRAMES = 1200;

const HEAD_STRING_X = RAIL + (TABLE_WIDTH - 2 * RAIL) * 0.25;
const RACK_APEX_X = RAIL + (TABLE_WIDTH - 2 * RAIL) * 0.72;
const RACK_APEX_Y = TABLE_HEIGHT / 2;
const CUE_DEFAULT_X = RAIL + (TABLE_WIDTH - 2 * RAIL) * 0.22;
const CUE_DEFAULT_Y = TABLE_HEIGHT / 2;

const MAX_POWER = 26;
const MIN_POWER = 1.5;

const POCKETS = [
  { id: 'tl', x: RAIL + 4, y: RAIL + 4 },
  { id: 'tm', x: TABLE_WIDTH / 2, y: RAIL - 2 },
  { id: 'tr', x: TABLE_WIDTH - RAIL - 4, y: RAIL + 4 },
  { id: 'bl', x: RAIL + 4, y: TABLE_HEIGHT - RAIL - 4 },
  { id: 'bm', x: TABLE_WIDTH / 2, y: TABLE_HEIGHT - RAIL + 2 },
  { id: 'br', x: TABLE_WIDTH - RAIL - 4, y: TABLE_HEIGHT - RAIL - 4 },
];

// Standard WPA rack: 8-ball in center (row 3, col 2), 1 solid & 1 stripe in back corners
const RACK_ORDER = [
  1,
  9, 2,
  10, 8, 3,
  11, 4, 12, 5,
  6, 13, 7, 14, 15,
];

const BALL_COLORS = {
  0: '#ffffff',
  1: '#eab308',
  2: '#2563eb',
  3: '#dc2626',
  4: '#7e22ce',
  5: '#ea580c',
  6: '#16a34a',
  7: '#991b1b',
  8: '#0f172a',
  9: '#eab308',
  10: '#2563eb',
  11: '#dc2626',
  12: '#7e22ce',
  13: '#ea580c',
  14: '#16a34a',
  15: '#991b1b',
};

const STATES = {
  BREAK_HAND: 'BREAK_HAND',
  AIMING: 'AIMING',
  BALL_IN_HAND: 'BALL_IN_HAND',
  GAME_OVER: 'GAME_OVER',
};

const GROUPS = {
  SOLIDS: 'SOLIDS',
  STRIPES: 'STRIPES',
};

module.exports = {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  RAIL,
  POCKET_RADIUS,
  BALL_RADIUS,
  FRICTION,
  STOP_SPEED,
  WALL_RESTITUTION,
  BALL_RESTITUTION,
  SUBSTEPS,
  MAX_SIM_FRAMES,
  HEAD_STRING_X,
  RACK_APEX_X,
  RACK_APEX_Y,
  CUE_DEFAULT_X,
  CUE_DEFAULT_Y,
  MAX_POWER,
  MIN_POWER,
  POCKETS,
  RACK_ORDER,
  BALL_COLORS,
  STATES,
  GROUPS,
};
