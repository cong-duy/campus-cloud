import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

class Prepared {
  constructor(database, sql, bindings = []) {
    this.database = database;
    this.sql = sql;
    this.bindings = bindings;
  }

  bind(...bindings) {
    return new Prepared(this.database, this.sql, bindings.map((value) => typeof value === 'boolean' ? +value : value));
  }

  async first(column) {
    const row = this.database.prepare(this.sql).get(...this.bindings);
    return row ? (column ? row[column] : {...row}) : null;
  }

  async all() {
    return { results: this.database.prepare(this.sql).all(...this.bindings).map((row) => ({...row})), success: true, meta: {} };
  }

  async raw({ columnNames } = {}) {
    const statement = this.database.prepare(this.sql);
    statement.setReturnArrays(true);
    const results = statement.all(...this.bindings);
    return columnNames ? [statement.columns().map(({ name }) => name), ...results] : results;
  }

  async run() {
    return this.execute();
  }

  execute() {
    const statement = this.database.prepare(this.sql);
    if (statement.columns().length) {
      return { results: statement.all(...this.bindings).map((row) => ({...row})), success: true, meta: {} };
    }
    const result = statement.run(...this.bindings);
    return { results: [], success: true, meta: { changes: result.changes, last_row_id: result.lastInsertRowid } };
  }
}

export function createD1(migrationsDirectory, file = ':memory:') {
  const database = new DatabaseSync(file);
  database.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY);');
  const hasMigration = database.prepare('SELECT 1 FROM _local_migrations WHERE name = ?');
  const saveMigration = database.prepare('INSERT INTO _local_migrations VALUES (?)');
  for (const filename of readdirSync(migrationsDirectory).filter((name) => name.endsWith('.sql')).sort()) {
    if (hasMigration.get(filename)) continue;
    database.exec('BEGIN');
    try {
      database.exec(readFileSync(join(migrationsDirectory, filename), 'utf8'));
      saveMigration.run(filename);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }
  return {
    prepare(sql) {
      return new Prepared(database, sql);
    },
    async batch(statements) {
      database.exec('BEGIN');
      try {
        const results = statements.map((statement) => statement.execute());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(sql) {
      database.exec(sql);
    },
    close() {
      database.close();
    },
  };
}
