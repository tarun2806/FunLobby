const crypto = require('crypto');
const { ROOM_ALPHABET } = require('../../core/validation/payloads');

function createRoomRepository() {
  const rooms = new Map();

  function generateRoomCode() {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)];
    }
    return code;
  }

  function generateUniqueRoomCode() {
    let code = generateRoomCode();
    while (rooms.has(code)) {
      code = generateRoomCode();
    }
    return code;
  }

  return {
    rooms,
    generateUniqueRoomCode,
    get: code => rooms.get(code) || null,
    set: (code, room) => rooms.set(code, room),
    has: code => rooms.has(code),
    delete: code => rooms.delete(code),
    values: () => rooms.values(),
    size: () => rooms.size,
    clear: () => rooms.clear(),
  };
}

module.exports = { createRoomRepository };
