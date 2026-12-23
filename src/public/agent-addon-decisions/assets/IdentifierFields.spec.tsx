import { MantineProvider } from '@mantine/core';
import {
  cleanup, fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import { readFileSync } from 'fs';
import {
  afterEach, beforeEach, describe, expect, test, vi,
} from 'vitest';
import type { StudyConfig } from '../../../parser/types';
import IdentifierFields from './IdentifierFields';

const config = JSON.parse(readFileSync('public/agent-addon-decisions/config.json', 'utf8')) as StudyConfig;
const saveIdentifierFields = vi.fn().mockResolvedValue(undefined);
let earlierAnswer: Record<string, string> = {};

vi.mock('../../../store/hooks/useStudyConfig', () => ({ useStudyConfig: () => config }));
vi.mock('../../../store/hooks/useStoredAnswer', () => ({ useStoredAnswer: () => ({ answer: earlierAnswer }) }));
vi.mock('../../../storage/storageEngineHooks', () => ({ useStorageEngine: () => ({ storageEngine: { saveIdentifierFields } }) }));
vi.mock('../../../store/store', () => ({
  useStoreSelector: (selector: (state: { participantId: string }) => unknown) => selector({ participantId: 'p1' }),
}));

type PageProps = Parameters<typeof IdentifierFields>[0];

function renderPage(componentName: 'item29' | 'gift') {
  const setAnswer = vi.fn();
  const { parameters } = config.components[componentName] as unknown as Pick<PageProps, 'parameters'>;
  const props = { parameters, setAnswer, answers: {} } as unknown as PageProps;
  render(<MantineProvider><IdentifierFields {...props} /></MantineProvider>);
  return setAnswer;
}

describe('IdentifierFields', () => {
  beforeEach(() => {
    earlierAnswer = {};
    saveIdentifierFields.mockClear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    });
  });
  afterEach(cleanup);

  test('saves the interview contact in its own record, and only a status in the answer', async () => {
    const setAnswer = renderPage('item29');
    expect(screen.getByText('What is the best email address or other way to reach you for scheduling?')).toBeDefined();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'signal: ada.42' } });
    fireEvent.click(screen.getByText('Save and continue'));

    await waitFor(() => expect(saveIdentifierFields).toHaveBeenCalledWith('p1', { contact: 'signal: ada.42' }, 90, 'interview'));
    expect(setAnswer).toHaveBeenLastCalledWith({ status: true, answers: { identifierSubmitted: 'saved' } });
    expect(JSON.stringify(setAnswer.mock.calls)).not.toContain('ada.42');
  });

  test('keeps the gift card page on its own fields and retention', async () => {
    renderPage('gift');
    const [name, email] = screen.getAllByRole('textbox');
    fireEvent.change(name, { target: { value: 'Ada' } });
    fireEvent.change(email, { target: { value: 'ada@example.edu' } });
    fireEvent.click(screen.getByText('Save and continue'));
    await waitFor(() => expect(saveIdentifierFields).toHaveBeenCalledWith('p1', { name: 'Ada', email: 'ada@example.edu' }, 30, undefined));
  });

  test('stores nothing when skipped', () => {
    const setAnswer = renderPage('item29');
    fireEvent.click(screen.getByText('Skip'));
    expect(saveIdentifierFields).not.toHaveBeenCalled();
    expect(setAnswer).toHaveBeenLastCalledWith({ status: true, answers: { identifierSubmitted: 'skipped' } });
  });

  test('keeps an earlier choice when the participant comes back to the page', () => {
    earlierAnswer = { identifierSubmitted: 'saved' };
    const setAnswer = renderPage('item29');
    expect(setAnswer).toHaveBeenLastCalledWith({ status: true, answers: { identifierSubmitted: 'saved' } });
    // Skipping now would wrongly say that nothing was saved.
    expect(screen.queryByText('Skip')).toBeNull();
  });
});
