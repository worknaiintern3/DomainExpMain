import fs from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';

const ALLOWED_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'USER']);

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  loadEnvFile(path.resolve(process.cwd(), 'apps/api/.env'));
  loadEnvFile(path.resolve(process.cwd(), '.env'));

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Usage:');
    console.log('  node scripts/set-platform-role.mjs <email> [SUPER_ADMIN|ADMIN|SUPPORT|USER]');
    console.log('  node scripts/set-platform-role.mjs --list-admins');
    process.exit(0);
  }

  const uri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DATABASE_NAME?.trim() || 'domainpulse';
  if (!uri) {
    console.error('Error: MONGODB_URI is not set in environment, apps/api/.env, or .env');
    process.exit(1);
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  try {
    await client.connect();
    const users = client.db(dbName).collection('users');

    if (args[0] === '--list-admins') {
      const admins = await users
        .find(
          { platformRole: { $in: ['SUPER_ADMIN', 'ADMIN', 'SUPPORT'] } },
          { projection: { _id: 0, id: 1, email: 1, platformRole: 1 } },
        )
        .toArray();
      if (admins.length === 0) {
        console.log('No users currently have SUPER_ADMIN, ADMIN, or SUPPORT platformRole.');
      } else {
        console.table(admins);
      }
      return;
    }

    const email = args[0]?.trim();
    const role = (args[1] || 'SUPER_ADMIN').trim().toUpperCase();

    if (!email || !email.includes('@')) {
      console.error('Error: Provide a valid user email address.');
      process.exit(1);
    }
    if (!ALLOWED_ROLES.has(role)) {
      console.error(`Error: Role must be one of ${Array.from(ALLOWED_ROLES).join(', ')}`);
      process.exit(1);
    }

    const normalizedEmail = email.toLowerCase();
    const result = await users.findOneAndUpdate(
      { normalizedEmail },
      { $set: { platformRole: role, updatedAt: new Date() } },
      { returnDocument: 'after', projection: { _id: 0, id: 1, email: 1, platformRole: 1 } },
    );

    if (!result) {
      console.error(`No user found with email "${email}" in database "${dbName}". Sign up/register that account first.`);
      process.exit(1);
    }

    console.log(`Updated platformRole for ${result.email} (${result.id}) -> ${result.platformRole}`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

