import request from 'supertest';
import { createServices } from '../src/container';
import { createApp } from '../src/http/app';
import { BcryptHasher, JwtTokenService } from '../src/infra';
import { createMemoryRepositories } from '../src/repositories/memory';
import { INVITE_CODE, NOW } from './helpers';

// Full HTTP tests: real Express app, real JWT and bcrypt, in-memory repositories (no database needed).
const tokens = new JwtTokenService('test-secret-at-least-16-chars');

function buildApp() {
  const services = createServices({
    repos: createMemoryRepositories(),
    hasher: new BcryptHasher(4), // low cost so tests stay fast
    tokens,
    coordinatorInviteCode: INVITE_CODE,
    now: () => NOW,
  });
  return createApp(services, tokens);
}
type App = ReturnType<typeof buildApp>;

async function signUp(app: App, email: string, role?: 'coordinator') {
  const body: Record<string, unknown> = { email, password: 'password123', name: 'Test User' };
  if (role) Object.assign(body, { role, inviteCode: INVITE_CODE });
  await request(app).post('/auth/register').send(body).expect(201);
  const res = await request(app).post('/auth/login').send({ email, password: 'password123' }).expect(200);
  return res.body.token as string;
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createDrive(app: App, coordinatorToken: string, overrides: Record<string, unknown> = {}) {
  const company = await request(app).post('/companies').set(auth(coordinatorToken)).send({ name: `Acme ${Math.random()}` }).expect(201);
  const res = await request(app).post('/drives').set(auth(coordinatorToken)).send({
    companyId: company.body.company.id, title: 'Backend Engineer', packageLpa: 12, minCgpa: 7,
    allowedBranches: ['CSE'], deadline: '2027-01-15T10:00:00Z', ...overrides,
  }).expect(201);
  return res.body.drive as { id: string };
}

describe('PlaceTrack API', () => {
  it('answers the health check without authentication', async () => {
    const res = await request(buildApp()).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('registers users and never exposes the password hash', async () => {
    const app = buildApp();
    const res = await request(app).post('/auth/register').send({ email: 'a@b.com', password: 'password123', name: 'Asha' }).expect(201);
    expect(res.body.user.role).toBe('student');
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('validates input and returns field-level errors', async () => {
    const res = await request(buildApp()).post('/auth/register').send({ email: 'bad', password: '123', name: '' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('rejects duplicate emails with 409 and wrong passwords with 401', async () => {
    const app = buildApp();
    await signUp(app, 'a@b.com');
    await request(app).post('/auth/register').send({ email: 'a@b.com', password: 'password123', name: 'X' }).expect(409);
    await request(app).post('/auth/login').send({ email: 'a@b.com', password: 'wrong-password' }).expect(401);
  });

  it('protects routes: no token, bad token, wrong role', async () => {
    const app = buildApp();
    await request(app).get('/me').expect(401);
    await request(app).get('/me').set(auth('not-a-real-token')).expect(401);
    const studentToken = await signUp(app, 'student@b.com');
    await request(app).get('/me').set(auth(studentToken)).expect(200);
    await request(app).post('/companies').set(auth(studentToken)).send({ name: 'Nope' }).expect(403);
  });

  it('refuses coordinator registration without the invite code', async () => {
    const app = buildApp();
    await request(app).post('/auth/register').send({ email: 'c@b.com', password: 'password123', name: 'C', role: 'coordinator' }).expect(403);
  });

  it('runs the whole placement flow end to end', async () => {
    const app = buildApp();
    const coordinator = await signUp(app, 'coord@b.com', 'coordinator');
    const student = await signUp(app, 'student@b.com');
    const drive = await createDrive(app, coordinator);

    await request(app).put('/students/me').set(auth(student)).send({ cgpa: 8.4, branch: 'CSE', gradYear: 2027 }).expect(200);
    const applied = await request(app).post(`/drives/${drive.id}/apply`).set(auth(student)).expect(201);
    expect(applied.body.application.status).toBe('applied');
    await request(app).post(`/drives/${drive.id}/apply`).set(auth(student)).expect(409);

    const mine = await request(app).get('/applications/me').set(auth(student)).expect(200);
    expect(mine.body.items[0].driveTitle).toBe('Backend Engineer');

    const applicants = await request(app).get(`/drives/${drive.id}/applications`).set(auth(coordinator)).expect(200);
    expect(applicants.body.items[0]).toMatchObject({ studentEmail: 'student@b.com', cgpa: 8.4, branch: 'CSE' });
    await request(app).get(`/drives/${drive.id}/applications`).set(auth(student)).expect(403);

    const applicationId = applied.body.application.id;
    await request(app).patch(`/applications/${applicationId}/status`).set(auth(coordinator)).send({ status: 'selected' }).expect(422);
    for (const status of ['shortlisted', 'interviewed', 'selected']) {
      await request(app).patch(`/applications/${applicationId}/status`).set(auth(coordinator)).send({ status }).expect(200);
    }

    const stats = await request(app).get(`/drives/${drive.id}/stats`).set(auth(coordinator)).expect(200);
    expect(stats.body.stats).toMatchObject({ total: 1, selectionRate: 1 });
  });

  it('explains why an ineligible student cannot apply', async () => {
    const app = buildApp();
    const coordinator = await signUp(app, 'coord@b.com', 'coordinator');
    const student = await signUp(app, 'student@b.com');
    const drive = await createDrive(app, coordinator);
    await request(app).put('/students/me').set(auth(student)).send({ cgpa: 5.5, branch: 'Mechanical', gradYear: 2027 }).expect(200);
    const res = await request(app).post(`/drives/${drive.id}/apply`).set(auth(student)).expect(422);
    expect(res.body.error.details.reasons).toHaveLength(2);
  });

  it('lists drives with filters and pagination', async () => {
    const app = buildApp();
    const coordinator = await signUp(app, 'coord@b.com', 'coordinator');
    await createDrive(app, coordinator, { title: 'Backend Engineer', packageLpa: 12 });
    await createDrive(app, coordinator, { title: 'Data Analyst', packageLpa: 6, allowedBranches: ['IT'] });
    const res = await request(app).get('/drives?minPackage=10&limit=1').set(auth(coordinator)).expect(200);
    expect(res.body).toMatchObject({ total: 1, page: 1, limit: 1, totalPages: 1 });
    expect(res.body.items[0].title).toBe('Backend Engineer');
    await request(app).get('/drives?limit=1000').set(auth(coordinator)).expect(400);
  });

  it('handles bad ids, unknown routes and malformed JSON', async () => {
    const app = buildApp();
    const coordinator = await signUp(app, 'coord@b.com', 'coordinator');
    await request(app).get('/drives/not-a-uuid').set(auth(coordinator)).expect(400);
    await request(app).get('/drives/3f1c2b9a-7a53-4c88-9a43-0f5a9d3c1e11').set(auth(coordinator)).expect(404);
    await request(app).get('/nothing-here').expect(404);
    const res = await request(app).post('/auth/login').set('Content-Type', 'application/json').send('{bad json').expect(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});
