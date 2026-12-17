const { normalizeRoomCode, isValidRoomCode } = require('../../core/validation/payloads');

function createInvitationService({ roomManager }) {
  function validateInvitationCode(rawCode) {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      return { ok: false, code: 'INVALID_ROOM_CODE', message: 'Invalid room code format.' };
    }
    const room = roomManager.getRoom(code);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found or expired.' };
    }
    return {
      ok: true,
      roomCode: room.code,
      gameId: room.gameId,
      roomStatus: room.roomStatus,
      playerCount: room.players.length,
      maxPlayers: room.maxPlayers,
    };
  }

  return { validateInvitationCode };
}

module.exports = { createInvitationService };
