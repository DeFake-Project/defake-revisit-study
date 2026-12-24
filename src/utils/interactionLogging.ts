import debounce from 'lodash.debounce';
import type { StudyConfig } from '../parser/types';
import type { EventType } from '../store/types';

type LoggingStudyConfig = Pick<StudyConfig, 'uiConfig'>;
type DebounceArguments = [wait: number, options: { maxWait: number }];

/** Category stored in place of any key that types a character. */
const CHARACTER_KEY = 'char';

// Named keys are ASCII words such as Backspace, Enter, ArrowLeft, and F1. Anything else types text,
// including layouts where one key press produces two characters.
const NAMED_KEY = /^[A-Z][A-Za-z0-9]+$/;

/** Replaces a character key with a category. Named keys such as Backspace pass through. */
export function maskKey(key: string | undefined): string {
  if (!key) {
    // Browser autofill can dispatch key events that carry no key.
    return '';
  }
  return NAMED_KEY.test(key) ? key : CHARACTER_KEY;
}

/** Whether the study turned interaction events off for this component. */
export function isLoggingExcluded(componentName: string, config: LoggingStudyConfig): boolean {
  return config.uiConfig?.interactionLogging?.excludeComponents?.includes(componentName) ?? false;
}

/** Describes a paste by where it landed and how long it was. The text itself is never kept. */
export function pasteEvent(event: Pick<ClipboardEvent, 'target' | 'clipboardData'>, now: number): EventType {
  const field = event.target instanceof Element
    ? event.target.closest('[data-question-id]')?.getAttribute('data-question-id') ?? ''
    : '';
  const length = event.clipboardData?.getData('text/plain').length ?? 0;
  return [now, 'paste', { field, length }];
}

/**
 * Debounces window event listeners with an exclusion check that runs when the event fires, not when
 * the debounced call runs, so an event is judged by the page it happened on.
 */
export function createEventDebouncer(isExcluded: () => boolean) {
  const cancels: (() => void)[] = [];

  return {
    debounceEvent<E>(listener: (event: E) => void, ...[wait, options]: DebounceArguments) {
      const debounced = debounce(listener, wait, options);
      cancels.push(() => debounced.cancel());
      return (event: E) => {
        if (!isExcluded()) {
          debounced(event);
        }
      };
    },
    /** Drops calls that have not run yet, so they cannot be recorded against another page. */
    cancelPendingEvents() {
      cancels.forEach((cancel) => cancel());
    },
  };
}
