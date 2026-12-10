import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateManualDebtDto {
  @ApiProperty({ description: 'Active household member who owes the amount' })
  @IsUUID()
  debtorId!: string;

  @ApiProperty({ description: 'Active household member who is owed the amount' })
  @IsUUID()
  creditorId!: string;

  @ApiProperty({ example: 50, description: 'Debt amount in TND' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @ApiProperty({ example: 'Personal loan for groceries' })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  description!: string;

  @ApiPropertyOptional({ example: '2026-12-15' })
  @IsOptional()
  @IsISO8601()
  dueDate?: string;
}
