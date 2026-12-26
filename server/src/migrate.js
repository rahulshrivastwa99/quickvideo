// @ts-check
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './config.js';
import { pool, tx } from './db.js';

export async function migrate() {
  await tx(async (c) => {
    await c.q('select pg_advisory_xact_lock(7241)');
    await c.q(
      'create table if not exists migrations (name text primary key, at timestamptz default now())',
    );
    const done = new Set((await c.q('select name from migrations')).map((r) => r.name));
    for (const f of (await readdir(path.join(ROOT, 'migrations')))
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      if (done.has(f)) continue;
      await c.q(await readFile(path.join(ROOT, 'migrations', f), 'utf8'));
      await c.q('insert into migrations (name) values ($1)', [f]);
      console.log(`migrated ${f}`);
    }
  });
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  await migrate();
  await pool.end();
}
