import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export enum WorkspaceType {
  BUILDING = 'BUILDING',
  HOUSEHOLD = 'HOUSEHOLD',
}

export class CreateWorkspaceDto {
  @ApiProperty({
    example: 'Résidence Les Palmiers',
    description: 'Name of the workspace',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({
    example: 'Residential co-ownership in downtown',
    description: 'Optional description of the workspace',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    enum: WorkspaceType,
    example: WorkspaceType.BUILDING,
    description: 'Type of workspace: BUILDING or HOUSEHOLD',
  })
  @IsEnum(WorkspaceType)
  type!: WorkspaceType;

  // Building specific fields
  @ApiPropertyOptional({
    example: '15 Avenue Habib Bourguiba',
    description: 'Street address (required for BUILDING, optional for HOUSEHOLD)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({
    example: 'Tunis',
    description: 'City (required for BUILDING)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    example: 6,
    description: 'Number of floors in building (required for BUILDING)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  numberOfFloors?: number;
}

