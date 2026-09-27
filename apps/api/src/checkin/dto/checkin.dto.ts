import { IsOptional, IsString, IsEnum, IsInt, Min, Max, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class ValidateTicketDto {
  @IsString()
  @IsOptional()
  @MaxLength(128)
  qrToken?: string;

  @IsString()
  @IsOptional()
  @MaxLength(128)
  ticketNumber?: string;
}

export class ScanTicketDto {
  @IsString()
  @IsOptional()
  @MaxLength(128)
  qrToken?: string;

  @IsString()
  @IsOptional()
  @MaxLength(128)
  ticketNumber?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  deviceInfo?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  sessionInfo?: string;
}

export class ManualCheckinDto {
  @IsString()
  @IsOptional()
  @MaxLength(128)
  ticketId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(128)
  registrationId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(128)
  ticketNumber?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  deviceInfo?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  sessionInfo?: string;
}

export enum AttendeeCheckInFilterStatus {
  ALL = 'ALL',
  CHECKED_IN = 'CHECKED_IN',
  PENDING = 'PENDING',
  CANCELLED = 'CANCELLED'
}

export class AttendeeQueryDto {
  @IsString()
  @IsOptional()
  @MaxLength(256)
  search?: string;

  @IsEnum(AttendeeCheckInFilterStatus)
  @IsOptional()
  status?: AttendeeCheckInFilterStatus;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number = 50;
}
