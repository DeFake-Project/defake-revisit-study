import { readFileSync } from 'fs';
import { describe, expect, test } from 'vitest';
import type { StudyConfig } from '../../../../parser/types';
import type { EventType, StoredAnswer } from '../../../../store/types';
import { makeParticipant, makeStoredAnswer } from '../../../../tests/utils';
import { computeResponseFlags } from '../responseFlags';

const config = JSON.parse(readFileSync('public/agent-addon-decisions/config.json', 'utf8')) as StudyConfig;

function page(componentName: string, answer: StoredAnswer['answer'] = {}, windowEvents: EventType[] = []) {
  return makeStoredAnswer({
    componentName, answer, windowEvents, startTime: 1, endTime: 2,
  });
}

function flags(...pages: StoredAnswer[]) {
  const answers = Object.fromEntries(pages.map((answer, index) => [`${answer.componentName}_${index}`, answer]));
  return computeResponseFlags(makeParticipant({ answers }), config);
}

const paste = (field: string, length: number): EventType => [1, 'paste', { field, length }];
const hidden: EventType = [1, 'visibility', 'hidden'];
const aiAnswer = (answer: string) => page('check-ai', { 'check-ai': answer });
const recall = (answer: string) => page('check-listing', { 'check-listing': answer });
const contradiction = [
  page('item13', { item13: 'None right now' }),
  page('item17gate', { item17gate: 'Yes' }),
];

describe('computeResponseFlags signals', () => {
  test('strong signals are High on their own', () => {
    expect(flags(aiAnswer('Yes, to choose or write my answers'))).toEqual({ level: 'High', reasons: ['Says AI chose or wrote the answers'] });
    expect(flags(page('item3', {}, [[1, 'honeypot', 'confirm_reviewed']]))).toEqual({ level: 'High', reasons: ['Ticked the hidden checkbox'] });
  });

  test('moderate signals are Medium on their own', () => {
    expect(flags(aiAnswer('Yes, to help word my answers'))).toEqual({ level: 'Medium', reasons: ['Says AI helped with wording'] });
    expect(flags(recall('Editing photos'))).toEqual({ level: 'Medium', reasons: ['Wrong answer on listing check'] });
    expect(flags(page('item9', {}, [paste('item9', 212)]))).toEqual({ level: 'Medium', reasons: ['Pasted 212 characters into item 9'] });
  });

  test('weak signals are Low on their own', () => {
    expect(flags(recall('I do not remember')).level).toBe('Low');
    expect(flags(...contradiction)).toEqual({ level: 'Low', reasons: ['No add-ons now, but says a current add-on has access'] });
    expect(flags(page('item9', {}, [hidden])).level).toBe('Low');
  });

  test('answers that are not signals raise nothing', () => {
    ['No', 'Yes, for translation or accessibility', 'Prefer not to say'].forEach((answer) => {
      expect(flags(aiAnswer(answer)), answer).toEqual({ level: 'None', reasons: [] });
    });
    expect(flags(recall('Finding emails and setting up meetings')).level).toBe('None');
    expect(flags(contradiction[0]).level).toBe('None');
  });

  test('ignores short pastes and pastes outside open-text questions', () => {
    expect(flags(page('item9', {}, [paste('item9', 39)])).level).toBe('None');
    expect(flags(page('item9', {}, [paste('item9', 40)])).level).toBe('Medium');
    expect(flags(page('e4', {}, [paste('e4', 500), paste('', 500)])).level).toBe('None');
  });

  test('counts repeated pastes as one signal', () => {
    expect(flags(
      page('item9', {}, [paste('item9', 50), paste('item9', 212)]),
      page('item15', {}, [paste('item16', 80)]),
    )).toEqual({ level: 'Medium', reasons: ['Pasted 212 characters into item 9, 80 characters into item 16'] });
  });

  test('compares tab leaving with the open-text questions shown', () => {
    // Items 15 and 16 are two open-text questions on one page.
    expect(flags(page('item15', {}, [hidden])).level).toBe('None');
    expect(flags(page('item15', {}, [hidden, hidden]))).toEqual({
      level: 'Low', reasons: ['Left the tab 2 times, with 2 open-text questions shown'],
    });
    expect(flags(page('item15', {}, [hidden]), makeStoredAnswer({ componentName: 'item9' })).level).toBe('None');
    expect(flags(page('e1', { e1: 'No' }, [hidden, hidden])).level).toBe('None');
  });
});

describe('computeResponseFlags levels', () => {
  const moderate = recall('Editing photos');
  const secondModerate = aiAnswer('Yes, to help word my answers');
  const weak = page('item9', {}, [hidden]);

  test('combines signals by the level rules', () => {
    expect(flags(moderate, secondModerate).level).toBe('High');
    expect(flags(moderate, weak, ...contradiction).level).toBe('High');
    expect(flags(moderate, weak).level).toBe('Medium');
    expect(flags(weak, ...contradiction).level).toBe('Medium');
    expect(flags(weak).level).toBe('Low');
  });

  test('handles unfinished participants, screen-outs, and older records', () => {
    expect(flags().level).toBe('None');
    expect(flags(page('e1', { e1: 'No' }), makeStoredAnswer({ componentName: 'check-listing' })).level).toBe('None');
    const older = { ...page('item9', { item9: 'text' }), windowEvents: undefined } as unknown as StoredAnswer;
    expect(flags(older, page('removed-component', { old: 'x' })).level).toBe('None');
  });

  test('does nothing without the config key', () => {
    const { responseFlags: _, ...uiConfig } = config.uiConfig;
    const participant = makeParticipant({ answers: { a_0: aiAnswer('Yes, to choose or write my answers') } });
    expect(computeResponseFlags(participant, { ...config, uiConfig })).toEqual({ level: 'None', reasons: [] });
  });
});
