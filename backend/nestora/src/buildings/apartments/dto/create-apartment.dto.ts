import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateApartmentDto {
  @ApiProperty({
    example: 'A101',
    description: 'Apartment / Unit number or code',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(20)
  number!: string;

  @ApiProperty({
    example: 1,
    description: 'Floor number where apartment is situated',
  })
  @IsInt()
  floor!: number;

  @ApiProperty({
    example: 125.5,
    description: 'Surface area in square meters (used for pro-rata contribution allocation)',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  area!: number;

  @ApiPropertyOptional({
    example: '3-bedroom apartment facing the garden',
    description: 'Optional description of the apartment unit',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 850.5, description: 'Monthly rent charged to the apartment tenant, in TND' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  monthlyRent?: number | null;
}

export class UpdateApartmentDto {
  @ApiPropertyOptional({ example: 'A102' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  number?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  floor?: number;

  @ApiPropertyOptional({ example: 130.0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  area?: number;

  @ApiPropertyOptional({ example: 'Renovated unit' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 850.5, description: 'Monthly rent charged to the apartment tenant, in TND' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  monthlyRent?: number | null;
}

