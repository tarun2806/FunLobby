const { createAppServer, ROOM_STATUS } = require('./src/server');
const ticTacToe = require('./src/modules/games/tic-tac-toe');

const defaultInstance = createAppServer();

if (require.main === module) {
  const { server, config, logger, shutdown } = defaultInstance;

  server.listen(config.port, () => {
    logger.info(`FunLobby listening on port ${config.port} (${config.nodeEnv})`);
  });

  let shuttingDown = false;
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, async () => {
      if (shuttingDown) return;
      shuttingDown = true;
      try {
        await shutdown(sig);
        process.exit(0);
      } catch (err) {
        logger.error('Error during shutdown', { message: err?.message });
        process.exit(1);
      }
    });
  }
}

module.exports = {
  ...defaultInstance,
  createAppServer,
  ROOM_STATUS,
  createBoard: ticTacToe.createBoard,
  isValidMove: ticTacToe.isValidMove,
  checkWin: ticTacToe.checkWin,
  checkDraw: ticTacToe.checkDraw,
};
