import {
  clampTime,
  formatTime,
  from12h,
  isHourAvailable,
  isMinuteAvailable,
  localeFormat,
  parseInterval,
  parseTime,
  to12h,
} from './time-utils';

const labels = { am: 'AM', pm: 'PM' };

describe('parseTime', () => {
  it.each([
    ['14:30', 14, 30],
    ['14h30', 14, 30],
    ['14.30', 14, 30],
    ['1430', 14, 30],
    ['930', 9, 30],
    ['9', 9, 0],
    ['14:30:59', 14, 30],
    ['2:30 pm', 14, 30],
    ['2:30PM', 14, 30],
    ['2.30 p.m.', 14, 30],
    ['2p', 14, 0],
    ['12 am', 0, 0],
    ['12:15 pm', 12, 15],
    [' 08:05 ', 8, 5],
  ])('reads %s', (text, hours, minutes) => {
    expect(parseTime(text, labels)).toEqual({ hours, minutes });
  });

  it.each(['', 'abc', '24:00', '12:60', '13 pm', '0 am', '12345'])('rejects %s', text => {
    expect(parseTime(text, labels)).toBeNull();
  });

  it('reads the period labels of the locale', () => {
    expect(parseTime('2:30 nachm.', { am: 'vorm.', pm: 'nachm.' })).toEqual({ hours: 14, minutes: 30 });
  });
});

describe('formatTime', () => {
  it('writes 24-hour times', () => {
    expect(formatTime({ hours: 9, minutes: 5 }, '24h', labels)).toBe('09:05');
  });

  it('writes 12-hour times', () => {
    expect(formatTime({ hours: 0, minutes: 5 }, '12h', labels)).toBe('12:05 AM');
    expect(formatTime({ hours: 13, minutes: 0 }, '12h', labels)).toBe('1:00 PM');
  });

  it('reads back what it writes', () => {
    for (let h = 0; h < 24; h++) {
      const time = { hours: h, minutes: 7 };
      expect(parseTime(formatTime(time, '12h', labels), labels)).toEqual(time);
      expect(parseTime(formatTime(time, '24h', labels), labels)).toEqual(time);
    }
  });
});

describe('12-hour conversions', () => {
  it('maps hours both ways', () => {
    expect(to12h(0)).toBe(12);
    expect(to12h(12)).toBe(12);
    expect(to12h(15)).toBe(3);
    expect(from12h(12, 'am')).toBe(0);
    expect(from12h(12, 'pm')).toBe(12);
    expect(from12h(3, 'pm')).toBe(15);
  });
});

describe('parseInterval', () => {
  it.each<[number | string | null, number]>([
    [null, 1],
    ['15m', 15],
    ['1h', 60],
    ['1h30m', 90],
    ['30 min', 30],
    ['0.5h', 30],
    [900, 15],
    ['20', 1],
    ['nonsense', 1],
  ])('converts %s to %i minutes', (value, minutes) => {
    expect(parseInterval(value)).toBe(minutes);
  });
});

describe('bounds and steps', () => {
  const min = { hours: 8, minutes: 30 };
  const max = { hours: 18, minutes: 0 };

  it('clamps into the bounds and on the step', () => {
    expect(clampTime({ hours: 7, minutes: 0 }, min, max)).toEqual(min);
    expect(clampTime({ hours: 19, minutes: 0 }, min, max)).toEqual(max);
    expect(clampTime({ hours: 10, minutes: 7 }, null, null, 15)).toEqual({ hours: 10, minutes: 0 });
    expect(clampTime({ hours: 8, minutes: 20 }, min, max, 45)).toEqual({ hours: 9, minutes: 0 });
  });

  it('tells which hours and minutes can be picked', () => {
    expect(isHourAvailable(7, min, max)).toBe(false);
    expect(isHourAvailable(8, min, max)).toBe(true);
    expect(isHourAvailable(18, min, max)).toBe(true);
    expect(isHourAvailable(19, min, max)).toBe(false);
    expect(isMinuteAvailable(8, 15, min, max)).toBe(false);
    expect(isMinuteAvailable(8, 45, min, max)).toBe(true);
    expect(isMinuteAvailable(10, 10, null, null, 15)).toBe(false);
  });
});

describe('localeFormat', () => {
  it('follows the hour cycle of the locale', () => {
    expect(localeFormat('en-US')).toBe('12h');
    expect(localeFormat('fr-FR')).toBe('24h');
  });
});
