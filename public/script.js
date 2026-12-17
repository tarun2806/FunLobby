/**
 * Tic-Tac-Toe — Multiplayer Client (Socket.io)
 *
 * Architecture mirrors Java MVC:
 *   State   → in-memory game state (board, marks, scores)
 *   Service → board/win/draw helpers  (client-side mirror)
 *   Events  → Socket.io messages      (mirrors Servlet requests)
 *   UI      → DOM rendering functions (mirrors JSP rendering)
 */

// =============================================
// SOCKET CONNECTION
// =============================================
const socket = io();   // auto-connects to the server that served this page

// =============================================
// STATE  (mirrors Java Session attributes)
// =============================================
const State = {
  myMark:      '',   // 'X' or 'O'
  myName:      '',
  oppName:     '',
  roomCode:    '',
  board:       [],   // 3×3 2D array from server
  currentTurn: 'X',
  status:      'IDLE', // IDLE | WAITING | PLAYING | FINISHED
  scores:      { my: 0, opp: 0, draw: 0 },
  winCells:    [],
  iAskedRestart: false,
  pendingMove: false,
  resultSubtitle: '',
  restartPending: false,
  restartRequestedBy: '',
};

const ROOM_SESSION_KEY  = 'ttt-room-code';
const MARK_SESSION_KEY  = 'ttt-player-mark';
const PLAYER_SESSION_KEY = 'ttt-player-id';

function createPlayerId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

let playerId = '';
try {
  playerId = sessionStorage.getItem(PLAYER_SESSION_KEY) || createPlayerId();
  sessionStorage.setItem(PLAYER_SESSION_KEY, playerId);
} catch {
  playerId = createPlayerId();
}

function saveGameSession(roomCode, mark) {
  try {
    sessionStorage.setItem(ROOM_SESSION_KEY, roomCode);
    sessionStorage.setItem(MARK_SESSION_KEY, mark);
  } catch {}
}

function clearGameSession() {
  try {
    sessionStorage.removeItem(ROOM_SESSION_KEY);
    sessionStorage.removeItem(MARK_SESSION_KEY);
  } catch {}
}

try {
  const savedRoomCode = sessionStorage.getItem(ROOM_SESSION_KEY);
  const savedMark     = sessionStorage.getItem(MARK_SESSION_KEY);
  if (savedRoomCode && (savedMark === 'X' || savedMark === 'O')) {
    State.roomCode = savedRoomCode;
    State.myMark   = savedMark;
  }
} catch {}

// =============================================
// DOM REFS
// =============================================
const $  = id => document.getElementById(id);
const screens = {
  home:  $('home-screen'),
  lobby: $('lobby-screen'),
  game:  $('game-screen'),
};

// Home
const createBtn      = $('create-btn');
const joinBtn        = $('join-btn');
const yourNameInput  = $('your-name');
const roomCodeInput  = $('room-code-input');
const joinError      = $('join-error');

// Lobby
const roomCodeText   = $('room-code-text');
const roomCodeDisp   = $('room-code-display');
const copyBtn        = $('copy-btn');
const copyIcon       = $('copy-icon');
const checkIcon      = $('check-icon');
const lobbyMark      = $('lobby-mark');
const cancelLobbyBtn = $('cancel-lobby-btn');

// Game
const boardEl        = $('board');
const turnMark       = $('turn-mark');
const turnText       = $('turn-text');
const myScoreCard    = $('my-score-card');
const oppScoreCard   = $('opp-score-card');
const myScoreMark    = $('my-score-mark');
const oppScoreMark   = $('opp-score-mark');
const myNameDisplay  = $('my-name-display');
const oppNameDisplay = $('opp-name-display');
const myScoreEl      = $('my-score');
const oppScoreEl     = $('opp-score');
const drawScoreEl    = $('draw-score');
const roomBadge      = $('room-badge');
const resultOverlay  = $('result-overlay');
const resultEmoji    = $('result-emoji');
const resultTitle    = $('result-title');
const resultSub      = $('result-subtitle');
const playAgainBtn   = $('play-again-btn');
const leaveBtnResult = $('leave-btn');
const leaveGameBtn   = $('leave-game-btn');
const restartActions = $('restart-actions');
const restartWaiting = $('restart-waiting');
const cancelRestartBtn = $('cancel-restart-btn');
const disconnectActions = $('disconnect-actions');
const leaveBtnDisc = $('leave-btn-disc');

// Connection status
const connStatus  = $('conn-status');
const connLabel   = connStatus.querySelector('.conn-label');

// =============================================
// SCREEN NAVIGATION
// =============================================
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
}

// =============================================
// CONNECTION STATUS
// =============================================
socket.on('connect', () => {
  connStatus.classList.add('connected');
  connLabel.textContent = 'Connected';

  if (State.roomCode && State.myMark) {
    socket.emit('rejoin-room', { roomCode: State.roomCode, mark: State.myMark, playerId });
  }
});

socket.on('disconnect', () => {
  connStatus.classList.remove('connected');
  connLabel.textContent = 'Disconnected';
  State.pendingMove = false;
  if (State.board.length) renderBoard();
});

// =============================================
// HOME — Create Game
// =============================================
createBtn.addEventListener('click', () => {
  const name = yourNameInput.value.trim() || 'Player 1';
  State.myName = name;
  joinError.textContent = '';

  if (!socket.connected) {
    joinError.textContent = 'Connection lost. Please wait for reconnect.';
    return;
  }

  socket.emit('create-game', { playerName: name, playerId });
});

// =============================================
// HOME — Join Game
// =============================================
joinBtn.addEventListener('click', sendJoin);
roomCodeInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendJoin(); });

function sendJoin() {
  const name = yourNameInput.value.trim() || 'Player 2';
  const code = roomCodeInput.value.trim().toUpperCase();
  joinError.textContent = '';

  if (!code || code.length < 6) {
    joinError.textContent = '⚠️ Enter the 6-character room code.';
    return;
  }

  State.myName = name;

  if (!socket.connected) {
    joinError.textContent = 'Connection lost. Please wait for reconnect.';
    return;
  }

  socket.emit('join-game', { playerName: name, roomCode: code, playerId });
}

// =============================================
// SERVER → room-created
// =============================================
socket.on('room-created', ({ roomCode, mark, playerName }) => {
  State.myMark   = mark;       // 'X'
  State.roomCode = roomCode;
  State.myName   = playerName;
  State.status   = 'WAITING';
  saveGameSession(roomCode, mark);

  roomCodeText.textContent = roomCode;
  lobbyMark.textContent    = mark;
  lobbyMark.className      = 'mark-badge ' + mark.toLowerCase();
  roomBadge.textContent    = roomCode;

  showScreen('lobby');
});

// =============================================
// SERVER → join-error
// =============================================
socket.on('join-error', ({ message }) => {
  joinError.textContent = message;
});

socket.on('create-error', ({ message }) => {
  joinError.textContent = message;
});

// =============================================
// LOBBY — Copy room code
// =============================================
copyBtn.addEventListener('click', copyRoomCode);
roomCodeDisp.addEventListener('click', copyRoomCode);

async function copyRoomCode() {
  try {
    await navigator.clipboard.writeText(State.roomCode);
  } catch {
    // fallback: select text
  }
  copyIcon.style.display  = 'none';
  checkIcon.style.display = 'block';
  setTimeout(() => {
    copyIcon.style.display  = '';
    checkIcon.style.display = 'none';
  }, 2000);
}

// =============================================
// LOBBY — Cancel
// =============================================
cancelLobbyBtn.addEventListener('click', () => {
  socket.emit('leave-room');
  State.myMark   = '';
  State.roomCode = '';
  State.status   = 'IDLE';
  State.board    = [];
  State.pendingMove = false;
  State.restartPending = false;
  State.restartRequestedBy = '';
  clearGameSession();
  showScreen('home');
});

// =============================================
// ENTER GAME / RESTORE GAME STATE
// =============================================
function enterGame({
  roomCode,
  yourMark,
  yourName,
  opponentName,
  currentTurn,
  board,
  status = 'playing',
  winner = null,
  winnerName = null,
  winCells = [],
  restartPending = false,
  restartRequestedBy = null,
  restartVotes = [],
}, { resetScores = true } = {}) {
  State.roomCode      = roomCode || State.roomCode;
  State.myMark        = yourMark;
  State.myName        = yourName;
  State.oppName       = opponentName;
  State.currentTurn   = currentTurn;
  State.board         = board;
  State.status        = status === 'finished' ? 'FINISHED' : status === 'playing' ? 'PLAYING' : 'WAITING';
  State.winCells      = winCells || [];
  State.iAskedRestart = restartVotes.includes(playerId);
  State.pendingMove   = false;
  State.restartPending = restartPending;
  State.restartRequestedBy = restartRequestedBy || '';
  saveGameSession(State.roomCode, yourMark);

  if (resetScores) State.scores = { my: 0, opp: 0, draw: 0 };

  const oppMark = yourMark === 'X' ? 'O' : 'X';

  myScoreMark.textContent    = yourMark;
  oppScoreMark.textContent   = oppMark;
  myNameDisplay.textContent  = yourName;
  oppNameDisplay.textContent = opponentName || 'Opponent';
  myScoreEl.textContent      = State.scores.my;
  oppScoreEl.textContent     = State.scores.opp;
  drawScoreEl.textContent    = State.scores.draw;
  roomBadge.textContent      = State.roomCode;
  roomCodeText.textContent   = State.roomCode;
  lobbyMark.textContent      = yourMark;
  lobbyMark.className        = 'mark-badge ' + yourMark.toLowerCase();

  myScoreCard.className  = 'score-card mark-' + yourMark.toLowerCase();
  oppScoreCard.className = 'score-card score-card-right mark-' + oppMark.toLowerCase();

  if (State.status === 'WAITING') {
    showScreen('lobby');
    return;
  }

  hideResult();
  renderBoard();
  updateTurnUI();
  showScreen('game');

  if (State.status === 'FINISHED') {
    setTimeout(() => {
      highlightWinners(State.winCells);
      setTimeout(() => showResult(winner, winnerName), 420);
    }, 100);
  }
}

socket.on('game-started', payload => enterGame(payload));
socket.on('game-state', payload => enterGame(payload, { resetScores: false }));

socket.on('rejoin-error', ({ message }) => {
  joinError.textContent = message || 'Room is no longer available.';
  State.myMark   = '';
  State.roomCode = '';
  State.status   = 'IDLE';
  State.board    = [];
  State.pendingMove = false;
  State.restartPending = false;
  State.restartRequestedBy = '';
  clearGameSession();
  showScreen('home');
});

socket.on('opponent-reconnected', ({ state }) => {
  if (state) {
    enterGame(state, { resetScores: false });
  } else if (resultTitle.textContent === 'Opponent Left') {
    hideResult();
    renderBoard();
    updateTurnUI();
  }
});

socket.on('move-error', ({ message }) => {
  State.pendingMove = false;
  renderBoard();
  updateTurnUI();
  turnText.textContent = message;
});

// =============================================
// SERVER → game-update  (after each valid move)
// =============================================
socket.on('game-update', ({ board, currentTurn, lastMove }) => {
  State.board       = board;
  State.currentTurn = currentTurn;
  State.pendingMove = false;

  // Animate only the newly placed mark
  renderBoard(lastMove);
  updateTurnUI();
});

// =============================================
// SERVER → game-over
// =============================================
socket.on('game-over', ({ board, winner, winnerName, winCells, lastMove }) => {
  State.board    = board;
  State.status   = 'FINISHED';
  State.winCells = winCells || [];
  State.iAskedRestart = false;
  State.pendingMove   = false;
  State.restartPending = false;
  State.restartRequestedBy = '';

  renderBoard(lastMove);

  // Update scores
  if (!winner) {
    State.scores.draw++;
    drawScoreEl.textContent = State.scores.draw;
  } else if (winner === State.myMark) {
    State.scores.my++;
    myScoreEl.textContent = State.scores.my;
  } else {
    State.scores.opp++;
    oppScoreEl.textContent = State.scores.opp;
  }

  // Show win cells
  setTimeout(() => {
    highlightWinners(State.winCells);
    setTimeout(() => showResult(winner, winnerName), 420);
  }, 100);
});

// =============================================
// SERVER → restart-requested  (opponent wants to play again)
// =============================================
socket.on('restart-requested', ({ fromName }) => {
  State.restartPending = true;
  State.restartRequestedBy = fromName;
  resultSub.textContent = `${fromName} wants to play again — click Play Again to agree!`;
});

socket.on('restart-cancelled', () => {
  State.restartPending = false;
  State.restartRequestedBy = '';
  State.iAskedRestart = false;
  restartActions.style.display = '';
  restartWaiting.classList.add('hidden');
  resultSub.textContent = State.resultSubtitle || resultSub.textContent;
});

socket.on('restart-error', ({ message }) => {
  turnText.textContent = message;
});

// =============================================
// SERVER → game-restarted  (both agreed)
// =============================================
socket.on('game-restarted', ({ board, currentTurn }) => {
  State.board         = board;
  State.currentTurn   = currentTurn;
  State.status        = 'PLAYING';
  State.winCells      = [];
  State.iAskedRestart = false;
  State.pendingMove   = false;
  State.restartPending = false;
  State.restartRequestedBy = '';

  hideResult();
  stopConfetti();
  renderBoard();
  updateTurnUI();
});

// =============================================
// SERVER → opponent-disconnected
// =============================================
socket.on('opponent-disconnected', () => {
  resultEmoji.textContent  = '🔌';
  resultTitle.textContent  = 'Opponent Left';
  resultSub.textContent    = 'Your opponent disconnected.';
  State.resultSubtitle     = resultSub.textContent;
  restartActions.style.display = 'none';
  disconnectActions.classList.remove('hidden');
  restartWaiting.classList.add('hidden');
  resultOverlay.classList.remove('hidden');
  stopConfetti();
});

// =============================================
// BOARD RENDERING
// =============================================
function renderBoard(lastMove = null) {
  boardEl.innerHTML = '';

  const isMyTurn = socket.connected && !State.pendingMove && State.currentTurn === State.myMark && State.status === 'PLAYING';

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cell = document.createElement('button');
      cell.className = 'cell';
      cell.dataset.row = row;
      cell.dataset.col = col;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `Row ${row+1}, Column ${col+1}`);

      const mark = State.board[row][col];

      if (mark) {
        cell.textContent = mark;
        cell.classList.add(mark.toLowerCase(), 'taken');
        cell.disabled = true;

        // Pop animation for the most recent move
        if (lastMove && lastMove.row === row && lastMove.col === col) {
          cell.classList.add('pop');
        }
      } else if (isMyTurn) {
        // Only hoverable on my turn
        cell.classList.add('hoverable');
        cell.addEventListener('click', handleCellClick);
      } else {
        cell.classList.add('disabled');
        cell.disabled = true;
      }

      boardEl.appendChild(cell);
    }
  }
}

// =============================================
// CELL CLICK → send move to server
// =============================================
function handleCellClick(e) {
  if (!socket.connected || State.pendingMove || State.status !== 'PLAYING') return;
  if (State.currentTurn !== State.myMark) return;

  const row = parseInt(e.currentTarget.dataset.row);
  const col = parseInt(e.currentTarget.dataset.col);

  State.pendingMove = true;
  renderBoard();
  socket.emit('make-move', { row, col });
}

// =============================================
// HIGHLIGHT WINNERS
// =============================================
function highlightWinners(winCells) {
  const cells = boardEl.querySelectorAll('.cell');
  winCells.forEach(([r, c]) => {
    cells[r * 3 + c]?.classList.add('winner');
  });
}

// =============================================
// TURN INDICATOR UI
// =============================================
function updateTurnUI() {
  const isMyTurn = State.currentTurn === State.myMark;
  const markClass = State.currentTurn.toLowerCase();

  turnMark.textContent = State.currentTurn;
  turnMark.className   = 'turn-mark ' + markClass;
  turnText.textContent = isMyTurn ? 'Your turn' : `${State.oppName}'s turn`;

  myScoreCard.classList.toggle('active-turn',  isMyTurn);
  oppScoreCard.classList.toggle('active-turn', !isMyTurn);
}

// =============================================
// RESULT OVERLAY
// =============================================
function showResult(winner, winnerName) {
  restartActions.style.display = '';
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.add('hidden');

  if (!winner) {
    resultEmoji.textContent = '🤝';
    resultTitle.textContent = "It's a Draw!";
    resultSub.textContent   = 'Great battle — play again?';
  } else if (winner === State.myMark) {
    resultEmoji.textContent = '🎉';
    resultTitle.textContent = 'You Win!';
    resultSub.textContent   = `Brilliant game, ${State.myName}!`;
    launchConfetti(State.myMark === 'X' ? '#38bdf8' : '#f472b6');
  } else {
    resultEmoji.textContent = '😔';
    resultTitle.textContent = `${winnerName} Wins!`;
    resultSub.textContent   = 'Better luck next round!';
  }

  State.resultSubtitle = resultSub.textContent;

  if (State.restartPending) {
    if (State.iAskedRestart) {
      restartActions.style.display = 'none';
      restartWaiting.classList.remove('hidden');
    } else {
      resultSub.textContent = `${State.restartRequestedBy || 'Opponent'} wants to play again — click Play Again to agree!`;
    }
  }

  resultOverlay.classList.remove('hidden');
}

function hideResult() {
  resultOverlay.classList.add('hidden');
  disconnectActions.classList.add('hidden');
}

// =============================================
// PLAY AGAIN (request restart)
// =============================================
playAgainBtn.addEventListener('click', () => {
  if (State.iAskedRestart || !socket.connected) return;
  State.iAskedRestart = true;
  socket.emit('request-restart');
  restartActions.style.display = 'none';
  restartWaiting.classList.remove('hidden');
});

cancelRestartBtn.addEventListener('click', () => {
  if (!socket.connected) return;
  socket.emit('cancel-restart');
});

// =============================================
// LEAVE GAME
// =============================================
leaveBtnResult.addEventListener('click', goHome);
leaveBtnDisc.addEventListener('click', goHome);
leaveGameBtn.addEventListener('click', goHome);

function goHome() {
  stopConfetti();
  hideResult();

  if (State.roomCode || State.status !== 'IDLE') {
    socket.emit('leave-room');
  }

  // Reset state
  State.myMark = State.myName = State.oppName = State.roomCode = '';
  State.board  = []; State.scores = { my:0, opp:0, draw:0 };
  State.status = 'IDLE';
  State.winCells = [];
  State.iAskedRestart = false;
  State.pendingMove = false;
  State.restartPending = false;
  State.restartRequestedBy = '';
  restartActions.style.display = '';
  restartWaiting.classList.add('hidden');
  disconnectActions.classList.add('hidden');
  clearGameSession();
  yourNameInput.value  = '';
  roomCodeInput.value  = '';
  joinError.textContent = '';
  showScreen('home');
}

// =============================================
// CONFETTI
// =============================================
const canvas = $('confetti-canvas');
const ctx    = canvas.getContext('2d');
let pieces = [], rafId = null;

function launchConfetti(primaryColor) {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = [primaryColor, '#a855f7', '#facc15', '#fb923c', '#34d399', '#fff'];
  pieces = Array.from({ length: 130 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * -canvas.height * 0.3,
    r: Math.random() * 7 + 3,
    color: colors[Math.floor(Math.random() * colors.length)],
    tilt: Math.random() * 20 - 10,
    tiltAngle: 0,
    tiltSpeed: Math.random() * 0.07 + 0.03,
    speed: Math.random() * 3 + 1.5,
  }));
  rafId = requestAnimationFrame(drawConfetti);
}

function drawConfetti() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let alive = false;
  pieces.forEach(p => {
    p.tiltAngle += p.tiltSpeed;
    p.y   += p.speed;
    p.tilt = Math.sin(p.tiltAngle) * 15;
    if (p.y < canvas.height + 20) alive = true;
    ctx.beginPath();
    ctx.lineWidth   = p.r;
    ctx.strokeStyle = p.color;
    ctx.moveTo(p.x + p.tilt + p.r / 2, p.y);
    ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 2);
    ctx.stroke();
  });
  if (alive) rafId = requestAnimationFrame(drawConfetti);
  else stopConfetti();
}

function stopConfetti() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  pieces = [];
}

window.addEventListener('resize', () => {
  if (rafId) { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
});
