// order-service/server.js
import express from "express";
import axios from "axios";
import CircuitBreaker from "opossum";

const app = express();
const PORT = 5001;

app.use(express.json());

// Circuit breaker configuration
const options = {
  timeout: 5000,
  errorThresholdPercentage: 60,
  resetTimeout: 15000,
  rollingCountTimeout: 20000,
  rollingCountBuckets: 10,
  volumeThreshold: 5,
};

// Function to call payment service
const callPaymentService = async (amount) => {
  const response = await axios.post("http://payment:5002/process-payment", {
    amount: amount,
  });
  return response.data;
};

// Create circuit breaker
const breaker = new CircuitBreaker(callPaymentService, options);

breaker.on("open", () => console.log("Circuit breaker OPEN"));
breaker.on("halfOpen", () => console.log("Circuit breaker HALF-OPEN"));
breaker.on("close", () => console.log("Circuit breaker CLOSED"));

// Fallback function when circuit is open
breaker.fallback(() => ({
  success: false,
  message: "Payment Service temporarily unavailable",
}));

// Create order endpoint
app.post("/create-order", async (req, res) => {
  try {
    const { bookId, quantity } = req.body;

    if (!bookId || !quantity) {
      return res
        .status(400)
        .json({ error: "bookId and quantity are required" });
    }

    // Get book details from catalog service
    const catalogResponse = await axios.get(
      `http://catalog:5000/books/${bookId}`,
    );
    const book = catalogResponse.data;

    const totalCost = book.price * quantity;

    // Process payment using circuit breaker
    const paymentResult = await breaker.fire(totalCost);

    if (paymentResult.success) {
      res.json({
        orderId: Math.floor(Math.random() * 100000),
        bookTitle: book.title,
        quantity: quantity,
        totalCost: totalCost,
        paymentStatus: "completed",
      });
    } else {
      res.status(503).json({
        error: paymentResult.message,
        bookTitle: book.title,
        quantity: quantity,
        totalCost: totalCost,
        paymentStatus: "failed",
      });
    }
  } catch (error) {
    console.error("Order Service Error:", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    circuitBreaker: breaker.stats,
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Order Service running on port ${PORT}`);
});
