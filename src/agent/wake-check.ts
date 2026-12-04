/**
 * Wake check — a poll task that notices the machine slept and gets the ears a
 * fresh connection.
 *
 * While the Mac sleeps the poller's clock stops, so the next poll comes late
 * by about as long as the sleep. After a sleep the Socket Mode connection may
 * be half-open: this side still believes it is connected, Slack sends nothing
 * more, and no close ever arrives (docs/diagnostics.md, "deaf"). So a poll
 * that comes more than `toleranceMs` late asks the listener to reconnect.
 *
 * Plain code, no model, no desk (CLAUDE.md: polling). Decided by the person on
 * 2026-12-04; the diagnostics only watch, this is the one thing that acts.
 */
import type { Logger } from '../lib/log';
import type { SlackListener } from '../slack/types';
import type { PollTask } from './poller';

export interface WakeCheckDeps {
  /** How often the poller runs. */
  readonly intervalMs: number;
  /** A poll this much later than `intervalMs` means the machine slept. */
  readonly toleranceMs?: number;
  readonly listener: Pick<SlackListener, 'reconnect'>;
  readonly log: Logger;
}

const DEFAULT_WAKE_TOLERANCE_MS = 2 * 60_000;

export function wakeCheck({
  intervalMs,
  toleranceMs = DEFAULT_WAKE_TOLERANCE_MS,
  listener,
  log,
}: WakeCheckDeps): PollTask {
  let lastRun: number | undefined;
  return {
    name: 'wake-check',
    run({ now }) {
      const at = now.getTime();
      const since = lastRun === undefined ? undefined : at - lastRun;
      lastRun = at;
      if (since !== undefined && since > intervalMs + toleranceMs) {
        const sleptMs = since - intervalMs;
        log.info('the machine slept; reconnecting the slack socket', { sleptMs });
        listener.reconnect('sleep');
      }
      return Promise.resolve();
    },
  };
}
