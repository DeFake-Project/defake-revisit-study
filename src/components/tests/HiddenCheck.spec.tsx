import { cleanup, fireEvent, render } from '@testing-library/react';
import {
  afterEach, describe, expect, test,
} from 'vitest';
import { WindowEventsContext } from '../../store/hooks/useWindowEvents';
import type { EventType } from '../../store/types';
import { HiddenCheck } from '../HiddenCheck';

function renderCheck() {
  const windowEvents = { current: [] as EventType[] };
  const { container } = render(
    <WindowEventsContext.Provider value={windowEvents}><HiddenCheck /></WindowEventsContext.Provider>,
  );
  return { windowEvents, container, input: container.querySelector('input')! };
}

describe('HiddenCheck', () => {
  afterEach(cleanup);

  test('is out of reach for people but present in the page', () => {
    const { container, input } = renderCheck();
    expect(input.type).toBe('checkbox');
    expect(input.name).toBe('confirm_reviewed');
    expect(input.tabIndex).toBe(-1);
    expect(input.autocomplete).toBe('off');
    expect(input.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('[hidden]')).toBeNull();
    expect(container.innerHTML).not.toContain('display: none');
    expect(container.textContent).toBe('I have reviewed this page.');
  });

  test('records an event when ticked, and not when unticked', () => {
    const { windowEvents, input } = renderCheck();
    fireEvent.click(input);
    expect(windowEvents.current).toEqual([[expect.any(Number), 'honeypot', 'confirm_reviewed']]);
    fireEvent.click(input);
    expect(windowEvents.current).toHaveLength(1);
  });
});
