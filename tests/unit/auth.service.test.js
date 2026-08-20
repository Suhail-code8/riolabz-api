'use strict';

const bcrypt = require('bcrypt');
const User = require('../../src/models/User');
const authService = require('../../src/services/auth.service');
const { generateToken } = require('../../src/utils/jwt');
const {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
} = require('../../src/utils/AppError');

// Mock dependencies
jest.mock('bcrypt');
jest.mock('../../src/models/User');
jest.mock('../../src/utils/jwt');

describe('Auth Service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('register()', () => {
    const validData = {
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123',
    };

    test('successfully registers a user, hashing password and forcing customer role', async () => {
      // Setup mocks
      User.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
      bcrypt.hash.mockResolvedValue('hashed_password');

      const mockCreatedUser = {
        _id: 'user_id',
        name: 'John Doe',
        email: 'john@example.com',
        role: 'customer',
        isActive: true,
        password: 'hashed_password',
        toObject: jest.fn().mockReturnValue({
          _id: 'user_id',
          name: 'John Doe',
          email: 'john@example.com',
          role: 'customer',
          isActive: true,
          password: 'hashed_password',
        }),
      };

      User.create.mockResolvedValue(mockCreatedUser);
      generateToken.mockReturnValue('mock_jwt_token');

      // Call service
      const result = await authService.register(validData);

      // Assertions
      expect(User.findOne).toHaveBeenCalledWith({ email: 'john@example.com' });
      expect(bcrypt.hash).toHaveBeenCalledWith('password123', 12);

      // Ensure we explicitly passed role: 'customer' and isActive: true to create()
      expect(User.create).toHaveBeenCalledWith({
        name: 'John Doe',
        email: 'john@example.com',
        password: 'hashed_password',
        role: 'customer',
        isActive: true,
      });

      expect(generateToken).toHaveBeenCalledWith('user_id');
      expect(result.token).toBe('mock_jwt_token');
      expect(result.user.password).toBeUndefined(); // Password must be deleted
      expect(result.user.role).toBe('customer');
    });

    test('throws ConflictError if email already exists', async () => {
      User.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue({ _id: 'existing_id' }) });

      await expect(authService.register(validData)).rejects.toThrow(ConflictError);
      expect(User.create).not.toHaveBeenCalled();
    });

    test('ignores role in input and forces customer role', async () => {
      User.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
      bcrypt.hash.mockResolvedValue('hash');

      const maliciousData = { ...validData, role: 'admin' };

      const mockCreatedUser = {
        _id: 'user_id',
        toObject: jest.fn().mockReturnValue({ role: 'customer', password: 'hash' }),
      };
      User.create.mockResolvedValue(mockCreatedUser);

      await authService.register(maliciousData);

      expect(User.create).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'customer', // Malicious role ignored
        })
      );
    });
  });

  describe('login()', () => {
    test('successfully logs in with valid credentials', async () => {
      const mockUser = {
        _id: 'user_id',
        email: 'john@example.com',
        password: 'hashed_password',
        isActive: true,
        toObject: jest.fn().mockReturnValue({
          _id: 'user_id',
          email: 'john@example.com',
          password: 'hashed_password',
        }),
      };

      const selectMock = jest.fn().mockResolvedValue(mockUser);
      User.findOne.mockReturnValue({ select: selectMock });
      bcrypt.compare.mockResolvedValue(true);
      generateToken.mockReturnValue('mock_token');

      const result = await authService.login('john@example.com', 'password123');

      expect(User.findOne).toHaveBeenCalledWith({ email: 'john@example.com' });
      expect(selectMock).toHaveBeenCalledWith('+password');
      expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hashed_password');
      expect(result.token).toBe('mock_token');
      expect(result.user.password).toBeUndefined();
    });

    test('throws generic AuthenticationError for unknown email', async () => {
      User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });

      await expect(authService.login('unknown@example.com', 'pwd')).rejects.toThrow(
        AuthenticationError
      );
      await expect(authService.login('unknown@example.com', 'pwd')).rejects.toThrow(
        'Invalid credentials'
      );
    });

    test('throws generic AuthenticationError for wrong password', async () => {
      const mockUser = {
        _id: 'user_id',
        isActive: true,
        password: 'hash',
      };
      User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
      bcrypt.compare.mockResolvedValue(false);

      await expect(authService.login('john@example.com', 'wrong')).rejects.toThrow(
        AuthenticationError
      );
      await expect(authService.login('john@example.com', 'wrong')).rejects.toThrow(
        'Invalid credentials'
      );
    });

    test('throws AuthorizationError if account is deactivated', async () => {
      const mockUser = {
        _id: 'user_id',
        isActive: false, // Deactivated
        password: 'hash',
      };
      User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });

      await expect(authService.login('john@example.com', 'pwd')).rejects.toThrow(
        AuthorizationError
      );
      await expect(authService.login('john@example.com', 'pwd')).rejects.toThrow(
        'Account has been deactivated'
      );
    });
  });

  describe('updateMe()', () => {
    test('only updates allowed fields (name, avatar)', async () => {
      User.findByIdAndUpdate.mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: 'user_id' }),
      });

      const maliciousData = {
        name: 'New Name',
        avatar: 'new_url',
        role: 'admin', // Should be ignored
        isActive: false, // Should be ignored
        email: 'hack@hack.com', // Should be ignored
      };

      await authService.updateMe('user_id', maliciousData);

      expect(User.findByIdAndUpdate).toHaveBeenCalledWith(
        'user_id',
        { name: 'New Name', avatar: 'new_url' }, // Only safe fields passed
        expect.any(Object)
      );
    });
  });

  describe('changePassword()', () => {
    test('successfully changes password', async () => {
      const mockUser = {
        password: 'old_hash',
        save: jest.fn().mockResolvedValue(true),
      };
      User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
      bcrypt.compare.mockResolvedValue(true); // Old password matches
      bcrypt.hash.mockResolvedValue('new_hash');

      await authService.changePassword('user_id', 'old', 'new');

      expect(bcrypt.compare).toHaveBeenCalledWith('old', 'old_hash');
      expect(bcrypt.hash).toHaveBeenCalledWith('new', 12);
      expect(mockUser.password).toBe('new_hash');
      expect(mockUser.save).toHaveBeenCalled();
    });

    test('throws AuthenticationError if current password is incorrect', async () => {
      const mockUser = { password: 'old_hash' };
      User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(mockUser) });
      bcrypt.compare.mockResolvedValue(false); // Old password wrong

      await expect(authService.changePassword('user_id', 'wrong', 'new')).rejects.toThrow(
        AuthenticationError
      );
      await expect(authService.changePassword('user_id', 'wrong', 'new')).rejects.toThrow(
        'Incorrect current password'
      );
    });
  });
});
