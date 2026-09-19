import {
  IsString,
  IsOptional,
  IsBoolean,
  IsEnum,
  IsArray,
  ValidateNested,
  MaxLength,
  IsNumber,
  Min,
  IsObject
} from 'class-validator';
import { Type } from 'class-transformer';

export enum RegistrationFieldType {
  TEXT = 'TEXT',
  NUMBER = 'NUMBER',
  DROPDOWN = 'DROPDOWN',
  CHECKBOX = 'CHECKBOX',
  RADIO = 'RADIO',
  FILE_UPLOAD = 'FILE_UPLOAD'
}

export class RegistrationValidationRulesDto {
  @IsOptional()
  @IsNumber()
  min?: number;

  @IsOptional()
  @IsNumber()
  max?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  pattern?: string;
}

export class CreateRegistrationFieldDto {
  @IsString()
  @MaxLength(200)
  label!: string;

  @IsEnum(RegistrationFieldType)
  fieldType!: RegistrationFieldType;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  placeholder?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  helpText?: string;

  @IsBoolean()
  isRequired!: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RegistrationValidationRulesDto)
  validationRules?: RegistrationValidationRulesDto;

  @IsNumber()
  @Min(0)
  sortOrder!: number;
}

export class CreateRegistrationFormDto {
  @IsString()
  eventId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateRegistrationFieldDto)
  fields!: CreateRegistrationFieldDto[];
}

export class UpdateRegistrationFormDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateRegistrationFieldDto)
  fields?: CreateRegistrationFieldDto[];
}
