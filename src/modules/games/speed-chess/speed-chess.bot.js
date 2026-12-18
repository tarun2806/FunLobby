'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const { cloneBoard, getAllLegalMoves, applyMoveRaw, isInCheck } = require('./speed-chess.rules');

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluateBoard(board, aiColor) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      let val = PIECE_VALUES[p.type] || 0;
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 14;
      if (p.type === 'p') {
        val += p.color === 'w' ? (6 - r) * 8 : (r - 1) * 8;
      }
      score += p.color === aiColor ? val : -val;
    }
  }
  return score;
}

function getOrderedMoves(simState, color) {
  const moves = getAllLegalMoves(simState, color);
  moves.sort((a, b) => {
    const scoreA = (a.capture ? 10 : 0) + (a.promotion ? 8 : 0);
    const scoreB = (b.capture ? 10 : 0) + (b.promotion ? 8 : 0);
    return scoreB - scoreA;
  });
  return moves;
}

function cloneSimState(simState) {
  return {
    board: cloneBoard(simState.board),
    turn: simState.turn,
    castling: { ...simState.castling },
    enPassant: simState.enPassant ? { ...simState.enPassant } : null,
  };
}

function alphabeta(simState, depth, alpha, beta, aiColor, budget) {
  budget.nodes += 1;
  const turn = simState.turn;
  const moves = getOrderedMoves(simState, turn);
  if (moves.length === 0) {
    if (isInCheck(simState.board, turn)) {
      return { score: turn === aiColor ? -50000 - depth : 50000 + depth };
    }
    return { score: 0 };
  }
  if (depth <= 0 || budget.nodes >= budget.maxNodes) {
    return { score: evaluateBoard(simState.board, aiColor) };
  }

  const maximizing = turn === aiColor;
  const nextTurn = turn === 'w' ? 'b' : 'w';
  let bestMove = moves[0];
  let bestScore = maximizing ? -Infinity : Infinity;

  for (const m of moves) {
    const child = cloneSimState(simState);
    applyMoveRaw(child.board, m);
    child.turn = nextTurn;
    const { score } = alphabeta(child, depth - 1, alpha, beta, aiColor, budget);

    if (maximizing) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
      alpha = Math.max(alpha, bestScore);
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = m;
      }
      beta = Math.min(beta, bestScore);
    }
    if (alpha >= beta) break;
  }

  return { move: bestMove, score: bestScore };
}

function chooseAction({ publicState, difficulty, bot }) {
  const turn = bot.mark || publicState.turn;
  const simState = {
    board: cloneBoard(publicState.board),
    turn,
    castling: { ...(publicState.castling || { wK: true, wQ: true, bK: true, bQ: true }) },
    enPassant: publicState.enPassant ? { ...publicState.enPassant } : null,
  };

  const moves = getOrderedMoves(simState, turn);
  if (moves.length === 0) return null;

  let chosen = moves[0];
  if (difficulty === BOT_DIFFICULTY.EASY) {
    chosen = moves[Math.floor(Math.random() * moves.length)];
  } else if (difficulty === BOT_DIFFICULTY.MEDIUM) {
    const nextTurn = turn === 'w' ? 'b' : 'w';
    let bestScore = -Infinity;
    let bestList = [];
    for (const m of moves) {
      const child = cloneSimState(simState);
      applyMoveRaw(child.board, m);
      let s = evaluateBoard(child.board, turn);
      if (isInCheck(child.board, nextTurn)) s += 35;
      if (m.capture) s += 20;
      if (s > bestScore) {
        bestScore = s;
        bestList = [m];
      } else if (s === bestScore) {
        bestList.push(m);
      }
    }
    chosen = bestList[Math.floor(Math.random() * bestList.length)];
  } else {
    const budget = { nodes: 0, maxNodes: 1500 };
    const res = alphabeta(simState, 2, -Infinity, Infinity, turn, budget);
    chosen = res.move || moves[0];
  }

  return {
    from: chosen.from,
    to: chosen.to,
    promotion: chosen.promotion || 'q',
    expectedVersion: publicState.version,
  };
}

module.exports = {
  gameId: 'speed-chess',
  supported: true,
  supportsMultipleBots: false,
  chooseAction,
};
