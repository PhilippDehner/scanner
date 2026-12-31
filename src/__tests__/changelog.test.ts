import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';
import { CHANGELOG, changesSince, compareVersions, MAX_SHOWN_RELEASES } from '../changelog';

const entry = (version: string) => ({ version, date: '2026-01-01', changes: [version] });
const versions = (from: string | null, list: string[]) => changesSince(from, list.map(entry)).map((e) => e.version);

describe('changelog', () => {
  it('has no entry newer than the current version and is sorted newest first', () => {
    expect(compareVersions(CHANGELOG[0].version, pkg.version)).toBeLessThanOrEqual(0);
    for (let i = 1; i < CHANGELOG.length; i++) {
      expect(compareVersions(CHANGELOG[i - 1].version, CHANGELOG[i].version)).toBeGreaterThan(0);
    }
  });

  it('compares versions numerically', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.1', '1.1.0')).toBe(0);
  });

  it('returns the entries since the last seen version', () => {
    expect(versions('0.2.0', ['0.10.0', '0.3.0', '0.2.0', '0.1.0'])).toEqual(['0.10.0', '0.3.0']);
    // Versions without an entry of their own work as well
    expect(versions('0.2.5', ['0.3.0', '0.2.0'])).toEqual(['0.3.0']);
    expect(changesSince(pkg.version)).toEqual([]);
  });

  it('limits the entries for new users and after a long break', () => {
    expect(versions(null, ['5.0.0', '4.0.0', '3.0.0', '2.0.0'])).toHaveLength(MAX_SHOWN_RELEASES);
  });
});
