const transactionService = require('../services/transactionService');
const { parseAccountId } = require('./accountController');

async function deposit(req, res) {
  const accountId = parseAccountId(req.params.id);
  const result = await transactionService.deposit(req.user.id, accountId, req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
}

async function withdraw(req, res) {
  const accountId = parseAccountId(req.params.id);
  const result = await transactionService.withdraw(req.user.id, accountId, req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
}

async function transfer(req, res) {
  const accountId = parseAccountId(req.params.id);
  const result = await transactionService.transfer(req.user.id, accountId, req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
}

async function listTransactions(req, res) {
  const accountId = parseAccountId(req.params.id);
  const transactions = await transactionService.listTransactions(req.user.id, accountId, {
    limit: req.query.limit,
    offset: req.query.offset,
  });
  res.status(200).json({
    success: true,
    data: transactions,
  });
}

module.exports = {
  deposit,
  withdraw,
  transfer,
  listTransactions,
};
