import { allowedNext, canTransition } from '../src/domain/statusWorkflow';

describe('status workflow', () => {
  it('allows the normal forward path', () => {
    expect(canTransition('applied', 'shortlisted')).toBe(true);
    expect(canTransition('shortlisted', 'interviewed')).toBe(true);
    expect(canTransition('interviewed', 'selected')).toBe(true);
  });

  it('allows rejection at every open stage', () => {
    expect(canTransition('applied', 'rejected')).toBe(true);
    expect(canTransition('shortlisted', 'rejected')).toBe(true);
    expect(canTransition('interviewed', 'rejected')).toBe(true);
  });

  it('blocks skipping stages and going backwards', () => {
    expect(canTransition('applied', 'selected')).toBe(false);
    expect(canTransition('applied', 'interviewed')).toBe(false);
    expect(canTransition('shortlisted', 'applied')).toBe(false);
  });

  it('treats selected and rejected as final', () => {
    expect(allowedNext('selected')).toEqual([]);
    expect(allowedNext('rejected')).toEqual([]);
  });

  it('returns a copy so callers cannot change the rules', () => {
    allowedNext('applied').push('selected');
    expect(canTransition('applied', 'selected')).toBe(false);
  });
});
