import { neon } from '@neondatabase/serverless';

let client;
// Tagged-template helper: sql`SELECT * FROM users WHERE id = ${id}` (values are always parameterised)
export const sql = (strings, ...values) => {
  if (!client) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    client = neon(process.env.DATABASE_URL);
  }
  return client(strings, ...values);
};
