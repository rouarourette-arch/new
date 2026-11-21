import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateHouseholdDto {
  @ApiPropertyOptional({
    example: 'Coloc Lac 2 - Rénovée',
    description: 'Updated household name',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    example: 'Updated description for the shared flat',
    description: 'Updated household description',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    example: '12 Rue du Lac Biwa, Les Berges du Lac',
    description: 'Updated street address',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;
}

