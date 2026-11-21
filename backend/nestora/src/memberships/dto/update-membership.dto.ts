import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { MembershipStatus } from '../../../../generated/prisma/client.js';

export class UpdateMembershipDto {
  @ApiPropertyOptional({
    enum: MembershipStatus,
    example: MembershipStatus.SUSPENDED,
    description: 'Updated membership status (ACTIVE, SUSPENDED, LEFT)',
  })
  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;

  @ApiPropertyOptional({
    example: 'd3b07384-d113-4670-8b1b-2615a6b0c2a8',
    description: 'Updated role ID to assign to the member',
  })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

