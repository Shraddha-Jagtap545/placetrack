import 'dotenv/config';
import { Pool } from 'pg';
import { loadConfig } from './config';
import { createServices } from './container';
import { createApp } from './http/app';
import { BcryptHasher, JwtTokenService } from './infra';
import { createPostgresRepositories } from './repositories/postgres';

async function main() {
  const config = loadConfig();
  const pool = new Pool({ connectionString: config.databaseUrl });
  await pool.query('SELECT 1'); // fail fast if the database is unreachable

  const tokens = new JwtTokenService(config.jwtSecret);
  const services = createServices({
    repos: createPostgresRepositories(pool),
    hasher: new BcryptHasher(10),
    tokens,
    coordinatorInviteCode: config.coordinatorInviteCode,
  });

  const server = createApp(services, tokens).listen(config.port, () => {
    console.log(`PlaceTrack API listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
