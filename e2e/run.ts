import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import config from '../playwright.config.ts';

const playwrightCli = createRequire(import.meta.url).resolve(
  '@playwright/test/cli',
);
const args = process.argv.slice(2);

function hasOption(name: string) {
  return args.some((arg) => arg === name || arg.startsWith(name + '='));
}

function runPlaywright(options: string[]) {
  return new Promise<number>((resolve, reject) => {
    const child = spawn(process.execPath, [playwrightCli, 'test', ...options], {
      stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code) => resolve(code ?? 1));
  });
}

if (
  hasOption('--project') ||
  hasOption('--list') ||
  hasOption('--ui') ||
  hasOption('--help')
) {
  process.exitCode = await runPlaywright(args);
} else {
  // Give each browser project a fresh test API so they use separate rate-limit windows.
  for (const project of config.projects ?? []) {
    const name = project.name!;
    const output = hasOption('--output')
      ? []
      : ['--output', join('test-results', name)];
    const code = await runPlaywright([...args, '--project', name, ...output]);
    if (code !== 0) process.exitCode = code;
  }
}
