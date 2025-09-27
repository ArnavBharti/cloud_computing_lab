// api-gateway/server.js
import express from "express";
import axios from "axios";

const app = express();
const PORT = 3000;

app.use(express.json());

// Health check for gateway
app.get("/health", (req, res) => {
  res.json({
    service: "API Gateway",
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

// Catalog service proxy
app.get("/api/catalog/books", async (req, res) => {
  try {
    console.log("API Gateway: Routing GET /api/catalog/books -> catalog:5000");
    const response = await axios.get("http://catalog:5000/books");
    res.json(response.data);
  } catch (error) {
    console.error("API Gateway: Catalog error:", error.message);
    res.status(503).json({ error: "Catalog service unavailable" });
  }
});

app.get("/api/catalog/books/:id", async (req, res) => {
  try {
    const bookId = req.params.id;
    console.log(
      `API Gateway: Routing GET /api/catalog/books/${bookId} -> catalog:5000`,
    );
    const response = await axios.get(`http://catalog:5000/books/${bookId}`);
    res.json(response.data);
  } catch (error) {
    console.error("API Gateway: Catalog error:", error.message);
    if (error.response && error.response.status === 404) {
      res.status(404).json({ error: "Book not found" });
    } else {
      res.status(503).json({ error: "Catalog service unavailable" });
    }
  }
});

// Order service proxy
app.get("/api/orders/health", async (req, res) => {
  try {
    console.log("API Gateway: Routing GET /api/orders/health -> order:5001");
    const response = await axios.get("http://order:5001/health");
    res.json(response.data);
  } catch (error) {
    console.error("API Gateway: Order health error:", error.message);
    res.status(503).json({ error: "Order service unavailable" });
  }
});

app.get("/api/orders/test", async (req, res) => {
  try {
    console.log("API Gateway: Routing GET /api/orders/test -> order:5001");
    const response = await axios.get("http://order:5001/test");
    res.json(response.data);
  } catch (error) {
    console.error("API Gateway: Order test error:", error.message);
    res.status(503).json({ error: "Order service unavailable" });
  }
});

app.post("/api/orders/create-order", async (req, res) => {
  try {
    console.log(
      "API Gateway: Routing POST /api/orders/create-order -> order:5001",
    );
    console.log("API Gateway: Request body:", req.body);

    const response = await axios.post(
      "http://order:5001/create-order",
      req.body,
      {
        headers: {
          "Content-Type": "application/json",
        },
        timeout: 10000,
      },
    );

    console.log("API Gateway: Order service responded with:", response.status);
    res.status(response.status).json(response.data);
  } catch (error) {
    console.error("API Gateway: Order create error:", error.message);

    if (error.response) {
      console.log(
        "API Gateway: Error response:",
        error.response.status,
        error.response.data,
      );
      res.status(error.response.status).json(error.response.data);
    } else {
      res
        .status(503)
        .json({ error: "Order service unavailable", details: error.message });
    }
  }
});

// Payment service proxy
app.post("/api/payments/process-payment", async (req, res) => {
  try {
    console.log(
      "API Gateway: Routing POST /api/payments/process-payment -> payment:5002",
    );
    const response = await axios.post(
      "http://payment:5002/process-payment",
      req.body,
      {
        headers: {
          "Content-Type": "application/json",
        },
      },
    );
    res.json(response.data);
  } catch (error) {
    console.error("API Gateway: Payment error:", error.message);
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      res.status(503).json({ error: "Payment service unavailable" });
    }
  }
});

// Default route
app.get("/", (req, res) => {
  res.json({
    message: "Online Bookstore API Gateway",
    endpoints: {
      catalog: "/api/catalog/books",
      orders: "/api/orders/create-order",
      payments: "/api/payments/process-payment",
    },
  });
});

// Catch-all for undefined routes
app.use("*", (req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`API Gateway running on port ${PORT}`);
});
