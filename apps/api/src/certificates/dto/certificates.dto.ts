import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsArray,
  IsObject,
  MaxLength
} from 'class-validator';
import { CertificateType } from '@prisma/client';

export class CreateCertificateTemplateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsObject()
  templateData?: Record<string, any>;
}

export class UpdateCertificateTemplateDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsObject()
  templateData?: Record<string, any>;
}

export class IssueCertificatesDto {
  @IsEnum(CertificateType)
  type!: CertificateType;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  userIds?: string[];

  @IsOptional()
  @IsString()
  templateId?: string;
}

export class RevokeCertificateDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
