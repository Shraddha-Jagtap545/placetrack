import { ConflictError, NotFoundError } from '../domain/errors';
import {
  APPLICATION_STATUSES, Application, ApplicationStatus, Company, Drive, DriveView, StudentProfile, User,
} from '../domain/types';
import { Repositories } from './interfaces';

/** In-memory repositories. Used by the tests so they run without a database. */
export function createMemoryRepositories(): Repositories {
  const users = new Map<string, User>();
  const profiles = new Map<string, StudentProfile>();
  const companies = new Map<string, Company>();
  const drives = new Map<string, Drive>();
  const applications = new Map<string, Application>();

  const view = (d: Drive): DriveView => ({ ...d, companyName: companies.get(d.companyId)?.name ?? '' });

  return {
    users: {
      async create(user) {
        if ([...users.values()].some((u) => u.email === user.email)) {
          throw new ConflictError('An account with this email already exists');
        }
        users.set(user.id, { ...user });
        return { ...user };
      },
      async findByEmail(email) {
        const u = [...users.values()].find((x) => x.email === email);
        return u ? { ...u } : null;
      },
      async findById(id) {
        const u = users.get(id);
        return u ? { ...u } : null;
      },
    },

    students: {
      async upsert(profile) {
        profiles.set(profile.userId, { ...profile });
        return { ...profile };
      },
      async findByUserId(userId) {
        const p = profiles.get(userId);
        return p ? { ...p } : null;
      },
    },

    companies: {
      async create(company) {
        if ([...companies.values()].some((c) => c.name.toLowerCase() === company.name.toLowerCase())) {
          throw new ConflictError('A company with this name already exists');
        }
        companies.set(company.id, { ...company });
        return { ...company };
      },
      async list() {
        return [...companies.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ ...c }));
      },
      async findById(id) {
        const c = companies.get(id);
        return c ? { ...c } : null;
      },
    },

    drives: {
      async create(drive) {
        drives.set(drive.id, { ...drive, allowedBranches: [...drive.allowedBranches] });
        return { ...drive };
      },
      async findById(id) {
        const d = drives.get(id);
        return d ? view(d) : null;
      },
      async search(filters, page, limit) {
        const q = filters.q?.toLowerCase();
        const matches = [...drives.values()]
          .map(view)
          .filter((d) => {
            if (filters.branch) {
              const wanted = filters.branch.trim().toLowerCase();
              const ok = d.allowedBranches.length === 0 || d.allowedBranches.some((b) => b.trim().toLowerCase() === wanted);
              if (!ok) return false;
            }
            if (filters.minPackage !== undefined && d.packageLpa < filters.minPackage) return false;
            if (filters.companyId && d.companyId !== filters.companyId) return false;
            if (q && !d.title.toLowerCase().includes(q) && !d.companyName.toLowerCase().includes(q)) return false;
            if (filters.openOnly && new Date(d.deadline).getTime() < filters.now.getTime()) return false;
            return true;
          })
          .sort((a, b) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id));
        return { items: matches.slice((page - 1) * limit, page * limit), total: matches.length };
      },
    },

    applications: {
      async create(app) {
        if ([...applications.values()].some((a) => a.driveId === app.driveId && a.studentId === app.studentId)) {
          throw new ConflictError('You have already applied to this drive');
        }
        applications.set(app.id, { ...app });
        return { ...app };
      },
      async findById(id) {
        const a = applications.get(id);
        return a ? { ...a } : null;
      },
      async findByDriveAndStudent(driveId, studentId) {
        const a = [...applications.values()].find((x) => x.driveId === driveId && x.studentId === studentId);
        return a ? { ...a } : null;
      },
      async listByStudent(studentId) {
        return [...applications.values()]
          .filter((a) => a.studentId === studentId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((a) => {
            const d = drives.get(a.driveId);
            return { ...a, driveTitle: d?.title ?? '', companyName: d ? companies.get(d.companyId)?.name ?? '' : '' };
          });
      },
      async listByDrive(driveId) {
        return [...applications.values()]
          .filter((a) => a.driveId === driveId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map((a) => {
            const u = users.get(a.studentId);
            const p = profiles.get(a.studentId);
            return {
              ...a,
              studentName: u?.name ?? '',
              studentEmail: u?.email ?? '',
              cgpa: p ? p.cgpa : null,
              branch: p ? p.branch : null,
            };
          });
      },
      async updateStatus(id, status, updatedAt) {
        const a = applications.get(id);
        if (!a) throw new NotFoundError('Application not found');
        const updated = { ...a, status, updatedAt };
        applications.set(id, updated);
        return { ...updated };
      },
      async countByStatus(driveId) {
        const counts = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
        for (const a of applications.values()) if (a.driveId === driveId) counts[a.status] += 1;
        return counts;
      },
    },
  };
}
