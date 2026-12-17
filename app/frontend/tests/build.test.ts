import { describe, expect, it } from 'vitest';
import {
  isTurbopackWorkerSocketDenied,
  shouldRetryWithWebpack,
} from '../scripts/build';

describe('frontend build recovery', () => {
  const denied = { code: 1, isWorkerSocketDenied: true };

  it('retries the default build after a denied Turbopack worker socket', () => {
    expect(shouldRetryWithWebpack([], denied)).toBe(true);
  });

  it('matches the Turbopack worker bind denial and skips other compiler errors', () => {
    const report = [
      'Error [TurbopackInternalError]: Failed to write app endpoint /products',
      '- creating new process',
      '- binding to a port',
      '- Operation not permitted (os error 1)',
    ].join('\n');
    expect(isTurbopackWorkerSocketDenied(report)).toBe(true);
    expect(
      isTurbopackWorkerSocketDenied(
        report.replace(
          'Operation not permitted (os error 1)',
          'Address already in use (os error 48)',
        ),
      ),
    ).toBe(false);
    expect(
      isTurbopackWorkerSocketDenied(
        report.replace('binding to a port', 'opening a stylesheet'),
      ),
    ).toBe(false);
  });

  it.each(['--turbopack', '--turbo', '--webpack'])(
    'honors an explicit %s build',
    (flag) => {
      expect(shouldRetryWithWebpack([flag], denied)).toBe(false);
    },
  );

  it('preserves regular compiler errors, interrupted builds, and successful builds', () => {
    expect(
      shouldRetryWithWebpack([], { code: 1, isWorkerSocketDenied: false }),
    ).toBe(false);
    expect(shouldRetryWithWebpack([], { ...denied, code: null })).toBe(false);
    expect(shouldRetryWithWebpack([], { ...denied, code: 0 })).toBe(false);
  });
});
