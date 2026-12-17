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
const rooms = {};

// ─────────────────────────────────────────────
// SERVICE — Game Logic  (mirrors GameService.java)
// ─────────────────────────────────────────────
function createBoard() {
  return Array.from({ length: 3 }, () => Array(3).fill(''));
}

function isValidMove(board, row, col) {
  return row >= 0 && row <= 2 && col >= 0 && col <= 2 && board[row][col] === '';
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

function generateRoomCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function getGameState(room, player) {
  const opponent = room.players.find(p => p !== player);
  const winCells = checkWin(room.board);
  const winner = room.status === 'finished' && winCells ? room.currentTurn : null;

  return {
    roomCode:      room.code,
    yourMark:      player.mark,
    yourName:      player.name,
    opponentName:  opponent ? opponent.name : '',
    currentTurn:   room.currentTurn,
    board:         room.board,
    status:        room.status,
    winner,
    winnerName:    winner ? room.players.find(p => p.mark === winner)?.name : null,
    winCells:      winCells || [],
  };
}

// ─────────────────────────────────────────────
// SOCKET.IO — Event Handlers  (mirrors GameServlet)
// ─────────────────────────────────────────────
io.on('connection', (socket) => {
  let currentRoom = null;
  let playerMark  = null;

  console.log(`[+] Connected: ${socket.id}`);

  // ── CREATE GAME ─────────────────────────────
  socket.on('create-game', ({ playerName }) => {
    const roomCode = generateRoomCode();

    rooms[roomCode] = {
      code:    roomCode,
      board:   createBoard(),
      players: [{ id: socket.id, name: playerName.trim() || 'Player 1', mark: 'X' }],
      currentTurn:   'X',
      status:        'waiting',   // waiting | playing | finished
      restartVotes:  new Set(),
    };

    currentRoom = roomCode;
    playerMark  = 'X';

    socket.join(roomCode);
    socket.emit('room-created', { roomCode, mark: 'X', playerName: rooms[roomCode].players[0].name });
    console.log(`[ROOM] Created: ${roomCode} by ${playerName}`);
  });

  // ── JOIN GAME ────────────────────────────────
  socket.on('join-game', ({ playerName, roomCode }) => {
    const code = (roomCode || '').trim().toUpperCase();
    const room = rooms[code];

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

    const p2Name = playerName.trim() || 'Player 2';
    room.players.push({ id: socket.id, name: p2Name, mark: 'O' });
    room.status = 'playing';
    currentRoom = code;
    playerMark  = 'O';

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
    });

    // Notify Player 2 (joiner)
    io.to(p2.id).emit('game-started', {
      roomCode:      code,
      yourMark:      'O',
      yourName:      p2.name,
      opponentName:  p1.name,
      currentTurn:   'X',
      board:         room.board,
    });

    console.log(`[ROOM] ${code} — ${p1.name}(X) vs ${p2.name}(O) → PLAYING`);
  });

  // ── REJOIN ROOM ──────────────────────────────
  socket.on('rejoin-room', ({ roomCode, mark }) => {
    const code = (roomCode || '').trim().toUpperCase();
    const room = rooms[code];

    if (!room) {
      socket.emit('rejoin-error', { message: 'Room is no longer available.' });
      return;
    }

    const player = room.players.find(p => p.mark === mark);
    if (!player) {
      socket.emit('rejoin-error', { message: 'Player not found in this room.' });
      return;
    }

    room.restartVotes.delete(player.id);
    player.id = socket.id;
    currentRoom = code;
    playerMark  = player.mark;

    socket.join(code);
    socket.emit('game-state', getGameState(room, player));
    socket.to(code).emit('opponent-reconnected', { name: player.name });

    console.log(`[ROOM] ${code} — ${player.name} reconnected as ${player.mark}`);
  });

  // ── LEAVE ROOM ───────────────────────────────
  socket.on('leave-room', () => {
    if (!currentRoom) return;

    const code = currentRoom;
    const room = rooms[code];

    if (room) {
      socket.to(code).emit('opponent-disconnected');
      delete rooms[code];
      console.log(`[ROOM] ${code} — Player left, room closed`);
    }

    currentRoom = null;
    playerMark  = null;
  });

  // ── MAKE MOVE ────────────────────────────────
  socket.on('make-move', ({ row, col }) => {
    if (!currentRoom) return;
    const room = rooms[currentRoom];
    if (!room || room.status !== 'playing') return;
    if (room.currentTurn !== playerMark) {
      socket.emit('move-error', { message: "It's not your turn!" });
      return;
    }
    if (!isValidMove(room.board, row, col)) {
      socket.emit('move-error', { message: 'Invalid move — cell already taken.' });
      return;
    }

    makeMove(room.board, row, col, playerMark);
    room.restartVotes.clear();

    const winCells = checkWin(room.board);
    if (winCells) {
      room.status = 'finished';
      const winner = room.players.find(p => p.mark === playerMark);
      io.to(currentRoom).emit('game-over', {
        board:      room.board,
        winner:     playerMark,
        winnerName: winner.name,
        winCells,
        lastMove:   { row, col, mark: playerMark },
      });
      console.log(`[GAME] ${currentRoom} — ${winner.name} wins!`);
      return;
    }

    if (checkDraw(room.board)) {
      room.status = 'finished';
      io.to(currentRoom).emit('game-over', {
        board:    room.board,
        winner:   null,
        winCells: [],
        lastMove: { row, col, mark: playerMark },
      });
      console.log(`[GAME] ${currentRoom} — Draw!`);
      return;
    }

    // Switch turn
    room.currentTurn = playerMark === 'X' ? 'O' : 'X';
    io.to(currentRoom).emit('game-update', {
      board:       room.board,
      currentTurn: room.currentTurn,
      lastMove:    { row, col, mark: playerMark },
    });
  });

  // ── REQUEST RESTART ──────────────────────────
  socket.on('request-restart', () => {
    if (!currentRoom) return;
    const room = rooms[currentRoom];
    if (!room) return;

    room.restartVotes.add(socket.id);

    if (room.restartVotes.size >= 2) {
      // Both players agreed — reset the round
      room.board       = createBoard();
      room.currentTurn = 'X';
      room.status      = 'playing';
      room.restartVotes.clear();
      io.to(currentRoom).emit('game-restarted', { board: room.board, currentTurn: 'X' });
      console.log(`[ROOM] ${currentRoom} — Restarted`);
    } else {
      // Notify the other player
      socket.to(currentRoom).emit('restart-requested', {
        fromName: room.players.find(p => p.id === socket.id)?.name,
      });
    }
  });

  // ── DISCONNECT ───────────────────────────────
  socket.on('disconnect', () => {
    console.log(`[-] Disconnected: ${socket.id}`);
    if (currentRoom && rooms[currentRoom]) {
      const roomCode = currentRoom;
      socket.to(roomCode).emit('opponent-disconnected');

      // Keep the room for 60s so the player can reconnect with the same socket session.
      setTimeout(() => {
        const room = rooms[roomCode];
        if (!room) return;

        const hasConnectedPlayer = room.players.some(p => io.sockets.sockets.has(p.id));
        if (!hasConnectedPlayer) {
          delete rooms[roomCode];
          console.log(`[ROOM] Cleaned up: ${roomCode}`);
        }
      }, 60_000);
    }
  });
});

// ─────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🎮 Tic-Tac-Toe Multiplayer`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Network: http://<your-ip>:${PORT}  ← share with other device\n`);
});
