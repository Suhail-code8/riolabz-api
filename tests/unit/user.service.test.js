'use strict';

const mongoose = require('mongoose');

// Mock mongoose startSession
jest.spyOn(mongoose, 'startSession').mockResolvedValue({
  startTransaction: jest.fn(),
  commitTransaction: jest.fn(),
  abortTransaction: jest.fn(),
  endSession: jest.fn(),
});

const { updateUserStatus } = require('../../src/services/user.service');
const User = require('../../src/models/User');
const { NotFoundError, BusinessLogicError } = require('../../src/utils/AppError');

jest.mock('../../src/models/User');

describe('User Service Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('updateUserStatus', () => {
    const adminId = new mongoose.Types.ObjectId();
    const targetUserId = new mongoose.Types.ObjectId();

    it('throws BusinessLogicError on self-deactivation', async () => {
      await expect(updateUserStatus(adminId.toString(), false, adminId)).rejects.toThrow(
        BusinessLogicError
      );
    });

    it('throws NotFoundError if target user does not exist', async () => {
      User.findById.mockReturnValue({
        session: jest.fn().mockResolvedValue(null),
      });

      await expect(updateUserStatus(targetUserId.toString(), false, adminId)).rejects.toThrow(
        NotFoundError
      );
    });

    it('throws BusinessLogicError if deactivating the last active admin', async () => {
      const targetUser = {
        _id: targetUserId,
        role: 'admin',
        isActive: true,
      };

      User.findById.mockReturnValue({
        session: jest.fn().mockResolvedValue(targetUser),
      });
      User.findByIdAndUpdate.mockResolvedValue({});
      User.countDocuments.mockReturnValue({
        session: jest.fn().mockResolvedValue(1), // only 1 active admin left
      });

      await expect(updateUserStatus(targetUserId.toString(), false, adminId)).rejects.toThrow(
        BusinessLogicError
      );
    });
  });
});
