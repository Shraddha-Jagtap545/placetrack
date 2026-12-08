import { Drive, StudentProfile } from './types';

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}

/** Pure function: can this student apply to this drive right now? */
export function checkEligibility(profile: StudentProfile | null, drive: Drive, now: Date): EligibilityResult {
  const reasons: string[] = [];

  if (new Date(drive.deadline).getTime() < now.getTime()) {
    reasons.push('The application deadline has passed');
  }

  if (!profile) {
    reasons.push('Complete your student profile before applying');
  } else {
    if (profile.cgpa < drive.minCgpa) {
      reasons.push(`CGPA ${profile.cgpa} is below the minimum of ${drive.minCgpa}`);
    }
    const branchAllowed =
      drive.allowedBranches.length === 0 ||
      drive.allowedBranches.some((b) => b.trim().toLowerCase() === profile.branch.trim().toLowerCase());
    if (!branchAllowed) {
      reasons.push(`Branch ${profile.branch} is not eligible for this drive`);
    }
  }

  return { eligible: reasons.length === 0, reasons };
}
