import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WorkspaceStatus } from '../../../../generated/prisma/client.js';

export class QueryAdminUsersDto {
  @ApiPropertyOptional({ description: 'Search by full name or email', example: 'John' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by active status' })
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Page number (default 1)', example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Page size limit (default 20, max 100)', example: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class UpdateUserStatusDto {
  @ApiProperty({ description: 'Active or suspended account status', example: false })
  @IsBoolean()
  isActive!: boolean;
}

export class QueryAdminWorkspacesDto {
  @ApiPropertyOptional({ description: 'Filter by workspace type', enum: ['BUILDING', 'HOUSEHOLD'] })
  @IsOptional()
  @IsIn(['BUILDING', 'HOUSEHOLD'])
  type?: 'BUILDING' | 'HOUSEHOLD';

  @ApiPropertyOptional({
    description: 'Filter by workspace status',
    enum: ['ACTIVE', 'ARCHIVED', 'SUSPENDED'],
  })
  @IsOptional()
  @IsIn(['ACTIVE', 'ARCHIVED', 'SUSPENDED'])
  status?: WorkspaceStatus;

  @ApiPropertyOptional({ description: 'Search by workspace name', example: 'Palmiers' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Page number (default 1)', example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Page size limit (default 20, max 100)', example: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class UpdateWorkspaceStatusDto {
  @ApiProperty({
    description: 'Updated workspace status',
    enum: ['ACTIVE', 'ARCHIVED', 'SUSPENDED'],
    example: 'SUSPENDED',
  })
  @IsIn(['ACTIVE', 'ARCHIVED', 'SUSPENDED'])
  status!: WorkspaceStatus;
}

