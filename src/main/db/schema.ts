import {
  type AnySQLiteColumn,
  integer,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

export const foldersTable = sqliteTable('folders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  parentId: integer('parent_id').references(
    (): AnySQLiteColumn => foldersTable.id,
    { onDelete: 'cascade' },
  ),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const notesTable = sqliteTable('notes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  folderId: integer('folder_id').references(() => foldersTable.id, {
    onDelete: 'cascade',
  }),
  title: text('title').notNull(),
  content: text('content').notNull().default(''),
  dailyDate: text('daily_date'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export type FolderRow = typeof foldersTable.$inferSelect;
export type NewFolderRow = typeof foldersTable.$inferInsert;
export type NoteRow = typeof notesTable.$inferSelect;
export type NewNoteRow = typeof notesTable.$inferInsert;
