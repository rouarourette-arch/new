
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export class CreateInvitationDto {
  @ApiProperty({
    example: 'resident@example.com',
    description: 'Email address of the invitee',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({
    example: 'd3b07384-d113-4670-8b1b-2615a6b0c2a8',
    description:
      'Optional role ID to assign upon acceptance. Defaults to RESIDENT or ROOMMATE.',
  })
  @IsOptional()
  @IsUUID()
  @MaxLength(36)
  roleId?: string;
}
