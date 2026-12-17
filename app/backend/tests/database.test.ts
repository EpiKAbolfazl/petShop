import { describe, expect, it } from 'vitest';
import {
  DatabaseError,
  mapDatabaseError,
} from '../src/shared/database/database.error.ts';

describe('database failure mapping', () => {
  it.each([
    ['23505', 'constraint'],
    ['23514', 'constraint'],
    ['40001', 'serialization'],
    ['40P01', 'serialization'],
    ['08006', 'connection'],
    ['57P01', 'connection'],
    ['unexpected', 'unknown'],
  ] as const)('maps %s without exposing driver details', (code, kind) => {
    const error = mapDatabaseError({ code, message: 'private SQL details' });
    expect(error).toBeInstanceOf(DatabaseError);
    expect(error.kind).toBe(kind);
    expect(error.message).toBe('Database operation failed.');
    expect(String(error)).not.toContain('private SQL details');
  });

  it('preserves an already safe database error', () => {
    const safeError = new DatabaseError('constraint');
    expect(mapDatabaseError(safeError)).toBe(safeError);
  });
});
