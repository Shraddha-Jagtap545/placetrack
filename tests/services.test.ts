import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from '../src/domain/errors';
import { buildTestServices, INVITE_CODE, seedDrive, seedStudent } from './helpers';

describe('AuthService', () => {
  it('registers a student and never returns the password hash', async () => {
    const ctx = buildTestServices();
    const user = await ctx.auth.register({ email: ' Asha@College.edu ', password: 'password123', name: ' Asha ' });
    expect(user.email).toBe('asha@college.edu');
    expect(user.name).toBe('Asha');
    expect(user.role).toBe('student');
    expect(Object.keys(user)).not.toContain('passwordHash');
  });

  it('rejects a duplicate email', async () => {
    const ctx = buildTestServices();
    await ctx.auth.register({ email: 'a@b.com', password: 'password123', name: 'A' });
    await expect(ctx.auth.register({ email: 'A@B.com', password: 'password123', name: 'A2' })).rejects.toBeInstanceOf(ConflictError);
  });

  it('only creates coordinators with the correct invite code', async () => {
    const ctx = buildTestServices();
    const base = { email: 'c@b.com', password: 'password123', name: 'C', role: 'coordinator' as const };
    await expect(ctx.auth.register(base)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(ctx.auth.register({ ...base, inviteCode: 'wrong' })).rejects.toBeInstanceOf(ForbiddenError);
    const ok = await ctx.auth.register({ ...base, inviteCode: INVITE_CODE });
    expect(ok.role).toBe('coordinator');
  });

  it('logs in with the right password and rejects the wrong one', async () => {
    const ctx = buildTestServices();
    await ctx.auth.register({ email: 'a@b.com', password: 'password123', name: 'A' });
    const { token, user } = await ctx.auth.login('A@b.com', 'password123');
    expect(JSON.parse(token)).toEqual({ sub: user.id, role: 'student' });
    await expect(ctx.auth.login('a@b.com', 'wrong-password')).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(ctx.auth.login('nobody@b.com', 'password123')).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe('DriveService', () => {
  it('creates a drive with a tidy branch list and the company name', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx, { allowedBranches: [' CSE ', 'cse', 'IT', ''] });
    expect(drive.allowedBranches).toEqual(['CSE', 'IT']);
    expect(drive.companyName).toBe('Acme Corp');
  });

  it('rejects a deadline in the past and an unknown company', async () => {
    const ctx = buildTestServices();
    await expect(seedDrive(ctx, { deadline: '2026-01-01T00:00:00Z' })).rejects.toBeInstanceOf(ValidationError);
    const ctx2 = buildTestServices();
    const coordinator = await ctx2.auth.register({ email: 'c@b.com', password: 'password123', name: 'C', role: 'coordinator', inviteCode: INVITE_CODE });
    await expect(
      ctx2.drives.createDrive(
        { companyId: 'missing', title: 'X', packageLpa: 5, minCgpa: 0, allowedBranches: [], deadline: '2027-01-01T00:00:00Z' },
        coordinator.id,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects duplicate company names regardless of case', async () => {
    const ctx = buildTestServices();
    await ctx.drives.createCompany({ name: 'Acme' });
    await expect(ctx.drives.createCompany({ name: 'ACME' })).rejects.toBeInstanceOf(ConflictError);
  });

  it('filters, sorts by deadline and paginates', async () => {
    const ctx = buildTestServices();
    const { coordinator, company } = await seedDrive(ctx);
    const other = await ctx.drives.createCompany({ name: 'Globex' });
    const make = (companyId: string, title: string, packageLpa: number, branches: string[], deadline: string) =>
      ctx.drives.createDrive({ companyId, title, packageLpa, minCgpa: 0, allowedBranches: branches, deadline }, coordinator.id);
    await make(other.id, 'Data Analyst', 6, ['IT'], '2026-12-10T00:00:00Z');
    await make(other.id, 'ML Engineer', 20, ['CSE'], '2027-03-01T00:00:00Z');
    await make(company.id, 'QA Engineer', 5, [], '2026-12-05T00:00:00Z');

    const all = await ctx.drives.search({}, 1, 10);
    expect(all.total).toBe(4);
    expect(all.items.map((d) => d.title)).toEqual(['QA Engineer', 'Data Analyst', 'Backend Engineer', 'ML Engineer']);

    expect((await ctx.drives.search({ minPackage: 10 }, 1, 10)).items.map((d) => d.title)).toEqual(['Backend Engineer', 'ML Engineer']);
    expect((await ctx.drives.search({ branch: 'it' }, 1, 10)).items.map((d) => d.title)).toEqual(['QA Engineer', 'Data Analyst', 'Backend Engineer']);
    expect((await ctx.drives.search({ q: 'globex' }, 1, 10)).total).toBe(2);
    expect((await ctx.drives.search({ companyId: company.id }, 1, 10)).total).toBe(2);

    const page2 = await ctx.drives.search({}, 2, 3);
    expect(page2.items).toHaveLength(1);
    expect(page2.totalPages).toBe(2);
  });

  it('hides closed drives when openOnly is set', async () => {
    const ctx = buildTestServices();
    const { coordinator, company } = await seedDrive(ctx);
    // Creating a drive in the past is blocked, so build one through the repository.
    await ctx.repos.drives.create({
      id: 'old', companyId: company.id, title: 'Old', packageLpa: 4, minCgpa: 0, allowedBranches: [],
      deadline: '2026-06-01T00:00:00.000Z', createdBy: coordinator.id, createdAt: '2026-05-01T00:00:00.000Z',
    });
    expect((await ctx.drives.search({}, 1, 10)).total).toBe(2);
    expect((await ctx.drives.search({ openOnly: true }, 1, 10)).total).toBe(1);
  });
});

describe('ApplicationService', () => {
  it('lets an eligible student apply', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx);
    const student = await seedStudent(ctx);
    const application = await ctx.applications.apply(student.id, drive.id);
    expect(application.status).toBe('applied');
    const mine = await ctx.applications.listMine(student.id);
    expect(mine).toHaveLength(1);
    expect(mine[0].driveTitle).toBe('Backend Engineer');
    expect(mine[0].companyName).toBe('Acme Corp');
  });

  it('explains why an ineligible student cannot apply', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx);
    const student = await seedStudent(ctx, 'low@college.edu', { cgpa: 6, branch: 'Mechanical', gradYear: 2027 });
    await expect(ctx.applications.apply(student.id, drive.id)).rejects.toMatchObject({
      status: 422,
      details: { reasons: expect.anything() },
    });
  });

  it('requires a profile before applying', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx);
    const student = await seedStudent(ctx, 'new@college.edu', null);
    await expect(ctx.applications.apply(student.id, drive.id)).rejects.toBeInstanceOf(BusinessRuleError);
  });

  it('blocks duplicate applications and unknown drives', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx);
    const student = await seedStudent(ctx);
    await ctx.applications.apply(student.id, drive.id);
    await expect(ctx.applications.apply(student.id, drive.id)).rejects.toBeInstanceOf(ConflictError);
    await expect(ctx.applications.apply(student.id, 'missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('moves an application through the workflow and blocks illegal jumps', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx);
    const student = await seedStudent(ctx);
    const app = await ctx.applications.apply(student.id, drive.id);

    await expect(ctx.applications.updateStatus(app.id, 'selected')).rejects.toBeInstanceOf(BusinessRuleError);
    expect((await ctx.applications.updateStatus(app.id, 'shortlisted')).status).toBe('shortlisted');
    expect((await ctx.applications.updateStatus(app.id, 'interviewed')).status).toBe('interviewed');
    expect((await ctx.applications.updateStatus(app.id, 'selected')).status).toBe('selected');
    await expect(ctx.applications.updateStatus(app.id, 'rejected')).rejects.toBeInstanceOf(BusinessRuleError);
    await expect(ctx.applications.updateStatus('missing', 'shortlisted')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('shows coordinators the applicants with their profile details', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx);
    const student = await seedStudent(ctx);
    await ctx.applications.apply(student.id, drive.id);
    const list = await ctx.applications.listForDrive(drive.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ studentEmail: 'student@college.edu', cgpa: 8.2, branch: 'CSE' });
    await expect(ctx.applications.listForDrive('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('computes stats and the selection rate', async () => {
    const ctx = buildTestServices();
    const { drive } = await seedDrive(ctx);
    expect(await ctx.applications.stats(drive.id)).toMatchObject({ total: 0, selectionRate: 0 });

    const ids: string[] = [];
    for (const email of ['a@c.edu', 'b@c.edu', 'c@c.edu']) {
      const s = await seedStudent(ctx, email);
      ids.push((await ctx.applications.apply(s.id, drive.id)).id);
    }
    await ctx.applications.updateStatus(ids[0], 'shortlisted');
    await ctx.applications.updateStatus(ids[0], 'interviewed');
    await ctx.applications.updateStatus(ids[0], 'selected');
    await ctx.applications.updateStatus(ids[1], 'rejected');

    const stats = await ctx.applications.stats(drive.id);
    expect(stats.total).toBe(3);
    expect(stats.byStatus).toEqual({ applied: 1, shortlisted: 0, interviewed: 0, selected: 1, rejected: 1 });
    expect(stats.selectionRate).toBe(0.333);
  });
});
