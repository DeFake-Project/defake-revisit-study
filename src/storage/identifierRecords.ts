import { IdentifierCollectionConfig, IdentifierFieldConfig } from '../parser/types';

export type IdentifierFieldKey = IdentifierFieldConfig['key'];

/** Each kind is stored as its own record, because each has its own deletion date. */
export const IDENTIFIER_KINDS = ['gift', 'interview'] as const;
export type IdentifierKind = (typeof IDENTIFIER_KINDS)[number];

export interface IdentifierRecord {
  participantId: string;
  /** Absent on gift-card records saved before interview contacts were added. */
  kind?: IdentifierKind;
  savedAt: number;
  deleteAfter: number;
  fields: Partial<Record<IdentifierFieldKey, string>>;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Gift-card records keep the original path, so existing ones still load. */
export function identifierRecordPath(participantId: string, kind: IdentifierKind = 'gift'): string {
  return kind === 'gift' ? `identifiers/${participantId}` : `identifiers/${participantId}_${kind}`;
}

export function identifierKindLabel(kind: IdentifierKind = 'gift'): string {
  return kind === 'gift' ? 'Gift card' : 'Interview contact';
}

export function identifierRetentionDays(
  config: IdentifierCollectionConfig,
  kind: IdentifierKind = 'gift',
): number {
  return kind === 'interview' ? config.interviewRetentionDays ?? config.retentionDays : config.retentionDays;
}

export function isIdentifierRecord(value: unknown): value is IdentifierRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Partial<IdentifierRecord>;
  return typeof record.participantId === 'string'
    && typeof record.savedAt === 'number'
    && typeof record.deleteAfter === 'number'
    && !!record.fields
    && typeof record.fields === 'object';
}

export function mergeIdentifierFields(
  existing: IdentifierRecord | null,
  participantId: string,
  fields: Partial<Record<IdentifierFieldKey, string>>,
  retentionDays: number,
  now: number,
  kind: IdentifierKind = 'gift',
): IdentifierRecord {
  const nextFields: Partial<Record<IdentifierFieldKey, string>> = { ...(existing?.fields ?? {}) };
  (Object.entries(fields) as [IdentifierFieldKey, string | undefined][]).forEach(([key, fieldValue]) => {
    const trimmed = fieldValue?.trim() ?? '';
    if (trimmed) {
      nextFields[key] = trimmed;
    }
  });

  return {
    participantId,
    kind,
    savedAt: existing?.savedAt ?? now,
    deleteAfter: now + retentionDays * MS_PER_DAY,
    fields: nextFields,
  };
}

export function isIdentifierRecordDue(record: IdentifierRecord, now: number): boolean {
  return record.deleteAfter <= now;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function identifierRecordsToCsv(
  records: IdentifierRecord[],
  fields: IdentifierFieldConfig[],
): string {
  const headers = ['participantId', 'type', 'savedAt', 'deleteAfter', ...fields.map((field) => field.key)];
  const lines = records.map((record) => [
    record.participantId,
    record.kind ?? 'gift',
    new Date(record.savedAt).toISOString(),
    new Date(record.deleteAfter).toISOString(),
    ...fields.map((field) => record.fields[field.key] ?? ''),
  ].map(csvCell).join(','));

  return [headers.join(','), ...lines].join('\n');
}

export function identifierTabLabel(config: IdentifierCollectionConfig | undefined): string {
  return config?.tabLabel?.trim() || 'Identifier info';
}
