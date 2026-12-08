import { Pool } from 'pg';
import { ConflictError, NotFoundError } from '../domain/errors';
import {
  APPLICATION_STATUSES, Application, ApplicationStatus, Company, Drive, DriveApplicationView, DriveView,
  StudentApplicationView, StudentProfile, User,
} from '../domain/types';
import { Repositories } from './interfaces';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const iso = (value: Date | string): string => new Date(value).toISOString();
const isUniqueViolation = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';

const toUser = (r: Row): User => ({
  id: r.id, email: r.email, name: r.name, role: r.role, passwordHash: r.password_hash, createdAt: iso(r.created_at),
});
const toProfile = (r: Row): StudentProfile => ({
  userId: r.user_id, cgpa: Number(r.cgpa), branch: r.branch, gradYear: r.grad_year,
});
const toCompany = (r: Row): Company => ({ id: r.id, name: r.name, website: r.website });
const toDrive = (r: Row): Drive => ({
  id: r.id, companyId: r.company_id, title: r.title, packageLpa: Number(r.package_lpa), minCgpa: Number(r.min_cgpa),
  allowedBranches: r.allowed_branches, deadline: iso(r.deadline), createdBy: r.created_by, createdAt: iso(r.created_at),
});
const toDriveView = (r: Row): DriveView => ({ ...toDrive(r), companyName: r.company_name });
const toApplication = (r: Row): Application => ({
  id: r.id, driveId: r.drive_id, studentId: r.student_id, status: r.status,
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});

/** PostgreSQL implementation. Every query is parameterised, so user input never becomes SQL. */
export function createPostgresRepositories(pool: Pool): Repositories {
  return {
    users: {
      async create(user) {
        try {
          await pool.query(
            'INSERT INTO users (id, email, name, role, password_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
            [user.id, user.email, user.name, user.role, user.passwordHash, user.createdAt],
          );
        } catch (err) {
          if (isUniqueViolation(err)) throw new ConflictError('An account with this email already exists');
          throw err;
        }
        return user;
      },
      async findByEmail(email) {
        const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        return rows[0] ? toUser(rows[0]) : null;
      },
      async findById(id) {
        const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
        return rows[0] ? toUser(rows[0]) : null;
      },
    },

    students: {
      async upsert(p) {
        await pool.query(
          `INSERT INTO student_profiles (user_id, cgpa, branch, grad_year) VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id) DO UPDATE SET cgpa = EXCLUDED.cgpa, branch = EXCLUDED.branch, grad_year = EXCLUDED.grad_year`,
          [p.userId, p.cgpa, p.branch, p.gradYear],
        );
        return p;
      },
      async findByUserId(userId) {
        const { rows } = await pool.query('SELECT * FROM student_profiles WHERE user_id = $1', [userId]);
        return rows[0] ? toProfile(rows[0]) : null;
      },
    },

    companies: {
      async create(c) {
        try {
          await pool.query('INSERT INTO companies (id, name, website) VALUES ($1, $2, $3)', [c.id, c.name, c.website]);
        } catch (err) {
          if (isUniqueViolation(err)) throw new ConflictError('A company with this name already exists');
          throw err;
        }
        return c;
      },
      async list() {
        const { rows } = await pool.query('SELECT * FROM companies ORDER BY lower(name)');
        return rows.map(toCompany);
      },
      async findById(id) {
        const { rows } = await pool.query('SELECT * FROM companies WHERE id = $1', [id]);
        return rows[0] ? toCompany(rows[0]) : null;
      },
    },

    drives: {
      async create(d) {
        await pool.query(
          `INSERT INTO drives (id, company_id, title, package_lpa, min_cgpa, allowed_branches, deadline, created_by, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [d.id, d.companyId, d.title, d.packageLpa, d.minCgpa, d.allowedBranches, d.deadline, d.createdBy, d.createdAt],
        );
        return d;
      },
      async findById(id) {
        const { rows } = await pool.query(
          'SELECT d.*, c.name AS company_name FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = $1',
          [id],
        );
        return rows[0] ? toDriveView(rows[0]) : null;
      },
      async search(f, page, limit) {
        const where: string[] = [];
        const params: unknown[] = [];
        const add = (sql: string, value: unknown) => {
          params.push(value);
          where.push(sql.replace('?', `$${params.length}`));
        };

        if (f.branch) {
          add(
            '(cardinality(d.allowed_branches) = 0 OR EXISTS (SELECT 1 FROM unnest(d.allowed_branches) AS b WHERE lower(b) = lower(?)))',
            f.branch.trim(),
          );
        }
        if (f.minPackage !== undefined) add('d.package_lpa >= ?', f.minPackage);
        if (f.companyId) add('d.company_id = ?', f.companyId);
        if (f.q) {
          params.push(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`); // escape LIKE wildcards typed by the user
          where.push(`(d.title ILIKE $${params.length} OR c.name ILIKE $${params.length})`);
        }
        if (f.openOnly) add('d.deadline >= ?', f.now);

        const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
        const from = `FROM drives d JOIN companies c ON c.id = d.company_id ${whereSql}`;

        const total = await pool.query(`SELECT COUNT(*)::int AS n ${from}`, params);
        const rows = await pool.query(
          `SELECT d.*, c.name AS company_name ${from}
           ORDER BY d.deadline ASC, d.id ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, (page - 1) * limit],
        );
        return { items: rows.rows.map(toDriveView), total: total.rows[0].n as number };
      },
    },

    applications: {
      async create(a) {
        try {
          await pool.query(
            `INSERT INTO applications (id, drive_id, student_id, status, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [a.id, a.driveId, a.studentId, a.status, a.createdAt, a.updatedAt],
          );
        } catch (err) {
          if (isUniqueViolation(err)) throw new ConflictError('You have already applied to this drive');
          throw err;
        }
        return a;
      },
      async findById(id) {
        const { rows } = await pool.query('SELECT * FROM applications WHERE id = $1', [id]);
        return rows[0] ? toApplication(rows[0]) : null;
      },
      async findByDriveAndStudent(driveId, studentId) {
        const { rows } = await pool.query('SELECT * FROM applications WHERE drive_id = $1 AND student_id = $2', [driveId, studentId]);
        return rows[0] ? toApplication(rows[0]) : null;
      },
      async listByStudent(studentId): Promise<StudentApplicationView[]> {
        const { rows } = await pool.query(
          `SELECT a.*, d.title AS drive_title, c.name AS company_name
           FROM applications a JOIN drives d ON d.id = a.drive_id JOIN companies c ON c.id = d.company_id
           WHERE a.student_id = $1 ORDER BY a.created_at DESC`,
          [studentId],
        );
        return rows.map((r) => ({ ...toApplication(r), driveTitle: r.drive_title, companyName: r.company_name }));
      },
      async listByDrive(driveId): Promise<DriveApplicationView[]> {
        const { rows } = await pool.query(
          `SELECT a.*, u.name AS student_name, u.email AS student_email, p.cgpa, p.branch
           FROM applications a JOIN users u ON u.id = a.student_id
           LEFT JOIN student_profiles p ON p.user_id = a.student_id
           WHERE a.drive_id = $1 ORDER BY a.created_at ASC`,
          [driveId],
        );
        return rows.map((r) => ({
          ...toApplication(r),
          studentName: r.student_name,
          studentEmail: r.student_email,
          cgpa: r.cgpa === null ? null : Number(r.cgpa),
          branch: r.branch,
        }));
      },
      async updateStatus(id, status, updatedAt) {
        const { rows } = await pool.query(
          'UPDATE applications SET status = $2, updated_at = $3 WHERE id = $1 RETURNING *',
          [id, status, updatedAt],
        );
        if (!rows[0]) throw new NotFoundError('Application not found');
        return toApplication(rows[0]);
      },
      async countByStatus(driveId) {
        const counts = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
        const { rows } = await pool.query(
          'SELECT status, COUNT(*)::int AS n FROM applications WHERE drive_id = $1 GROUP BY status',
          [driveId],
        );
        for (const r of rows) counts[r.status as ApplicationStatus] = r.n;
        return counts;
      },
    },
  };
}
