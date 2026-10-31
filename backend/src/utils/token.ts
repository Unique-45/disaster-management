import jwt from 'jsonwebtoken';
import { loadConfig } from '../config/env.js';
import type { AuthUser, JwtTokenPayload } from '../types/auth.types.js';

const JWT_ALGORITHM = 'HS256';

export function generateToken(user: AuthUser, expiresIn: string = '24h'): string {
  const config = loadConfig();
  const payload: JwtTokenPayload = {
    userId: user.id,
    role: user.role,
    displayName: user.displayName ?? null
  };
  return jwt.sign(payload, config.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn
  } as jwt.SignOptions);
}

export function verifyToken(token: string): AuthUser {
  const config = loadConfig();
  const decoded = jwt.verify(token, config.jwtSecret, {
    algorithms: [JWT_ALGORITHM]
  }) as JwtTokenPayload;

  return {
    id: decoded.userId,
    role: decoded.role,
    displayName: decoded.displayName
  };
}
