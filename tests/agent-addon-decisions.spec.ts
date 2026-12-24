import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  clickBack, clickNext, currentPage, enter, fillPage, readParticipant, readStorage, walk,
} from './agentAddonDecisions';
import type { Entry } from './agentAddonDecisions';

// Case names (P1 and so on) match public/agent-addon-decisions/GATE-TEST-PLAN.md.

const CONTACT = 'signal zq.77';
const NAME = 'Zelda Quux';
const EMAIL = 'zq@quux.example';

const isListing1 = (name: string) => name.startsWith('listing1-');

async function pasteInto(page: Page, selector: string, text: string) {
  await page.locator(selector).first().evaluate((element, pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', pasted);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
  }, text);
}

async function pathsWithAnyMatching(page: Page, text: string) {
  const storage = await readStorage(page);
  return Object.keys(storage).filter((path) => JSON.stringify(storage[path]).includes(text));
}

test('P1 and P13: item 24 follows a Yes, and is skipped once the answer is changed to No', async ({ page }) => {
  await enter(page, 'RIT');
  const seen = await walk(page, { answers: { item22: 'Yes' }, until: 'check-listing' });
  expect(seen.slice(-2)).toEqual(['item24', 'check-listing']);

  await clickBack(page);
  expect(isListing1(await clickBack(page))).toBe(true);
  await fillPage(page, { item22: 'No' });
  expect(await clickNext(page)).toBe('check-listing');
  await fillPage(page);
  expect(await clickNext(page)).toBe('listing2');
});

test('P2 and P3: No at item 22 goes to the listing check for both cards', async ({ page }) => {
  const cards = new Set<string>();
  // Cards are assigned in balanced pairs, so four participants always include both.
  for (let participant = 0; participant < 4 && cards.size < 2; participant += 1) {
    // eslint-disable-next-line no-await-in-loop
    await enter(page, 'PROLIFIC');
    // eslint-disable-next-line no-await-in-loop
    const seen = await walk(page, { answers: { item22: 'No' }, until: 'listing2' });
    expect(seen.slice(-2)).toEqual(['check-listing', 'listing2']);
    expect(seen).not.toContain('item24');
    cards.add(seen[seen.length - 3]);
  }
  expect([...cards].sort()).toEqual(['listing1-bounded', 'listing1-broad']);
});

test('P4, P5 and P8: Prolific finishes with the AI question, its debrief and no gift card', async ({ page }) => {
  await enter(page, 'PROLIFIC');
  const seen = await walk(page, { answers: { item25: 'Neither of them', item28: 'No' }, until: 'p-complete' });
  expect(seen.slice(-7)).toEqual(['listing2', 'item27', 'item28', 'item30', 'check-ai', 'debrief-p', 'p-complete']);
  expect(seen).not.toContain('gift');
});

(['RIT', 'NORTHEASTERN', 'UTEP'] as const).forEach((campus) => {
  test(`P7 and P9: ${campus} skips the contact and finishes with the gift card`, async ({ page }) => {
    await enter(page, campus);
    const seen = await walk(page, { answers: { item28: 'Yes' }, contact: null, until: 'thank-you' });
    expect(seen.slice(-6)).toEqual(['item29', 'item30', 'check-ai', 'debrief-u', 'gift', 'thank-you']);
  });
});

([['PROLIFIC', 'p-screenout'], ['RIT', 'u-ineligible']] as [Entry, string][]).forEach(([entry, screenOut]) => {
  test(`P10: ${entry} screen-out shows neither new question nor a debrief`, async ({ page }) => {
    await enter(page, entry);
    const seen = await walk(page, { answers: { e3: 'Not sure' }, until: screenOut });
    expect(seen.slice(-2)).toEqual(['e3', screenOut]);
  });
});

test('P12: Back keeps the answers on the page before', async ({ page }) => {
  await enter(page, 'PROLIFIC');
  await walk(page, { answers: { item22: 'Yes' }, until: 'check-ai' });
  expect(await clickBack(page)).toBe('item30');
  await expect(page.locator('main textarea').first()).toHaveValue('typed item30');
});

test('P6: identifiers, typed text and pasted text stay out of the survey answers', async ({ page }) => {
  test.slow(); // Walks the whole survey, so it can pass the 60 second local limit.
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const pasted = 'PASTEDSECRET '.repeat(10);

  await enter(page, 'RIT');
  await walk(page, {
    answers: { item28: 'Yes' },
    contact: [CONTACT],
    gift: [NAME, EMAIL],
    until: 'thank-you',
    onPage: async (name) => {
      if (name === 'item9') {
        const box = page.locator('main textarea');
        await box.fill('');
        await box.pressSequentially('DELETEDSECRET');
        await box.press('ControlOrMeta+a');
        await box.press('Backspace');
        await pasteInto(page, 'main textarea', pasted);
        await box.fill('kept answer');
      }
      if (name === 'item30') {
        await clickBack(page);
        await page.locator('main input').pressSequentially('again');
        await clickNext(page);
        await fillPage(page);
      }
    },
  });
  expect(await currentPage(page)).toBe('thank-you');

  // Answers are written a few seconds after Next.
  await expect.poll(async () => Object.values((await readParticipant(page)).answers)
    .some((answer) => answer.componentName === 'gift' && answer.endTime > 0), { timeout: 15000 }).toBe(true);

  await Promise.all([NAME, EMAIL, CONTACT].map(async (text) => {
    const paths = await pathsWithAnyMatching(page, text);
    expect(paths).toHaveLength(1);
    expect(paths[0]).toContain('/identifiers/');
  }));
  expect(await pathsWithAnyMatching(page, 'DELETEDSECRET')).toEqual([]);
  expect(await pathsWithAnyMatching(page, 'PASTEDSECRET')).toEqual([]);

  const participant = await readParticipant(page);
  const answers = Object.values(participant.answers);
  answers.filter(({ componentName }) => ['u-consent', 'item29', 'gift'].includes(componentName))
    .forEach(({ windowEvents }) => expect(windowEvents).toEqual([]));

  const item9 = answers.find(({ componentName }) => componentName === 'item9');
  expect(item9?.answer.item9).toBe('kept answer');
  expect(item9?.windowEvents.filter(([, type]) => type === 'paste').map(([, , detail]) => detail))
    .toEqual([{ field: 'item9', length: pasted.length }]);

  expect(participant.metadata.ip).toBe('');
  expect(requests.filter((url) => url.includes('ipify'))).toEqual([]);
});
