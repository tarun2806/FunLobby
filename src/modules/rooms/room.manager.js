const crypto = require('crypto');
const { ROOM_STATUS } = require('../../core/constants/room-status');
const { normalizeRoomCode, isValidRoomCode } = require('../../core/validation/payloads');
const { createRoomRepository } = require('./room.repository');

function createRoomManager({
  gameRegistry,
  sessionManager,
  roomRepository = createRoomRepository(),
  waitingRoomTtlMs = 10 * 60 * 1000,
  reconnectGraceMs = 60 * 1000,
  botManager = null,
} = {}) {
  const rooms = roomRepository.rooms;
  let activeBotManager = botManager;

  function setBotManager(bm) {
    activeBotManager = bm;
  }

  function clearGameTimers(room) {
    const timerKeys = [
      'wordDuelTimer',
      'quizBattleTimer',
      'drawGuessTimer',
      'werewolfTimer',
      'battleshipTimer',
    ];
    for (const key of timerKeys) {
      if (room[key]) {
        clearTimeout(room[key]);
        room[key] = null;
      }
    }
  }

  function clearPlayerTimers(room) {
    if (room.expireTimer) {
      clearTimeout(room.expireTimer);
      room.expireTimer = null;
    }
    clearGameTimers(room);
    activeBotManager?.cleanupRoom(room.code);
    for (const player of room.players) {
      if (player.reconnectTimer) {
        clearTimeout(player.reconnectTimer);
        player.reconnectTimer = null;
      }
    }
  }

  function cleanupRoom(room) {
    clearPlayerTimers(room);
    activeBotManager?.cleanupRoom(room.code);
    room.roomStatus = ROOM_STATUS.CLOSED;
    roomRepository.delete(room.code);
    for (const player of room.players) {
      if (!player.isBot) {
        sessionManager.clearActiveRoom(player.playerId, room.code);
      }
    }
  }

  function syncLobbyStatus(room) {
    if (room.roomStatus !== ROOM_STATUS.WAITING && room.roomStatus !== ROOM_STATUS.READY) {
      return;
    }
    const enoughPlayers = room.players.length >= room.minPlayers;
    const allReady = room.players.every(p => p.ready && p.connected);
    room.roomStatus = (enoughPlayers && allReady) ? ROOM_STATUS.READY : ROOM_STATUS.WAITING;
  }

  function beginGame(room) {
    const engine = room.gameId ? gameRegistry.get(room.gameId) : null;
    if (room.expireTimer) {
      clearTimeout(room.expireTimer);
      room.expireTimer = null;
    }
    room.gameState = engine.createInitialState(room.players, room.gameConfig);
    room.roomStatus = ROOM_STATUS.PLAYING;
    room.lastActivity = Date.now();
    return room;
  }

  function scheduleWaitingRoomExpiry(room, onExpire) {
    if (room.expireTimer) {
      clearTimeout(room.expireTimer);
      room.expireTimer = null;
    }
    const expireTimer = setTimeout(() => {
      const current = roomRepository.get(room.code);
      if (!current || current.instanceId !== room.instanceId ||
          (current.roomStatus !== ROOM_STATUS.WAITING && current.roomStatus !== ROOM_STATUS.READY)) {
        return;
      }
      cleanupRoom(current);
      if (typeof onExpire === 'function') {
        onExpire(current);
      }
    }, waitingRoomTtlMs);
    if (typeof expireTimer.unref === 'function') expireTimer.unref();
    room.expireTimer = expireTimer;
  }

  function createRoom({ playerId, playerName, avatar = null, gameId = 'tic-tac-toe', config = {}, onExpire } = {}) {
    const isNeutralParty = gameId === null || (config?.isPartyRoom === true && !gameId);
    const engine = isNeutralParty ? null : gameRegistry.get(gameId);
    if (!isNeutralParty && !engine) {
      return { ok: false, code: 'UNSUPPORTED_GAME', message: 'Unsupported game type.' };
    }
    if (config?.autoStart !== undefined && typeof config.autoStart !== 'boolean') {
      return { ok: false, code: 'INVALID_CONFIG', message: 'autoStart must be a boolean.' };
    }

    const session = sessionManager.getSessionById(playerId);
    if (!session) {
      return { ok: false, code: 'INVALID_SESSION', message: 'Invalid client session.' };
    }
    if (session.activeRoomCode && roomRepository.has(session.activeRoomCode)) {
      return { ok: false, code: 'ALREADY_IN_ROOM', message: 'Leave your current game before creating a new one.' };
    }
    if (session.activeRoomCode) {
      sessionManager.clearActiveRoom(playerId);
    }

    let validatedConfig = {};
    if (engine && typeof engine.validateConfiguration === 'function') {
      const cfgResult = engine.validateConfiguration(config);
      if (!cfgResult.ok) return cfgResult;
      validatedConfig = cfgResult.config || {};
    } else if (isNeutralParty && config?.maxPlayers !== undefined) {
      if (!Number.isInteger(config.maxPlayers) || config.maxPlayers < 2 || config.maxPlayers > 12) {
        return { ok: false, code: 'INVALID_CONFIG', message: 'Party rooms support 2 to 12 players.' };
      }
      validatedConfig = { maxPlayers: config.maxPlayers };
    }

    const minPlayers = engine ? engine.metadata.minPlayers : 2;
    const maxPlayers = validatedConfig.maxPlayers ?? (engine ? engine.metadata.maxPlayers : 12);
    const autoStart = config?.autoStart !== undefined
      ? config.autoStart
      : (engine ? minPlayers === maxPlayers : false);

    const code = roomRepository.generateUniqueRoomCode();
    const instanceId = crypto.randomUUID();
    const now = Date.now();
    const roles = engine && Array.isArray(engine.metadata.roles) ? engine.metadata.roles : [];

    const room = {
      instanceId,
      code,
      isPartyRoom: Boolean(isNeutralParty || config?.isPartyRoom),
      gameId: engine ? engine.id : null,
      gameConfig: validatedConfig,
      minPlayers,
      maxPlayers,
      autoStart,
      roomStatus: ROOM_STATUS.WAITING,
      hostPlayerId: playerId,
      players: [
        {
          playerId,
          name: playerName,
          avatar: avatar || null,
          mark: roles[0] || 'P1',
          ready: true,
          connected: true,
          joinedAt: now,
          disconnectedAt: null,
          disconnectEpoch: 0,
          reconnectTimer: null,
        },
      ],
      scores: {
        byPlayerId: { [playerId]: 0 },
        draws: 0,
      },
      restartVotes: new Set(),
      restartRequestedBy: null,
      gameState: null,
      createdAt: now,
      lastActivity: now,
      expireTimer: null,
      onExpire,
    };

    scheduleWaitingRoomExpiry(room, onExpire);

    roomRepository.set(code, room);
    sessionManager.setActiveRoom(playerId, code);

    return { ok: true, room, player: room.players[0] };
  }

  function joinRoom({ roomCode, playerId, playerName, avatar = null } = {}) {
    const code = normalizeRoomCode(roomCode);
    if (!isValidRoomCode(code)) {
      return { ok: false, code: 'INVALID_ROOM_CODE', message: 'Room not found. Check the code and try again.' };
    }

    const room = roomRepository.get(code);
    if (!room || room.roomStatus === ROOM_STATUS.CLOSED) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found. Check the code and try again.' };
    }

    const session = sessionManager.getSessionById(playerId);
    if (!session) {
      return { ok: false, code: 'INVALID_SESSION', message: 'Invalid player session. Please refresh and try again.' };
    }

    if (room.players.some(p => p.playerId === playerId)) {
      return { ok: false, code: 'DUPLICATE_JOIN', message: 'You are already in this room.' };
    }

    if (session.activeRoomCode && session.activeRoomCode !== code && roomRepository.has(session.activeRoomCode)) {
      return { ok: false, code: 'ALREADY_IN_ROOM', message: 'Leave your current game before joining another one.' };
    }

    if (room.roomStatus !== ROOM_STATUS.WAITING && room.roomStatus !== ROOM_STATUS.READY) {
      return { ok: false, code: 'GAME_ALREADY_STARTED', message: 'This game has already started or finished.' };
    }

    if (room.players.length >= room.maxPlayers) {
      return { ok: false, code: 'ROOM_FULL', message: 'Room is full.' };
    }

    const host = room.players.find(p => p.playerId === room.hostPlayerId);
    if (!host || !host.connected) {
      return { ok: false, code: 'HOST_DISCONNECTED', message: 'The host is disconnected right now.' };
    }

    const engine = room.gameId ? gameRegistry.get(room.gameId) : null;
    const roles = Array.isArray(engine?.metadata?.roles) ? engine.metadata.roles : [];
    const seatIdx = room.players.length;
    const now = Date.now();

    const guest = {
      playerId,
      name: playerName,
      avatar: avatar || null,
      mark: roles[seatIdx] || `P${seatIdx + 1}`,
      ready: true,
      connected: true,
      joinedAt: now,
      disconnectedAt: null,
      disconnectEpoch: 0,
      reconnectTimer: null,
    };

    room.players.push(guest);
    room.scores.byPlayerId[playerId] = 0;
    room.lastActivity = now;
    sessionManager.setActiveRoom(playerId, code);

    syncLobbyStatus(room);

    let started = false;
    if (room.autoStart && room.players.length >= room.maxPlayers && room.roomStatus === ROOM_STATUS.READY) {
      beginGame(room);
      started = true;
    }

    return { ok: true, room, host, guest, started };
  }

  function toggleReady({ roomCode, playerId, ready } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'You are not in an active room.' };
    }
    if (room.roomStatus !== ROOM_STATUS.WAITING && room.roomStatus !== ROOM_STATUS.READY) {
      return { ok: false, code: 'INVALID_STATE', message: 'Cannot change ready state after game starts.' };
    }

    player.ready = typeof ready === 'boolean' ? ready : !player.ready;
    room.lastActivity = Date.now();
    syncLobbyStatus(room);

    return { ok: true, room, player };
  }

  function startGame({ roomCode, playerId } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'You are not in an active room.' };
    }
    if (room.hostPlayerId !== playerId) {
      return { ok: false, code: 'NOT_HOST', message: 'Only the host can start the game.' };
    }
    if (room.roomStatus !== ROOM_STATUS.WAITING && room.roomStatus !== ROOM_STATUS.READY) {
      return { ok: false, code: 'INVALID_STATE', message: 'Game has already started.' };
    }
    if (!room.gameId) {
      return { ok: false, code: 'NO_GAME_SELECTED', message: 'Select a game before starting the match.' };
    }
    if (room.players.length < room.minPlayers) {
      return { ok: false, code: 'NOT_ENOUGH_PLAYERS', message: `Need at least ${room.minPlayers} players to start.` };
    }
    if (!room.players.every(p => p.connected)) {
      return { ok: false, code: 'PLAYER_DISCONNECTED', message: 'All players must be connected to start.' };
    }
    if (!room.players.every(p => p.ready)) {
      return { ok: false, code: 'PLAYERS_NOT_READY', message: 'All players must be ready to start.' };
    }

    beginGame(room);
    return { ok: true, room };
  }

  function getRoom(roomCode) {
    const code = normalizeRoomCode(roomCode);
    if (!isValidRoomCode(code)) return null;
    return roomRepository.get(code);
  }

  function getMembership(roomCode, playerId) {
    const room = getRoom(roomCode);
    if (!room || room.roomStatus === ROOM_STATUS.CLOSED) return { room: null, player: null };
    const player = room.players.find(p => p.playerId === playerId) || null;
    if (!player) return { room: null, player: null };
    return { room, player };
  }

  function submitMove({ roomCode, playerId, move } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'You are not in an active room.' };
    }
    if (!player.connected) {
      return { ok: false, code: 'PLAYER_DISCONNECTED', message: 'Reconnecting to room...' };
    }
    if (room.roomStatus !== ROOM_STATUS.PLAYING || !room.gameState) {
      return { ok: false, code: 'GAME_NOT_PLAYING', message: 'Game is not in progress.' };
    }

    const engine = room.gameId ? gameRegistry.get(room.gameId) : null;
    const result = engine.applyMove(room.gameState, playerId, move);
    if (!result.ok) {
      return result;
    }

    room.lastActivity = Date.now();
    const gameStatus = engine.getGameStatus(room.gameState);
    if (gameStatus === 'finished') {
      room.roomStatus = ROOM_STATUS.FINISHED;
      room.restartVotes.clear();
      room.restartRequestedBy = null;

      const gameResult = engine.getResult(room.gameState);
      if (gameResult.winnerPlayerId) {
        room.scores.byPlayerId[gameResult.winnerPlayerId] =
          (room.scores.byPlayerId[gameResult.winnerPlayerId] || 0) + 1;
      } else if (gameResult.winner === null) {
        room.scores.draws += 1;
      }
    }

    return {
      ok: true,
      outcome: result.outcome || result.result || (gameStatus === 'finished' ? 'finished' : 'continue'),
      gameStatus,
      room,
      player,
      lastMove: result.lastMove || null,
      details: result,
    };
  }

  function requestRestart({ roomCode, playerId } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'You are not in an active room.' };
    }
    if (room.roomStatus !== ROOM_STATUS.FINISHED && room.roomStatus !== ROOM_STATUS.RESTART_PENDING) {
      return { ok: false, code: 'INVALID_STATE', message: 'You can only restart after the game ends.' };
    }
    if (room.players.length < room.minPlayers) {
      return { ok: false, code: 'MISSING_OPPONENT', message: 'Need enough players to restart.' };
    }
    if (room.restartVotes.has(playerId)) {
      return { ok: false, code: 'ALREADY_VOTED', message: 'Waiting for other players to agree.' };
    }

    room.restartVotes.add(playerId);
    activeBotManager?.autoVoteRestartForBots(room);
    room.lastActivity = Date.now();

    if (room.restartVotes.size >= room.players.length) {
      const engine = room.gameId ? gameRegistry.get(room.gameId) : null;
      const resetResult = engine.reset(room.gameState, room.players);
      if (resetResult) room.gameState = resetResult;
      room.roomStatus = ROOM_STATUS.PLAYING;
      room.restartVotes.clear();
      room.restartRequestedBy = null;
      return { ok: true, outcome: 'restarted', room, player };
    }

    room.roomStatus = ROOM_STATUS.RESTART_PENDING;
    if (!room.restartRequestedBy) room.restartRequestedBy = playerId;
    return { ok: true, outcome: 'pending', room, player };
  }

  function cancelRestart({ roomCode, playerId } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'You are not in an active room.' };
    }
    if (room.roomStatus !== ROOM_STATUS.RESTART_PENDING) {
      return { ok: false, code: 'NO_PENDING_RESTART', message: 'No rematch request is pending.' };
    }
    if (!room.restartVotes.has(playerId)) {
      return { ok: false, code: 'NOT_REQUESTER', message: 'You have not requested a rematch.' };
    }

    room.restartVotes.delete(playerId);
    if (room.restartVotes.size === 0) {
      room.roomStatus = ROOM_STATUS.FINISHED;
      room.restartRequestedBy = null;
    }
    room.lastActivity = Date.now();
    return { ok: true, room, player };
  }

  function rejectRestart({ roomCode, playerId } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'You are not in an active room.' };
    }
    if (room.roomStatus !== ROOM_STATUS.RESTART_PENDING) {
      return { ok: false, code: 'NO_PENDING_RESTART', message: 'No rematch request is pending.' };
    }
    if (room.restartVotes.has(playerId)) {
      return { ok: false, code: 'CANNOT_REJECT_OWN', message: 'Use cancel to withdraw your own rematch request.' };
    }

    room.restartVotes.clear();
    room.roomStatus = ROOM_STATUS.FINISHED;
    room.restartRequestedBy = null;
    room.lastActivity = Date.now();
    return { ok: true, room, player };
  }

  function leaveRoom({ roomCode, playerId } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'You are not in an active room.' };
    }

    const remainingPlayers = room.players.filter(p => p.playerId !== playerId);

    // During WAITING/READY lobby, keep the lobby alive if at least one connected human remains;
    // promote the next connected human to host when the current host leaves.
    const nextHumanHost = remainingPlayers.find(p => !p.isBot && p.connected);
    if ((room.roomStatus === ROOM_STATUS.WAITING || room.roomStatus === ROOM_STATUS.READY) && nextHumanHost) {
      if (player.reconnectTimer) {
        clearTimeout(player.reconnectTimer);
        player.reconnectTimer = null;
      }
      room.players = remainingPlayers;
      delete room.scores.byPlayerId[playerId];
      sessionManager.clearActiveRoom(playerId, room.code);
      if (room.hostPlayerId === playerId) {
        room.hostPlayerId = nextHumanHost.playerId;
        nextHumanHost.ready = true;
      }
      syncLobbyStatus(room);
      room.lastActivity = Date.now();
      return { ok: true, roomClosed: false, room, leavingPlayer: player, remainingPlayers };
    }

    cleanupRoom(room);
    return { ok: true, roomClosed: true, room, leavingPlayer: player, remainingPlayers };
  }

  function handleDisconnect({ roomCode, playerId, graceMs = reconnectGraceMs, onGraceExpired } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'NOT_IN_ROOM' };
    }

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }

    player.connected = false;
    player.disconnectedAt = Date.now();
    player.disconnectEpoch += 1;

    const capturedInstanceId = room.instanceId;
    const capturedEpoch = player.disconnectEpoch;
    const capturedCode = room.code;

    const timer = setTimeout(() => {
      const current = roomRepository.get(capturedCode);
      if (!current || current.instanceId !== capturedInstanceId || current.roomStatus === ROOM_STATUS.CLOSED) {
        return;
      }
      const targetPlayer = current.players.find(p => p.playerId === playerId);
      if (!targetPlayer || targetPlayer.connected || targetPlayer.disconnectEpoch !== capturedEpoch) {
        return;
      }

      const remainingPlayers = current.players.filter(p => p.playerId !== playerId);
      const isLobby = current.roomStatus === ROOM_STATUS.WAITING || current.roomStatus === ROOM_STATUS.READY;
      const hasConnectedHumans = remainingPlayers.some(p => !p.isBot && p.connected);

      if (isLobby && hasConnectedHumans) {
        if (targetPlayer.reconnectTimer) {
          clearTimeout(targetPlayer.reconnectTimer);
          targetPlayer.reconnectTimer = null;
        }
        sessionManager.clearActiveRoom(playerId, current.code);
        current.players = remainingPlayers;
        if (current.hostPlayerId === playerId) {
          const nextHost = remainingPlayers.find(p => !p.isBot && p.connected) || remainingPlayers[0];
          if (nextHost) {
            current.hostPlayerId = nextHost.playerId;
            nextHost.ready = true;
          }
        }
        syncLobbyStatus(current);
        scheduleWaitingRoomExpiry(current, current.onExpire);
        if (typeof onGraceExpired === 'function') {
          onGraceExpired({ room: current, expiredPlayer: targetPlayer, remainingPlayers, roomClosed: false });
        }
        return;
      }

      cleanupRoom(current);
      if (typeof onGraceExpired === 'function') {
        onGraceExpired({ room: current, expiredPlayer: targetPlayer, remainingPlayers, roomClosed: true });
      }
    }, graceMs);
    if (typeof timer.unref === 'function') timer.unref();
    player.reconnectTimer = timer;

    const others = room.players.filter(p => p.playerId !== playerId);
    return { ok: true, room, player, others };
  }

  function reconnectPlayer({ roomCode, playerId } = {}) {
    const { room, player } = getMembership(roomCode, playerId);
    if (!room || !player) {
      return { ok: false, code: 'ROOM_UNAVAILABLE', message: 'Room is no longer available.' };
    }

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }

    player.connected = true;
    player.disconnectedAt = null;
    player.disconnectEpoch += 1;
    room.lastActivity = Date.now();
    syncLobbyStatus(room);

    const others = room.players.filter(p => p.playerId !== playerId);
    return { ok: true, room, player, others };
  }

  function buildPlayerSnapshot(room, playerId) {
    const player = room.players.find(p => p.playerId === playerId);
    if (!player) return null;

    const engine = room.gameId ? gameRegistry.get(room.gameId) : null;
    const others = room.players.filter(p => p.playerId !== playerId);
    const primaryOpponent = others[0] || null;

    const publicGameState = room.gameState && engine
      ? engine.getPublicState(room.gameState, playerId)
      : null;

    const requester = room.restartRequestedBy
      ? room.players.find(p => p.playerId === room.restartRequestedBy) || null
      : null;

    const myScore = room.scores.byPlayerId[player.playerId] || 0;
    const oppScore = primaryOpponent ? (room.scores.byPlayerId[primaryOpponent.playerId] || 0) : 0;
    const draws = room.scores.draws || 0;

    return {
      roomCode: room.code,
      roomStatus: room.roomStatus,
      isPartyRoom: Boolean(room.isPartyRoom || !room.gameId),
      gameId: room.gameId,
      gameName: engine?.metadata?.name || (room.gameId ? room.gameId : 'Party Room · Select a Game'),
      gameConfig: room.gameConfig,
      minPlayers: room.minPlayers,
      maxPlayers: room.maxPlayers,
      playerId: player.playerId,
      playerName: player.name,
      assignedMark: player.mark,
      isHost: room.hostPlayerId === player.playerId,
      ready: player.ready,
      readyCheckAt: room.readyCheckAt || null,
      autoStart: Boolean(room.autoStart),
      canStart: Boolean(room.gameId) &&
        room.hostPlayerId === player.playerId &&
        room.players.length >= room.minPlayers &&
        room.players.every(p => p.ready && p.connected) &&
        (room.roomStatus === ROOM_STATUS.WAITING || room.roomStatus === ROOM_STATUS.READY),
      hasBots: room.players.some(p => Boolean(p.isBot)),
      players: room.players.map((p, seatIndex) => ({
        seatIndex,
        playerId: p.playerId,
        name: p.name,
        avatar: p.avatar || null,
        mark: p.mark,
        ready: p.ready,
        isHost: room.hostPlayerId === p.playerId,
        isBot: Boolean(p.isBot),
        botDifficulty: p.botDifficulty || null,
        botDifficultyLabel: p.botDifficultyLabel || null,
        connected: p.connected,
        isYou: p.playerId === playerId,
        score: room.scores.byPlayerId[p.playerId] || 0,
      })),
      opponent: primaryOpponent ? {
        name: primaryOpponent.name,
        mark: primaryOpponent.mark,
        connected: primaryOpponent.connected,
      } : null,
      // Backwards-compatible flat fields (for Tic-Tac-Toe & generic consumers)
      yourMark: player.mark,
      yourName: player.name,
      opponentName: primaryOpponent ? primaryOpponent.name : '',
      opponentConnected: primaryOpponent ? primaryOpponent.connected : false,
      board: publicGameState?.board ?? null,
      currentTurn: publicGameState?.currentTurn ?? null,
      status: publicGameState?.status ?? 'waiting',
      version: publicGameState?.version ?? 0,
      winner: publicGameState?.winner ?? null,
      winnerName: publicGameState?.winnerName ?? null,
      winCells: publicGameState?.winCells ?? [],
      lastMove: publicGameState?.lastMove ?? null,
      gameState: publicGameState,
      scores: {
        my: myScore,
        opp: oppScore,
        draw: draws,
      },
      restartPending: room.roomStatus === ROOM_STATUS.RESTART_PENDING,
      restartRequestedBy: requester ? requester.name : null,
      iAskedRestart: room.restartVotes.has(player.playerId),
      restartVotesCount: room.restartVotes.size,
    };
  }

  function clearAll() {
    activeBotManager?.shutdown();
    for (const room of roomRepository.values()) {
      clearPlayerTimers(room);
    }
    roomRepository.clear();
  }

  function selectGame({ roomCode, playerId, gameId, config = {} } = {}) {
    const room = roomRepository.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found.' };
    if (room.hostPlayerId !== playerId) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only the room leader can change the game.' };
    }
    if (room.roomStatus !== ROOM_STATUS.WAITING && room.roomStatus !== ROOM_STATUS.READY) {
      return { ok: false, code: 'INVALID_STATE', message: 'Cannot change game after the match has started.' };
    }
    const engine = gameRegistry.get(gameId);
    if (!engine) {
      return { ok: false, code: 'UNSUPPORTED_GAME', message: 'Unsupported game type.' };
    }

    let validatedConfig = {};
    if (typeof engine.validateConfiguration === 'function') {
      const cfgResult = engine.validateConfiguration(config);
      if (!cfgResult.ok) return cfgResult;
      validatedConfig = cfgResult.config || {};
    }

    const minPlayers = engine.metadata.minPlayers;
    const maxPlayers = validatedConfig.maxPlayers ?? engine.metadata.maxPlayers;
    if (room.players.some(p => p.isBot)) {
      activeBotManager?.removeBotsFromRoom(room);
    }
    if (room.players.length > maxPlayers) {
      return {
        ok: false,
        code: 'TOO_MANY_PLAYERS',
        message: `${engine.metadata.name} supports at most ${maxPlayers} players (${room.players.length} currently seated).`,
      };
    }

    const roles = Array.isArray(engine.metadata.roles) ? engine.metadata.roles : [];
    room.gameId = engine.id;
    room.gameConfig = validatedConfig;
    room.minPlayers = minPlayers;
    room.maxPlayers = maxPlayers;
    room.autoStart = false;
    room.readyCheckAt = Date.now();
    room.lastActivity = Date.now();

    room.players.forEach((p, idx) => {
      p.mark = roles[idx] || `P${idx + 1}`;
      p.ready = p.playerId === room.hostPlayerId;
    });

    syncLobbyStatus(room);
    return { ok: true, room };
  }

  function requestReadyCheck({ roomCode, playerId } = {}) {
    const room = roomRepository.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found.' };
    if (room.hostPlayerId !== playerId) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only the room leader can send a ready check.' };
    }
    if (room.roomStatus !== ROOM_STATUS.WAITING && room.roomStatus !== ROOM_STATUS.READY) {
      return { ok: false, code: 'INVALID_STATE', message: 'Ready check is only available in the lobby.' };
    }

    room.readyCheckAt = Date.now();
    room.lastActivity = Date.now();
    room.players.forEach((p) => {
      if (p.playerId !== room.hostPlayerId && !p.isBot) {
        p.ready = false;
      } else {
        p.ready = true;
      }
    });

    syncLobbyStatus(room);
    return { ok: true, room };
  }

  function returnToLobby({ roomCode, playerId } = {}) {
    const room = roomRepository.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found.' };
    if (room.hostPlayerId !== playerId) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only the room leader can return the squad to the lobby.' };
    }
    if (room.roomStatus === ROOM_STATUS.CLOSED) {
      return { ok: false, code: 'ROOM_CLOSED', message: 'Room is closed.' };
    }

    clearGameTimers(room);
    activeBotManager?.cleanupRoom(room.code);
    room.gameState = null;
    room.autoStart = false;
    room.restartVotes.clear();
    room.restartRequestedBy = null;
    room.readyCheckAt = null;
    room.roomStatus = ROOM_STATUS.WAITING;
    room.lastActivity = Date.now();
    room.players.forEach((p) => {
      p.ready = true;
    });
    syncLobbyStatus(room);
    scheduleWaitingRoomExpiry(room, room.onExpire);

    return { ok: true, room };
  }

  return {
    ROOM_STATUS,
    rooms,
    roomRepository,
    createRoom,
    joinRoom,
    toggleReady,
    selectGame,
    requestReadyCheck,
    returnToLobby,
    startGame,
    getRoom,
    getMembership,
    submitMove,
    requestRestart,
    cancelRestart,
    rejectRestart,
    leaveRoom,
    handleDisconnect,
    reconnectPlayer,
    buildPlayerSnapshot,
    setBotManager,
    clearAll,
  };
}

module.exports = { createRoomManager, ROOM_STATUS };
