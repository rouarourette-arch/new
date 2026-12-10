import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsUUID } from 'class-validator';

export class ReplaceChoreRotationMembersDto {
  @ApiProperty({
    type: [String],
    description: 'Ordered list of active OWNER/ROOMMATE user IDs; an empty list pauses the template',
    example: ['9bc20d2d-319b-4b52-95e2-2a89ef026f85'],
  })
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  memberIds!: string[];
}
