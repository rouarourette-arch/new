import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class ValidatePasswordResetTokenDto {
  @ApiProperty({ description: 'Raw one-time password reset token from the email link.' })
  @IsString()
  @IsNotEmpty()
  token!: string;
}
