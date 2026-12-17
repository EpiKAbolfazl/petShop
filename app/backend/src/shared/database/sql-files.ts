import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface SqlFile {
  id: string;
  checksum: string;
  sql: string;
}

const SQL_FILE_PATTERN = /^\d{3}_[a-z0-9_]+\.sql$/;

export async function readOrderedSqlFiles(
  directory: string,
): Promise<SqlFile[]> {
  const names = (await readdir(directory))
    .filter((name) => SQL_FILE_PATTERN.test(name))
    .sort((left, right) => left.localeCompare(right));

  return Promise.all(
    names.map(async (id) => {
      const sql = await readFile(join(directory, id), 'utf8');
      return {
        id,
        checksum: createHash('sha256').update(sql).digest('hex'),
        sql,
      };
    }),
  );
}
