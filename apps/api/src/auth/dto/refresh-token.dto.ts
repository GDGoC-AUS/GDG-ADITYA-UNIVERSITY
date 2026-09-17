import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({ description: 'Session token to refresh' })
  @IsString()
  sessionToken!: string;
}
