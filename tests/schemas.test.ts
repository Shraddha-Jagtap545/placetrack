import { driveQuerySchema, driveSchema, idSchema, registerSchema, statusSchema } from '../src/http/schemas';

describe('request schemas', () => {
  it('requires a strong enough password and a valid email', () => {
    expect(registerSchema.safeParse({ email: 'a@b.com', password: 'short', name: 'A' }).success).toBe(false);
    expect(registerSchema.safeParse({ email: 'not-an-email', password: 'password123', name: 'A' }).success).toBe(false);
    expect(registerSchema.safeParse({ email: 'a@b.com', password: 'password123', name: 'A' }).success).toBe(true);
  });

  it('only accepts known roles and statuses', () => {
    expect(registerSchema.safeParse({ email: 'a@b.com', password: 'password123', name: 'A', role: 'admin' }).success).toBe(false);
    expect(statusSchema.safeParse({ status: 'hired' }).success).toBe(false);
    expect(statusSchema.safeParse({ status: 'selected' }).success).toBe(true);
  });

  it('validates drives and applies defaults', () => {
    const id = '3f1c2b9a-7a53-4c88-9a43-0f5a9d3c1e11';
    const ok = driveSchema.parse({ companyId: id, title: 'SDE', packageLpa: 10, deadline: '2027-01-15T10:00:00Z' });
    expect(ok.minCgpa).toBe(0);
    expect(ok.allowedBranches).toEqual([]);
    expect(driveSchema.safeParse({ companyId: 'nope', title: 'SDE', packageLpa: 10, deadline: '2027-01-15T10:00:00Z' }).success).toBe(false);
    expect(driveSchema.safeParse({ companyId: id, title: 'SDE', packageLpa: -1, deadline: '2027-01-15T10:00:00Z' }).success).toBe(false);
    expect(driveSchema.safeParse({ companyId: id, title: 'SDE', packageLpa: 10, deadline: 'tomorrow' }).success).toBe(false);
  });

  it('turns query strings into typed filters with defaults', () => {
    expect(driveQuerySchema.parse({})).toEqual({ openOnly: false, page: 1, limit: 10 });
    expect(driveQuerySchema.parse({ page: '2', limit: '5', minPackage: '8.5', openOnly: 'true', branch: 'CSE' })).toEqual({
      page: 2, limit: 5, minPackage: 8.5, openOnly: true, branch: 'CSE',
    });
  });

  it('rejects out-of-range pagination and malformed ids', () => {
    expect(driveQuerySchema.safeParse({ limit: '1000' }).success).toBe(false);
    expect(driveQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(driveQuerySchema.safeParse({ openOnly: 'maybe' }).success).toBe(false);
    expect(idSchema.safeParse('123').success).toBe(false);
  });
});
