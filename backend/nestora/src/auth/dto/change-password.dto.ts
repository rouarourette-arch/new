import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Match } from './register.dto.js';

export class ChangePasswordDto {
  @ApiProperty({
    description: 'Current account password.',
    example: 'CurrentStrongPass123',
    maxLength: 72,
  })
  @IsString()
  @IsNotEmpty()
  currentPassword!: string;

  @ApiProperty({
    example: 'NewStrongPass123',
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
  newPassword!: string;

  @ApiProperty({
    example: 'NewStrongPass123',
    description: 'Must match newPassword.',
  })
  @IsString()
  @IsNotEmpty()
  @Match('newPassword', { message: 'Passwords do not match' })
  confirmPassword!: string;
}
