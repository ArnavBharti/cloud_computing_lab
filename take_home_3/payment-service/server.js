// payment-service/server.js
import express from "express";
const app = express();
const PORT = 5002;

app.use(express.json());

// Process payment with 30% failure rate
app.post("/process-payment", (req, res) => {
  const { amount } = req.body;

  if (!amount) {
    return res.status(400).json({ error: "Amount is required" });
  }

  // 30% chance of failure
  const failureRate = 0.3;
  const shouldFail = Math.random() < failureRate;

  console.log(
    `Payment Service: Processing payment for $${amount} - ${shouldFail ? "FAILING" : "SUCCESS"}`,
  );

  if (shouldFail) {
    return res.status(500).json({
      success: false,
      message: "Payment processing failed",
    });
  }

  res.json({
    success: true,
    message: "Payment processed successfully",
    amount: amount,
    transactionId: Math.floor(Math.random() * 1000000),
  });
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Payment Service running on port ${PORT}`);
});
