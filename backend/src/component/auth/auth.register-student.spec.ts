import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { AuthService } from './auth.service';

describe('AuthService student registration and activation', () => {
  let service: AuthService;
  let prisma: any;
  let email: any;

  const dto = {
    email: 'attacker@evil.test',
    password: 'StrongPass1!',
    firstName: 'Eve',
    lastName: 'Attacker',
    phone: '90000001',
    cin: 'MOCK00001',
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn<any>().mockResolvedValue(null),
        findFirst: jest.fn<any>(),
        create: jest.fn<any>().mockResolvedValue({ id: 'user-new', email: dto.email, firstName: 'Eve' }),
      },
      creditClient: {
        findFirst: jest.fn<any>(),
        create: jest.fn<any>().mockResolvedValue({ id: 'client-new' }),
        update: jest.fn<any>(),
      },
      emailActivationToken: {
        findMany: jest.fn<any>(),
        updateMany: jest.fn<any>(),
        create: jest.fn<any>(),
      },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prisma)),
    };
    email = {
      sendMail: jest.fn<any>().mockResolvedValue({ messageId: '1' }),
      getBiblioSquadLogoAttachment: jest.fn<any>().mockReturnValue({}),
    };
    service = new AuthService(
      prisma,
      { get: jest.fn().mockReturnValue({ FRONT_URL: 'http://localhost:3000', SMTP_SEND: 'no-reply@x.tn' }) } as any,
      { renderTemplate: jest.fn<any>().mockResolvedValue('<html/>') } as any,
      email,
      {
        generateResetPasswordToken: jest.fn().mockReturnValue('activation-token'),
        hashResetPasswordToken: jest.fn().mockReturnValue('hash'),
      } as any,
    );
  });

  it("does not link to an existing customer found by someone else's phone or CIN", async () => {
    // No customer has this email, but one has this phone/CIN: that is not proof of identity.
    prisma.creditClient.findFirst
      .mockResolvedValueOnce(null) // lookup by email
      .mockResolvedValueOnce({ id: 'victim-client' }); // lookup by phone/CIN

    await expect(service.registerStudent(dto as any)).rejects.toThrow(ConflictException);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.creditClient.update).not.toHaveBeenCalled();
  });

  it('links an existing till customer (same email, no account yet) and activates them at once', async () => {
    prisma.creditClient.findFirst.mockResolvedValueOnce({
      id: 'client-1',
      email: dto.email,
      phone: null,
      cin: null,
      firstName: 'Eve',
      lastName: 'A',
      user: null,
    });

    const result = await service.registerStudent(dto as any);

    // Linked to their existing customer record (points and history carry over), active right
    // away with the password they typed, and no confirmation email.
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ creditClientId: 'client-1', status: 'ACTIVE' }),
    });
    expect(prisma.creditClient.create).not.toHaveBeenCalled();
    expect(email.sendMail).not.toHaveBeenCalled();
    expect(result).toEqual({ email: dto.email, activated: true });
  });

  it('tells someone who already has an account to sign in instead', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'existing-user' });

    await expect(service.registerStudent(dto as any)).rejects.toThrow('Sign in instead');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('creates a new customer that is active at once, with no confirmation email', async () => {
    prisma.creditClient.findFirst.mockResolvedValue(null);

    const result = await service.registerStudent(dto as any);

    expect(prisma.creditClient.create).toHaveBeenCalled();
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ creditClientId: 'client-new', status: 'ACTIVE' }),
    });
    expect(email.sendMail).not.toHaveBeenCalled();
    expect(result).toEqual({ email: dto.email, activated: true });
  });

  describe('resendStudentActivation', () => {
    it('re-sends for a student who registered and never activated', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1', email: 'a@x.tn', firstName: 'A' });
      prisma.emailActivationToken.findMany.mockResolvedValue([{ usedAt: null }]);

      await expect(service.resendStudentActivation('u1')).resolves.toBe(true);
      expect(email.sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'a@x.tn' }));
    });

    it('refuses for an account that was active once (disabled by staff)', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1', email: 'a@x.tn', firstName: 'A' });
      prisma.emailActivationToken.findMany.mockResolvedValue([{ usedAt: new Date() }]);

      await expect(service.resendStudentActivation('u1')).resolves.toBe(false);
      expect(email.sendMail).not.toHaveBeenCalled();
    });

    it('refuses for an account that never had an activation link', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1', email: 'a@x.tn', firstName: 'A' });
      prisma.emailActivationToken.findMany.mockResolvedValue([]);

      await expect(service.resendStudentActivation('u1')).resolves.toBe(false);
    });

    it('refuses when the user is not an inactive student', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(service.resendStudentActivation('u1')).resolves.toBe(false);
    });
  });
});
