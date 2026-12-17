export type DatabaseErrorKind =
  'connection' | 'constraint' | 'serialization' | 'unknown';

/** A safe database failure that never carries raw SQL or driver messages. */
export class DatabaseError extends Error {
  readonly kind: DatabaseErrorKind;

  constructor(kind: DatabaseErrorKind) {
    super('Database operation failed.');
    this.name = 'DatabaseError';
    this.kind = kind;
  }
}

interface PostgreSqlFailure {
  code?: unknown;
}

export function mapDatabaseError(error: unknown): DatabaseError {
  if (error instanceof DatabaseError) return error;

  const code =
    error && typeof error === 'object'
      ? (error as PostgreSqlFailure).code
      : undefined;

  if (typeof code === 'string') {
    if (code.startsWith('23')) return new DatabaseError('constraint');
    if (code === '40001' || code === '40P01')
      return new DatabaseError('serialization');
    if (code.startsWith('08') || code === '57P01')
      return new DatabaseError('connection');
  }

  return new DatabaseError('unknown');
}
