import { extractTaskIds } from '../../services/syncService';

describe('extractTaskIds', () => {
  it('extracts a single task ID from a commit message', () => {
    expect(extractTaskIds('fix TASK-123 typo')).toEqual(['TASK-123']);
  });

  it('extracts multiple unique task IDs', () => {
    const ids = extractTaskIds('closes TASK-1 and TASK-2, also TASK-3');
    expect(ids).toEqual(['TASK-1', 'TASK-2', 'TASK-3']);
  });

  it('deduplicates repeated IDs', () => {
    expect(extractTaskIds('TASK-42 TASK-42 TASK-42')).toEqual(['TASK-42']);
  });

  it('returns empty array for message with no IDs', () => {
    expect(extractTaskIds('chore: update readme')).toEqual([]);
  });

  it('returns empty array for empty string', () => {
    expect(extractTaskIds('')).toEqual([]);
  });

  it('matches only the given prefix when prefix is specified', () => {
    const ids = extractTaskIds('fix PROJ-10 and TASK-99', 'PROJ');
    expect(ids).toEqual(['PROJ-10']);
  });

  it('returns empty array when prefix does not match', () => {
    expect(extractTaskIds('TASK-5 done', 'PROJ')).toEqual([]);
  });

  it('matches any uppercase prefix without a prefix filter', () => {
    const ids = extractTaskIds('PROJ-1 and BUG-2 and FEAT-3');
    expect(ids).toEqual(['PROJ-1', 'BUG-2', 'FEAT-3']);
  });
});
