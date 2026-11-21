import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';

export class CreateInvitationDto {
  @ApiProperty({
    example: 'resident@example.com',
    description: 'Email address of the invitee',
  })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiPropertyOptional({
    example: 'd3b07384-d113-4670-8b1b-2615a6b0c2a8',
    description: 'Optional role ID to assign upon acceptance (defaults to RESIDENT/ROOMMATE)',
  })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

