import { createServices } from '../src/container';
import { createMemoryRepositories } from '../src/repositories/memory';
import { PasswordHasher, TokenPayload, TokenService } from '../src/services/authService';
import { UnauthorizedError } from '../src/domain/errors';

export const NOW = new Date('2026-12-01T00:00:00.000Z');
export const INVITE_CODE = 'TEST-INVITE';

/** Fast fake so service tests do not spend time on real hashing. */
export const fakeHasher: PasswordHasher = {
  hash: async (plain) => `hashed:${plain}`,
  compare: async (plain, hash) => hash === `hashed:${plain}`,
};

export const fakeTokens: TokenService = {
  sign: (payload) => JSON.stringify(payload),
  verify: (token) => {
    try {
      return JSON.parse(token) as TokenPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }
  },
};

export function buildTestServices() {
  const repos = createMemoryRepositories();
  const services = createServices({
    repos, hasher: fakeHasher, tokens: fakeTokens, coordinatorInviteCode: INVITE_CODE, now: () => NOW,
  });
  return { repos, ...services };
}

/** Registers a coordinator, a company and a drive; handy starting point for many tests. */
export async function seedDrive(ctx: ReturnType<typeof buildTestServices>, overrides: Record<string, unknown> = {}) {
  const coordinator = await ctx.auth.register({
    email: 'coord@college.edu', password: 'password123', name: 'Coordinator', role: 'coordinator', inviteCode: INVITE_CODE,
  });
  const company = await ctx.drives.createCompany({ name: 'Acme Corp' });
  const drive = await ctx.drives.createDrive(
    {
      companyId: company.id, title: 'Backend Engineer', packageLpa: 12, minCgpa: 7,
      allowedBranches: ['CSE', 'IT'], deadline: '2027-01-15T10:00:00Z', ...overrides,
    },
    coordinator.id,
  );
  return { coordinator, company, drive };
}

export async function seedStudent(
  ctx: ReturnType<typeof buildTestServices>,
  email = 'student@college.edu',
  profile: { cgpa: number; branch: string; gradYear: number } | null = { cgpa: 8.2, branch: 'CSE', gradYear: 2027 },
) {
  const student = await ctx.auth.register({ email, password: 'password123', name: 'Student' });
  if (profile) await ctx.students.saveProfile(student.id, profile);
  return student;
}
