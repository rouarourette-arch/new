import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength, Matches } from 'class-validator';

export class CreateShoppingListDto {
  @ApiProperty({
    example: 'Weekend Barbecue Supplies',
    description: 'Name of the shared shopping list',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ enum: ['MONTHLY', 'RESTOCK'], default: 'RESTOCK' })
  @IsOptional()
  @IsIn(['MONTHLY', 'RESTOCK'])
  listType?: 'MONTHLY' | 'RESTOCK';

  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  monthKey?: string;
}

