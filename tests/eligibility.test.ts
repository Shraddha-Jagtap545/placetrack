import { checkEligibility } from '../src/domain/eligibility';
import { Drive, StudentProfile } from '../src/domain/types';

const now = new Date('2026-12-01T00:00:00Z');
const drive: Drive = {
  id: 'd1', companyId: 'c1', title: 'SDE', packageLpa: 10, minCgpa: 7.5, allowedBranches: ['CSE', 'IT'],
  deadline: '2026-12-20T00:00:00Z', createdBy: 'u1', createdAt: '2026-11-01T00:00:00Z',
};
const profile: StudentProfile = { userId: 's1', cgpa: 8, branch: 'CSE', gradYear: 2027 };

describe('checkEligibility', () => {
  it('accepts a student who meets every rule', () => {
    expect(checkEligibility(profile, drive, now)).toEqual({ eligible: true, reasons: [] });
  });

  it('rejects a CGPA below the minimum, but accepts exactly the minimum', () => {
    expect(checkEligibility({ ...profile, cgpa: 7.4 }, drive, now).eligible).toBe(false);
    expect(checkEligibility({ ...profile, cgpa: 7.5 }, drive, now).eligible).toBe(true);
  });

  it('rejects a branch that is not allowed (case-insensitive match otherwise)', () => {
    expect(checkEligibility({ ...profile, branch: 'Mechanical' }, drive, now).eligible).toBe(false);
    expect(checkEligibility({ ...profile, branch: ' cse ' }, drive, now).eligible).toBe(true);
  });

  it('allows every branch when the drive lists none', () => {
    expect(checkEligibility({ ...profile, branch: 'Civil' }, { ...drive, allowedBranches: [] }, now).eligible).toBe(true);
  });

  it('rejects after the deadline', () => {
    const result = checkEligibility(profile, { ...drive, deadline: '2026-11-30T23:59:59Z' }, now);
    expect(result.eligible).toBe(false);
    expect(result.reasons).toContain('The application deadline has passed');
  });

  it('asks for a profile when there is none', () => {
    const result = checkEligibility(null, drive, now);
    expect(result.eligible).toBe(false);
    expect(result.reasons).toContain('Complete your student profile before applying');
  });

  it('reports every failed rule at once', () => {
    const result = checkEligibility({ ...profile, cgpa: 5, branch: 'Civil' }, drive, now);
    expect(result.reasons).toHaveLength(2);
  });
});
