import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { MembershipStatus } from '../../../../generated/prisma/client.js';

type EditableMembershipStatus = 'ACTIVE' | 'SUSPENDED';

export class UpdateMembershipDto {
  @ApiPropertyOptional({
    enum: [MembershipStatus.ACTIVE, MembershipStatus.SUSPENDED],
    example: MembershipStatus.SUSPENDED,
    description: 'Set an active membership to SUSPENDED or explicitly restore a SUSPENDED membership to ACTIVE. LEFT is permanent.',
  })
  @IsOptional()
  @IsIn([MembershipStatus.ACTIVE, MembershipStatus.SUSPENDED])
  status?: EditableMembershipStatus;

  @ApiPropertyOptional({
    example: 'd3b07384-d113-4670-8b1b-2615a6b0c2a8',
    description: 'Updated role ID to assign to the member',
  })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

