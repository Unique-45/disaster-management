import 'dotenv/config';

export type Environment = 'development' | 'test' | 'production';

export interface AppConfig {
  port: number;
  nodeEnv: Environment;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = env.PORT === undefined ? 3000 : Number(env.PORT);
  const nodeEnv = env.NODE_ENV ?? 'development';

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production');
  }

  return { port, nodeEnv: nodeEnv as Environment };
}