import { IsString, MaxLength, IsOptional, IsIn } from 'class-validator';

export class CreateTeamDto {
  @IsString()
  eventId!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class InviteTeamMemberDto {
  @IsString()
  teamId!: string;

  @IsString()
  recipientEmail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class RespondToInvitationDto {
  @IsString()
  @IsIn(['true', 'false'])
  accept!: string; // 'true' or 'false'
}
