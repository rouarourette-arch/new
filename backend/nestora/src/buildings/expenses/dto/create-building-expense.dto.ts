import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsArray,
  IsUUID,
  ArrayNotEmpty,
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

  @ApiProperty({
    description: 'Individual apartment bills (rent, water, electricity) or shared building expenses (maintenance, repairs, cleaning).',
    enum: ['RENT', 'WATER', 'ELECTRICITY', 'MAINTENANCE', 'REPAIRS', 'CLEANING'],
    example: 'MAINTENANCE',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['RENT', 'WATER', 'ELECTRICITY', 'MAINTENANCE', 'REPAIRS', 'CLEANING'])
  category: string;

  @ApiProperty({ description: 'Date expense was incurred', example: '2026-03-01' })
  @IsDateString()
  expenseDate: string;

  @ApiPropertyOptional({
    description: 'Due date for apartment contribution payments',
    example: '2026-03-31',
  })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({ description: 'Apartments explicitly included; may include vacant apartments' })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  apartmentIds?: string[];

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

  @ApiPropertyOptional({ description: 'Revised total contribution amount' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount?: number;

  @ApiPropertyOptional({ description: 'Revised contribution due date' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

