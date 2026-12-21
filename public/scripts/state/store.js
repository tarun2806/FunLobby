const ROOM_SESSION_KEY = 'funlobby-room-code';
const MARK_SESSION_KEY = 'funlobby-player-mark';
const PLAYER_SESSION_KEY = 'funlobby-player-id';
const TOKEN_SESSION_KEY = 'funlobby-session-token';
const GAME_SESSION_KEY = 'funlobby-game-id';
const CLIENT_ID_KEY = 'funlobby-client-id';

function createClientId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

let clientId = '';
try {
  clientId = sessionStorage.getItem(CLIENT_ID_KEY) || createClientId();
  sessionStorage.setItem(CLIENT_ID_KEY, clientId);
} catch {
  clientId = createClientId();
}

export const ClientIdentity = { clientId };

export function createInitialState() {
  return {
    activeScreen: 'home',
    gameId: 'tic-tac-toe',
    gameName: 'Tic Tac Toe',
    roomCode: '',
    roomStatus: 'IDLE',
    minPlayers: 2,
    maxPlayers: 2,
    gameConfig: {},
    isHost: false,
    hasBots: false,
    ready: true,
    canStart: false,
    autoStart: false,
    readyCheckAt: null,
    players: [],
    playerId: '',
    sessionToken: '',
    myMark: '',
    myName: '',
    oppName: '',
    board: [],
    currentTurn: 'X',
    status: 'IDLE',
    version: 0,
    scores: { my: 0, opp: 0, draw: 0 },
    winCells: [],
    gameState: null,
    iAskedRestart: false,
    pendingMove: false,
    pendingAction: false,
    resultSubtitle: '',
    restartPending: false,
    restartRequestedBy: '',
    opponentConnected: true,
  };
}

export const State = createInitialState();

export function saveGameSession({ roomCode, mark, playerId, sessionToken, gameId }) {
  try {
    if (roomCode) sessionStorage.setItem(ROOM_SESSION_KEY, roomCode);
    if (mark) sessionStorage.setItem(MARK_SESSION_KEY, mark);
    if (playerId) sessionStorage.setItem(PLAYER_SESSION_KEY, playerId);
    if (sessionToken) sessionStorage.setItem(TOKEN_SESSION_KEY, sessionToken);
    if (gameId) sessionStorage.setItem(GAME_SESSION_KEY, gameId);
  } catch {
    // Ignore storage errors
  }
}

export function clearGameSession() {
  try {
    sessionStorage.removeItem(ROOM_SESSION_KEY);
    sessionStorage.removeItem(MARK_SESSION_KEY);
    sessionStorage.removeItem(PLAYER_SESSION_KEY);
    sessionStorage.removeItem(TOKEN_SESSION_KEY);
    sessionStorage.removeItem(GAME_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function restoreSavedSession() {
  try {
    const roomCode = sessionStorage.getItem(ROOM_SESSION_KEY);
    const mark = sessionStorage.getItem(MARK_SESSION_KEY);
    const playerId = sessionStorage.getItem(PLAYER_SESSION_KEY);
    const sessionToken = sessionStorage.getItem(TOKEN_SESSION_KEY);
    const gameId = sessionStorage.getItem(GAME_SESSION_KEY);
    if (roomCode && playerId && sessionToken) {
      State.roomCode = roomCode;
      State.myMark = mark || '';
      State.playerId = playerId;
      State.sessionToken = sessionToken;
      if (gameId) State.gameId = gameId;
    }
  } catch {
    // Ignore storage errors
  }
}

export function resetState() {
  const preservedName = State.myName;
  Object.assign(State, createInitialState(), { myName: preservedName });
  clearGameSession();
}
