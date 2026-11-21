import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateWorkspaceDto {
  @ApiPropertyOptional({
    example: 'Résidence Les Palmiers - Bloc A',
    description: 'Updated name of the workspace',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    example: 'Updated workspace description',
    description: 'Updated description of the workspace',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    example: '20 Rue de la République',
    description: 'Updated address for building or household',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({
    example: 'Ariana',
    description: 'Updated city (for building)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    example: 8,
    description: 'Updated number of floors (for building)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  numberOfFloors?: number;
}

