export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  coordinatorInviteCode?: string;
}

/** Reads settings from environment variables and fails early with a clear message. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const problems: string[] = [];
  if (!env.DATABASE_URL) problems.push('DATABASE_URL is required');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 16) problems.push('JWT_SECRET is required and must be at least 16 characters');

  const port = env.PORT ? Number(env.PORT) : 3000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('PORT must be a number between 1 and 65535');

  if (problems.length > 0) throw new Error(`Invalid configuration:\n - ${problems.join('\n - ')}`);

  return {
    port,
    databaseUrl: env.DATABASE_URL as string,
    jwtSecret: env.JWT_SECRET as string,
    coordinatorInviteCode: env.COORDINATOR_INVITE_CODE || undefined,
  };
}
