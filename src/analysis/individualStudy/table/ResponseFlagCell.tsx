import { Group, Stack, Tooltip } from '@mantine/core';
import { IconFlag, IconFlagFilled, IconMinus } from '@tabler/icons-react';
import { MRT_ColumnDef as MrtColumnDef } from 'mantine-react-table';
import { StudyConfig } from '../../../parser/types';
import { ParticipantDataWithStatus } from '../../../storage/types';
import {
  computeResponseFlags, RESPONSE_FLAG_SEVERITY, ResponseFlagLevel, ResponseFlags,
} from './responseFlags';

const FLAG_ICONS: Record<ResponseFlagLevel, { Icon: typeof IconFlag; color: string }> = {
  High: { Icon: IconFlagFilled, color: 'var(--mantine-color-red-7)' },
  Medium: { Icon: IconFlag, color: 'var(--mantine-color-orange-6)' },
  Low: { Icon: IconFlag, color: 'var(--mantine-color-gray-6)' },
  None: { Icon: IconMinus, color: 'var(--mantine-color-gray-4)' },
};

function FlagIcon({ level, label }: { level: ResponseFlagLevel; label: string }) {
  const { Icon, color } = FLAG_ICONS[level];
  return <Icon size={20} color={color} role="img" aria-label={label} />;
}

export function ResponseFlagCell({ flags }: { flags: ResponseFlags }) {
  const label = [flags.level, ...flags.reasons].map((part) => `${part}.`).join(' ');

  return (
    <Group justify="center" w="100%">
      <Tooltip label={label} multiline maw={320}>
        <span><FlagIcon level={flags.level} label={label} /></span>
      </Tooltip>
    </Group>
  );
}

export function ResponseFlagHeader() {
  return (
    <Tooltip
      label={(
        <Stack gap={4}>
          {(['High', 'Medium', 'Low', 'None'] as const).map((level) => (
            <Group key={level} gap={6}>
              <FlagIcon level={level} label="" />
              {level}
            </Group>
          ))}
          For review only. Not a reason to exclude.
        </Stack>
      )}
    >
      <span><IconFlag size={14} role="img" aria-label="Review flag. For review only. Not a reason to exclude." /></span>
    </Tooltip>
  );
}

/** The review flag column. It sorts by severity and cannot filter participants. */
export function responseFlagColumn(studyConfig: StudyConfig): MrtColumnDef<ParticipantDataWithStatus> {
  return {
    id: 'responseFlag',
    accessorFn: (row) => RESPONSE_FLAG_SEVERITY[computeResponseFlags(row, studyConfig).level],
    header: 'Review flag',
    Header: ResponseFlagHeader,
    size: 72, // the narrowest that fits the header icon beside the sort arrow
    sortingFn: 'basic',
    enableColumnFilter: false,
    enableGlobalFilter: false,
    enableColumnActions: false,
    Cell: ({ row }: { row: { original: ParticipantDataWithStatus } }) => <ResponseFlagCell flags={computeResponseFlags(row.original, studyConfig)} />,
  };
}
