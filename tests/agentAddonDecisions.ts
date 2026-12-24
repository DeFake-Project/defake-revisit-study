/* eslint-disable no-await-in-loop */
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export type Entry = 'PROLIFIC' | 'RIT' | 'NORTHEASTERN' | 'UTEP';
export type Answers = Record<string, string>;

const STUDY = '/agent-addon-decisions';
const FIRST_OPTION = '*first*';

/** Answers that lead through the whole survey. Any other choice question gets its first option. */
const DEFAULT_ANSWERS: Answers = {
  consentAgree: 'I agree.',
  e1: 'Yes',
  e3: 'Yes',
  item28: 'No',
  'check-listing': 'Finding emails and setting up meetings',
  'check-ai': 'No',
  ack: 'Continue',
};

/** Starts a survey, and keeps the page from leaving for Prolific. */
export async function enter(page: Page, entry: Entry) {
  await page.route(/prolific\.com/, (route) => route.fulfill({ body: 'prolific' }));
  await page.goto(entry === 'PROLIFIC' ? `${STUDY}?PROLIFIC_PID=walk-${Date.now()}` : `${STUDY}?arm=${entry}`);
}

/** Names the page on screen, using the component ids from the study config. */
export async function currentPage(page: Page): Promise<string> {
  return page.evaluate(() => {
    const ids = [...document.querySelectorAll('[data-question-id]')].map((el) => el.getAttribute('data-question-id') ?? '');
    const text = document.querySelector('main')?.textContent ?? '';
    const byText = (pairs: [string, string][]) => pairs.find(([needle]) => text.includes(needle))?.[1];

    if (ids[0] === 'consentAgree') {
      return byText([['screening questions', 'p-screener-consent'], ['consent — main survey', 'p-main-consent'], ['consent — survey', 'u-consent']]) ?? '';
    }
    if (ids[0] === 'ack') {
      return byText([
        ['Returning to Prolific', 'p-complete'],
        ['$10 e-gift card', 'debrief-u'],
        ['About this study', 'debrief-p'],
        ['You are being returned to Prolific', 'p-return'],
        ['You did not agree to the consent page', 'u-declined'],
        ['Thanks for your interest', 'u-ineligible'],
        ['You have completed this study and will be paid', 'p-screenout'],
        ['You are done', 'thank-you'],
      ]) ?? '';
    }
    if (ids[0] === 'item22') {
      return text.includes('Access your mailbox and calendar so InboxLane can help you') ? 'listing1-broad' : 'listing1-bounded';
    }
    if (ids[0] === 'item25') return 'listing2';
    if (ids[0] === 'e1-intro') return 'e1';
    if (ids[0] === 'e2') return 'e3';
    if (ids.length > 0) return ids[0];
    return byText([
      ['This study is about', 'intro'],
      ['Where should we send your $10 gift card?', 'gift'],
      ['way to reach you for scheduling?', 'item29'],
      ['You can close this page.', 'end'],
    ]) ?? '';
  }).catch(() => '');
}

export async function waitForPage(page: Page, matches: (name: string) => boolean) {
  let name = '';
  await expect.poll(async () => {
    name = await currentPage(page);
    return name !== '' && matches(name);
  }, { timeout: 15000, intervals: [30], message: 'waiting for the next survey page' }).toBe(true);
  return name;
}

/** Fills every question on the page. */
export async function fillPage(page: Page, answers: Answers = {}) {
  const wanted = { ...DEFAULT_ANSWERS, ...answers };
  const questions = await page.locator('[data-question-id]').all();
  for (const question of questions) {
    const id = await question.getAttribute('data-question-id') ?? '';
    const answer = wanted[id] ?? FIRST_OPTION;
    const choices = question.getByRole('radio').or(question.getByRole('checkbox'));
    const text = question.locator('textarea, input[type="text"]:not([placeholder="Other"])');
    if (id !== 'gdprConsent' && await choices.count() > 0) {
      await (answer === FIRST_OPTION ? choices.first() : question.getByLabel(answer, { exact: true })).check();
    } else if (await text.count() > 0) {
      await text.first().fill(wanted[id] ?? `typed ${id}`);
    }
  }
}

export async function clickNext(page: Page) {
  const from = await currentPage(page);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  return waitForPage(page, (name) => name !== from);
}

export async function clickBack(page: Page) {
  const from = await currentPage(page);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  return waitForPage(page, (name) => name !== from);
}

/** Answers the contact or gift-card page. Pass null to skip it. */
export async function fillIdentifiers(page: Page, values: string[] | null) {
  if (values === null) {
    await page.getByRole('button', { name: /^Skip/ }).click();
    return;
  }
  const boxes = page.locator('main input');
  for (const [index, value] of values.entries()) {
    await boxes.nth(index).pressSequentially(value);
  }
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByText('Saved. This is stored separately')).toBeVisible();
}

export type Walk = {
  answers?: Answers;
  contact?: string[] | null;
  gift?: string[] | null;
  /** Stop on arriving at this page. */
  until?: string | ((name: string) => boolean);
  /** Runs on each page before Next. */
  onPage?: (name: string) => Promise<void>;
};

/** Clicks through from the current page and returns every page seen, in order. */
export async function walk(page: Page, {
  answers, contact = null, gift = null, until = 'end', onPage,
}: Walk = {}) {
  const stop = typeof until === 'string' ? (name: string) => name === until : until;
  const seen = [await waitForPage(page, () => true)];
  while (!stop(seen[seen.length - 1])) {
    const name = seen[seen.length - 1];
    if (name === 'end') {
      throw new Error(`Reached the end without stopping. Saw: ${seen.join(' > ')}`);
    }
    if (name === 'item29') await fillIdentifiers(page, contact);
    else if (name === 'gift') await fillIdentifiers(page, gift);
    else await fillPage(page, answers);
    await onPage?.(name);
    seen.push(await clickNext(page));
  }
  return seen;
}

/** Everything the localStorage engine has stored, keyed by path. */
export async function readStorage(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('revisit');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const store = request.result.transaction('keyvaluepairs', 'readonly').objectStore('keyvaluepairs');
      const keys = store.getAllKeys();
      const values = store.getAll();
      store.transaction.oncomplete = () => {
        request.result.close();
        resolve(Object.fromEntries(keys.result.map((key, index) => [String(key), values.result[index]])));
      };
    };
  }));
}

export type StoredPage = { componentName: string; endTime: number; answer: Record<string, unknown>; windowEvents: [number, string, unknown][] };

export async function readParticipant(page: Page) {
  const storage = await readStorage(page);
  const key = Object.keys(storage).find((path) => path.includes('/participants/') && path.endsWith('_participantData'));
  return storage[key ?? ''] as { participantId: string; metadata: { ip: string; userAgent: string }; answers: Record<string, StoredPage> };
}
