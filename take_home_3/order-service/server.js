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
  errorThresholdPercentage: 50,
  resetTimeout: 30000,
  rollingCountTimeout: 10000,
  rollingCountBuckets: 10,
};

// Function to call payment service
const callPaymentService = async (amount) => {
  console.log(`Order Service: Attempting payment for $${amount}`);
  const response = await axios.post("http://payment:5002/process-payment", {
    amount: amount,
  });
  return response.data;
};

// Create circuit breaker
const breaker = new CircuitBreaker(callPaymentService, options);

breaker.on("open", () => console.log("Circuit breaker is now OPEN"));
breaker.on("halfOpen", () => console.log("Circuit breaker is now HALF-OPEN"));
breaker.on("close", () => console.log("Circuit breaker is now CLOSED"));

// Fallback function when circuit is open
breaker.fallback(() => ({
  success: false,
  message: "Payment Service temporarily unavailable",
}));

// Create order endpoint
app.post("/create-order", async (req, res) => {
  console.log("Order Service: POST /create-order endpoint hit");
  console.log("Order Service: Request headers:", req.headers);
  console.log("Order Service: Request body:", req.body);

  try {
    const { bookId, quantity } = req.body;

    console.log("Order Service: Received request:", { bookId, quantity });

    if (!bookId || !quantity) {
      console.log("Order Service: Missing required fields");
      return res
        .status(400)
        .json({ error: "bookId and quantity are required" });
    }

    console.log(
      `Order Service: Creating order for book ${bookId}, quantity ${quantity}`,
    );

    // Get book details from catalog service
    console.log("Order Service: Fetching book from catalog service");
    const catalogResponse = await axios.get(
      `http://catalog:5000/books/${bookId}`,
      {
        timeout: 5000,
      },
    );
    const book = catalogResponse.data;
    console.log("Order Service: Got book data:", book);

    const totalCost = book.price * quantity;
    console.log(`Order Service: Total cost calculated: ${totalCost}`);

    // Process payment using circuit breaker
    console.log("Order Service: Processing payment via circuit breaker");
    const paymentResult = await breaker.fire(totalCost);
    console.log("Order Service: Payment result:", paymentResult);

    if (paymentResult.success) {
      const response = {
        orderId: Math.floor(Math.random() * 100000),
        bookTitle: book.title,
        quantity: quantity,
        totalCost: totalCost,
        paymentStatus: "completed",
      };
      console.log("Order Service: Sending successful response:", response);
      res.json(response);
    } else {
      const errorResponse = {
        error: paymentResult.message,
        bookTitle: book.title,
        quantity: quantity,
        totalCost: totalCost,
        paymentStatus: "failed",
      };
      console.log("Order Service: Sending error response:", errorResponse);
      res.status(503).json(errorResponse);
    }
  } catch (error) {
    console.error("Order Service Error:", error.message);
    console.error("Order Service Error Stack:", error.stack);

    if (error.code === "ENOTFOUND" || error.code === "ECONNREFUSED") {
      return res.status(503).json({ error: "Service temporarily unavailable" });
    }

    if (error.response) {
      console.error("Order Service: HTTP Error Response:", error.response.data);
    }

    res
      .status(500)
      .json({ error: "Internal server error", details: error.message });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  console.log("Order Service: Health check requested");
  res.json({
    status: "healthy",
    circuitBreaker: {
      state: breaker.state,
      stats: breaker.stats,
    },
  });
});

// Simple test endpoint
app.get("/test", (req, res) => {
  console.log("Order Service: Test endpoint called");
  res.json({ message: "Order service is working" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Order Service running on port ${PORT}`);
  console.log("Order Service: Ready to accept requests");
});
