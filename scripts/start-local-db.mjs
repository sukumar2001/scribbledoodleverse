import EmbeddedPostgres from 'embedded-postgres';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '..', '.pgdata');
const port = Number(process.env.PGPORT || 5432);

function isPortOpen(targetPort) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port: targetPort, host: '127.0.0.1' });
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => {
      resolve(false);
    });
  });
}

async function main() {
  if (await isPortOpen(port)) {
    console.log(`[db] PostgreSQL already listening on localhost:${port}`);
    // Keep process alive when used under concurrently if desired, or exit if --once
    if (!process.argv.includes('--once')) {
      setInterval(() => {}, 60_000);
    }
    return;
  }

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
  });

  await pg.initialise().catch(async (err) => {
    // Already initialised if dataDir exists
    if (!String(err?.message || err).includes('already')) {
      console.log('[db] Reusing existing data directory:', dataDir);
    }
  });

  await pg.start();
  try {
    await pg.createDatabase('doodleverse');
    console.log('[db] Created database "doodleverse"');
  } catch {
    // Database already exists
  }

  console.log(`[db] Local PostgreSQL ready at postgresql://postgres:postgres@localhost:${port}/doodleverse`);

  const shutdown = async () => {
    console.log('[db] Shutting down PostgreSQL...');
    await pg.stop().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[db] Failed to start local PostgreSQL:', err);
  process.exit(1);
});
