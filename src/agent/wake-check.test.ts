import { describe, expect, test } from 'bun:test';

import { silentLogger } from '../lib/log';
import { createMemoryListener } from '../slack/memory';
import type { PollContext } from './poller';
import { wakeCheck } from './wake-check';

const MIN = 60_000;
const T0 = Date.parse('2026-12-04T00:00:00.000Z');

function context(at: number): PollContext {
  return {
    now: new Date(at),
    random: () => 0,
    usage: { budgetLeft: () => true, record: () => undefined } as unknown as PollContext['usage'],
  };
}

describe('wake check', () => {
  test('a poll on time does nothing; one that came late (the machine slept) reconnects', async () => {
    const listener = createMemoryListener();
    const task = wakeCheck({ intervalMs: 10 * MIN, listener, log: silentLogger });

    await task.run(context(T0)); // first poll: nothing to compare with
    await task.run(context(T0 + 10 * MIN));
    await task.run(context(T0 + 21 * MIN)); // 1 min late: within tolerance
    expect(listener.reconnects).toEqual([]);

    await task.run(context(T0 + 21 * MIN + 10 * MIN + 2 * MIN + 1)); // just over 2 min late
    expect(listener.reconnects).toEqual(['sleep']);

    await task.run(context(T0 + 33 * MIN + 10 * MIN + 1)); // back on time
    expect(listener.reconnects).toEqual(['sleep']);
  });

  test('the tolerance can be set', async () => {
    const listener = createMemoryListener();
    const task = wakeCheck({
      intervalMs: 10 * MIN,
      toleranceMs: 30_000,
      listener,
      log: silentLogger,
    });
    await task.run(context(T0));
    await task.run(context(T0 + 10 * MIN + 31_000));
    expect(listener.reconnects).toEqual(['sleep']);
  });
});
