import { z } from 'zod';

export const idSchema = z.string().uuid('id must be a valid UUID');

export const registerSchema = z.object({
  email: z.string().email().max(254),
  // bcrypt only uses the first 72 bytes, so longer passwords are rejected instead of silently cut.
  password: z.string().min(8, 'password must be at least 8 characters').max(72),
  name: z.string().trim().min(1).max(100),
  role: z.enum(['student', 'coordinator']).optional(),
  inviteCode: z.string().max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const studentProfileSchema = z.object({
  cgpa: z.number().min(0).max(10),
  branch: z.string().trim().min(2).max(50),
  gradYear: z.number().int().min(2000).max(2100),
});

export const companySchema = z.object({
  name: z.string().trim().min(1).max(100),
  website: z.string().url().max(200).optional(),
});

export const driveSchema = z.object({
  companyId: idSchema,
  title: z.string().trim().min(1).max(150),
  packageLpa: z.number().positive().max(1000),
  minCgpa: z.number().min(0).max(10).default(0),
  allowedBranches: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
  // ISO 8601 with a "Z" suffix, e.g. 2027-03-01T10:00:00Z
  deadline: z.string().datetime(),
});

export const driveQuerySchema = z.object({
  branch: z.string().trim().min(1).max(50).optional(),
  minPackage: z.coerce.number().positive().optional(),
  companyId: idSchema.optional(),
  q: z.string().trim().min(1).max(100).optional(),
  openOnly: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const statusSchema = z.object({
  status: z.enum(['applied', 'shortlisted', 'interviewed', 'selected', 'rejected']),
});
