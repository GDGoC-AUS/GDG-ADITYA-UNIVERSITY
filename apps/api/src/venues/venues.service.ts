import { Injectable, NotFoundException } from '@nestjs/common';
import { PostgresService } from '../database/postgres.service';

const VENUE_COLS = `
  id, name, address, building, room, floor, directions,
  maps_url AS "mapsUrl",
  capacity,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

@Injectable()
export class VenuesService {
  constructor(private readonly db: PostgresService) {}

  async findAll(): Promise<any[]> {
    return this.db.sql`
      SELECT ${this.db.sql.unsafe(VENUE_COLS)}
      FROM venues
      ORDER BY name ASC
    `;
  }

  async findOne(id: string): Promise<any> {
    const rows = await this.db.sql`
      SELECT ${this.db.sql.unsafe(VENUE_COLS)}
      FROM venues
      WHERE id = ${id}
      LIMIT 1
    `;
    if (!rows[0]) {
      throw new NotFoundException('Venue not found');
    }
    return rows[0];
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
    const [venue] = await this.db.sql`
      INSERT INTO venues (
        id, name, address, building, room, floor, directions, maps_url, capacity,
        created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${data.name},
        ${data.address ?? null},
        ${data.building ?? null},
        ${data.room ?? null},
        ${data.floor ?? null},
        ${data.directions ?? null},
        ${data.mapsUrl ?? null},
        ${data.capacity ?? null},
        NOW(),
        NOW()
      )
      RETURNING ${this.db.sql.unsafe(VENUE_COLS)}
    `;
    return venue;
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
    const existing = await this.db.sql`SELECT id FROM venues WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) {
      throw new NotFoundException('Venue not found');
    }

    const [updated] = await this.db.sql`
      UPDATE venues
      SET
        name = ${data.name !== undefined ? data.name : this.db.sql`name`},
        address = ${data.address !== undefined ? data.address : this.db.sql`address`},
        building = ${data.building !== undefined ? data.building : this.db.sql`building`},
        room = ${data.room !== undefined ? data.room : this.db.sql`room`},
        floor = ${data.floor !== undefined ? data.floor : this.db.sql`floor`},
        directions = ${data.directions !== undefined ? data.directions : this.db.sql`directions`},
        maps_url = ${data.mapsUrl !== undefined ? data.mapsUrl : this.db.sql`maps_url`},
        capacity = ${data.capacity !== undefined ? data.capacity : this.db.sql`capacity`},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING ${this.db.sql.unsafe(VENUE_COLS)}
    `;
    return updated;
  }

  async remove(id: string): Promise<void> {
    const existing = await this.db.sql`SELECT id FROM venues WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) {
      throw new NotFoundException('Venue not found');
    }
    await this.db.sql`DELETE FROM venues WHERE id = ${id}`;
  }
}
