const { EventEmitter } = require('events');

/**
 * In-process event bus for real-time account balance & transaction updates (SSE).
 */
const bankingEvents = new EventEmitter();
bankingEvents.setMaxListeners(100);

function emitAccountUpdate(accountId, payload) {
  bankingEvents.emit(`account:${accountId}`, {
    ...payload,
    timestamp: new Date().toISOString(),
  });
}

module.exports = {
  bankingEvents,
  emitAccountUpdate,
};
