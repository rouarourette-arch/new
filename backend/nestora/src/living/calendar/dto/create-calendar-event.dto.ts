import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCalendarEventDto {
  @ApiProperty({
    example: 'Deep House Cleaning Session',
    description: 'Title of shared household calendar event',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  title!: string;

  @ApiPropertyOptional({
    example: 'Everyone should be present Saturday morning',
    description: 'Optional event description',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    example: 'Main Kitchen & Living Room',
    description: 'Event location',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @ApiProperty({
    example: '2026-11-14T09:00:00Z',
    description: 'Start date and time (ISO string)',
  })
  @IsISO8601()
  startDate!: string;

  @ApiProperty({
    example: '2026-11-14T12:00:00Z',
    description: 'End date and time (ISO string)',
  })
  @IsISO8601()
  endDate!: string;
}

export class UpdateCalendarEventDto {
  @ApiPropertyOptional({ example: 'Updated session title' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({ example: 'Updated description' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 'Main Kitchen' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @ApiPropertyOptional({ example: '2026-11-14T10:00:00Z' })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-11-14T13:00:00Z' })
  @IsOptional()
  @IsISO8601()
  endDate?: string;
}

