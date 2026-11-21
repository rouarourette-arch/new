import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateHouseholdRuleDto {
  @ApiProperty({ description: 'Rule Title', example: 'Quiet Hours' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Rule Description', example: 'Noise should be kept to a minimum after 22:00' })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiProperty({ description: 'Category', example: 'Noise & Quiet Hours' })
  @IsString()
  @IsNotEmpty()
  category: string;
}

export class UpdateHouseholdRuleDto {
  @ApiPropertyOptional({ description: 'Rule Title' })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ description: 'Rule Description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Category' })
  @IsString()
  @IsOptional()
  category?: string;

  @ApiPropertyOptional({ description: 'Active Status' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
