import 'dotenv/config';
import { PrismaClient, UserRole } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';

const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

const prisma = new PrismaClient(
  dbUrl
    ? {
        datasources: {
          db: {
            url: dbUrl
          }
        }
      }
    : undefined
);

async function provisionAccount(
  supabaseAdmin: any,
  email: string,
  password: string,
  name: string,
  role: UserRole
) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();

  // 1. Supabase Auth identity creation / password update
  if (supabaseAdmin) {
    try {
      const { data: usersData, error: listError } = await supabaseAdmin.auth.admin.listUsers();
      if (!listError && usersData?.users) {
        const existingSupabaseUser = usersData.users.find(
          (u: any) => u.email?.toLowerCase() === cleanEmail
        );

        if (existingSupabaseUser) {
          // Update password and confirm email so the credentials work immediately
          const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
            existingSupabaseUser.id,
            {
              password: password,
              email_confirm: true,
              user_metadata: { full_name: cleanName, name: cleanName }
            }
          );
          if (updateError) {
            console.warn(`[Bootstrap] Notice updating Supabase auth for ${cleanEmail}: ${updateError.message}`);
          } else {
            console.log(`[Bootstrap] Updated Supabase Auth user record and password for ${cleanEmail}.`);
          }
        } else {
          // Create new Supabase auth user
          const { error: createError } = await supabaseAdmin.auth.admin.createUser({
            email: cleanEmail,
            password: password,
            email_confirm: true,
            user_metadata: { full_name: cleanName, name: cleanName }
          });
          if (createError) {
            console.warn(`[Bootstrap] Notice creating Supabase auth for ${cleanEmail}: ${createError.message}`);
          } else {
            console.log(`[Bootstrap] Created Supabase Auth user record for ${cleanEmail}.`);
          }
        }
      }
    } catch (supabaseErr) {
      console.warn(`[Bootstrap] Supabase Auth check notice: ${supabaseErr instanceof Error ? supabaseErr.message : supabaseErr}`);
    }
  }

  // 2. Prisma Database User Record
  const existingUser = await prisma.user.findUnique({
    where: { email: cleanEmail }
  });

  if (existingUser) {
    await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        role,
        name: cleanName,
        emailVerified: true
      }
    });
    console.log(`[Bootstrap] Updated Prisma database User record for ${cleanEmail} with role ${role}.`);
  } else {
    await prisma.user.create({
      data: {
        email: cleanEmail,
        name: cleanName,
        role,
        emailVerified: true
      }
    });
    console.log(`[Bootstrap] Created Prisma database User record for ${cleanEmail} with role ${role}.`);
  }
}

export async function bootstrapInitialAdmin() {
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD?.trim();
  const adminName = process.env.INITIAL_ADMIN_NAME?.trim() || 'Sai Ram Goli';

  const organizerEmail = process.env.INITIAL_ORGANIZER_EMAIL?.trim().toLowerCase();
  const organizerPassword = process.env.INITIAL_ORGANIZER_PASSWORD?.trim();
  const organizerName = process.env.INITIAL_ORGANIZER_NAME?.trim() || 'Sai Ram Goli';

  if (!adminEmail && !organizerEmail) {
    console.log('[Bootstrap] No INITIAL_ADMIN_EMAIL or INITIAL_ORGANIZER_EMAIL found in environment.');
    return;
  }

  console.log('[Bootstrap] Provisioning management accounts from environment configuration...');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  let supabaseAdmin: any = null;
  if (supabaseUrl && serviceRoleKey) {
    supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
  }

  // Provision Admin
  if (adminEmail && adminPassword) {
    await provisionAccount(supabaseAdmin, adminEmail, adminPassword, adminName, UserRole.ADMIN);
  }

  // Provision Organizer
  if (organizerEmail && organizerPassword) {
    await provisionAccount(supabaseAdmin, organizerEmail, organizerPassword, organizerName, UserRole.ORGANIZER);
  }

  console.log('[Bootstrap] Management accounts provisioning completed successfully.');
}

if (require.main === module) {
  bootstrapInitialAdmin()
    .catch((err) => {
      console.error('[Bootstrap] Error during bootstrap:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
