import { Router } from 'express';
import { Services } from '../container';
import { TokenService } from '../services/authService';
import { asyncHandler, authenticate, requireRole } from './middleware';
import {
  companySchema, driveQuerySchema, driveSchema, idSchema, loginSchema, registerSchema, statusSchema,
  studentProfileSchema,
} from './schemas';

export function buildRoutes(s: Services, tokens: TokenService): Router {
  const router = Router();
  const authed = authenticate(tokens);
  const student = [authed, requireRole('student')];
  const coordinator = [authed, requireRole('coordinator')];

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // ---- auth ----
  router.post('/auth/register', asyncHandler(async (req, res) => {
    const user = await s.auth.register(registerSchema.parse(req.body));
    res.status(201).json({ user });
  }));

  router.post('/auth/login', asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    res.json(await s.auth.login(email, password));
  }));

  router.get('/me', authed, asyncHandler(async (req, res) => {
    res.json({ user: await s.auth.getUser(req.user!.id) });
  }));

  // ---- student profile ----
  router.get('/students/me', ...student, asyncHandler(async (req, res) => {
    res.json({ profile: await s.students.getProfile(req.user!.id) });
  }));

  router.put('/students/me', ...student, asyncHandler(async (req, res) => {
    const profile = await s.students.saveProfile(req.user!.id, studentProfileSchema.parse(req.body));
    res.json({ profile });
  }));

  // ---- companies ----
  router.get('/companies', authed, asyncHandler(async (_req, res) => {
    res.json({ items: await s.drives.listCompanies() });
  }));

  router.post('/companies', ...coordinator, asyncHandler(async (req, res) => {
    res.status(201).json({ company: await s.drives.createCompany(companySchema.parse(req.body)) });
  }));

  // ---- drives ----
  router.get('/drives', authed, asyncHandler(async (req, res) => {
    const { page, limit, ...filters } = driveQuerySchema.parse(req.query);
    res.json(await s.drives.search(filters, page, limit));
  }));

  router.post('/drives', ...coordinator, asyncHandler(async (req, res) => {
    const drive = await s.drives.createDrive(driveSchema.parse(req.body), req.user!.id);
    res.status(201).json({ drive });
  }));

  router.get('/drives/:id', authed, asyncHandler(async (req, res) => {
    res.json({ drive: await s.drives.getDrive(idSchema.parse(req.params.id)) });
  }));

  router.get('/drives/:id/applications', ...coordinator, asyncHandler(async (req, res) => {
    res.json({ items: await s.applications.listForDrive(idSchema.parse(req.params.id)) });
  }));

  router.get('/drives/:id/stats', ...coordinator, asyncHandler(async (req, res) => {
    res.json({ stats: await s.applications.stats(idSchema.parse(req.params.id)) });
  }));

  router.post('/drives/:id/apply', ...student, asyncHandler(async (req, res) => {
    const application = await s.applications.apply(req.user!.id, idSchema.parse(req.params.id));
    res.status(201).json({ application });
  }));

  // ---- applications ----
  router.get('/applications/me', ...student, asyncHandler(async (req, res) => {
    res.json({ items: await s.applications.listMine(req.user!.id) });
  }));

  router.patch('/applications/:id/status', ...coordinator, asyncHandler(async (req, res) => {
    const { status } = statusSchema.parse(req.body);
    res.json({ application: await s.applications.updateStatus(idSchema.parse(req.params.id), status) });
  }));

  return router;
}
