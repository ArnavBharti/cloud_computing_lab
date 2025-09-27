// api-gateway/server.js
import express from "express";
import axios from "axios";

const app = express();
const PORT = 3000;

app.use(express.json());

// Catalog service routes
app.get("/api/catalog/books", async (req, res) => {
  try {
    const response = await axios.get("http://catalog:5000/books");
    res.json(response.data);
  } catch (error) {
    res.status(503).json({ error: "Catalog service unavailable" });
  }
});

app.get("/api/catalog/books/:id", async (req, res) => {
  try {
    const response = await axios.get(
      `http://catalog:5000/books/${req.params.id}`,
    );
    res.json(response.data);
  } catch (error) {
    if (error.response && error.response.status === 404) {
      res.status(404).json({ error: "Book not found" });
    } else {
      res.status(503).json({ error: "Catalog service unavailable" });
    }
  }
});

// Order service routes
app.post("/api/orders/create-order", async (req, res) => {
  try {
    const response = await axios.post(
      "http://order:5001/create-order",
      req.body,
    );
    res.json(response.data);
  } catch (error) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      res.status(503).json({ error: "Order service unavailable" });
    }
  }
});

app.get("/api/orders/health", async (req, res) => {
  try {
    const response = await axios.get("http://order:5001/health");
    res.json(response.data);
  } catch (error) {
    res.status(503).json({ error: "Order service unavailable" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`API Gateway running on port ${PORT}`);
});
