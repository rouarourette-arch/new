import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { WorkspaceStatus } from '../../../../generated/prisma/client.js';

export class UpdateWorkspaceStatusDto {
  @ApiProperty({
    enum: WorkspaceStatus,
    example: WorkspaceStatus.ARCHIVED,
    description: 'Updated workspace status: ACTIVE, ARCHIVED, or SUSPENDED',
  })
  @IsNotEmpty()
  @IsEnum(WorkspaceStatus)
  status!: WorkspaceStatus;
}

