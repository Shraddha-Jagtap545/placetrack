import { randomUUID } from 'node:crypto';
import { NotFoundError, ValidationError } from '../domain/errors';
import { Company, Drive, DriveFilters, DriveView, Page } from '../domain/types';
import { CompanyRepository, DriveRepository } from '../repositories/interfaces';

export interface CreateDriveInput {
  companyId: string;
  title: string;
  packageLpa: number;
  minCgpa: number;
  allowedBranches: string[];
  deadline: string;
}

export class DriveService {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly drives: DriveRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  createCompany(input: { name: string; website?: string }): Promise<Company> {
    return this.companies.create({ id: randomUUID(), name: input.name.trim(), website: input.website ?? null });
  }

  listCompanies(): Promise<Company[]> {
    return this.companies.list();
  }

  async createDrive(input: CreateDriveInput, createdBy: string): Promise<DriveView> {
    if (!(await this.companies.findById(input.companyId))) throw new NotFoundError('Company not found');
    if (new Date(input.deadline).getTime() <= this.now().getTime()) {
      throw new ValidationError('The deadline must be in the future');
    }

    // Tidy the branch list: trim, drop blanks, remove duplicates (case-insensitive).
    const seen = new Set<string>();
    const allowedBranches = input.allowedBranches
      .map((b) => b.trim())
      .filter((b) => b && !seen.has(b.toLowerCase()) && seen.add(b.toLowerCase()));

    const drive: Drive = {
      id: randomUUID(),
      companyId: input.companyId,
      title: input.title.trim(),
      packageLpa: input.packageLpa,
      minCgpa: input.minCgpa,
      allowedBranches,
      deadline: new Date(input.deadline).toISOString(),
      createdBy,
      createdAt: this.now().toISOString(),
    };
    await this.drives.create(drive);
    return (await this.drives.findById(drive.id)) as DriveView;
  }

  async getDrive(id: string): Promise<DriveView> {
    const drive = await this.drives.findById(id);
    if (!drive) throw new NotFoundError('Drive not found');
    return drive;
  }

  async search(filters: Omit<DriveFilters, 'now'>, page: number, limit: number): Promise<Page<DriveView>> {
    const { items, total } = await this.drives.search({ ...filters, now: this.now() }, page, limit);
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}
