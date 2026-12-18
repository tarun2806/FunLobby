'use strict';

const { BOT_DIFFICULTY } = require('../../bots/bot.difficulty');
const { RED, BLACK } = require('./checkers.constants');
const { getLegalMovesForPlayer, getPieceMoves } = require('./checkers.rules');

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function simulateMove(board, turn, move) {
  const next = cloneBoard(board);
  const piece = next[move.fromR][move.fromC];
  next[move.toR][move.toC] = piece;
  next[move.fromR][move.fromC] = null;

  let promoted = false;
  if (move.isJump && move.capturedR !== undefined) {
    next[move.capturedR][move.capturedC] = null;
  }

  if (!piece.isKing) {
    if ((piece.color === RED && move.toR === 0) || (piece.color === BLACK && move.toR === 7)) {
      piece.isKing = true;
      promoted = true;
    }
  }

  let continuePos = null;
  if (move.isJump && !promoted) {
    const follow = getPieceMoves(next, move.toR, move.toC).jumps;
    if (follow.length > 0) {
      continuePos = { r: move.toR, c: move.toC };
    }
  }

  return { board: next, continuePos, promoted };
}

function evaluateBoard(board, aiColor) {
  const oppColor = aiColor === RED ? BLACK : RED;
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;

      let val = p.isKing ? 185 : 100;
      if (!p.isKing) {
        const adv = p.color === RED ? (7 - r) : r;
        val += adv * 4;
        if ((p.color === RED && r === 7) || (p.color === BLACK && r === 0)) {
          val += 12; // Back-rank guard
        }
      }
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) {
        val += 8; // Center control
      }

      score += p.color === aiColor ? val : -val;
    }
  }

  const aiMoves = getLegalMovesForPlayer(board, aiColor).moves.length;
  const oppMoves = getLegalMovesForPlayer(board, oppColor).moves.length;
  if (aiMoves === 0) return -50000;
  if (oppMoves === 0) return 50000;

  return score + (aiMoves - oppMoves) * 2;
}

function alphabeta(board, turn, lockedJumpPos, depth, alpha, beta, aiColor, budget) {
  budget.nodes += 1;
  const legal = getLegalMovesForPlayer(board, turn, lockedJumpPos);
  if (legal.moves.length === 0) {
    return { score: turn === aiColor ? -50000 - depth : 50000 + depth };
  }
  if (depth <= 0 || budget.nodes >= budget.maxNodes) {
    return { score: evaluateBoard(board, aiColor) };
  }

  const maximizing = turn === aiColor;
  const oppColor = turn === RED ? BLACK : RED;
  let bestMove = legal.moves[0];
  let bestScore = maximizing ? -Infinity : Infinity;

  for (const move of legal.moves) {
    const sim = simulateMove(board, turn, move);
    const nextTurn = sim.continuePos ? turn : oppColor;
    const nextDepth = sim.continuePos ? depth : depth - 1;
    const { score } = alphabeta(sim.board, nextTurn, sim.continuePos, nextDepth, alpha, beta, aiColor, budget);

    if (maximizing) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      alpha = Math.max(alpha, bestScore);
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = move;
      }
      beta = Math.min(beta, bestScore);
    }
    if (alpha >= beta) break;
  }

  return { move: bestMove, score: bestScore };
}

function chooseEasy(moves) {
  return moves[Math.floor(Math.random() * moves.length)];
}

function chooseMedium(board, turn, moves, aiColor) {
  const oppColor = aiColor === RED ? BLACK : RED;
  let bestScore = -Infinity;
  let bestMoves = [];

  for (const move of moves) {
    const sim = simulateMove(board, turn, move);
    let score = evaluateBoard(sim.board, aiColor);
    if (move.isJump) score += 35;
    if (sim.promoted) score += 55;
    if (sim.continuePos) score += 45;

    // Penalize leaving the destination vulnerable to an immediate opponent jump
    if (!sim.continuePos) {
      const oppLegal = getLegalMovesForPlayer(sim.board, oppColor);
      if (oppLegal.mustCapture) {
        score -= 70;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function chooseHard(board, turn, lockedJumpPos, aiColor) {
  const budget = { nodes: 0, maxNodes: 1200 };
  const res = alphabeta(board, turn, lockedJumpPos, 4, -Infinity, Infinity, aiColor, budget);
  return res.move || null;
}

function chooseAction({ publicState, difficulty, bot }) {
  const turn = bot.mark || publicState.turn;
  const lockedJumpPos = publicState.lockedJumpPos || null;
  const legal = getLegalMovesForPlayer(publicState.board, turn, lockedJumpPos);
  if (!legal.moves.length) return null;

  let chosen = null;
  if (difficulty === BOT_DIFFICULTY.EASY) {
    chosen = chooseEasy(legal.moves);
  } else if (difficulty === BOT_DIFFICULTY.HARD) {
    chosen = chooseHard(publicState.board, turn, lockedJumpPos, turn) || legal.moves[0];
  } else {
    chosen = chooseMedium(publicState.board, turn, legal.moves, turn);
  }

  if (!chosen) return null;
  return {
    from: { r: chosen.fromR, c: chosen.fromC },
    to: { r: chosen.toR, c: chosen.toC },
  };
}

module.exports = {
  gameId: 'checkers',
  supported: true,
  supportsMultipleBots: false,
  chooseAction,
};
