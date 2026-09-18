import { IsString, IsOptional, IsArray, ValidateNested, IsNumber, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class RegistrationAnswerDto {
  @IsString()
  fieldId!: string;

  @IsOptional()
  @IsString()
  value?: string;
}

export class FinalizeRegistrationFileDto {
  @IsString()
  fieldId!: string;

  @IsString()
  storagePath!: string;

  @IsString()
  originalFilename!: string;

  @IsString()
  mimeType!: string;

  @IsNumber()
  @Min(1)
  fileSize!: number;
}

export class CreateRegistrationDto {
  @IsString()
  eventId!: string;

  @IsOptional()
  @IsString()
  teamId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RegistrationAnswerDto)
  answers!: RegistrationAnswerDto[];
}
