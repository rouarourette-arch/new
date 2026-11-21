import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Nadia Ben Ali' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: 'nadia@example.com' })
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({
    minLength: 8,
    maxLength: 72,
    description: 'Must contain at least 1 uppercase letter, 1 lowercase letter, and 1 number',
    example: 'StrongPass123',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$/, {
    message: 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
  })
  password!: string;

  @ApiPropertyOptional({ required: false, example: '+21600000000' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({
    description: 'Workspace experience type: LIVING or BUILDING',
    example: 'LIVING',
  })
  @IsOptional()
  @IsString()
  communityType?: string;

  @ApiPropertyOptional({
    description: 'Alias for communityType',
    example: 'LIVING',
  })
  @IsOptional()
  @IsString()
  householdType?: string;

  @ApiPropertyOptional({
    description: 'Alias for communityType',
    example: 'LIVING',
  })
  @IsOptional()
  @IsString()
  workspaceType?: string;

  @ApiPropertyOptional({
    description: 'Initial workspace or residence name',
    example: 'Sunny Loft 4B',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  workspaceName?: string;

  @ApiPropertyOptional({
    description: 'Street address for initial workspace',
    example: '15 Avenue Habib Bourguiba',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({
    description: 'City for initial workspace',
    example: 'Tunis',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    description: 'Number of floors (for building workspace)',
    example: 3,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  numberOfFloors?: number;
}
