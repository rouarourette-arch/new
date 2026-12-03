
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { OnboardingJourney } from '../../../../generated/prisma/client.js';

export function Match(
  property: string,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'Match',
      target: object.constructor,
      propertyName: propertyName,
      constraints: [property],
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const [relatedPropertyName] = args.constraints;
          const relatedValue = (args.object as any)[relatedPropertyName];
          return value === relatedValue;
        },
        defaultMessage(args: ValidationArguments) {
          const [relatedPropertyName] = args.constraints;
          return `${args.property} must match ${relatedPropertyName}`;
        },
      },
    });
  };
}

const normalizeText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const normalizeWorkspaceType = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class RegisterDto {
  @ApiPropertyOptional({ enum: OnboardingJourney, description: 'Selected onboarding journey; used for navigation and discovery restrictions, not as a membership role.' })
  @IsOptional()
  @IsEnum(OnboardingJourney)
  onboardingJourney?: OnboardingJourney;

  @ApiProperty({
    example: 'Nadia Ben Ali',
    maxLength: 120,
  })
  @Transform(normalizeText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({
    example: 'nadia@example.com',
    maxLength: 255,
  })
  @Transform(normalizeEmail)
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email!: string;

  @ApiProperty({
    example: 'StrongPass123',
    minLength: 8,
    maxLength: 72,
    description:
      'Must contain at least one uppercase letter, one lowercase letter, and one number.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$/, {
    message:
      'Password must contain at least one uppercase letter, one lowercase letter, and one number.',
  })
  password!: string;

  @ApiPropertyOptional({
    example: 'StrongPass123',
    description: 'Must match password.',
  })
  @IsOptional()
  @IsString()
  @Match('password', { message: 'Passwords do not match' })
  confirmPassword?: string;

  @ApiPropertyOptional({
    example: '+21600000000',
    maxLength: 30,
  })
  @IsOptional()
  @Transform(normalizeText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({
    description: 'Workspace experience type: LIVING or BUILDING.',
    example: 'LIVING',
    enum: ['LIVING', 'BUILDING'],
  })
  @IsOptional()
  @Transform(normalizeWorkspaceType)
  @IsString()
  @IsIn(['LIVING', 'BUILDING'])
  communityType?: string;

  @ApiPropertyOptional({
    description: 'Alias for communityType.',
    example: 'LIVING',
    enum: ['LIVING', 'BUILDING', 'HOUSEHOLD'],
  })
  @IsOptional()
  @Transform(normalizeWorkspaceType)
  @IsString()
  @IsIn(['LIVING', 'BUILDING', 'HOUSEHOLD'])
  householdType?: string;

  @ApiPropertyOptional({
    description: 'Alias for communityType.',
    example: 'LIVING',
    enum: ['LIVING', 'BUILDING', 'HOUSEHOLD'],
  })
  @IsOptional()
  @Transform(normalizeWorkspaceType)
  @IsString()
  @IsIn(['LIVING', 'BUILDING', 'HOUSEHOLD'])
  workspaceType?: string;

  @ApiPropertyOptional({
    description: 'Initial workspace or residence name.',
    example: 'Sunny Loft 4B',
    maxLength: 100,
  })
  @IsOptional()
  @Transform(normalizeText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  workspaceName?: string;

  @ApiPropertyOptional({
    description: 'Street address for the initial workspace.',
    example: '15 Avenue Habib Bourguiba',
    maxLength: 255,
  })
  @IsOptional()
  @Transform(normalizeText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({
    description: 'City for the initial workspace.',
    example: 'Tunis',
    maxLength: 100,
  })
  @IsOptional()
  @Transform(normalizeText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    description: 'Number of floors for a building workspace.',
    example: 3,
    minimum: 1,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  numberOfFloors?: number;
}
