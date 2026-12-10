import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SplitMethod } from '../split-engine.js';

export class ParticipantShareDto {
  @ApiProperty({
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    description: 'User ID of the participating roommate',
  })
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @ApiPropertyOptional({
    example: 33.33,
    description: 'Required if splitMethod is PERCENTAGE',
  })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  percentage?: number;

  @ApiPropertyOptional({
    example: 45.5,
    description: 'Required if splitMethod is EXACT',
  })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  amount?: number;
}

export class CreateExpenseDto {
  @ApiPropertyOptional({ description: 'Stable client request ID used to safely retry expense creation' })
  @IsOptional()
  @IsUUID()
  creationRequestId?: string;

  @ApiProperty({
    example: 'Weekly Supermarket Haul',
    description: 'Title of the shared expense',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  title!: string;

  @ApiPropertyOptional({
    example: 'Groceries from Carrefour',
    description: 'Optional description or breakdown',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    example: 120.5,
    description: 'Total monetary expense amount',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @ApiProperty({
    example: 'GROCERIES',
    description: 'Category of expense (e.g., GROCERIES, UTILITIES, HOUSEHOLD, RENT)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  category!: string;

  @ApiPropertyOptional({
    example: '2026-11-05',
    description: 'Date the expense occurred (YYYY-MM-DD), defaults to today',
  })
  @IsOptional()
  @IsISO8601()
  expenseDate?: string;

  @ApiPropertyOptional({
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    description: 'User who paid for the expense (defaults to the current user)',
  })
  @IsOptional()
  @IsUUID()
  payerUserId?: string;

  @ApiProperty({
    enum: SplitMethod,
    example: SplitMethod.EQUAL,
    description: 'Method to split the expense: EQUAL, PERCENTAGE, or EXACT',
  })
  @IsEnum(SplitMethod)
  splitMethod!: SplitMethod;

  @ApiProperty({
    type: [ParticipantShareDto],
    description: 'List of participating roommates sharing the expense',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ParticipantShareDto)
  participants!: ParticipantShareDto[];
}

