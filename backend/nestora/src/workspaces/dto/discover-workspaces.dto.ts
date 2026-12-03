import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export enum DiscoveryWorkspaceType {
  LIVING = 'LIVING',
  BUILDING = 'BUILDING',
}

export enum DiscoveryWorkspaceSort {
  NEWEST = 'NEWEST',
  NAME_ASC = 'NAME_ASC',
  NAME_DESC = 'NAME_DESC',
}

export class DiscoverWorkspacesDto {
  @ApiPropertyOptional({ enum: DiscoveryWorkspaceType })
  @IsOptional()
  @IsEnum(DiscoveryWorkspaceType)
  type?: DiscoveryWorkspaceType;

  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;

  @ApiPropertyOptional({ enum: DiscoveryWorkspaceSort, default: DiscoveryWorkspaceSort.NEWEST })
  @IsOptional()
  @IsEnum(DiscoveryWorkspaceSort)
  sort: DiscoveryWorkspaceSort = DiscoveryWorkspaceSort.NEWEST;
}
