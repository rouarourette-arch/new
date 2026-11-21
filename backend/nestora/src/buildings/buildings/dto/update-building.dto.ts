import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class UpdateBuildingDto {
  @ApiPropertyOptional({
    example: '15 Avenue Habib Bourguiba - Résidence Les Palmiers',
    description: 'Updated street address',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({
    example: 'Tunis',
    description: 'Updated city',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    example: 8,
    description: 'Updated total number of floors',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  numberOfFloors?: number;
}

