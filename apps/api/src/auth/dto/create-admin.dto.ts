import { IsEmail, IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAdminDto {
  @ApiProperty({ example: 'admin@gdgaditya.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'AdminSecret123!' })
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: 'Admin Name' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;
}
