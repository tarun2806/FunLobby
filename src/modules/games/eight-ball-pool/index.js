'use strict';

const gameRegistry = require('../game-registry/game.registry');
const eightBallPoolEngine = require('./eight-ball-pool.engine');

gameRegistry.register(eightBallPoolEngine);

module.exports = eightBallPoolEngine;
