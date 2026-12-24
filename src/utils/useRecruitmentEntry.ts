import { useEffect, useMemo, useState } from 'react';
import type { RecruitmentEntryConfig } from '../parser/types';
import type { StorageEngine } from '../storage/engines/types';
import {
  resolveRecruitmentEntry, resolveRecruitmentEntryForVisit, type RecruitmentResolution,
} from './recruitmentEntry';

export type RecruitmentEntryState = RecruitmentResolution | { status: 'pending' } | { status: 'error'; error: unknown };

const PENDING = { status: 'pending' } as const;

/**
 * Decides whether this visit may start the study. Nothing about the study may be created, requested or
 * shown until the status is `ok` or `inactive`.
 *
 * The link alone settles almost every visit. Only an incomplete link that names a participant needs a
 * storage read, because a saved participant is a review or a resume. That read never creates a record.
 */
export function useRecruitmentEntry({
  config, searchParams, reviewParticipantId, studyId, storageEngine, attempt,
}: {
  config: RecruitmentEntryConfig | undefined;
  searchParams: URLSearchParams;
  reviewParticipantId: string | undefined;
  studyId: string | null;
  /** Undefined until the study's storage is ready. */
  storageEngine: StorageEngine | undefined;
  /** Changing this repeats a failed read. */
  attempt: number;
}): RecruitmentEntryState {
  const linkEntry = useMemo(() => resolveRecruitmentEntry(config, searchParams), [config, searchParams]);
  const needsParticipant = linkEntry.status === 'incomplete' && !!reviewParticipantId;
  const [checked, setChecked] = useState<{ linkEntry: RecruitmentResolution; attempt: number; entry: RecruitmentEntryState } | null>(null);

  useEffect(() => {
    if (!needsParticipant || !reviewParticipantId || !studyId || !storageEngine) {
      return undefined;
    }
    let cancelled = false;
    const finish = (entry: RecruitmentEntryState) => {
      if (!cancelled) setChecked({ linkEntry, attempt, entry });
    };
    storageEngine.initializeStudyDb(studyId)
      .then(() => storageEngine.getParticipantData(reviewParticipantId))
      .then((participant) => finish(resolveRecruitmentEntryForVisit(config, searchParams, Boolean(participant))))
      .catch((error) => finish({ status: 'error', error }));
    return () => { cancelled = true; };
  }, [attempt, config, linkEntry, needsParticipant, reviewParticipantId, searchParams, storageEngine, studyId]);

  if (!needsParticipant) return linkEntry;
  // A result for an earlier link or attempt says nothing about this one.
  return checked && checked.linkEntry === linkEntry && checked.attempt === attempt ? checked.entry : PENDING;
}
