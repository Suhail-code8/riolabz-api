'use strict';

const { generateToken, verifyToken } = require('../../src/utils/jwt');
const { AuthenticationError } = require('../../src/utils/AppError');

describe('JWT Utility', () => {
  const mockUserId = '507f1f77bcf86cd799439011';

  describe('generateToken()', () => {
    test('generates a valid string token', () => {
      const token = generateToken(mockUserId);
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3);
    });

    test('embeds only the "sub" claim and standard JWT fields (iat, exp)', () => {
      const token = generateToken(mockUserId);
      const decoded = verifyToken(token);

      expect(decoded.sub).toBe(mockUserId);
      expect(decoded.iat).toBeDefined();
      expect(decoded.exp).toBeDefined();
      expect(decoded.role).toBeUndefined();
      expect(decoded.email).toBeUndefined();
    });
  });

  describe('verifyToken()', () => {
    test('successfully verifies a valid token', () => {
      const token = generateToken(mockUserId);
      const decoded = verifyToken(token);
      expect(decoded.sub).toBe(mockUserId);
    });

    test('throws AuthenticationError when no token is provided', () => {
      expect(() => verifyToken(null)).toThrow(AuthenticationError);
      expect(() => verifyToken(null)).toThrow('No token provided');
    });

    test('throws AuthenticationError for malformed tokens', () => {
      expect(() => verifyToken('not.a.real.token')).toThrow(AuthenticationError);
      expect(() => verifyToken('not.a.real.token')).toThrow('Invalid token');
    });

    test('throws AuthenticationError for tokens signed with a different secret', () => {
      const jwt = require('jsonwebtoken');
      const badToken = jwt.sign({ sub: mockUserId }, 'wrong-secret');

      expect(() => verifyToken(badToken)).toThrow(AuthenticationError);
      expect(() => verifyToken(badToken)).toThrow('Invalid token');
    });
  });
});
