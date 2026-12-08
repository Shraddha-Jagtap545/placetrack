import { randomUUID } from 'node:crypto';
import { ForbiddenError, NotFoundError, UnauthorizedError, ConflictError } from '../domain/errors';
import { PublicUser, Role, User } from '../domain/types';
import { UserRepository } from '../repositories/interfaces';

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hash: string): Promise<boolean>;
}

export interface TokenPayload {
  sub: string;
  role: Role;
}
export interface TokenService {
  sign(payload: TokenPayload): string;
  /** Throws UnauthorizedError when the token is invalid or expired. */
  verify(token: string): TokenPayload;
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  role?: Role;
  inviteCode?: string;
}

const toPublic = ({ passwordHash: _ignored, ...rest }: User): PublicUser => rest;

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly options: { coordinatorInviteCode?: string },
    private readonly now: () => Date = () => new Date(),
  ) {}

  async register(input: RegisterInput): Promise<PublicUser> {
    const role: Role = input.role ?? 'student';

    // Anyone can be a student, but coordinators need the invite code set by the admin.
    if (role === 'coordinator') {
      const expected = this.options.coordinatorInviteCode;
      if (!expected || input.inviteCode !== expected) {
        throw new ForbiddenError('A valid invite code is required to register as a coordinator');
      }
    }

    const email = input.email.trim().toLowerCase();
    if (await this.users.findByEmail(email)) {
      throw new ConflictError('An account with this email already exists');
    }

    const user: User = {
      id: randomUUID(),
      email,
      name: input.name.trim(),
      role,
      passwordHash: await this.hasher.hash(input.password),
      createdAt: this.now().toISOString(),
    };
    await this.users.create(user);
    return toPublic(user);
  }

  async login(email: string, password: string): Promise<{ token: string; user: PublicUser }> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    const passwordOk = user ? await this.hasher.compare(password, user.passwordHash) : false;
    // Same message for "no such user" and "wrong password" so accounts cannot be probed.
    if (!user || !passwordOk) throw new UnauthorizedError('Invalid email or password');
    return { token: this.tokens.sign({ sub: user.id, role: user.role }), user: toPublic(user) };
  }

  async getUser(id: string): Promise<PublicUser> {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundError('User not found');
    return toPublic(user);
  }
}
