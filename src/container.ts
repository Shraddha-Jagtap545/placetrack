import { Repositories } from './repositories/interfaces';
import { ApplicationService } from './services/applicationService';
import { AuthService, PasswordHasher, TokenService } from './services/authService';
import { DriveService } from './services/driveService';
import { StudentService } from './services/studentService';

export interface ServiceDeps {
  repos: Repositories;
  hasher: PasswordHasher;
  tokens: TokenService;
  coordinatorInviteCode?: string;
  now?: () => Date;
}

/** Wires the repositories into the services. Used by the real server and by the tests. */
export function createServices(deps: ServiceDeps) {
  const now = deps.now ?? (() => new Date());
  const { repos } = deps;
  return {
    auth: new AuthService(repos.users, deps.hasher, deps.tokens, { coordinatorInviteCode: deps.coordinatorInviteCode }, now),
    students: new StudentService(repos.students),
    drives: new DriveService(repos.companies, repos.drives, now),
    applications: new ApplicationService(repos.drives, repos.students, repos.applications, now),
  };
}
export type Services = ReturnType<typeof createServices>;
