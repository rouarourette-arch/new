import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateShoppingItemDto {
  @ApiProperty({
    example: 'Olive Oil 1L',
    description: 'Name of the item to purchase',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({
    example: 2,
    description: 'Quantity needed',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  quantity!: number;
}

export class UpdateShoppingItemDto {
  @ApiPropertyOptional({
    example: 'Olive Oil Extra Virgin 1L',
    description: 'Updated item name',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    example: 3,
    description: 'Updated quantity',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  quantity?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether the item has been purchased',
  })
  @IsOptional()
  @IsBoolean()
  isPurchased?: boolean;
}

export class ReviewShoppingItemDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  approve!: boolean;
}

