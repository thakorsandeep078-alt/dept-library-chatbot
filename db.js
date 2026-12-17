const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'library.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
    const reservationCols = db.prepare("PRAGMA table_info(reservations)").all();
    if (!reservationCols.some(col => col.name === 'studentRoll')) {
        db.exec("ALTER TABLE reservations ADD COLUMN studentRoll TEXT NOT NULL DEFAULT 'Not Provided'");
    }

  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    shelf TEXT NOT NULL,
    copies INTEGER NOT NULL DEFAULT 0 CHECK (copies >= 0)
  );

    CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bookId INTEGER NOT NULL,
    title TEXT NOT NULL,
    studentRoll TEXT NOT NULL DEFAULT 'Not Provided',
    status TEXT NOT NULL DEFAULT 'Pending',
    requestedAt TEXT NOT NULL,
    updatedAt TEXT,
    FOREIGN KEY (bookId) REFERENCES books(id) ON DELETE CASCADE
  );
`);

const countRow = db.prepare('SELECT COUNT(*) AS count FROM books').get();
if (countRow.count === 0) {
  const seedBooks = [
    { title: 'Clean Code', author: 'Robert C. Martin', category: 'Software Engineering', shelf: 'A-12', copies: 3 },
    { title: 'Introduction to Algorithms', author: 'CLRS', category: 'Algorithms', shelf: 'B-04', copies: 2 },
    { title: 'Operating System Concepts', author: 'Silberschatz', category: 'OS', shelf: 'C-09', copies: 0 },
    { title: 'Database System Concepts', author: 'Korth', category: 'DBMS', shelf: 'C-15', copies: 5 },
    { title: 'Computer Networks', author: 'Andrew S. Tanenbaum', category: 'Networks', shelf: 'D-02', copies: 1 }
  ];

  const insertSeed = db.prepare(
    'INSERT INTO books (title, author, category, shelf, copies) VALUES (@title, @author, @category, @shelf, @copies)'
  );
  const insertMany = db.transaction((rows) => {
    for (const row of rows) insertSeed.run(row);
  });
  insertMany(seedBooks);
}

module.exports = db;
