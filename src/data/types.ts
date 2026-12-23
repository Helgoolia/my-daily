// Data model v1 — see docs/data-model.md for the rules behind it.

export type ISODate = string; // "2026-11-09" — a local calendar day
export type ISODateTime = string; // "2026-11-09T09:48:00.000Z"

export type Task = {
  id: string;
  name: string; // unique, case-insensitive
  hidden: boolean;
  createdAt: ISODateTime;
};

export type Entry = {
  id: string;
  taskId: string;
  date: ISODate;
  minutes: number; // 1:30 = 90; timer sessions keep seconds as a fraction (25 s = 0.4167); manual can be negative (cell typed below its sessions)
  source: 'timer' | 'manual' | 'import';
  importId?: string;
  /** Timer sessions only (since 30 Nov 2026): clock times of the session, kept for v2 (show "10:15–12:40"). Not shown yet. */
  startedAt?: ISODateTime;
  endedAt?: ISODateTime;
};

export type RunningTimer = {
  taskId: string;
  startedAt: ISODateTime;
};

/** key = Monday of the week; value = task ids shown as rows, in order */
export type WeekMembership = Record<ISODate, string[]>;

export type Settings = {
  theme: 'system' | 'light' | 'dark';
  language: 'uk' | 'en';
  sort: 'most-tracked' | 'recent' | 'name';
  sidebarCollapsed?: boolean;
};

export type ImportBatch = {
  id: string;
  at: ISODateTime;
  fileName?: string;
  entryIds: string[];
  createdTaskIds: string[];
  /** [monday, taskId] rows the import added to weeks — removed again by Undo import */
  addedRows?: [ISODate, string][];
};

export type AppData = {
  version: 1;
  tasks: Task[];
  entries: Entry[];
  timer: RunningTimer | null;
  weeks: WeekMembership;
  settings: Settings;
  lastImport: ImportBatch | null;
};

/** First run: Ukrainian for Ukrainian- or Russian-language browsers, English otherwise. Changed later by the UA/EN switch. */
export function browserLanguage(): Settings['language'] {
  const langs = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  return langs.some((l) => /^(uk|ru)\b/i.test(l ?? '')) ? 'uk' : 'en';
}

export const emptyData = (): AppData => ({
  version: 1,
  tasks: [],
  entries: [],
  timer: null,
  weeks: {},
  settings: { theme: 'system', language: browserLanguage(), sort: 'most-tracked' },
  lastImport: null,
});
