import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBuildingExpenseDto {
  @ApiProperty({ description: 'Expense title / designation', example: 'Elevator Monthly Maintenance' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({ description: 'Expense detailed description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Total expense amount in DT / currency', example: 1200.0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  @ApiProperty({ description: 'Expense category', example: 'MAINTENANCE' })
  @IsString()
  @IsNotEmpty()
  category: string;

  @ApiProperty({ description: 'Date expense was incurred', example: '2026-03-01' })
  @IsDateString()
  expenseDate: string;

  @ApiPropertyOptional({
    description: 'Allocation distribution strategy across apartments',
    enum: ['AREA_PRORATA', 'EQUAL'],
    default: 'AREA_PRORATA',
  })
  @IsOptional()
  @IsIn(['AREA_PRORATA', 'EQUAL'])
  allocationMethod?: 'AREA_PRORATA' | 'EQUAL';

  @ApiPropertyOptional({
    description: 'Due date for apartment contribution payments',
    example: '2026-03-31',
  })
  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class UpdateBuildingExpenseDto {
  @ApiPropertyOptional({ description: 'Expense title' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ApiPropertyOptional({ description: 'Expense description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Expense category' })
  @IsOptional()
  @IsString()
  category?: string;
}

