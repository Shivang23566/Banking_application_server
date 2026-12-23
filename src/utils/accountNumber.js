const crypto = require('crypto');

/**
 * Generates a 10-digit banking account number starting with '10'.
 * @returns {string}
 */
function generateAccountNumber() {
  const randomDigits = crypto.randomInt(10000000, 99999999);
  return `10${randomDigits}`;
}

module.exports = { generateAccountNumber };
