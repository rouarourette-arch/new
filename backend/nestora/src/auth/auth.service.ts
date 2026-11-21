import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const passwordHash = await bcrypt.hash(dto.password, 12);

    try {
      const result = await this.prisma.$transaction(async (transaction) => {
        const createdUser = await transaction.user.create({
          data: {
            fullName: dto.fullName.trim(),
            email,
            passwordHash,
            phone: dto.phone?.trim() || null,
            accountSettings: {
              create: {
                language: 'en',
                theme: 'system',
                emailNotifications: true,
                pushNotifications: true,
              },
            },
          },
        });

        await transaction.auditLog.create({
          data: {
            action: 'USER_REGISTERED',
            entityType: 'USER',
            entityId: createdUser.id,
            userId: createdUser.id,
          },
        });

        let initialWorkspace: { id: string; name: string; type: string } | null = null;
        const requestedType = dto.communityType || dto.workspaceType || dto.householdType;
        if (requestedType || dto.workspaceName) {
          const isBuilding = (requestedType || '').toUpperCase() === 'BUILDING';
          const wsName = dto.workspaceName?.trim() || (isBuilding ? 'My Building' : 'My Shared Home');

          if (transaction.role && typeof transaction.role.findFirst === 'function') {
            const ownerRole = await transaction.role.findFirst({
              where: {
                workspaceId: null,
                name: 'OWNER',
              },
            });

            if (ownerRole && transaction.workspace) {
              const createdWs = await transaction.workspace.create({
                data: {
                  name: wsName,
                  status: 'ACTIVE',
                  ...(isBuilding
                    ? {
                        building: {
                          create: {
                            address: dto.address?.trim() || '1 Main Street',
                            city: dto.city?.trim() || 'Tunis',
                            numberOfFloors: dto.numberOfFloors || 3,
                          },
                        },
                      }
                    : {
                        household: {
                          create: {
                            name: wsName,
                            address: dto.address?.trim() || null,
                          },
                        },
                      }),
                },
                include: {
                  building: true,
                  household: true,
                },
              });

              if (transaction.membership) {
                await transaction.membership.create({
                  data: {
                    userId: createdUser.id,
                    workspaceId: createdWs.id,
                    roleId: ownerRole.id,
                    status: 'ACTIVE',
                    joinedAt: new Date(),
                  },
                });
              }

              await transaction.auditLog.create({
                data: {
                  action: 'WORKSPACE_CREATED',
                  entityType: 'WORKSPACE',
                  entityId: createdWs.id,
                  userId: createdUser.id,
                },
              });

              initialWorkspace = {
                id: createdWs.id,
                name: createdWs.name,
                type: isBuilding ? 'BUILDING' : 'LIVING',
              };
            }
          }
        }

        return { createdUser, initialWorkspace };
      });

      const accessToken = await this.createAccessToken(result.createdUser.id, result.createdUser.email);
      return {
        user: this.toPublicUser(result.createdUser),
        accessToken,
        workspace: result.initialWorkspace,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !user.isActive || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'USER_LOGIN',
        entityType: 'USER',
        entityId: user.id,
        userId: user.id,
      },
    });

    const accessToken = await this.createAccessToken(user.id, user.email);
    return { user: this.toPublicUser(user), accessToken };
  }

  async logout(token?: string): Promise<void> {
    if (!token) {
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<AuthTokenPayload>(token);
      await this.prisma.auditLog.create({
        data: {
          action: 'USER_LOGOUT',
          entityType: 'USER',
          entityId: payload.sub,
          userId: payload.sub,
        },
      });
    } catch {
      return;
    }
  }

  private async createAccessToken(userId: string, email: string): Promise<string> {
    return this.jwtService.signAsync({ sub: userId, email } satisfies AuthTokenPayload);
  }

  private toPublicUser(user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    avatar: string | null;
    createdAt: Date;
    isActive: boolean;
  }) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      createdAt: user.createdAt,
      isActive: user.isActive,
    };
  }
}
