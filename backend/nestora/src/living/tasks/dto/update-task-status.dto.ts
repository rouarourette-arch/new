import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { TaskStatus } from '../../../../../generated/prisma/client.js';

export class UpdateTaskStatusDto {
  @ApiProperty({
    enum: TaskStatus,
    example: TaskStatus.COMPLETED,
    description: 'Updated task progress status: TODO, IN_PROGRESS, COMPLETED, CANCELLED',
  })
  @IsNotEmpty()
  @IsEnum(TaskStatus)
  status!: TaskStatus;
}
