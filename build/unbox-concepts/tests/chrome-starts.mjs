// Whether the tests in Chrome run here. chrome-page.mjs of d2-workbench starts Chrome one time and waits 30 seconds: when many test files start at once, that start is too slow, the file is skipped, and the run counts no failure and no skipped test. This file starts Chrome one more time before it skips a file. A file is skipped only when Chrome ends by itself with no page, as in a command sandbox. A start that is only slow skips nothing: the tests run, and they fail if Chrome is not there.
import { spawnSync } from 'node:child_process';
import { chrome, skip as afterOneStart } from '../../d2-workbench/tests/chrome-page.mjs';
import { discard, temporary } from './workspace.mjs';

const ONE_START_MAY_TAKE_MS = 30_000;
const startsOrIsOnlySlow = () => {
  const profile = temporary('ubc-chrome-starts-');
  try {
    const { stdout, error } = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`, '--dump-dom', 'data:text/html,<p>up'], { encoding: 'utf8', timeout: ONE_START_MAY_TAKE_MS, killSignal: 'SIGKILL' });
    return stdout?.includes('<p>up') === true || error?.code === 'ETIMEDOUT';
  } finally {
    discard(profile);
  }
};

export const skip = afterOneStart && chrome && startsOrIsOnlySlow() ? false : afterOneStart;
