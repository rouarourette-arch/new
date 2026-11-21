import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateBudgetDto {
  @ApiProperty({
    example: 'November 2026 Household Budget',
    description: 'Name of the budget',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({
    example: 600.0,
    description: 'Budget limit amount',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @ApiProperty({
    example: 'MONTHLY',
    description: 'Period: MONTHLY, WEEKLY, or CUSTOM',
  })
  @IsString()
  @IsNotEmpty()
  period!: string;

  @ApiProperty({
    example: '2026-11-01',
    description: 'Start date (YYYY-MM-DD)',
  })
  @IsISO8601()
  startDate!: string;

  @ApiProperty({
    example: '2026-11-30',
    description: 'End date (YYYY-MM-DD)',
  })
  @IsISO8601()
  endDate!: string;
}

export class UpdateBudgetDto {
  @ApiPropertyOptional({ example: 'Updated Budget Name' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ example: 700.0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount?: number;

  @ApiPropertyOptional({ example: 'MONTHLY' })
  @IsOptional()
  @IsString()
  period?: string;

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @IsISO8601()
  endDate?: string;
}

