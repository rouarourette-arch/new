import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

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
}

