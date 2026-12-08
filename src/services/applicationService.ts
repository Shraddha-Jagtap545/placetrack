import { randomUUID } from 'node:crypto';
import { checkEligibility } from '../domain/eligibility';
import { BusinessRuleError, ConflictError, NotFoundError } from '../domain/errors';
import { allowedNext, canTransition } from '../domain/statusWorkflow';
import {
  Application, ApplicationStatus, DriveApplicationView, StudentApplicationView,
} from '../domain/types';
import { ApplicationRepository, DriveRepository, StudentRepository } from '../repositories/interfaces';

export interface DriveStats {
  driveId: string;
  total: number;
  byStatus: Record<ApplicationStatus, number>;
  /** selected / total, rounded to 3 decimals (0 when nobody has applied). */
  selectionRate: number;
}

export class ApplicationService {
  constructor(
    private readonly drives: DriveRepository,
    private readonly students: StudentRepository,
    private readonly applications: ApplicationRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async apply(studentId: string, driveId: string): Promise<Application> {
    const drive = await this.drives.findById(driveId);
    if (!drive) throw new NotFoundError('Drive not found');

    const profile = await this.students.findByUserId(studentId);
    const result = checkEligibility(profile, drive, this.now());
    if (!result.eligible) throw new BusinessRuleError('You are not eligible for this drive', { reasons: result.reasons });

    // The database also has a UNIQUE(drive_id, student_id) constraint, so a race cannot create duplicates.
    if (await this.applications.findByDriveAndStudent(driveId, studentId)) {
      throw new ConflictError('You have already applied to this drive');
    }

    const timestamp = this.now().toISOString();
    return this.applications.create({
      id: randomUUID(), driveId, studentId, status: 'applied', createdAt: timestamp, updatedAt: timestamp,
    });
  }

  listMine(studentId: string): Promise<StudentApplicationView[]> {
    return this.applications.listByStudent(studentId);
  }

  async listForDrive(driveId: string): Promise<DriveApplicationView[]> {
    if (!(await this.drives.findById(driveId))) throw new NotFoundError('Drive not found');
    return this.applications.listByDrive(driveId);
  }

  async updateStatus(applicationId: string, next: ApplicationStatus): Promise<Application> {
    const application = await this.applications.findById(applicationId);
    if (!application) throw new NotFoundError('Application not found');
    if (!canTransition(application.status, next)) {
      throw new BusinessRuleError(`Cannot change status from "${application.status}" to "${next}"`, {
        allowedNext: allowedNext(application.status),
      });
    }
    return this.applications.updateStatus(applicationId, next, this.now().toISOString());
  }

  async stats(driveId: string): Promise<DriveStats> {
    if (!(await this.drives.findById(driveId))) throw new NotFoundError('Drive not found');
    const byStatus = await this.applications.countByStatus(driveId);
    const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
    const selectionRate = total === 0 ? 0 : Math.round((byStatus.selected / total) * 1000) / 1000;
    return { driveId, total, byStatus, selectionRate };
  }
}
