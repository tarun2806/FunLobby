const REQUIRED_PROPERTIES = ['id', 'metadata'];
const REQUIRED_METHODS = [
  'validateConfiguration',
  'createInitialState',
  'validateMove',
  'applyMove',
  'getGameStatus',
  'getResult',
  'getPublicState',
  'reset',
];

function assertGameContract(game) {
  if (!game || typeof game !== 'object') {
    throw new Error('Game module must be an object.');
  }
  for (const prop of REQUIRED_PROPERTIES) {
    if (game[prop] === undefined) {
      throw new Error(`Game module "${game?.id || 'unknown'}" is missing required property: ${prop}`);
    }
  }
  if (!game.metadata || typeof game.metadata.name !== 'string' ||
      !Number.isInteger(game.metadata.minPlayers) || !Number.isInteger(game.metadata.maxPlayers)) {
    throw new Error(`Game module "${game.id}" has invalid metadata.`);
  }
  for (const method of REQUIRED_METHODS) {
    if (typeof game[method] !== 'function') {
      throw new Error(`Game module "${game.id}" is missing required contract method: ${method}`);
    }
  }
  return true;
}

module.exports = { assertGameContract, REQUIRED_PROPERTIES, REQUIRED_METHODS };
