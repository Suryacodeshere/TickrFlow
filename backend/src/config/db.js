import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

// Bound each replica's connection budget, even on hosts with many logical CPUs.
// An explicit connection_limit in DATABASE_URL takes precedence.
function databaseOptions() {
  if (!process.env.DATABASE_URL) return {};
  const url = new URL(process.env.DATABASE_URL);
  if (!url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit','5');
  return { datasourceUrl:url.href };
}

export default new PrismaClient(databaseOptions());
