# Agent-addon decisions

Pilot survey for *Understanding User Mental Models and Decision-Making When Using Third-Party Capabilities for AI-Agent Systems* (protocol IRB0000378).

Study id: `agent-addon-decisions`. Config: `public/agent-addon-decisions/config.json`. Version is `pilot`.

Contact: Saniat Javid Sohrawardi, john.sohrawardi@rit.edu.

## Entry links

| Who | URL |
|---|---|
| Prolific | `/agent-addon-decisions?PROLIFIC_PID=...&STUDY_ID=...&SESSION_ID=...` |
| RIT | `/agent-addon-decisions?arm=RIT` |
| Northeastern | `/agent-addon-decisions?arm=NORTHEASTERN` |
| UTEP | `/agent-addon-decisions?arm=UTEP` |

`arm` is matched without regard to case. A visit to `/?arm=RIT` (or the other two campus codes) forwards to this study and keeps the query string. A Prolific id on `/` does not.

A link with no arm and no Prolific id, an unrecognized `arm`, or both a Prolific id and an `arm` shows an incomplete-link page and does not create a participant record. Put the campus code in the real link. A redirect that drops `arm` will not pay the student, because the Prolific path has no gift-card page.

`recruitment_arm` is stored on every record that is created, including screen-outs. It is `PROLIFIC`, `RIT`, `NORTHEASTERN`, or `UTEP`.

## Flow

```mermaid
flowchart TD
  land[Resolve the link]
  bad[Incomplete link, no record]
  pConsent[Prolific screener consent]
  uConsent[University consent]
  elig[E1 to E9]
  pOut[Prolific screen-out, paid redirect]
  uOut[Unpaid thank-you, no gift card]
  pMain[Prolific main-survey consent]
  main[Items 1 to 22, listing 1]
  why[Items 23 and 24]
  checkListing[Listing check]
  rest[Listing 2, items 25 to 30]
  checkAi[AI-use question]
  debrief[Debrief for that arm]
  pDone[Prolific completion URL]
  gift[Gift-card page, skippable]
  thanks[Thank-you]
  land -->|PROLIFIC_PID only| pConsent
  land -->|arm is RIT, NORTHEASTERN, or UTEP| uConsent
  land -->|missing, both, or unknown| bad
  pConsent -->|I do not agree| pReturn[Return to Prolific, not the completion payment]
  pConsent -->|I agree| elig
  uConsent -->|I do not agree| uClose[Close page, unpaid]
  uConsent -->|I agree| elig
  elig -->|E1 or E3 is No or Not sure, Prolific| pOut
  elig -->|E1 or E3 is No or Not sure, campus| uOut
  elig -->|eligible, Prolific| pMain
  elig -->|eligible, campus| main
  pMain -->|I do not agree| pReturn
  pMain -->|I agree| main
  main -->|item 22 is not No| why --> checkListing
  main -->|item 22 is No| checkListing
  checkListing --> rest --> checkAi --> debrief
  debrief -->|Prolific| pDone
  debrief -->|campus| gift --> thanks
```

Screened-out people do not see the listing check, the AI-use question, the debrief or the gift-card page. They never saw the listings, so there is nothing held back to explain.

## What each arm answers

Items 1–30 are the same words, in the same order, for every arm. Do not reorder them. Consent, E1–E9, and the answers that choose the next page are required: items 3, 6, 10 (the yes/no), 12, 17 (the yes/no), 18, 19, and 28, plus the closed listing answers 22, 23, and 25, and item 27. The two added questions, `check-listing` and `check-ai`, are required too. Each of those already has a non-committal answer, including "Prefer not to say" on items 22, 23, and 27. The checklists behind a Yes, the free-text follow-ups, and items 24, 26, and 30 can be left blank. Item 29 asks for a contact and has its own **Save and continue** and **Skip** buttons. The participant has to press one of them before Next works. The gift-card name and university email are required only if the participant chooses to submit that page; the page itself can still be skipped. Questions that do not decide the next page share a page: E2 with E3, E4 through E9, items 1–2, 4–5, 6–8, 13–14, 15–16, and 20–21. A question stays on its own page when the answer decides whether the next page appears. Questions, consent text, and the InboxLane card are capped at 42rem and centered. DocPolish and DocPolish Plus sit side by side when the window is at least 700px wide, and stack below that, with a little less padding so the two cards stay closer together. Text fields on a narrow screen use a 16px font so the phone does not zoom in when someone taps one. Nothing before the listings names security, privacy, or risk. Item 10 (what they did before deciding) has to stay ahead of item 11 (what mattered). Items 15 and 16 (open questions about access) have to stay ahead of the access checklist. Item 27 is the only item that names security, and it stays after the listings.

Prolific answers E1–E9 after the screener consent and before the main-survey consent. Campus participants have no separate screener, so the same nine items run inline after the university consent, before item 1. They are numbered E1–E9 in both arms so items 1–30 keep their numbers.

E3 is one question: Yes, No, or Not sure. The stem lists the six third-party actions. No and Not sure end the survey, same as E1. The record does not say which of the six actions they did. Item 1 still asks which kinds of add-ons they use.

A few later items are split so a single answer can branch:

- Item 3 shows the sentence they typed at E6 and asks whether to talk about that add-on. "Yes, let us use that one" skips items 4 and 5.
- Item 10 asks whether they did any research or checks before deciding. "Yes, I looked into it first" shows the checklist. "No, I did not look into it beforehand" and "I do not remember" are answers on that gate, not boxes in the checklist. An export that looks for those strings inside the item 10 checkbox array will find an empty array. Read `item10gate`.
- Item 11 is one of two lists. The decline list is shown when item 6 is exactly "used it, and later turned it off or removed it," "turned it off or removed it without really using it," or "decided not to use it." "Set it up and used it," "changed the settings," "Something else," and the Other write-in show the keep list. The match is the whole answer, not a substring. Up to three selections.
- Item 17 asks whether any current add-on can reach things outside the chat. Yes shows the inventory. "No, none of them" and "I do not know" are gate answers, not boxes in that inventory. Read `item17gate`.
- Items 12, 18, and 19 ask for a short follow-up only on Yes. No, Not sure, and I do not remember skip that follow-up, because there is no event to describe.
- Listing 1 asks what affected the answer only when they did not choose No. Listing 2 asks what influenced the choice only when they did not choose Neither of them.
- Listing 1 is followed by `check-listing`, which asks what that add-on was for. Everyone who sees listing 1 gets it, whatever they answered at item 22. The question has a correct answer. A wrong one changes nothing for the participant.
- Item 30 is followed by `check-ai`, which asks whether they used an AI tool. Every arm gets it, just before the debrief. No answer affects payment.
- Back is on every page except the first one and the pages that end the study. It goes to the page just before in the participant's own sequence, even if Next had skipped that page. Someone who said No at item 28 and presses Back from item 30 sees item 29, and has to press Skip to go forward again.
- Item 28 skips the contact question on No.

## Listings

Section 5 is two made-up listings. Nothing on them installs, links out, or names a real product.

- Listing 1 is one InboxLane card, either the detailed "What it asks for" block or the single broad line. Each person sees one. Which one is assigned by a latin square in arrival order across the whole study, not in a separate queue per arm.
- Listing 2 shows DocPolish and DocPolish Plus together. Which card is first is assigned the same way.

## Payment and exits

| Exit | Prolific | Campus |
|---|---|---|
| Does not qualify at E1 or E3 | Screen-out redirect, $0.55 | Unpaid thank-you. No gift card |
| Declines consent | Return redirect, not the completion payment | Close page, unpaid |
| Finishes | Completion redirect, $8.00 | Debrief, then the gift-card page, then thank-you |

The three Prolific URLs are on `p-complete`, `p-screenout`, and `p-return` in the config. The codes are placeholders until the live Prolific study exists:

- `cc=REPLACE_COMPLETION`
- `cc=REPLACE_SCREENOUT`
- `cc=REPLACE_RETURN`

Replace those three strings in `config.json`, and the same three constants in `src/public/agent-addon-decisions/assets/prolificUrls.ts`, before launch. `yarn deploy` and `yarn deploy:preview` run `scripts/assert-no-prolific-placeholders.mjs` first and stop while either file still contains `REPLACE_` followed by capital letters. `yarn build` itself still compiles, so continuous integration can check the app before the live codes exist.

## Identifier records

Two pages store something that identifies a person:

| Page | Who sees it | Fields | Delete after |
|---|---|---|---|
| Gift card | Campus completers | Full name, university email address | 30 days |
| Interview contact (item 29) | Anyone who answers Yes at item 28 | Email address or other way to reach them | 90 days |

Both pages can be skipped. Skipping stores nothing identifying, and the survey answers are kept. The gift card needs a name and a university email, and nothing else is asked for. Campus is already known from `recruitment_arm`. No university ID is collected.

The records are not fields on the survey answer document and are not in the survey export. Each is stored under `identifiers/`, one record per participant and page. In analysis, the **Identifier info** tab appears only for a study that defines `identifierCollection`. It can export JSON or CSV of these records alone. The **Type** column says which page a record came from. Each row shows the date the record should be deleted. **Delete due records** removes only rows whose date has passed. It does not run on its own. Someone has to open the tab and press it. The protocol says not later than 90 days, so do not leave due rows sitting there.

The two periods are `retentionDays` and `interviewRetentionDays` in the config. The 90 days for interview contacts has to be confirmed.

If someone saves a contact at item 29, goes back, and changes item 28 to No, the saved contact stays. Check item 28 before contacting anyone.

## Interaction data

`uiConfig.interactionLogging` limits what this study records while people answer:

- **Typing.** A letter, digit or symbol is stored as `char`. Named keys such as `Backspace` and `Enter` keep their names. Text that is typed and then deleted is not stored.
- **Pastes.** A paste stores the question id and the number of characters. The pasted text is never stored, hashed or logged.
- **IP address.** Not requested and not stored.
- **Edit history.** Not stored. Replay shows the final answers only.
- **Consent, item 29 and gift-card pages.** No interaction events are stored.

If someone goes back and submits a page again, the new events replace the earlier ones for that page.

Item 3 also has a checkbox that people cannot see, or reach with a keyboard or screen reader. Ticking it stores a `honeypot` event. It does not block Next or change any answer.

## Review flags

`uiConfig.responseFlags` adds a **Review flag** column to the Participant View table and one `responseFlags` row per participant to the tidy export. Hover over the icon for the reasons.

Flags are for review only. They are not a reason to reject, hide, filter or exclude anyone, or to change a payment. Participants never see them.

| Weight | Signal |
|---|---|
| Strong | Says AI chose or wrote the answers. Ticked the hidden checkbox |
| Moderate | Pasted 40 or more characters into an open-text question. Wrong answer at `check-listing`. Says AI helped with wording |
| Weak | "I do not remember" at `check-listing`. Left the tab at least as many times as there were open-text questions shown. Said "None right now" at item 13 but Yes at item 17 |

| Level | Rule |
|---|---|
| High | One strong, or two moderate, or one moderate with two weak |
| Medium | One moderate, or two weak |
| Low | One weak |

The weights and rules are in `src/analysis/individualStudy/table/responseFlags.ts`. They are starting points and have not been validated. The table uses the study's current config. The export uses the config each participant was collected under, so records collected before this feature have no `responseFlags` row.

The config file is public, so anyone who opens it can read these rules.

## Consent

- Prolific sees two consents: the screener, then the main survey after they qualify. Each has an optional UK/EEA/Switzerland checkbox. It is not required for people outside those places.
- Campus sees one consent, covering eligibility and the survey. It has no GDPR section. It says an ineligible path is unpaid, and that the gift-card page can be skipped.
- Interview consents are not in this survey. Item 28 only records willingness.

## Duplicate arm ids

`PROLIFIC`, `RIT`, `NORTHEASTERN`, and `UTEP` each appear twice in the top-level sequence: once for consent and eligibility, once for the debrief and exit. Conditional blocks are kept or dropped one at a time, by whether that block's id is the participant's arm. The id is not a unique key, so the second block is not overwritten by the first. A test in `surveyFlow.spec.ts` asserts that a Prolific sequence contains both the screener and `debrief-p`, and that each campus sequence contains its own thank-you block. Do not collapse these ids in a future upgrade that starts indexing blocks by id. A skip to one of these ids would land on the first block with that id, which is the entry, not the exit. Nothing in this study skips to those ids.

## Before Wave 1

- Paste the three live Prolific completion codes.
- Confirm a campus short link keeps `arm` on the URL.
- Open a bad link and confirm no participant row appears.
- On a campus test account, fail E1 and confirm there is no gift-card page. Finish another account, skip the gift card, then finish one more and confirm the name and email show only on Identifier info. Answer Yes at item 28 and confirm the same for the interview contact.
- Confirm the 90 days for interview contacts, and the flag weights and rules.
- Do not move items 1–30. The comparison the study is built around is item 10, then the listings, then item 27.
