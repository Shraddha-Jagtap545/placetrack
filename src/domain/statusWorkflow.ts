import { ApplicationStatus } from './types';

/** applied -> shortlisted -> interviewed -> selected, and a candidate can be rejected at any stage. */
const TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  applied: ['shortlisted', 'rejected'],
  shortlisted: ['interviewed', 'rejected'],
  interviewed: ['selected', 'rejected'],
  selected: [],
  rejected: [],
};

export function canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function allowedNext(from: ApplicationStatus): ApplicationStatus[] {
  return [...TRANSITIONS[from]];
}
