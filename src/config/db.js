require('dotenv/config');
const postgres = require('@prisma/orm-postgres/runtime').default;
const { BigNumber } = require('@prisma/orm-postgres/runtime');
const { contractFromJson } = require('@prisma/orm-postgres/static');
const contractJson = require('../prisma/contract.json');

const contract = contractFromJson(contractJson);

const db = postgres({
  contract,
  url: process.env.DATABASE_URL,
});

module.exports = {
  db,
  BigNumber,
};
