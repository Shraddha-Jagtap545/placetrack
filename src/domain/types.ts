export type Role = 'student' | 'coordinator';

export const APPLICATION_STATUSES = ['applied', 'shortlisted', 'interviewed', 'selected', 'rejected'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  passwordHash: string;
  createdAt: string;
}
export type PublicUser = Omit<User, 'passwordHash'>;

export interface StudentProfile {
  userId: string;
  cgpa: number;
  branch: string;
  gradYear: number;
}

export interface Company {
  id: string;
  name: string;
  website: string | null;
}

export interface Drive {
  id: string;
  companyId: string;
  title: string;
  packageLpa: number;
  minCgpa: number;
  /** Empty list means every branch is allowed. */
  allowedBranches: string[];
  deadline: string; // ISO date-time
  createdBy: string;
  createdAt: string;
}
export interface DriveView extends Drive {
  companyName: string;
}

export interface Application {
  id: string;
  driveId: string;
  studentId: string;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
}
/** What a student sees in "my applications". */
export interface StudentApplicationView extends Application {
  driveTitle: string;
  companyName: string;
}
/** What a coordinator sees for a drive. */
export interface DriveApplicationView extends Application {
  studentName: string;
  studentEmail: string;
  cgpa: number | null;
  branch: string | null;
}

export interface DriveFilters {
  branch?: string;
  minPackage?: number;
  companyId?: string;
  q?: string;
  openOnly?: boolean;
  now: Date;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
