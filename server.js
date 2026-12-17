/**
 * Tic-Tac-Toe — Multiplayer Server
 * Stack: Node.js + Express + Socket.io
 *
 * Architecture mirrors the Java MVC plan:
 *   GameServlet  → Socket event handlers
 *   GameService  → server-side game logic functions
 *   Board/Player → room state objects
 *   HttpSession  → Socket.io rooms
 */

const express   = require('express');
const http      = require('http');
const crypto    = require('crypto');
const { Server } = require('socket.io');
const path      = require('path');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: '*' },
});

// Serve frontend static files from /public
app.use(express.static(path.join(__dirname, 'public')));

// ─────────────────────────────────────────────
// IN-MEMORY GAME ROOMS  (mirrors HttpSession)
// ─────────────────────────────────────────────
const rooms = new Map();

// ─────────────────────────────────────────────
// VALIDATION / SANITIZATION
// ─────────────────────────────────────────────
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PLAYER_ID_RE  = /^[A-Za-z0-9_-]{8,64}$/;
const ROOM_CODE_RE  = /^[A-Z0-9]{6}$/;

function cleanPlayerName(value, fallback) {
  const name = String(value ?? '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 16);
  return name || fallback;
}

function isValidPlayerId(playerId) {
  return typeof playerId === 'string' && PLAYER_ID_RE.test(playerId);
}

function normalizeRoomCode(roomCode) {
  return String(roomCode ?? '').trim().toUpperCase();
}

function isValidRoomCode(roomCode) {
  return ROOM_CODE_RE.test(roomCode);
}

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)];
  }
  return code;
}

function generateUniqueRoomCode() {
  let code = generateRoomCode();
  while (rooms.has(code)) code = generateRoomCode();
  return code;
}

// ─────────────────────────────────────────────
// SERVICE — Game Logic  (mirrors GameService.java)
// ─────────────────────────────────────────────
function createBoard() {
  return Array.from({ length: 3 }, () => Array(3).fill(''));
}

function isValidMove(board, row, col) {
  return Number.isInteger(row) && Number.isInteger(col) &&
    row >= 0 && row <= 2 && col >= 0 && col <= 2 &&
    board[row][col] === '';
}

function makeMove(board, row, col, mark) {
  board[row][col] = mark;
}

/** Returns winning cell positions [[r,c]×3] or null */
function checkWin(board) {
  // Rows
  for (let i = 0; i < 3; i++) {
    if (board[i][0] !== '' && board[i][0] === board[i][1] && board[i][1] === board[i][2])
      return [[i,0],[i,1],[i,2]];
  }
  // Columns
  for (let j = 0; j < 3; j++) {
    if (board[0][j] !== '' && board[0][j] === board[1][j] && board[1][j] === board[2][j])
      return [[0,j],[1,j],[2,j]];
  }
  // Diagonal ↘
  if (board[0][0] !== '' && board[0][0] === board[1][1] && board[1][1] === board[2][2])
    return [[0,0],[1,1],[2,2]];
  // Diagonal ↙
  if (board[0][2] !== '' && board[0][2] === board[1][1] && board[1][1] === board[2][0])
    return [[0,2],[1,1],[2,0]];
  return null;
}

function checkDraw(board) {
  return board.every(row => row.every(cell => cell !== ''));
}

function getGameState(room, player) {
  const opponent = room.players.find(p => p !== player);
  const winCells = checkWin(room.board);
  const winner = room.status === 'finished' && winCells ? room.currentTurn : null;

  return {
    roomCode:       room.code,
    yourMark:       player.mark,
    yourName:       player.name,
    opponentName:   opponent ? opponent.name : '',
    currentTurn:    room.currentTurn,
    board:          room.board,
    status:         room.status,
    restartPending: room.restartState === 'pending',
    restartRequestedBy: room.restartState === 'pending'
      ? room.players.find(p => room.restartVotes.has(p.playerId))?.name || null
      : null,
    restartVotes:   [...room.restartVotes],
    winner,
    winnerName:     winner ? room.players.find(p => p.mark === winner)?.name : null,
    winCells:       winCells || [],
  };
}

// ─────────────────────────────────────────────
// SOCKET.IO — Event Handlers  (mirrors GameServlet)
// ─────────────────────────────────────────────
io.on('connection', (socket) => {
  let currentRoom     = null;
  let playerMark      = null;
  let playerSessionId = null;

  function getRoomAndPlayer() {
    if (!currentRoom) return { room: null, player: null };
    const room = rooms.get(currentRoom);
    const player = room?.players.find(p => p.id === socket.id);
    return { room, player };
  }

  console.log(`[+] Connected: ${socket.id}`);

  // ── CREATE GAME ─────────────────────────────
  socket.on('create-game', (payload = {}) => {
    if (currentRoom) {
      socket.emit('create-error', { message: 'Leave your current game before creating a new one.' });
      return;
    }
    if (!isValidPlayerId(payload.playerId)) {
      socket.emit('create-error', { message: 'Invalid player session. Please refresh and try again.' });
      return;
    }

    const roomCode = generateUniqueRoomCode();
    const name = cleanPlayerName(payload.playerName, 'Player 1');

    rooms.set(roomCode, {
      code:          roomCode,
      board:         createBoard(),
      players:       [{ id: socket.id, playerId: payload.playerId, name, mark: 'X', connected: true }],
      currentTurn:   'X',
      status:        'waiting',   // waiting | playing | finished
      restartVotes:  new Set(),
      restartState:  'none',      // none | pending
    });

    currentRoom     = roomCode;
    playerMark      = 'X';
    playerSessionId = payload.playerId;

    socket.join(roomCode);
    socket.emit('room-created', { roomCode, mark: 'X', playerName: name, playerId: payload.playerId });
    console.log(`[ROOM] Created: ${roomCode} by ${name}`);
  });

  // ── JOIN GAME ────────────────────────────────
  socket.on('join-game', (payload = {}) => {
    if (currentRoom) {
      socket.emit('join-error', { message: 'Leave your current game before joining another one.' });
      return;
    }

    const code = normalizeRoomCode(payload.roomCode);
    const room = isValidRoomCode(code) ? rooms.get(code) : null;

    if (!room) {
      socket.emit('join-error', { message: '❌ Room not found. Check the code and try again.' });
      return;
    }
    if (room.status !== 'waiting') {
      socket.emit('join-error', { message: '🚫 This game has already started or finished.' });
      return;
    }
    if (room.players.length >= 2) {
      socket.emit('join-error', { message: '🚫 Room is full.' });
      return;
    }
    if (!room.players.every(p => io.sockets.sockets.has(p.id))) {
      socket.emit('join-error', { message: '🚫 The host is disconnected right now.' });
      return;
    }
    if (!isValidPlayerId(payload.playerId)) {
      socket.emit('join-error', { message: 'Invalid player session. Please refresh and try again.' });
      return;
    }
    if (room.players.some(p => p.playerId === payload.playerId)) {
      socket.emit('join-error', { message: 'You are already in this room.' });
      return;
    }

    const p2Name = cleanPlayerName(payload.playerName, 'Player 2');
    room.players.push({ id: socket.id, playerId: payload.playerId, name: p2Name, mark: 'O', connected: true });
    room.status = 'playing';
    currentRoom     = code;
    playerMark      = 'O';
    playerSessionId = payload.playerId;

    socket.join(code);

    const [p1, p2] = room.players;

    // Notify Player 1 (host)
    io.to(p1.id).emit('game-started', {
      roomCode:      code,
      yourMark:      'X',
      yourName:      p1.name,
      opponentName:  p2.name,
      currentTurn:   'X',
      board:         room.board,
      status:        'playing',
    });

    // Notify Player 2 (joiner)
    io.to(p2.id).emit('game-started', {
      roomCode:      code,
      yourMark:      'O',
      yourName:      p2.name,
      opponentName:  p1.name,
      currentTurn:   'X',
      board:         room.board,
      status:        'playing',
    });

    console.log(`[ROOM] ${code} — ${p1.name}(X) vs ${p2.name}(O) → PLAYING`);
  });

  // ── REJOIN ROOM ──────────────────────────────
  socket.on('rejoin-room', (payload = {}) => {
    const code = normalizeRoomCode(payload.roomCode);
    const room = isValidRoomCode(code) ? rooms.get(code) : null;

    if (!room) {
      socket.emit('rejoin-error', { message: 'Room is no longer available.' });
      return;
    }
    if (!isValidPlayerId(payload.playerId)) {
      socket.emit('rejoin-error', { message: 'Invalid player session.' });
      return;
    }

    const player = room.players.find(p => p.playerId === payload.playerId);
    if (!player || (payload.mark && player.mark !== payload.mark)) {
      socket.emit('rejoin-error', { message: 'Player not found in this room.' });
      return;
    }

    player.id        = socket.id;
    player.connected = true;
    currentRoom      = code;
    playerMark       = player.mark;
    playerSessionId  = player.playerId;

    socket.join(code);
    socket.emit('game-state', getGameState(room, player));

    const opponent = room.players.find(p => p !== player);
    if (opponent && io.sockets.sockets.has(opponent.id)) {
      io.to(opponent.id).emit('opponent-reconnected', {
        name:  player.name,
        state: getGameState(room, opponent),
      });
    }

    console.log(`[ROOM] ${code} — ${player.name} reconnected as ${player.mark}`);
  });

  // ── LEAVE ROOM ───────────────────────────────
  socket.on('leave-room', () => {
    if (!currentRoom) return;

    const code = currentRoom;
    const room = rooms.get(code);

    if (room) {
      socket.to(code).emit('opponent-disconnected');
      rooms.delete(code);
      console.log(`[ROOM] ${code} — Player left, room closed`);
    }

    currentRoom     = null;
    playerMark      = null;
    playerSessionId = null;
  });

  // ── MAKE MOVE ────────────────────────────────
  socket.on('make-move', (payload = {}) => {
    const { room, player } = getRoomAndPlayer();
    if (!room || !player) return;
    if (room.status !== 'playing') {
      socket.emit('move-error', { message: 'Game is not in progress.' });
      return;
    }
    if (room.currentTurn !== player.mark) {
      socket.emit('move-error', { message: "It's not your turn!" });
      return;
    }
    if (!isValidMove(room.board, payload.row, payload.col)) {
      socket.emit('move-error', { message: 'Invalid move — cell already taken.' });
      return;
    }

    makeMove(room.board, payload.row, payload.col, player.mark);

    const winCells = checkWin(room.board);
    if (winCells) {
      room.status = 'finished';
      room.restartState = 'none';
      room.restartVotes.clear();
      io.to(room.code).emit('game-over', {
        roomCode:    room.code,
        board:       room.board,
        winner:      player.mark,
        winnerName:  player.name,
        winCells,
        lastMove:    { row: payload.row, col: payload.col, mark: player.mark },
      });
      console.log(`[GAME] ${room.code} — ${player.name} wins!`);
      return;
    }

    if (checkDraw(room.board)) {
      room.status = 'finished';
      room.restartState = 'none';
      room.restartVotes.clear();
      io.to(room.code).emit('game-over', {
        roomCode:    room.code,
        board:       room.board,
        winner:      null,
        winCells:    [],
        lastMove:    { row: payload.row, col: payload.col, mark: player.mark },
      });
      console.log(`[GAME] ${room.code} — Draw!`);
      return;
    }

    // Switch turn
    room.currentTurn = player.mark === 'X' ? 'O' : 'X';
    io.to(room.code).emit('game-update', {
      roomCode:     room.code,
      board:        room.board,
      currentTurn:  room.currentTurn,
      lastMove:     { row: payload.row, col: payload.col, mark: player.mark },
    });
  });

  // ── REQUEST RESTART ──────────────────────────
  socket.on('request-restart', () => {
    const { room, player } = getRoomAndPlayer();
    if (!room || !player) return;
    if (room.status !== 'finished') {
      socket.emit('restart-error', { message: 'You can only restart after the game ends.' });
      return;
    }

    room.restartVotes.add(player.playerId);

    if (room.restartVotes.size >= 2) {
      // Both players agreed — reset the round
      room.board         = createBoard();
      room.currentTurn   = 'X';
      room.status        = 'playing';
      room.restartState  = 'none';
      room.restartVotes.clear();
      io.to(room.code).emit('game-restarted', { roomCode: room.code, board: room.board, currentTurn: 'X', status: 'playing' });
      console.log(`[ROOM] ${room.code} — Restarted`);
    } else {
      room.restartState = 'pending';
      socket.to(room.code).emit('restart-requested', {
        fromName: player.name,
        votes:    room.restartVotes.size,
      });
    }
  });

  // ── CANCEL RESTART ───────────────────────────
  socket.on('cancel-restart', () => {
    const { room, player } = getRoomAndPlayer();
    if (!room || !player) return;
    if (room.status !== 'finished' || room.restartState !== 'pending') return;
    if (!room.restartVotes.has(player.playerId)) return;

    room.restartVotes.delete(player.playerId);
    if (room.restartVotes.size === 0) room.restartState = 'none';

    io.to(room.code).emit('restart-cancelled', { byName: player.name });
    console.log(`[ROOM] ${room.code} — Restart cancelled by ${player.name}`);
  });

  // ── DISCONNECT ───────────────────────────────
  socket.on('disconnect', () => {
    console.log(`[-] Disconnected: ${socket.id}`);
    if (!currentRoom) return;

    const roomCode = currentRoom;
    const room = rooms.get(roomCode);
    const player = room?.players.find(p => p.id === socket.id);

    if (player) player.connected = false;
    socket.to(roomCode).emit('opponent-disconnected');

    // Keep the room for 60s so the player can reconnect with the same player session.
    const cleanupTimer = setTimeout(() => {
      const current = rooms.get(roomCode);
      if (!current) return;

      const hasConnectedPlayer = current.players.some(p => io.sockets.sockets.has(p.id));
      if (!hasConnectedPlayer) {
        rooms.delete(roomCode);
        console.log(`[ROOM] Cleaned up: ${roomCode}`);
      }
    }, 60_000);
    cleanupTimer.unref();
  });
});

// ─────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => {
    console.log(`\n🎮 Tic-Tac-Toe Multiplayer`);
    console.log(`   Local:   http://localhost:${PORT}`);
    console.log(`   Network: http://<your-ip>:${PORT}  ← share with other device\n`);
  });
}

module.exports = {
  app,
  server,
  io,
  rooms,
  createBoard,
  isValidMove,
  checkWin,
  checkDraw,
};
