import { describe, expect, it } from 'vitest';
import { addTaskToWeek, deleteTask, hideTask, removeFromWeek, renameTask, setDayMinutes, startTimer, stopTimer, startWeek, timerInWeek, weekRows } from './actions';
import { exportCsv } from '../lib/csv';
import { formatMinutes } from '../lib/time';
import { minutesFor } from '../lib/totals';
import { emptyData } from './types';

const at = (h: number, m = 0) => new Date(2026, 10, 20, h, m);

describe('timer', () => {
  it('records one entry for the start day when stopped', () => {
    let { data, taskId } = addTaskToWeek(emptyData(), 'Site Portfolio', at(9));
    data = startTimer(data, taskId!, at(9));
    data = stopTimer(data, at(10, 30));
    expect(data.timer).toBeNull();
    expect(data.entries).toMatchObject([{ taskId, date: '2026-11-20', minutes: 90, source: 'timer' }]);
  });

  it('keeps the clock times of the session (for v2)', () => {
    let { data, taskId } = addTaskToWeek(emptyData(), 'A', at(9));
    data = stopTimer(startTimer(data, taskId!, at(10, 15)), at(12, 40));
    expect(data.entries[0]).toMatchObject({ startedAt: at(10, 15).toISOString(), endedAt: at(12, 40).toISOString() });
  });

  it('keeps short sessions so they add up', () => {
    let { data, taskId } = addTaskToWeek(emptyData(), 'A', at(9));
    for (let i = 0; i < 4; i++) {
      const start = new Date(2026, 10, 20, 9, i, 0);
      data = stopTimer(startTimer(data, taskId!, start), new Date(start.getTime() + 30_000));
    }
    const total = data.entries.reduce((s, e) => s + e.minutes, 0);
    expect(total).toBeCloseTo(2);
  });

  it('switching stops the previous task first', () => {
    let d = emptyData();
    const a = addTaskToWeek(d, 'A', at(9));
    const b = addTaskToWeek(a.data, 'B', at(9));
    d = startTimer(b.data, a.taskId!, at(9));
    d = startTimer(d, b.taskId!, at(9, 45));
    expect(d.timer?.taskId).toBe(b.taskId);
    expect(d.entries).toMatchObject([{ taskId: a.taskId, minutes: 45 }]);
  });
});

describe('add task', () => {
  it('reuses an exact name match instead of creating a duplicate', () => {
    const first = addTaskToWeek(emptyData(), 'Job', at(9));
    const again = addTaskToWeek(first.data, '  job ', at(10));
    expect(again.taskId).toBe(first.taskId);
    expect(again.data.tasks).toHaveLength(1);
  });

  it('puts the task into the current week', () => {
    const { data, taskId } = addTaskToWeek(emptyData(), 'Job', at(9));
    expect(data.weeks['2026-11-16']).toEqual([taskId]);
  });
});

describe('task actions', () => {
  const setup = () => {
    let { data, taskId: a } = addTaskToWeek(emptyData(), 'Site Portfolio', at(9));
    const b = addTaskToWeek(data, 'Job', at(9));
    data = b.data;
    data = { ...data, entries: [
      { id: 'e1', taskId: a!, date: '2026-11-20', minutes: 135, source: 'manual' },
      { id: 'e2', taskId: a!, date: '2026-11-09', minutes: 600, source: 'manual' },
    ] };
    return { data, a: a!, b: b.taskId! };
  };

  it('remove from week deletes only this week’s time', () => {
    const { data, a } = setup();
    const next = removeFromWeek(data, a, at(12));
    expect(next.entries.map((e) => e.id)).toEqual(['e2']);
    expect(next.weeks['2026-11-16']).not.toContain(a);
    expect(next.tasks).toHaveLength(2);
  });

  it('delete removes the task, all its time and stops its timer', () => {
    const { data, a } = setup();
    const next = deleteTask(startTimer(data, a, at(10)), a);
    expect(next.tasks.map((t) => t.name)).toEqual(['Job']);
    expect(next.entries).toHaveLength(0);
    expect(next.timer).toBeNull();
  });

  it('hide keeps time; a task without time this week leaves the week', () => {
    const { data, a, b } = setup();
    const withTime = hideTask(data, a, at(12));
    expect(withTime.weeks['2026-11-16']).toContain(a);
    expect(withTime.entries).toHaveLength(2);
    const noTime = hideTask(data, b, at(12));
    expect(noTime.weeks['2026-11-16']).not.toContain(b);
    expect(noTime.tasks.find((t) => t.id === b)?.hidden).toBe(true);
  });

  it('rename refuses an existing name (any case) and empty names', () => {
    const { data, a } = setup();
    expect(renameTask(data, a, ' job ')).toMatchObject({ ok: false, reason: 'exists', existingName: 'Job' });
    expect(renameTask(data, a, '  ')).toMatchObject({ ok: false, reason: 'empty' });
    const ok = renameTask(data, a, 'Portfolio website');
    expect(ok.ok && ok.data.tasks[0].name).toBe('Portfolio website');
  });
});

describe('setDayMinutes (edit a cell)', () => {
  const DAY = '2026-11-20';
  const total = (d: ReturnType<typeof emptyData>, id: string) => minutesFor(d.entries, id, DAY);
  /** 9:00–10:00 and 11:00–11:30 */
  const tracked = () => {
    const added = addTaskToWeek(emptyData(), 'A', at(9));
    const id = added.taskId!;
    let data = stopTimer(startTimer(added.data, id, at(9)), at(10));
    data = stopTimer(startTimer(data, id, at(11)), at(11, 30));
    return { data, id };
  };

  it('more than the sessions: they stay, the difference is one manual entry', () => {
    const { data, id } = tracked();
    const next = setDayMinutes(data, id, DAY, 105);
    expect(next.entries).toMatchObject([...data.entries, { taskId: id, date: DAY, minutes: 15, source: 'manual' }]);
    expect(total(next, id)).toBe(105);
  });

  it('less than the sessions: a negative difference, sessions untouched', () => {
    const { data, id } = tracked();
    const next = setDayMinutes(data, id, DAY, 60);
    expect(next.entries).toMatchObject([...data.entries, { minutes: -30, source: 'manual' }]);
    expect(total(next, id)).toBe(60);
    expect(exportCsv(next, at(12))).toContain('2026-11-20,A,1:00');
  });

  it('editing again replaces the difference; typing the sessions time back removes it', () => {
    const { data, id } = tracked();
    let next = setDayMinutes(setDayMinutes(data, id, DAY, 105), id, DAY, 60);
    expect(next.entries).toHaveLength(3);
    expect(total(next, id)).toBe(60);
    next = setDayMinutes(next, id, DAY, 90);
    expect(next.entries).toEqual(data.entries);
  });

  it('0 clears the cell, sessions too, and leaves other days and tasks alone', () => {
    const { data, id } = tracked();
    const other = { id: 'x', taskId: id, date: '2026-11-19', minutes: 20, source: 'manual' as const };
    const next = setDayMinutes({ ...data, entries: [...data.entries, other] }, id, DAY, 0);
    expect(next.entries).toEqual([other]);
  });

  it('typing the time already shown changes nothing (seconds stay)', () => {
    const added = addTaskToWeek(emptyData(), 'A', at(9));
    const data = stopTimer(startTimer(added.data, added.taskId!, at(9)), new Date(2026, 10, 20, 9, 30, 25));
    expect(setDayMinutes(data, added.taskId!, DAY, 30)).toBe(data);
  });

  it('the cell shows exactly the typed time when sessions have seconds', () => {
    const added = addTaskToWeek(emptyData(), 'A', at(9));
    let data = added.data;
    for (let i = 0; i < 7; i++) data = stopTimer(startTimer(data, added.taskId!, at(9, i * 5)), new Date(2026, 10, 20, 9, i * 5 + 1, 13 + i));
    for (const m of [1, 45, 59, 60, 105]) expect(formatMinutes(total(setDayMinutes(data, added.taskId!, DAY, m), added.taskId!))).toBe(formatMinutes(m));
  });

  it('time without clock times (typed, imported, old timer entries) is replaced, as before', () => {
    const added = addTaskToWeek(emptyData(), 'A', at(9));
    const id = added.taskId!;
    const entries = (['manual', 'import', 'timer'] as const).map((source, i) => ({ id: String(i), taskId: id, date: DAY, minutes: 10, source }));
    expect(setDayMinutes({ ...added.data, entries }, id, DAY, 45).entries).toMatchObject([{ minutes: 45, source: 'manual' }]);
  });
});

describe('past weeks', () => {
  const lastWeek = new Date(2026, 10, 12, 12); // Thu of the week before (Mon 9 Nov)
  const base = () => {
    const d = { ...emptyData(), tasks: [{ id: 'a', name: 'A', hidden: false, createdAt: '' }, { id: 'b', name: 'B', hidden: true, createdAt: '' }] };
    // Imported history: time on 10 and 9 Nov, no stored rows for that week
    d.entries = [
      { id: '1', taskId: 'b', date: '2026-11-10', minutes: 30, source: 'import' as const },
      { id: '2', taskId: 'a', date: '2026-11-09', minutes: 60, source: 'import' as const },
    ];
    return d;
  };

  it('shows every task with time that week, even without stored rows (hidden ones too)', () => {
    expect(weekRows(base(), lastWeek)).toEqual(['a', 'b']);
  });

  it('adds a task to the week on screen, keeping the rows it already shows', () => {
    const { data, taskId } = addTaskToWeek(base(), 'New', at(9), lastWeek);
    expect(data.weeks['2026-11-09']).toEqual(['a', 'b', taskId]);
    expect(data.weeks['2026-11-16']).toBeUndefined();
  });

  it('removing from a past week leaves a timer running this week alone', () => {
    const d = { ...base(), timer: { taskId: 'a', startedAt: at(9).toISOString() } };
    const next = removeFromWeek(d, 'a', lastWeek);
    expect(next.timer).not.toBeNull();
    expect(next.entries.map((e) => e.id)).toEqual(['1']);
    expect(weekRows(next, lastWeek)).toEqual(['b']);
    expect(timerInWeek(d, 'a', at(10))).toBe(true);
    expect(timerInWeek(d, 'a', lastWeek)).toBe(false);
  });
});

describe('new week (Flow 12)', () => {
  const monday = new Date(2026, 10, 23, 9); // Mon 23 Nov
  const data = () => ({
    ...emptyData(),
    tasks: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), hidden: id === 'c', createdAt: '' })),
    entries: [
      { id: '1', taskId: 'b', date: '2026-11-17', minutes: 30, source: 'manual' as const },
      { id: '2', taskId: 'a', date: '2026-11-20', minutes: 60, source: 'manual' as const },
      { id: '3', taskId: 'c', date: '2026-11-20', minutes: 60, source: 'manual' as const }, // hidden: stays asleep
    ],
    weeks: { '2026-11-16': ['a', 'b', 'c', 'd'] }, // d had 0:00 last week: sleeps
  });

  it('carries last week’s tasks that had time, in their order', () => {
    expect(startWeek(data(), monday).weeks['2026-11-23']).toEqual(['a', 'b']);
  });

  it('carries a timer that is still running from last week', () => {
    const d = { ...data(), timer: { taskId: 'd', startedAt: new Date(2026, 10, 22, 23).toISOString() } };
    expect(startWeek(d, monday).weeks['2026-11-23']).toEqual(['a', 'b', 'd']);
  });

  it('runs once: a week with rows is left alone', () => {
    const d = { ...data(), weeks: { ...data().weeks, '2026-11-23': [] } };
    expect(startWeek(d, monday)).toBe(d);
  });
});
