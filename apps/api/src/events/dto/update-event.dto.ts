import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsNumber,
  IsBoolean,
  Min,
  MaxLength,
  IsArray,
  ValidateNested
} from 'class-validator';
import { Type } from 'class-transformer';
import { EventMode, EventCapacityType, CreateEventLinkDto } from './create-event.dto';

export class UpdateEventDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDescription?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  eventType?: string;

  @IsOptional()
  @IsEnum(EventMode)
  mode?: EventMode;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  venueText?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsBoolean()
  waitlistEnabled?: boolean;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  registrationOpenAt?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  registrationCloseAt?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  capacity?: number;

  @IsOptional()
  @IsEnum(EventCapacityType)
  capacityType?: EventCapacityType;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsString()
  coverImage?: string;

  @IsOptional()
  @IsString()
  bannerImage?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  minTeamSize?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxTeamSize?: number;

  @IsOptional()
  @IsString()
  venueId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateEventLinkDto)
  links?: CreateEventLinkDto[];
}
