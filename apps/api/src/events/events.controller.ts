import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  BadRequestException
} from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole, EventStatus } from '@gdg/types';
import { StorageService } from '../storage/storage.service';
import { AuthUser } from '../auth/auth.service';

@Controller('events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly storageService: StorageService
  ) {}

  /**
   * Create event (Admin/Organizer only)
   */
  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  create(@Body() createEventDto: CreateEventDto, @CurrentUser() user: AuthUser) {
    return this.eventsService.create(createEventDto, user.id);
  }

  @Post(':id/cover/upload-url')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  async createCoverUploadUrl(
    @Param('id') eventId: string,
    @Body() file: { name: string; type: string; size: number },
    @CurrentUser() user: AuthUser
  ) {
    await this.eventsService.assertCanManage(eventId, user.id, user.role);
    return this.storageService.createEventImageUpload(eventId, file);
  }

  @Patch(':id/cover')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  finalizeCover(
    @Param('id') eventId: string,
    @Body('storagePath') storagePath: string,
    @CurrentUser() user: AuthUser
  ) {
    return this.eventsService.setCoverImage(
      eventId,
      storagePath,
      user.id,
      user.role,
      this.storageService
    );
  }

  /**
   * Search/filter events (public)
   */
  @Get()
  search(
    @Query('search') search?: string,
    @Query('eventType') eventType?: string,
    @Query('mode') mode?: string,
    @Query('status') status?: string,
    @Query('upcoming') upcoming?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.eventsService.search({
      search,
      eventType,
      mode,
      status,
      upcoming: upcoming === 'true',
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined
    });
  }

  /**
   * Get events for management (Admin/Organizer only)
   */
  @Get('management')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  findForManagement(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('eventType') eventType?: string,
    @Query('mode') mode?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string
  ) {
    return this.eventsService.findForManagement(user.id, user.role, {
      search,
      status,
      eventType,
      mode,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      sortBy,
      sortDir
    });
  }

  /**
   * Get event by slug (public)
   */
  @Get('slug/:slug')
  findBySlug(@Param('slug') slug: string) {
    return this.eventsService.findBySlug(slug);
  }

  /**
   * Get event operational summary (Admin/Organizer only)
   */
  @Get(':id/summary')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  getOperationalSummary(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.eventsService.getOperationalSummary(id, user.id, user.role);
  }

  /**
   * Get event by ID for management (Admin/Organizer only)
   */
  @Get(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.eventsService.findOneForManagement(id, user.id, user.role);
  }

  /**
   * Update event (Admin/Organizer only)
   */
  @Patch(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  update(
    @Param('id') id: string,
    @Body() updateEventDto: UpdateEventDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.eventsService.update(id, updateEventDto, user.id, user.role);
  }

  /**
   * Update event status (Admin/Organizer only)
   */
  @Patch(':id/status')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  updateStatus(
    @Param('id') id: string,
    @Body('status') status: string,
    @CurrentUser() user: AuthUser
  ) {
    if (!Object.values(EventStatus).includes(status as EventStatus)) {
      throw new BadRequestException('Invalid event status');
    }
    return this.eventsService.updateStatus(id, status as EventStatus, user.id, user.role);
  }

  /**
   * Delete/archive event (Admin/Organizer only)
   */
  @Delete(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.eventsService.remove(id, user.id, user.role);
  }
}
