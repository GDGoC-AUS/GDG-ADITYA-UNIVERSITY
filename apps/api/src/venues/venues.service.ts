import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class VenuesService {
  constructor(private prisma: PrismaService) {}

  async findAll(): Promise<any[]> {
    return this.prisma.venue.findMany({
      orderBy: { name: 'asc' }
    });
  }

  async findOne(id: string): Promise<any> {
    const venue = await this.prisma.venue.findUnique({
      where: { id }
    });

    if (!venue) {
      throw new NotFoundException('Venue not found');
    }

    return venue;
  }

  async create(data: {
    name: string;
    address?: string;
    building?: string;
    room?: string;
    floor?: string;
    directions?: string;
    mapsUrl?: string;
    capacity?: number;
  }): Promise<any> {
    return this.prisma.venue.create({
      data
    });
  }

  async update(
    id: string,
    data: {
      name?: string;
      address?: string;
      building?: string;
      room?: string;
      floor?: string;
      directions?: string;
      mapsUrl?: string;
      capacity?: number;
    }
  ): Promise<any> {
    const venue = await this.prisma.venue.findUnique({
      where: { id }
    });

    if (!venue) {
      throw new NotFoundException('Venue not found');
    }

    return this.prisma.venue.update({
      where: { id },
      data
    });
  }

  async remove(id: string): Promise<void> {
    const venue = await this.prisma.venue.findUnique({
      where: { id }
    });

    if (!venue) {
      throw new NotFoundException('Venue not found');
    }

    await this.prisma.venue.delete({
      where: { id }
    });
  }
}
