import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsISO8601,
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
import { ParticipantShareDto } from './create-expense.dto.js';
import { SplitMethod } from '../split-engine.js';

export class UpdateExpenseDto {
  @ApiPropertyOptional({
    example: 'Updated Supermarket Haul',
    description: 'Updated title',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({
    example: 'Updated description',
    description: 'Updated description',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    example: 140.0,
    description: 'Updated total amount',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount?: number;

  @ApiPropertyOptional({
    example: 'GROCERIES',
    description: 'Updated category',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({
    example: '2026-11-06',
    description: 'Updated expense date',
  })
  @IsOptional()
  @IsISO8601()
  expenseDate?: string;

  @ApiPropertyOptional({
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    description: 'Updated payer user ID',
  })
  @IsOptional()
  @IsUUID()
  payerUserId?: string;

  @ApiPropertyOptional({
    enum: SplitMethod,
    example: SplitMethod.EQUAL,
    description: 'Updated split method',
  })
  @IsOptional()
  @IsEnum(SplitMethod)
  splitMethod?: SplitMethod;

  @ApiPropertyOptional({
    type: [ParticipantShareDto],
    description: 'Updated participants breakdown',
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ParticipantShareDto)
  participants?: ParticipantShareDto[];
}

