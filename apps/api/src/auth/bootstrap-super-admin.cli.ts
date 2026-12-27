// eslint-disable-next-line @typescript-eslint/no-require-imports
import postgres = require('postgres');
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { bootstrapSuperAdmin } from './bootstrap-super-admin';
import { resolvePostgresPoolConfig } from '../database/postgres.service';

function loadDotEnvIfPresent(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(__dirname, '../../../../.env')
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
      }
    }
    break;
  }
}

async function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('BOOTSTRAP_ADMIN_PASSWORD must be set in non-interactive mode.'));
      return;
    }

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true
    });

    const mutableOutput = process.stdout;
    mutableOutput.write(question);

    const onData = (char: Buffer) => {
      const str = char.toString('utf8');
      if (str === '\n' || str === '\r' || str === '\u0004') {
        process.stdin.removeListener('data', onData);
      } else if (str === '\u0003') {
        process.stdin.removeListener('data', onData);
        rl.close();
        reject(new Error('Aborted by user.'));
      }
    };

    process.stdin.on('data', onData);
    (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = () => {
      // Suppress password echo
    };

    rl.question('', (answer) => {
      rl.close();
      mutableOutput.write('\n');
      resolve(answer);
    });
  });
}

/**
 * Standalone one-time CLI for bootstrapping the first SUPER_ADMIN account.
 * Loads .env automatically when present; never accepts credentials via CLI args.
 *
 * Required environment variables:
 *   DATABASE_URL               (or DIRECT_URL)
 *   BOOTSTRAP_ALLOW_EXECUTION  must be "true"
 *   BOOTSTRAP_ADMIN_EMAIL      valid email address
 *   BOOTSTRAP_ADMIN_NAME       full name (2-120 chars)
 *   BOOTSTRAP_ADMIN_PASSWORD   >=12 chars with upper, lower, digit, symbol (or interactive prompt)
 */
async function main(): Promise<void> {
  if (process.argv.length > 2) {
    throw new Error(
      'Do not pass credentials as CLI arguments. Supply BOOTSTRAP_ADMIN_* via environment variables.'
    );
  }

  loadDotEnvIfPresent();

  const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DIRECT_URL or DATABASE_URL must be set in environment.');
  }

  const password =
    process.env.BOOTSTRAP_ADMIN_PASSWORD ||
    (process.stdin.isTTY ? await promptHidden('Enter BOOTSTRAP_ADMIN_PASSWORD: ') : '');

  const poolConfig = resolvePostgresPoolConfig(dbUrl, {
    nodeEnv: process.env.NODE_ENV,
    poolMax: 2,
    sslMode: process.env.DB_SSL,
    prepare: process.env.DB_PREPARE !== 'false'
  });

  const sql = postgres(dbUrl, {
    max: poolConfig.max,
    idle_timeout: poolConfig.idleTimeout,
    connect_timeout: poolConfig.connectTimeout,
    ssl: poolConfig.ssl,
    prepare: poolConfig.prepare
  });

  try {
    const result = await bootstrapSuperAdmin(sql, {
      email: process.env.BOOTSTRAP_ADMIN_EMAIL || '',
      name: process.env.BOOTSTRAP_ADMIN_NAME || 'Super Admin',
      password,
      allowExecution: process.env.BOOTSTRAP_ALLOW_EXECUTION === 'true'
    });

    // Print only safe non-secret identifiers
    console.log(
      JSON.stringify({
        status: 'BOOTSTRAPPED',
        id: result.id,
        email: result.email,
        role: result.role,
        createdAt: result.createdAt.toISOString()
      })
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  const raw = err instanceof Error ? err.message : String(err);
  const safe = raw.replace(/postgres(ql)?:\/\/[^\s"]+/gi, '[REDACTED_URL]');
  console.error(safe);
  process.exit(1);
});
