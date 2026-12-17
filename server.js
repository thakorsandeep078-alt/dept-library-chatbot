const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// In-memory session token store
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

// Persistent data file setup
const DATA_DIR = path.join(__dirname, 'data');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');
const RESERVATIONS_FILE = path.join(DATA_DIR, 'reservations.json');

const defaultBooks = [
  { id: 1, title: 'Clean Code', author: 'Robert C. Martin', category: 'Software Engineering', shelf: 'A-12', copies: 3 },
  { id: 2, title: 'Introduction to Algorithms', author: 'CLRS', category: 'Algorithms', shelf: 'B-04', copies: 2 },
  { id: 3, title: 'Operating System Concepts', author: 'Silberschatz', category: 'OS', shelf: 'C-09', copies: 0 },
  { id: 4, title: 'Database System Concepts', author: 'Korth', category: 'DBMS', shelf: 'C-15', copies: 5 },
  { id: 5, title: 'Computer Networks', author: 'Andrew S. Tanenbaum', category: 'Networks', shelf: 'D-02', copies: 1 }
];

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(BOOKS_FILE)) fs.writeFileSync(BOOKS_FILE, JSON.stringify(defaultBooks, null, 2));
  if (!fs.existsSync(RESERVATIONS_FILE)) fs.writeFileSync(RESERVATIONS_FILE, JSON.stringify([], null, 2));
}

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

ensureDataFiles();

// FAQs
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
  const books = readJSON(BOOKS_FILE);

  // 1. List all books
  if (text.includes('list') || text.includes('all books') || text.includes('catalog')) {
    if (books.length === 0) return 'The library catalog is currently empty.';
    const list = books
      .map(b => `• **${b.title}** (${b.author}) — Shelf ${b.shelf} | ${b.copies > 0 ? `${b.copies} available` : 'Out of stock'}`)
      .join('\n');
    return `Here are the books currently in our catalog:\n${list}`;
  }

  // 2. Reserve book intent (e.g., "reserve Clean Code")
  if (text.startsWith('reserve ')) {
    const query = text.replace('reserve ', '').trim();
    const book = books.find(b => b.title.toLowerCase().includes(query));
    if (!book) {
      return `I couldn't find a book matching **${query}** to reserve. Try typing **list books** to see exact titles.`;
    }
    const reservations = readJSON(RESERVATIONS_FILE);
    reservations.push({
      id: Date.now(),
      bookId: book.id,
      title: book.title,
      status: 'Pending',
      requestedAt: new Date().toLocaleString()
    });
    writeJSON(RESERVATIONS_FILE, reservations);
    return `📌 Reservation request saved for **${book.title}** (Shelf ${book.shelf}). Please visit the library counter with your Student ID to confirm.`;
  }

  // 3. Search books by title, author, or category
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

  // 4. FAQs
  for (const faq of faqs) {
    if (faq.keywords.some(k => text.includes(k))) {
      return faq.reply;
    }
  }

  // 5. Fallback
  return "Sorry, I didn't find that. Try asking about a book name (like *Clean Code* or *DBMS*), type **list books**, **reserve [book name]**, or ask about **timings**, **fines**, or **borrowing limits**.";
}

// --- CHAT API ---
app.post('/api/chat', (req, res) => {
  const { message } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ reply: 'Please enter a valid message.' });
  }
  const reply = getBotReply(message);
  res.json({
    reply,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  });
});

// --- BOOKS CRUD API (for Admin Panel) ---
app.get('/api/books', (req, res) => {
  res.json(readJSON(BOOKS_FILE));
});

app.post('/api/books', (req, res) => {
  const { title, author, category, shelf, copies } = req.body;
  if (!title || !author || !shelf) {
    return res.status(400).json({ error: 'Title, author, and shelf are required.' });
  }
  const books = readJSON(BOOKS_FILE);
  const newBook = {
    id: books.length > 0 ? Math.max(...books.map(b => b.id)) + 1 : 1,
    title: title.trim(),
    author: author.trim(),
    category: (category || 'General').trim(),
    shelf: shelf.trim(),
    copies: Math.max(0, Number(copies) || 0)
  };
  books.push(newBook);
  writeJSON(BOOKS_FILE, books);
  res.status(201).json(newBook);
});

app.put('/api/books/:id', (req, res) => {
  const id = Number(req.params.id);
  const books = readJSON(BOOKS_FILE);
  const index = books.findIndex(b => b.id === id);
  if (index === -1) return res.status(404).json({ error: 'Book not found.' });

  books[index] = { ...books[index], ...req.body, id };
  books[index].copies = Math.max(0, Number(books[index].copies) || 0);
  writeJSON(BOOKS_FILE, books);
  res.json(books[index]);
});

app.delete('/api/books/:id', (req, res) => {
  const id = Number(req.params.id);
  const books = readJSON(BOOKS_FILE);
  const filtered = books.filter(b => b.id !== id);
  if (filtered.length === books.length) return res.status(404).json({ error: 'Book not found.' });
  writeJSON(BOOKS_FILE, filtered);
  res.json({ success: true });
});

// --- RESERVATIONS API ---
app.get('/api/reservations', (req, res) => {
  res.json(readJSON(RESERVATIONS_FILE));
});

app.patch('/api/reservations/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body; // expected: 'Approved' or 'Rejected'

  if (!['Approved', 'Rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status. Use Approved or Rejected.' });
  }

  const reservations = readJSON(RESERVATIONS_FILE);
  const index = reservations.findIndex(r => r.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Reservation not found.' });
  }

  const current = reservations[index];

  // Decrement book copy count once when moving from Pending to Approved
  if (current.status !== 'Approved' && status === 'Approved') {
    const books = readJSON(BOOKS_FILE);
    const bookIdx = books.findIndex(b => b.id === current.bookId);
    if (bookIdx !== -1 && books[bookIdx].copies > 0) {
      books[bookIdx].copies -= 1;
      writeJSON(BOOKS_FILE, books);
    }
  }

  reservations[index] = {
    ...current,
    status,
    updatedAt: new Date().toLocaleString()
  };

  writeJSON(RESERVATIONS_FILE, reservations);
  res.json(reservations[index]);
});

app.listen(PORT, () => {
  console.log(`Library Chatbot running at http://localhost:${PORT}`);
  console.log(`Admin Panel available at http://localhost:${PORT}/admin.html`);
});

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
  res.json(readJSON(BOOKS_FILE));
});

app.post('/api/books', requireAdmin, (req, res) => {
  const { title, author, category, shelf, copies } = req.body;
  if (!title || !author || !shelf) {
    return res.status(400).json({ error: 'Title, author, and shelf are required.' });
  }
  const books = readJSON(BOOKS_FILE);
  const newBook = {
    id: books.length > 0 ? Math.max(...books.map(b => b.id)) + 1 : 1,
    title: title.trim(),
    author: author.trim(),
    category: (category || 'General').trim(),
    shelf: shelf.trim(),
    copies: Math.max(0, Number(copies) || 0)
  };
  books.push(newBook);
  writeJSON(BOOKS_FILE, books);
  res.status(201).json(newBook);
});

app.put('/api/books/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const books = readJSON(BOOKS_FILE);
  const index = books.findIndex(b => b.id === id);
  if (index === -1) return res.status(404).json({ error: 'Book not found.' });

  books[index] = { ...books[index], ...req.body, id };
  books[index].copies = Math.max(0, Number(books[index].copies) || 0);
  writeJSON(BOOKS_FILE, books);
  res.json(books[index]);
});

app.delete('/api/books/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const books = readJSON(BOOKS_FILE);
  const filtered = books.filter(b => b.id !== id);
  if (filtered.length === books.length) return res.status(404).json({ error: 'Book not found.' });
  writeJSON(BOOKS_FILE, filtered);
  res.json({ success: true });
});

// --- RESERVATIONS API ---
app.get('/api/reservations', requireAdmin, (req, res) => {
  res.json(readJSON(RESERVATIONS_FILE));
});
