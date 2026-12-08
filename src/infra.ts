import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from './domain/errors';
import { PasswordHasher, TokenPayload, TokenService } from './services/authService';

export class BcryptHasher implements PasswordHasher {
  constructor(private readonly rounds = 10) {}
  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.rounds);
  }
  compare(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}

export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: jwt.SignOptions['expiresIn'] = '1d',
  ) {}

  sign(payload: TokenPayload): string {
    return jwt.sign({ role: payload.role }, this.secret, { subject: payload.sub, expiresIn: this.expiresIn, algorithm: 'HS256' });
  }

  verify(token: string): TokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
      if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || (decoded.role !== 'student' && decoded.role !== 'coordinator')) {
        throw new Error('unexpected token payload');
      }
      return { sub: decoded.sub, role: decoded.role };
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }
}
