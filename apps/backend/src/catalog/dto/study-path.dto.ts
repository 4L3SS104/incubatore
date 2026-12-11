import { ApiProperty } from '@nestjs/swagger';

export class StudyPathDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Web Developer' })
  name: string;
}
