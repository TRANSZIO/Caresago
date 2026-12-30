import mysql from 'mysql2/promise';
import { execSync } from 'child_process';
import path from 'path';
import { env } from './env';
import { prisma } from './database';
import { seedMasterData } from './seed-master';

export interface DatabaseUrlConfig {
  host: string;
  port: number;
  user: string;
  password?: string;
  database: string;
}

/**
 * Parses a standard MySQL DATABASE_URL string into its individual connection parameters.
 */
export function parseDatabaseUrl(databaseUrl: string): DatabaseUrlConfig {
  try {
    const parsed = new URL(databaseUrl);
    return {
      host: parsed.hostname || 'localhost',
      port: parseInt(parsed.port || '3306', 10),
      user: decodeURIComponent(parsed.username || 'root'),
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      database: parsed.pathname ? parsed.pathname.replace(/^\//, '') : 'caresago_db',
    };
  } catch {
    // Fallback regex parser in case URL format has special unencoded characters
    const regex = /mysql:\/\/([^:]+)(?::([^@]+))?@([^:/]+)(?::(\d+))?\/(.+)/;
    const match = databaseUrl.match(regex);
    if (!match) {
      throw new Error(`[DatabaseInitializer] Invalid DATABASE_URL format: ${databaseUrl}`);
    }
    return {
      user: decodeURIComponent(match[1]),
      password: match[2] ? decodeURIComponent(match[2]) : undefined,
      host: match[3],
      port: match[4] ? parseInt(match[4], 10) : 3306,
      database: match[5].split('?')[0],
    };
  }
}

/**
 * Ensures the MySQL database exists, applies Prisma schema tables if missing,
 * and executes the core master data seed (permissions, SUPER_ADMIN role, .env super admin).
 */
export async function initializeDatabase(): Promise<void> {
  if (!env.DATABASE_URL) {
    throw new Error('[DatabaseInitializer] DATABASE_URL is not set in environment.');
  }

  const dbConfig = parseDatabaseUrl(env.DATABASE_URL);
  console.log(`[DatabaseInitializer] Checking MySQL server at ${dbConfig.host}:${dbConfig.port}...`);

  // 1. Connect to MySQL Server (independent of target database) to check/create DB
  let serverConnection: mysql.Connection | null = null;
  try {
    serverConnection = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
    });

    // Check if database exists
    const [dbRows] = await serverConnection.query<mysql.RowDataPacket[]>(
      `SHOW DATABASES LIKE ?`,
      [dbConfig.database]
    );

    if (dbRows.length === 0) {
      console.log(`[DatabaseInitializer] Database '${dbConfig.database}' not found. Creating database...`);
      await serverConnection.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      );
      console.log(`[DatabaseInitializer] Database '${dbConfig.database}' created successfully.`);
    } else {
      console.log(`[DatabaseInitializer] Database '${dbConfig.database}' already exists.`);
    }
  } catch (error) {
    console.error(`[DatabaseInitializer] Failed to verify/create database on MySQL server:`, error);
    throw error;
  } finally {
    if (serverConnection) {
      await serverConnection.end();
    }
  }

  // 2. Connect to the specific database to inspect if tables exist
  let dbConnection: mysql.Connection | null = null;
  let tablesNeedSync = false;
  try {
    dbConnection = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
    });

    const [tableRows] = await dbConnection.query<mysql.RowDataPacket[]>(
      `SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = ?`,
      [dbConfig.database]
    );

    const existingTableNames = new Set(
      tableRows.map((row) => String(row.TABLE_NAME).toLowerCase())
    );
    const requiredOfficeTables = ['offices', 'tiers', 'floors', 'employees', 'machine_tiers'];
    const missingOfficeTables = requiredOfficeTables.filter((t) => !existingTableNames.has(t));

    if (tableRows.length === 0) {
      console.log(`[DatabaseInitializer] Database '${dbConfig.database}' has no tables. Schema sync required.`);
      tablesNeedSync = true;
    } else if (missingOfficeTables.length > 0) {
      console.log(
        `[DatabaseInitializer] Missing Office module tables (${missingOfficeTables.join(', ')}). Schema sync required.`
      );
      tablesNeedSync = true;
    } else {
      console.log(`[DatabaseInitializer] Database '${dbConfig.database}' contains ${tableRows.length} tables.`);
    }
  } catch (error) {
    console.warn(`[DatabaseInitializer] Could not inspect tables; will attempt schema sync:`, error);
    tablesNeedSync = true;
  } finally {
    if (dbConnection) {
      await dbConnection.end();
    }
  }

  // 3. Synchronize tables using Prisma CLI if tables are missing
  if (tablesNeedSync) {
    console.log('[DatabaseInitializer] Pushing Prisma schema to database to generate tables...');
    try {
      execSync('npx prisma db push --skip-generate --accept-data-loss', {
        cwd: path.resolve(__dirname, '../../'),
        stdio: 'inherit',
        env: process.env,
      });
      console.log('[DatabaseInitializer] Prisma tables created successfully.');
    } catch (err) {
      console.error('[DatabaseInitializer] Failed to push Prisma schema:', err);
      throw err;
    }
  }

  // 4. Run Core Master Seed (permissions, SUPER_ADMIN role with full access, Super Admin user from .env)
  try {
    await prisma.$connect();
    await seedMasterData(prisma);
  } catch (seedErr) {
    console.error('[DatabaseInitializer] Failed to run initial core master seed:', seedErr);
    throw seedErr;
  }
}
