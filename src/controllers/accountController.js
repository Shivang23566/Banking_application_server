const accountService = require('../services/accountService');
const AppError = require('../utils/appError');
const { bankingEvents } = require('../utils/events');

function parseAccountId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('Invalid account ID.', 400);
  }
  return id;
}

async function createAccount(req, res) {
  const account = await accountService.createAccount(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: account,
  });
}

async function listAccounts(req, res) {
  const accounts = await accountService.listAccounts(req.user.id);
  res.status(200).json({
    success: true,
    data: accounts,
  });
}

async function getAccount(req, res) {
  const accountId = parseAccountId(req.params.id);
  const account = await accountService.getAccountById(req.user.id, accountId);
  res.status(200).json({
    success: true,
    data: account,
  });
}

async function updateAccount(req, res) {
  const accountId = parseAccountId(req.params.id);
  const account = await accountService.updateAccount(req.user.id, accountId, req.body);
  res.status(200).json({
    success: true,
    data: account,
  });
}

async function getBalance(req, res) {
  const accountId = parseAccountId(req.params.id);
  const balance = await accountService.getBalance(req.user.id, accountId);
  res.status(200).json({
    success: true,
    data: balance,
  });
}

async function streamEvents(req, res) {
  const accountId = parseAccountId(req.params.id);
  // Verify ownership before subscribing
  await accountService.getAccountById(req.user.id, accountId);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ accountId })}\n\n`);

  const listener = (payload) => {
    res.write(`event: account_update\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  bankingEvents.on(`account:${accountId}`, listener);

  req.on('close', () => {
    bankingEvents.off(`account:${accountId}`, listener);
  });
}

module.exports = {
  createAccount,
  listAccounts,
  getAccount,
  updateAccount,
  getBalance,
  streamEvents,
  parseAccountId,
};
