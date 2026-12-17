const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

const activeTokens = new Set();

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorized. Please log in as admin.' });
  }
  next();
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const faqs = [
  {
    keywords: ['time', 'timing', 'open', 'close', 'hour'],
    reply: 'The Department Library is open **Monday to Friday, 9:00 AM – 5:00 PM**, and **Saturday, 9:00 AM – 1:00 PM**. Closed on Sundays and public holidays.'
  },
  {
    keywords: ['fine', 'late', 'penalty', 'overdue'],
    reply: 'Late return fine is **₹5 per day per book** after the 14-day borrowing period.'
  },
  {
    keywords: ['limit', 'how many', 'borrow', 'issue', 'max'],
    reply: 'Students can borrow up to **3 books at a time** for **14 days**. Renewals are allowed once if no one has reserved the book.'
  },
  {
    keywords: ['contact', 'librarian', 'email', 'phone'],
    reply: 'You can reach the Department Librarian at **library@college.edu** or visit **Room 204, CS Block**.'
  },
  {
    keywords: ['hello', 'hi', 'hey', 'hii'],
    reply: 'Hello! I am your **Department Library Assistant**. Ask me about book availability, type **list books**, or say **reserve [book name]** to place a hold.'
  }
];

function getBotReply(message) {
  const text = message.toLowerCase().trim();
  const books = db.prepare('SELECT * FROM books ORDER BY id ASC').all();

  if (text.includes('list') || text.includes('all books') || text.includes('catalog')) {
    if (books.length === 0) return 'The library catalog is currently empty.';
    const list = books
      .map(b => `• **${b.title}** (${b.author}) — Shelf ${b.shelf} | ${b.copies > 0 ? `${b.copies} available` : 'Out of stock'}`)
      .join('\n');
    return `Here are the books currently in our catalog:\n${list}`;
  }

  if (text.startsWith('reserve ')) {
    const query = text.replace('reserve ', '').trim();
    const book = books.find(b => b.title.toLowerCase().includes(query));
    if (!book) {
      return `I couldn't find a book matching **${query}** to reserve. Try typing **list books** to see exact titles.`;
    }
    const requestedAt = new Date().toLocaleString();
    db.prepare(
      'INSERT INTO reservations (bookId, title, status, requestedAt) VALUES (?, ?, ?, ?)'
    ).run(book.id, book.title, 'Pending', requestedAt);

    return `📌 Reservation request saved for **${book.title}** (Shelf ${book.shelf}). Please visit the library counter with your Student ID to confirm.`;
  }

  const matchedBooks = books.filter(b =>
    text.includes(b.title.toLowerCase()) ||
    text.includes(b.author.toLowerCase()) ||
    text.includes(b.category.toLowerCase()) ||
    b.title.toLowerCase().split(' ').some(word => word.length > 3 && text.includes(word))
  );

  if (matchedBooks.length > 0) {
    return matchedBooks
      .map(b =>
        b.copies > 0
          ? `✅ **${b.title}** by ${b.author} is **available** (${b.copies} ${b.copies === 1 ? 'copy' : 'copies'}) on **Shelf ${b.shelf}**.\nType *reserve ${b.title}* to request a hold.`
          : `❌ **${b.title}** by ${b.author} is currently **out of stock** (Shelf ${b.shelf}). Type *reserve ${b.title}* to join the waitlist.`
      )
      .join('\n\n');
  }

  for (const faq of faqs) {
    if (faq.keywords.some(k => text.includes(k))) {
      return faq.reply;
    }
  }

  return "Sorry, I didn't find that. Try asking about a book name (like *Clean Code* or *DBMS*), type **list books**, **reserve [book name]**, or ask about **timings**, **fines**, or **borrowing limits**.";
}

// --- ADMIN AUTH API ---
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Invalid admin password.' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  activeTokens.add(token);
  res.json({ token });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  const token = req.headers.authorization.slice(7);
  activeTokens.delete(token);
  res.json({ success: true });
});

// --- BOOKS CRUD API ---
app.get('/api/books', (req, res) => {
  const books = db.prepare('SELECT * FROM books ORDER BY id ASC').all();
  res.json(books);
});

app.post('/api/books', requireAdmin, (req, res) => {
  const { title, author, category, shelf, copies } = req.body;
  if (!title || !author || !shelf) {
    return res.status(400).json({ error: 'Title, author, and shelf are required.' });
  }
  const safeCopies = Math.max(0, Number(copies) || 0);
  const info = db.prepare(
    'INSERT INTO books (title, author, category, shelf, copies) VALUES (?, ?, ?, ?, ?)'
  ).run(title.trim(), author.trim(), (category || 'General').trim(), shelf.trim(), safeCopies);

  const created = db.prepare('SELECT * FROM books WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/books/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Book not found.' });

  const updated = {
    title: (req.body.title ?? existing.title).toString().trim(),
    author: (req.body.author ?? existing.author).toString().trim(),
    category: (req.body.category ?? existing.category).toString().trim(),
    shelf: (req.body.shelf ?? existing.shelf).toString().trim(),
    copies: Math.max(0, Number(req.body.copies ?? existing.copies) || 0)
  };

  db.prepare(
    'UPDATE books SET title = ?, author = ?, category = ?, shelf = ?, copies = ? WHERE id = ?'
  ).run(updated.title, updated.author, updated.category, updated.shelf, updated.copies, id);

  res.json({ id, ...updated });
});

app.delete('/api/books/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM books WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Book not found.' });
  res.json({ success: true });
});

// --- RESERVATIONS API ---
app.get('/api/reservations', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM reservations ORDER BY id ASC').all();
  res.json(rows);
});

app.patch('/api/reservations/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;

  if (!['Approved', 'Rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status. Use Approved or Rejected.' });
  }

  const current = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id);
  if (!current) {
    return res.status(404).json({ error: 'Reservation not found.' });
  }

  const updatedAt = new Date().toLocaleString();

  const approveTransaction = db.transaction(() => {
    if (current.status !== 'Approved' && status === 'Approved') {
      db.prepare(
        'UPDATE books SET copies = copies - 1 WHERE id = ? AND copies > 0'
      ).run(current.bookId);
    }
    db.prepare(
      'UPDATE reservations SET status = ?, updatedAt = ? WHERE id = ?'
    ).run(status, updatedAt, id);
  });

  approveTransaction();
  const updatedReservation = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id);
  res.json(updatedReservation);
});

app.listen(PORT, () => {
  console.log(`Library Chatbot running at http://localhost:${PORT}`);
  console.log(`Admin Panel available at http://localhost:${PORT}/admin.html`);
});
