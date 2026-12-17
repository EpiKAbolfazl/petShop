import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const nextCli = createRequire(import.meta.url).resolve('next/dist/bin/next');
const workerSocketDenied =
  /TurbopackInternalError\]?:[\s\S]*?binding to a port[^\r\n]*\r?\n\s*-\s*Operation not permitted \(os error 1\)/;

export function isTurbopackWorkerSocketDenied(output: string) {
  return workerSocketDenied.test(output);
}

interface BuildResult {
  code: number | null;
  isWorkerSocketDenied: boolean;
}

export function shouldRetryWithWebpack(
  args: readonly string[],
  result: BuildResult,
) {
  return (
    result.code !== null &&
    result.code !== 0 &&
    result.isWorkerSocketDenied &&
    !args.some((arg) => ['--turbo', '--turbopack', '--webpack'].includes(arg))
  );
}

function runBuild(args: readonly string[]): Promise<BuildResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextCli, 'build', ...args], {
      stdio: ['inherit', 'pipe', 'pipe'],
    });
    let isWorkerSocketDenied = false;

    function forward(
      stream: NodeJS.ReadableStream,
      destination: NodeJS.WriteStream,
    ) {
      let tail = '';
      stream.setEncoding('utf8');
      stream.on('data', (chunk: string) => {
        destination.write(chunk);
        if (!isWorkerSocketDenied) {
          const output = tail + chunk;
          isWorkerSocketDenied = isTurbopackWorkerSocketDenied(output);
          tail = output.slice(-8192);
        }
      });
    }

    forward(child.stdout, process.stdout);
    forward(child.stderr, process.stderr);
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, isWorkerSocketDenied }));
  });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  let result = await runBuild(args);
  if (shouldRetryWithWebpack(args, result)) {
    process.stderr.write(
      'Turbopack could not bind its local worker port. Retrying the frontend build with Webpack.\n',
    );
    result = await runBuild(['--webpack', ...args]);
  }
  process.exitCode = result.code ?? 1;
}
