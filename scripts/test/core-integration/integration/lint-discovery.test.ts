import { afterAll, describe, expect, test } from 'bun:test';
import { cleanupSmokeContext, cliEntry } from '../helpers/test-kit-context';
import {
  createDemoFixture,
  getFreePort,
  readStream,
  smokeEnv,
} from '../helpers/test-kit-utils';

// Status lines from the CLI are colourised; strip ANSI before asserting on them.
// eslint-disable-next-line regexp/no-control-regex, regexp/require-unicode-regexp
const stripAnsi = (value: string) => value.replace(/\u001b\[[0-9;]*m/g, '');

describe('lint discovery regression', () => {
  test('lint discovers fixture files and loads the manic JS plugin', async () => {
    const fixtureDir = await createDemoFixture(await getFreePort());
    const proc = Bun.spawn(['bun', cliEntry, 'build'], {
      cwd: fixtureDir,
      stdout: 'pipe',
      stderr: 'pipe',
      env: smokeEnv,
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      readStream(proc.stdout),
      readStream(proc.stderr),
      proc.exited,
    ]);
    const output = stripAnsi(`${stdout}\n${stderr}`);

    if (exitCode !== 0) {
      throw new Error(
        `lint discovery build failed (exit ${exitCode})\noutput:\n${output}`
      );
    }
    expect(exitCode).toBe(0);
    // The build pipeline treats any nonzero oxlint exit as a hard failure.
    // These three assertions pin the two regressions this test guards against:
    // oxlint must see the fixture files, and the manic JS plugin must load.
    expect(output).toContain('Linting passed');
    expect(output).not.toContain('No files found to lint');
    expect(output).not.toContain('Lint failed');
  }, 180000);
});

afterAll(async () => {
  await cleanupSmokeContext();
});
