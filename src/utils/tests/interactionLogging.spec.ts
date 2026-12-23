import {
  afterEach, beforeEach, describe, expect, test, vi,
} from 'vitest';
import { makeStudyConfig } from '../../tests/utils';
import {
  createEventDebouncer, isLoggingExcluded, maskKey, pasteEvent,
} from '../interactionLogging';

function paste(target: EventTarget | null, text: string) {
  return { target, clipboardData: { getData: () => text } as unknown as DataTransfer };
}

describe('maskKey', () => {
  test.each(['a', 'Z', '7', ' ', '@', 'é', '字', '😀', 'لا'])('hides the character key %s', (key) => {
    expect(maskKey(key)).toBe('char');
  });

  test.each(['Backspace', 'Enter', 'Tab', 'Control', 'ArrowLeft', 'F1', 'Dead'])('keeps the named key %s', (key) => {
    expect(maskKey(key)).toBe(key);
  });

  test('handles autofill events that carry no key', () => {
    expect(maskKey(undefined)).toBe('');
  });
});

describe('isLoggingExcluded', () => {
  test('is true only for listed components', () => {
    const config = makeStudyConfig();
    expect(isLoggingExcluded('consent', config)).toBe(false);

    config.uiConfig = { ...config.uiConfig, interactionLogging: { excludeComponents: ['consent'] } };
    expect(isLoggingExcluded('consent', config)).toBe(true);
    expect(isLoggingExcluded('item1', config)).toBe(false);
  });
});

describe('pasteEvent', () => {
  test('stores the field id and length, and never the text', () => {
    document.body.innerHTML = '<div data-question-id="item9"><p><textarea></textarea></p></div>';
    const event = pasteEvent(paste(document.querySelector('textarea'), 'secret words'), 5);

    expect(event).toEqual([5, 'paste', { field: 'item9', length: 12 }]);
    expect(JSON.stringify(event)).not.toContain('secret');
  });

  test('uses an empty field outside a question', () => {
    document.body.innerHTML = '<input>';
    expect(pasteEvent(paste(document.querySelector('input'), 'abc'), 5)).toEqual([5, 'paste', { field: '', length: 3 }]);
    expect(pasteEvent({ target: null, clipboardData: null }, 5)).toEqual([5, 'paste', { field: '', length: 0 }]);
  });
});

describe('createEventDebouncer', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  test('judges an event by the page it fired on, not the page when the debounce ends', () => {
    let excluded = true;
    const listener = vi.fn();
    const { debounceEvent } = createEventDebouncer(() => excluded);
    const onEvent = debounceEvent(listener, 100, { maxWait: 100 });

    onEvent('typed on an excluded page');
    excluded = false;
    vi.advanceTimersByTime(200);
    expect(listener).not.toHaveBeenCalled();

    onEvent('typed on a logged page');
    vi.advanceTimersByTime(200);
    expect(listener).toHaveBeenCalledExactlyOnceWith('typed on a logged page');
  });

  test('drops pending calls when asked', () => {
    const listener = vi.fn();
    const { debounceEvent, cancelPendingEvents } = createEventDebouncer(() => false);
    debounceEvent(listener, 100, { maxWait: 100 })('late');
    cancelPendingEvents();
    vi.advanceTimersByTime(200);
    expect(listener).not.toHaveBeenCalled();
  });
});
