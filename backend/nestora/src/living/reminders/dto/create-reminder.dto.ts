import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateReminderDto {
  @ApiProperty({
    example: 'Pay Electricity bill before deadline',
    description: 'Title of reminder alert',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  title!: string;

  @ApiPropertyOptional({
    example: 'Check the STEG invoice under the microwave',
    description: 'Message details',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;

  @ApiPropertyOptional({
    example: 'BILL',
    description: 'Reminder Category (BILL, TASK, EVENT, MAINTENANCE, GENERAL)',
  })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty({
    example: '2026-11-15T09:00:00Z',
    description: 'Target date and time for the reminder',
  })
  @IsISO8601()
  reminderDate!: string;

  @ApiPropertyOptional({ example: 'user-uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  assignedMemberId?: string | null;
}

export class UpdateReminderDto {
  @ApiPropertyOptional({ example: 'Updated title' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({ example: 'Updated message' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;

  @ApiPropertyOptional({ example: 'TASK' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ example: '2026-11-16T10:00:00Z' })
  @IsOptional()
  @IsISO8601()
  reminderDate?: string;

  @ApiPropertyOptional({ example: 'user-uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  assignedMemberId?: string | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isCompleted?: boolean;
}

