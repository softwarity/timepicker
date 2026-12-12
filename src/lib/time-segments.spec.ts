import {
  EMPTY_SEGMENTS,
  readSegments,
  renderSegments,
  segmentAt,
  segmentsToTime,
  stepSegment,
  timeToSegments,
  typeDigit,
} from './time-segments';

const labels = { am: 'AM', pm: 'PM' };

describe('time segments', () => {
  it('writes and reads the segments, with -- for the empty ones', () => {
    expect(renderSegments({ hour: 21, minute: 9, period: null }, '24h', labels).text).toBe('21:09');
    expect(renderSegments({ hour: 9, minute: null, period: 'pm' }, '12h', labels).text).toBe('9:-- PM');
    expect(renderSegments(EMPTY_SEGMENTS, '12h', labels).text).toBe('--:-- --');
    expect(readSegments('21:--', '24h', labels)).toEqual({ hour: 21, minute: null, period: null });
    expect(readSegments('9:05 PM', '12h', labels)).toEqual({ hour: 9, minute: 5, period: 'pm' });
    expect(readSegments('14h30', '24h', labels)).toBeNull();
    expect(readSegments('25:00', '24h', labels)).toBeNull();
  });

  it('gives the range of each segment and the one at the caret', () => {
    const { ranges } = renderSegments({ hour: 9, minute: 5, period: 'pm' }, '12h', labels);
    expect(ranges).toEqual([
      { kind: 'hour', start: 0, end: 1 },
      { kind: 'minute', start: 2, end: 4 },
      { kind: 'period', start: 5, end: 7 },
    ]);
    expect(segmentAt(ranges, 0)).toBe('hour');
    expect(segmentAt(ranges, 1)).toBe('hour');
    expect(segmentAt(ranges, 3)).toBe('minute');
    expect(segmentAt(ranges, 7)).toBe('period');
  });

  it('converts to a time once every segment is set', () => {
    expect(segmentsToTime({ hour: 9, minute: 5, period: 'pm' }, '12h')).toEqual({ hours: 21, minutes: 5 });
    expect(segmentsToTime({ hour: 12, minute: 0, period: 'am' }, '12h')).toEqual({ hours: 0, minutes: 0 });
    expect(segmentsToTime({ hour: 9, minute: 5, period: null }, '12h')).toBeNull();
    expect(timeToSegments({ hours: 0, minutes: 30 }, '12h')).toEqual({ hour: 12, minute: 30, period: 'am' });
  });

  it('types the digits of a segment and moves on when it is complete', () => {
    let typed = typeDigit(EMPTY_SEGMENTS, 'hour', '', 2, '24h');
    expect(typed).toEqual({ segments: { ...EMPTY_SEGMENTS, hour: 2 }, pending: '2', advance: false });
    typed = typeDigit(typed.segments, 'hour', typed.pending, 1, '24h');
    expect(typed).toEqual({ segments: { ...EMPTY_SEGMENTS, hour: 21 }, pending: '', advance: true });
    // A digit no hour starts with: done at once.
    expect(typeDigit(EMPTY_SEGMENTS, 'hour', '', 7, '24h').advance).toBe(true);
    // 2 then 5 is no hour: 5 starts a new one.
    expect(typeDigit({ ...EMPTY_SEGMENTS, hour: 2 }, 'hour', '2', 5, '24h').segments.hour).toBe(5);
    // 12-hour format: 0 waits for the next digit, 1 then 3 starts again with 3.
    expect(typeDigit(EMPTY_SEGMENTS, 'hour', '', 0, '12h')).toEqual({ segments: EMPTY_SEGMENTS, pending: '0', advance: false });
    expect(typeDigit(EMPTY_SEGMENTS, 'hour', '0', 9, '12h').segments.hour).toBe(9);
    expect(typeDigit({ ...EMPTY_SEGMENTS, hour: 1 }, 'hour', '1', 3, '12h').segments.hour).toBe(3);
    expect(typeDigit(EMPTY_SEGMENTS, 'minute', '', 7, '24h')).toEqual({ segments: { ...EMPTY_SEGMENTS, minute: 7 }, pending: '', advance: true });
  });

  it('steps a segment on its own, by the interval, inside the bounds', () => {
    const start = { hours: 12, minutes: 0 };
    const at = (hour: number, minute: number) => ({ hour, minute, period: null });
    expect(stepSegment(at(23, 10), 'hour', 1, '24h', 1, null, null, start)).toEqual(at(0, 10));
    expect(stepSegment(at(21, 19), 'minute', 1, '24h', 15, null, null, start)).toEqual(at(21, 30));
    expect(stepSegment(at(21, 19), 'minute', -1, '24h', 15, null, null, start)).toEqual(at(21, 15));
    expect(stepSegment(at(21, 45), 'minute', 1, '24h', 15, null, null, start)).toEqual(at(21, 0));
    // 12-hour format: 12 comes after 11, the period stays.
    expect(stepSegment({ hour: 11, minute: 0, period: 'am' }, 'hour', 1, '12h', 1, null, null, start))
      .toEqual({ hour: 12, minute: 0, period: 'am' });
    expect(stepSegment({ hour: 9, minute: 0, period: 'am' }, 'period', 1, '12h', 1, null, null, start))
      .toEqual({ hour: 9, minute: 0, period: 'pm' });
    // Hours outside 08:00 – 18:00 are skipped.
    expect(stepSegment(at(8, 0), 'hour', -1, '24h', 1, { hours: 8, minutes: 0 }, { hours: 18, minutes: 0 }, start)).toEqual(at(18, 0));
    // An empty segment takes its value from the start time.
    expect(stepSegment({ ...EMPTY_SEGMENTS, hour: 9 }, 'minute', 1, '24h', 1, null, null, { hours: 9, minutes: 42 }).minute).toBe(42);
  });
});
