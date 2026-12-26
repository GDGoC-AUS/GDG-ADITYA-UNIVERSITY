import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ChapterTeamGroup } from '@prisma/client';
import { UserRole } from '@gdg/types';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { TeamMembersService, UpsertTeamMemberDto } from './team-members.service';

@ApiTags('Chapter Team')
@Controller('team-members')
export class TeamMembersController {
  constructor(private readonly service: TeamMembersService) {}

  @Get()
  findPublic(@Query('group') group?: ChapterTeamGroup) {
    return this.service.findPublic(group);
  }

  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR)
  findAllAdmin() {
    return this.service.findAllAdmin();
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR)
  create(@Body() dto: UpsertTeamMemberDto, @CurrentUser('id') actorId: string) {
    return this.service.create(dto, actorId);
  }

  @Patch(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR)
  update(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertTeamMemberDto>,
    @CurrentUser('id') actorId: string
  ) {
    return this.service.update(id, dto, actorId);
  }

  @Delete(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR)
  remove(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.service.remove(id, actorId);
  }
}
