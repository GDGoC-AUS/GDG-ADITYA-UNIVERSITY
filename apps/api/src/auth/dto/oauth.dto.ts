import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class OAuthDto {
  @ApiProperty({ description: 'Supabase OAuth Access Token' })
  @IsString()
  @IsNotEmpty()
  accessToken!: string;
}
