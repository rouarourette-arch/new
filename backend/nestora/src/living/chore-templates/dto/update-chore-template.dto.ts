import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Min,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ChoreFrequency } from '../../../../../generated/prisma/client.js';

export class UpdateChoreTemplateDto {
  @ApiPropertyOptional({ example: 'Clean the kitchen' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({ example: 'Wipe counters and mop the floor' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({ enum: ChoreFrequency })
  @IsOptional()
  @IsEnum(ChoreFrequency)
  frequency?: ChoreFrequency;

  @ApiPropertyOptional({ example: 10, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  customIntervalDays?: number;

  @ApiPropertyOptional({ example: '2026-12-15', description: 'Calendar date in YYYY-MM-DD format' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({ example: '2027-03-01', description: 'Use null to remove the end date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  endDate?: string | null;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  dueOffsetDays?: number;
}
