// catalog-service/server.js
import express from "express";
const app = express();
const PORT = 5000;

app.use(express.json());

// Static book catalog
const books = [
  { id: 1, title: "The Great Gatsby", price: 12.99 },
  { id: 2, title: "To Kill a Mockingbird", price: 14.99 },
  { id: 3, title: "1984", price: 13.99 },
  { id: 4, title: "Pride and Prejudice", price: 11.99 },
  { id: 5, title: "The Catcher in the Rye", price: 15.99 },
];

// Get all books
app.get("/books", (req, res) => {
  console.log("Catalog Service: Fetching books");
  res.json(books);
});

// Get book by ID
app.get("/books/:id", (req, res) => {
  const bookId = parseInt(req.params.id);
  const book = books.find((b) => b.id === bookId);

  if (!book) {
    return res.status(404).json({ error: "Book not found" });
  }

  console.log(`Catalog Service: Fetching book ${bookId}`);
  res.json(book);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Catalog Service running on port ${PORT}`);
});
