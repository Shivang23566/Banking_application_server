const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const createAccountSchema = z.object({
  accountType: z.enum(['CHECKING', 'SAVINGS']).default('CHECKING'),
  initialDeposit: z.coerce
    .number()
    .min(0, 'Initial deposit cannot be negative')
    .max(1000000000, 'Amount exceeds limit')
    .optional()
    .default(0),
});

const updateAccountSchema = z
  .object({
    accountType: z.enum(['CHECKING', 'SAVINGS']).optional(),
    status: z.enum(['ACTIVE', 'FROZEN', 'CLOSED']).optional(),
  })
  .refine((data) => data.accountType !== undefined || data.status !== undefined, {
    message: 'Provide at least one field to update (accountType or status)',
  });

const amountSchema = z.object({
  amount: z.coerce
    .number()
    .positive('Amount must be greater than 0')
    .max(1000000000, 'Amount exceeds single transaction limit'),
  description: z.string().trim().max(255).optional(),
});

const transferSchema = z.object({
  toAccountNumber: z.string().trim().min(6, 'Destination account number is required'),
  amount: z.coerce
    .number()
    .positive('Amount must be greater than 0')
    .max(1000000000, 'Amount exceeds single transaction limit'),
  description: z.string().trim().max(255).optional(),
});

module.exports = {
  registerSchema,
  loginSchema,
  createAccountSchema,
  updateAccountSchema,
  amountSchema,
  transferSchema,
};
