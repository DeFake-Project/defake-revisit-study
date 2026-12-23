import type { ResponseFlagsConfig, StudyConfig } from '../../../parser/types';
import type { ParticipantData } from '../../../storage/types';
import type { StoredAnswer } from '../../../store/types';
import { componentAnswersAreCorrect } from '../../../utils/componentCorrectness';
import { studyComponentToIndividualComponent } from '../../../utils/handleComponentInheritance';

/*
 * Review flags. For a researcher to look at, never a reason to exclude anyone.
 * The weights and level rules in this file are starting points and have not been validated.
 */

export type ResponseFlagLevel = 'None' | 'Low' | 'Medium' | 'High';
export type ResponseFlags = { level: ResponseFlagLevel; reasons: string[] };

type Weight = 'strong' | 'moderate' | 'weak';
type Signal = { weight: Weight; reason: string };

export const RESPONSE_FLAG_SEVERITY: Record<ResponseFlagLevel, number> = {
  None: 0, Low: 1, Medium: 2, High: 3,
};

const SIGNAL_WEIGHTS = {
  aiChoseAnswers: 'strong',
  honeypot: 'strong',
  paste: 'moderate',
  recallWrong: 'moderate',
  aiHelpedWording: 'moderate',
  recallForgotten: 'weak',
  tabAway: 'weak',
  contradiction: 'weak',
} as const satisfies Record<string, Weight>;

/** Answer to the recall question that is weaker evidence than a wrong one. */
const RECALL_FORGOTTEN_ANSWER = 'I do not remember';

const OPEN_TEXT_TYPES = ['shortText', 'longText'];

function levelFor(signals: Signal[]): ResponseFlagLevel {
  const count = (weight: Weight) => signals.filter((signal) => signal.weight === weight).length;
  const strong = count('strong');
  const moderate = count('moderate');
  const weak = count('weak');

  if (strong >= 1 || moderate >= 2 || (moderate === 1 && weak >= 2)) return 'High';
  if (moderate === 1 || weak >= 2) return 'Medium';
  return weak === 1 ? 'Low' : 'None';
}

function getResponses(componentName: string, config: StudyConfig) {
  const component = config.components?.[componentName];
  return component ? studyComponentToIndividualComponent(component, config).response ?? [] : [];
}

function getOpenTextIds(componentName: string, config: StudyConfig): string[] {
  return getResponses(componentName, config)
    .filter((response) => OPEN_TEXT_TYPES.includes(response.type) && !response.hidden)
    .map((response) => response.id);
}

/** Shows a numbered question as "item 9" and leaves any other id as it is. */
function questionName(responseId: string): string {
  return responseId.replace(/^item(?=\d)/, 'item ');
}

function recallSignal(submitted: StoredAnswer[], componentName: string, config: StudyConfig): Signal | null {
  const recall = submitted.find((answer) => answer.componentName === componentName);
  const component = config.components?.[componentName];
  if (!recall || !component) return null;

  const { correctAnswer, response } = studyComponentToIndividualComponent(component, config);
  if (!correctAnswer?.length || componentAnswersAreCorrect(recall.answer, correctAnswer, response)) return null;

  return Object.values(recall.answer).includes(RECALL_FORGOTTEN_ANSWER)
    ? { weight: SIGNAL_WEIGHTS.recallForgotten, reason: 'Did not remember the listing on listing check' }
    : { weight: SIGNAL_WEIGHTS.recallWrong, reason: 'Wrong answer on listing check' };
}

function aiUseSignal(answerTo: (responseId: string) => unknown, aiUse: NonNullable<ResponseFlagsConfig['aiUse']>): Signal | null {
  const answer = answerTo(aiUse.responseId);
  if (typeof answer !== 'string') return null;
  if (aiUse.strong.includes(answer)) {
    return { weight: SIGNAL_WEIGHTS.aiChoseAnswers, reason: 'Says AI chose or wrote the answers' };
  }
  if (aiUse.moderate.includes(answer)) {
    return { weight: SIGNAL_WEIGHTS.aiHelpedWording, reason: 'Says AI helped with wording' };
  }
  return null;
}

function pasteSignal(events: StoredAnswer['windowEvents'], minChars: number, openTextIds: Set<string>): Signal | null {
  const longestByField = new Map<string, number>();
  events.forEach((event) => {
    if (event[1] !== 'paste') return;
    const { field, length } = event[2];
    if (length >= minChars && openTextIds.has(field)) {
      longestByField.set(field, Math.max(length, longestByField.get(field) ?? 0));
    }
  });
  if (longestByField.size === 0) return null;

  const pastes = [...longestByField].map(([field, length]) => `${length} characters into ${questionName(field)}`);
  return { weight: SIGNAL_WEIGHTS.paste, reason: `Pasted ${pastes.join(', ')}` };
}

function tabAwaySignal(events: StoredAnswer['windowEvents'], openTextShown: number): Signal | null {
  const timesAway = events.filter((event) => event[1] === 'visibility' && event[2] === 'hidden').length;
  if (openTextShown === 0 || timesAway < openTextShown) return null;
  return {
    weight: SIGNAL_WEIGHTS.tabAway,
    reason: `Left the tab ${timesAway} ${timesAway === 1 ? 'time' : 'times'}, with ${openTextShown} open-text ${openTextShown === 1 ? 'question' : 'questions'} shown`,
  };
}

/** Works out one participant's review flag. Handles unfinished participants, screen-outs, and older records. */
export function computeResponseFlags(participant: Pick<ParticipantData, 'answers'>, config: StudyConfig): ResponseFlags {
  const rules = config.uiConfig.responseFlags;
  if (!rules) return { level: 'None', reasons: [] };

  // Pages that were skipped or not reached have no end time.
  const submitted = Object.values(participant.answers ?? {}).filter((answer) => answer.endTime > 0);
  const events = submitted.flatMap((answer) => answer.windowEvents ?? []);
  const openTextShown = submitted.flatMap((answer) => getOpenTextIds(answer.componentName, config));
  const answerTo = (responseId: string) => submitted
    .find((answer) => Object.hasOwn(answer.answer, responseId))?.answer[responseId];

  const signals = [
    rules.aiUse ? aiUseSignal(answerTo, rules.aiUse) : null,
    rules.honeypot && events.some((event) => event[1] === 'honeypot')
      ? { weight: SIGNAL_WEIGHTS.honeypot, reason: 'Ticked the hidden checkbox' }
      : null,
    rules.pasteMinChars !== undefined
      ? pasteSignal(events, rules.pasteMinChars, new Set(Object.keys(config.components).flatMap((name) => getOpenTextIds(name, config))))
      : null,
    rules.recallComponent ? recallSignal(submitted, rules.recallComponent, config) : null,
    rules.tabAway ? tabAwaySignal(events, openTextShown.length) : null,
    ...(rules.contradictions ?? []).map(({ label, all }) => (
      all.length > 0 && all.every(({ responseId, value }) => answerTo(responseId) === value)
        ? { weight: SIGNAL_WEIGHTS.contradiction, reason: label }
        : null
    )),
  ].filter((signal): signal is Signal => signal !== null);

  return { level: levelFor(signals), reasons: signals.map((signal) => signal.reason) };
}
