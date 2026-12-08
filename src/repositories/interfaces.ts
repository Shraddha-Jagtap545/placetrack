import {
  Application, ApplicationStatus, Company, DriveApplicationView, Drive, DriveFilters, DriveView,
  StudentApplicationView, StudentProfile, User,
} from '../domain/types';

export interface UserRepository {
  create(user: User): Promise<User>; // throws ConflictError if the email exists
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
}

export interface StudentRepository {
  upsert(profile: StudentProfile): Promise<StudentProfile>;
  findByUserId(userId: string): Promise<StudentProfile | null>;
}

export interface CompanyRepository {
  create(company: Company): Promise<Company>; // throws ConflictError if the name exists
  list(): Promise<Company[]>;
  findById(id: string): Promise<Company | null>;
}

export interface DriveRepository {
  create(drive: Drive): Promise<Drive>;
  findById(id: string): Promise<DriveView | null>;
  search(filters: DriveFilters, page: number, limit: number): Promise<{ items: DriveView[]; total: number }>;
}

export interface ApplicationRepository {
  create(application: Application): Promise<Application>; // throws ConflictError on a duplicate
  findById(id: string): Promise<Application | null>;
  findByDriveAndStudent(driveId: string, studentId: string): Promise<Application | null>;
  listByStudent(studentId: string): Promise<StudentApplicationView[]>;
  listByDrive(driveId: string): Promise<DriveApplicationView[]>;
  updateStatus(id: string, status: ApplicationStatus, updatedAt: string): Promise<Application>;
  countByStatus(driveId: string): Promise<Record<ApplicationStatus, number>>;
}

export interface Repositories {
  users: UserRepository;
  students: StudentRepository;
  companies: CompanyRepository;
  drives: DriveRepository;
  applications: ApplicationRepository;
}
