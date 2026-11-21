import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class AssignRoleDto {
  @ApiProperty({
    example: 'd3b07384-d113-4670-8b1b-2615a6b0c2a8',
    description: 'Target role ID to assign to the member',
  })
  @IsUUID()
  @IsNotEmpty()
  roleId!: string;
}

