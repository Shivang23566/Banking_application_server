const { db, BigNumber } = require('../config/db');
const AppError = require('../utils/appError');
const { emitAccountUpdate } = require('../utils/events');

function formatTransaction(txRecord) {
  return {
    id: txRecord.id,
    type: txRecord.type,
    amount: Number(new BigNumber(txRecord.amount).toFixed(2)),
    balanceAfter: Number(new BigNumber(txRecord.balanceAfter).toFixed(2)),
    description: txRecord.description,
    accountId: txRecord.accountId,
    relatedAccountId: txRecord.relatedAccountId,
    createdAt: txRecord.createdAt,
  };
}

async function deposit(userId, accountId, { amount, description }) {
  const depositAmount = new BigNumber(amount.toFixed(2));

  const result = await db.transaction(async (tx) => {
    const account = await tx.orm.public.Account
      .where({ id: accountId })
      .forUpdate()
      .first();

    if (!account) {
      throw new AppError('Account not found.', 404);
    }
    if (account.userId !== userId) {
      throw new AppError('Forbidden: you do not own this account.', 403);
    }
    if (account.status !== 'ACTIVE') {
      throw new AppError(`Cannot deposit into a ${account.status} account.`, 400);
    }

    const newBalance = new BigNumber(account.balance).plus(depositAmount);

    const updatedAccount = await tx.orm.public.Account
      .where({ id: accountId })
      .updateFirst({ balance: newBalance });

    const transaction = await tx.orm.public.Transaction.create({
      accountId,
      type: 'DEPOSIT',
      amount: depositAmount,
      balanceAfter: newBalance,
      description: description || 'Cash deposit',
    });

    return { updatedAccount, transaction };
  });

  const payload = {
    balance: Number(new BigNumber(result.updatedAccount.balance).toFixed(2)),
    transaction: formatTransaction(result.transaction),
  };

  emitAccountUpdate(accountId, { event: 'DEPOSIT', ...payload });
  return payload;
}

async function withdraw(userId, accountId, { amount, description }) {
  const withdrawAmount = new BigNumber(amount.toFixed(2));

  const result = await db.transaction(async (tx) => {
    const account = await tx.orm.public.Account
      .where({ id: accountId })
      .forUpdate()
      .first();

    if (!account) {
      throw new AppError('Account not found.', 404);
    }
    if (account.userId !== userId) {
      throw new AppError('Forbidden: you do not own this account.', 403);
    }
    if (account.status !== 'ACTIVE') {
      throw new AppError(`Cannot withdraw from a ${account.status} account.`, 400);
    }

    const currentBalance = new BigNumber(account.balance);
    if (currentBalance.lt(withdrawAmount)) {
      throw new AppError('Insufficient funds.', 400);
    }

    const newBalance = currentBalance.minus(withdrawAmount);

    const updatedAccount = await tx.orm.public.Account
      .where({ id: accountId })
      .updateFirst({ balance: newBalance });

    const transaction = await tx.orm.public.Transaction.create({
      accountId,
      type: 'WITHDRAWAL',
      amount: withdrawAmount,
      balanceAfter: newBalance,
      description: description || 'Cash withdrawal',
    });

    return { updatedAccount, transaction };
  });

  const payload = {
    balance: Number(new BigNumber(result.updatedAccount.balance).toFixed(2)),
    transaction: formatTransaction(result.transaction),
  };

  emitAccountUpdate(accountId, { event: 'WITHDRAWAL', ...payload });
  return payload;
}

async function transfer(userId, fromAccountId, { toAccountNumber, amount, description }) {
  const transferAmount = new BigNumber(amount.toFixed(2));

  const result = await db.transaction(async (tx) => {
    const source = await tx.orm.public.Account
      .where({ id: fromAccountId })
      .forUpdate()
      .first();

    if (!source) {
      throw new AppError('Source account not found.', 404);
    }
    if (source.userId !== userId) {
      throw new AppError('Forbidden: you do not own the source account.', 403);
    }
    if (source.status !== 'ACTIVE') {
      throw new AppError(`Source account is ${source.status}.`, 400);
    }
    if (source.accountNumber === toAccountNumber) {
      throw new AppError('Cannot transfer to the same account.', 400);
    }

    const destination = await tx.orm.public.Account
      .where({ accountNumber: toAccountNumber })
      .forUpdate()
      .first();

    if (!destination) {
      throw new AppError('Destination account not found.', 404);
    }
    if (destination.status !== 'ACTIVE') {
      throw new AppError(`Destination account is ${destination.status}.`, 400);
    }

    const sourceBalance = new BigNumber(source.balance);
    if (sourceBalance.lt(transferAmount)) {
      throw new AppError('Insufficient funds for transfer.', 400);
    }

    const newSourceBalance = sourceBalance.minus(transferAmount);
    const newDestBalance = new BigNumber(destination.balance).plus(transferAmount);

    await tx.orm.public.Account
      .where({ id: source.id })
      .updateFirst({ balance: newSourceBalance });

    await tx.orm.public.Account
      .where({ id: destination.id })
      .updateFirst({ balance: newDestBalance });

    const debitTx = await tx.orm.public.Transaction.create({
      accountId: source.id,
      relatedAccountId: destination.id,
      type: 'TRANSFER_OUT',
      amount: transferAmount,
      balanceAfter: newSourceBalance,
      description: description || `Transfer to ${destination.accountNumber}`,
    });

    const creditTx = await tx.orm.public.Transaction.create({
      accountId: destination.id,
      relatedAccountId: source.id,
      type: 'TRANSFER_IN',
      amount: transferAmount,
      balanceAfter: newDestBalance,
      description: description || `Transfer from ${source.accountNumber}`,
    });

    return {
      sourceBalance: Number(newSourceBalance.toFixed(2)),
      destBalance: Number(newDestBalance.toFixed(2)),
      destinationId: destination.id,
      debitTx: formatTransaction(debitTx),
      creditTx: formatTransaction(creditTx),
    };
  });

  emitAccountUpdate(fromAccountId, {
    event: 'TRANSFER_OUT',
    balance: result.sourceBalance,
    transaction: result.debitTx,
  });
  emitAccountUpdate(result.destinationId, {
    event: 'TRANSFER_IN',
    balance: result.destBalance,
    transaction: result.creditTx,
  });

  return {
    balance: result.sourceBalance,
    transaction: result.debitTx,
  };
}

async function listTransactions(userId, accountId, { limit = 20, offset = 0 } = {}) {
  const account = await db.orm.public.Account.where({ id: accountId }).first();
  if (!account) {
    throw new AppError('Account not found.', 404);
  }
  if (account.userId !== userId) {
    throw new AppError('Forbidden: you do not own this account.', 403);
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const records = await db.orm.public.Transaction
    .where({ accountId })
    .orderBy((t) => t.createdAt.desc())
    .limit(safeLimit)
    .offset(safeOffset)
    .all();

  return records.map(formatTransaction);
}

module.exports = {
  deposit,
  withdraw,
  transfer,
  listTransactions,
};
