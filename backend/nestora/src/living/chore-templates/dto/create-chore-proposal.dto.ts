import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Matches,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { ChoreFrequency } from '../../../../../generated/prisma/client.js';

export class CreateChoreProposalDto {
  @ApiProperty({ example: 'Clean the kitchen', minLength: 2, maxLength: 100 })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title!: string;

  @ApiPropertyOptional({ example: 'Wipe counters and mop the floor', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ enum: ChoreFrequency })
  @IsEnum(ChoreFrequency)
  frequency!: ChoreFrequency;

  @ApiPropertyOptional({ example: 10, minimum: 1, maximum: 365 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  customIntervalDays?: number;

  @ApiProperty({ example: '2026-12-15', description: 'Calendar date in YYYY-MM-DD format' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  startDate!: string;

  @ApiPropertyOptional({ example: '2027-03-01', description: 'Optional final calendar date in YYYY-MM-DD format' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  endDate?: string;

  @ApiPropertyOptional({ example: 0, minimum: 0, maximum: 365 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  dueOffsetDays?: number;

  @ApiProperty({ type: [String], format: 'uuid', description: 'Ordered eligible household rotation members' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  rotationMemberUserIds!: string[];
}
