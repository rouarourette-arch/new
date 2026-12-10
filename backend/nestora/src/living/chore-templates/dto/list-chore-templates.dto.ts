import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import {
  ChoreFrequency,
  ChoreTemplateState,
} from '../../../../../generated/prisma/client.js';

export class ListChoreTemplatesDto {
  @ApiPropertyOptional({ enum: ChoreTemplateState })
  @IsOptional()
  @IsEnum(ChoreTemplateState)
  state?: ChoreTemplateState;

  @ApiPropertyOptional({ enum: ChoreFrequency })
  @IsOptional()
  @IsEnum(ChoreFrequency)
  frequency?: ChoreFrequency;
}
