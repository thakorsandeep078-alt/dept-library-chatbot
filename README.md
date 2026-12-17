# Department Library Chatbot

A full-stack web application built with **Node.js**, **Express**, **HTML5**, **CSS3**, and **Vanilla JavaScript** designed for a college department library. Students can search books, check shelf locations and library rules, and place book reservation requests through a chat interface, while librarians can manage inventory and approve or reject reservations in a protected Admin Panel.

## Features

### Student Chat Assistant (`/`)
- **Catalog & Availability Lookup:** Ask about specific books, authors, or categories, or type `list books` to view the catalog with shelf numbers and copy counts.
- **Library FAQs:** Quick answers for library timings, borrowing limits, late return fines, and librarian contact details.
- **Book Reservations:** Type `reserve <book title>` (for example, `reserve Clean Code`) to submit a reservation request.
- **Quick Prompts & Dark Glass UI:** One-click prompt pills and a responsive dark-mode chat interface.

### Librarian Admin Panel (`/admin.html`)
- **Token-Based Login:** Protected by `ADMIN_PASSWORD` and session tokens sent via `Authorization: Bearer <token>`.
- **Book CRUD & Stock Controls:** Add new books, increment or decrement copy counts (`+1` / `-1`), and remove books.
- **Reservation Approvals:** View student reservation requests and mark them as `Approved` (automatically decrementing available copies when approved) or `Rejected`.

## Tech Stack
- **Backend:** Node.js, Express, CORS, Node `crypto`
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (`fetch` API, `sessionStorage`)
- **Data Persistence:** JSON files (`data/books.json`, `data/reservations.json`)

## Project Structure

```text
dept-library-chatbot/
├── data/
│   ├── books.json
│   └── reservations.json
├── public/
│   ├── admin.html
│   ├── app.js
│   ├── index.html
│   └── style.css
├── package.json
├── package-lock.json
└── server.js
