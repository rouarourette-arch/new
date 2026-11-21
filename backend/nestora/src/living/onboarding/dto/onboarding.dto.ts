import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateOnboardingItemDto {
  @ApiProperty({ description: 'Roommate Name', example: 'Alex Morgan' })
  @IsString()
  @IsNotEmpty()
  roommateName: string;

  @ApiProperty({ description: 'Roommate Email', example: 'alex@example.com' })
  @IsString()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ description: 'Room or Unit', example: 'Bedroom B' })
  @IsString()
  @IsNotEmpty()
  roomOrUnit: string;

  @ApiPropertyOptional({ description: 'Move-in Date', example: '2026-12-01' })
  @IsDateString()
  @IsOptional()
  moveInDate?: string;

  @ApiPropertyOptional({ description: 'Assigned Keys' })
  @IsString()
  @IsOptional()
  assignedKeys?: string;

  @ApiPropertyOptional({ description: 'Orientation Notes' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Assigned User ID' })
  @IsString()
  @IsOptional()
  assignedToId?: string;
}

export class UpdateOnboardingItemDto {
  @ApiPropertyOptional({ description: 'Roommate Name' })
  @IsString()
  @IsOptional()
  roommateName?: string;

  @ApiPropertyOptional({ description: 'Roommate Email' })
  @IsString()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ description: 'Room or Unit' })
  @IsString()
  @IsOptional()
  roomOrUnit?: string;

  @ApiPropertyOptional({ description: 'Move-in Date' })
  @IsDateString()
  @IsOptional()
  moveInDate?: string;

  @ApiPropertyOptional({ description: 'Assigned Keys' })
  @IsString()
  @IsOptional()
  assignedKeys?: string;

  @ApiPropertyOptional({ description: 'Orientation Notes' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Status', example: 'COMPLETED' })
  @IsString()
  @IsOptional()
  checklistStatus?: string;

  @ApiPropertyOptional({ description: 'Assigned User ID' })
  @IsString()
  @IsOptional()
  assignedToId?: string;
}
