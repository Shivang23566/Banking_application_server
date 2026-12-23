const express = require('express');
const accountController = require('../controllers/accountController');
const transactionController = require('../controllers/transactionController');
const { authenticate } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');
const {
  createAccountSchema,
  updateAccountSchema,
  amountSchema,
  transferSchema,
} = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

// Account management
router.post('/', validateBody(createAccountSchema), accountController.createAccount);
router.get('/', accountController.listAccounts);
router.get('/:id', accountController.getAccount);
router.patch('/:id', validateBody(updateAccountSchema), accountController.updateAccount);
router.get('/:id/balance', accountController.getBalance);
router.get('/:id/events', accountController.streamEvents);

// Transaction handling
router.post('/:id/deposit', validateBody(amountSchema), transactionController.deposit);
router.post('/:id/withdraw', validateBody(amountSchema), transactionController.withdraw);
router.post('/:id/transfer', validateBody(transferSchema), transactionController.transfer);
router.get('/:id/transactions', transactionController.listTransactions);

module.exports = router;
