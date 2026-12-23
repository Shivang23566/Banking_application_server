const { db, BigNumber } = require('../config/db');
const AppError = require('../utils/appError');
const { generateAccountNumber } = require('../utils/accountNumber');
const { emitAccountUpdate } = require('../utils/events');

function formatAccount(account) {
  return {
    id: account.id,
    accountNumber: account.accountNumber,
    accountType: account.accountType,
    status: account.status,
    balance: Number(new BigNumber(account.balance).toFixed(2)),
    userId: account.userId,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

async function createAccount(userId, { accountType, initialDeposit = 0 }) {
  const initialAmount = new BigNumber(initialDeposit.toFixed(2));

  const created = await db.transaction(async (tx) => {
    let accountNumber = generateAccountNumber();
    // Ensure uniqueness in the unlikely event of collision
    while (await tx.orm.public.Account.where({ accountNumber }).first()) {
      accountNumber = generateAccountNumber();
    }

    const account = await tx.orm.public.Account.create({
      userId,
      accountNumber,
      accountType,
      status: 'ACTIVE',
      balance: initialAmount,
    });

    if (initialAmount.gt(0)) {
      await tx.orm.public.Transaction.create({
        accountId: account.id,
        type: 'DEPOSIT',
        amount: initialAmount,
        balanceAfter: initialAmount,
        description: 'Initial deposit',
      });
    }

    return account;
  });

  return formatAccount(created);
}

async function listAccounts(userId) {
  const accounts = await db.orm.public.Account
    .where({ userId })
    .orderBy((a) => a.createdAt.desc())
    .all();

  return accounts.map(formatAccount);
}

async function getAccountById(userId, accountId) {
  const account = await db.orm.public.Account.where({ id: accountId }).first();
  if (!account) {
    throw new AppError('Account not found.', 404);
  }
  if (account.userId !== userId) {
    throw new AppError('Forbidden: you do not own this account.', 403);
  }
  return formatAccount(account);
}

async function updateAccount(userId, accountId, updates) {
  const existing = await db.orm.public.Account.where({ id: accountId }).first();
  if (!existing) {
    throw new AppError('Account not found.', 404);
  }
  if (existing.userId !== userId) {
    throw new AppError('Forbidden: you do not own this account.', 403);
  }
  if (existing.status === 'CLOSED' && updates.status !== 'CLOSED') {
    throw new AppError('Closed accounts cannot be reopened.', 400);
  }
  if (updates.status === 'CLOSED' && new BigNumber(existing.balance).gt(0)) {
    throw new AppError('Withdraw remaining balance before closing the account.', 400);
  }

  const updated = await db.orm.public.Account
    .where({ id: accountId })
    .updateFirst(updates);

  const formatted = formatAccount(updated);
  emitAccountUpdate(accountId, { event: 'ACCOUNT_UPDATED', account: formatted });
  return formatted;
}

async function getBalance(userId, accountId) {
  const account = await db.orm.public.Account
    .where({ id: accountId })
    .select('id', 'accountNumber', 'status', 'balance', 'userId', 'updatedAt')
    .first();

  if (!account) {
    throw new AppError('Account not found.', 404);
  }
  if (account.userId !== userId) {
    throw new AppError('Forbidden: you do not own this account.', 403);
  }

  return {
    accountId: account.id,
    accountNumber: account.accountNumber,
    status: account.status,
    balance: Number(new BigNumber(account.balance).toFixed(2)),
    updatedAt: account.updatedAt,
  };
}

module.exports = {
  createAccount,
  listAccounts,
  getAccountById,
  updateAccount,
  getBalance,
  formatAccount,
};
