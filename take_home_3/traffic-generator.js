// traffic-generator.js
import axios from "axios";

const GATEWAY_URL = "http://localhost:3000";
const DELAY_MS = 1000;
const testBooks = [1, 2, 3, 4, 5];

async function makeRequest(bookId, quantity) {
  try {
    console.log(`Sending order request: Book ${bookId}, Quantity ${quantity}`);

    const response = await axios.post(
      `${GATEWAY_URL}/api/orders/create-order`,
      {
        bookId: bookId,
        quantity: quantity,
      },
    );

    console.log("Success:", response.data);
    return true;
  } catch (error) {
    if (error.response) {
      console.log("Failed:", error.response.data);
    } else {
      console.log("Error:", error.message);
    }
    return false;
  }
}

async function checkCircuitBreakerStats() {
  try {
    const response = await axios.get(`${GATEWAY_URL}/api/orders/health`);
    console.log("Circuit Breaker Stats:", {
      fires: response.data.circuitBreaker.fires,
      successes: response.data.circuitBreaker.successes,
      failures: response.data.circuitBreaker.failures,
      fallbacks: response.data.circuitBreaker.fallbacks,
      rejects: response.data.circuitBreaker.rejects,
    });
  } catch (error) {
    console.log("Could not fetch stats:", error.message);
  }
}

async function runDemo() {
  console.log("Starting Circuit Breaker Demo");
  console.log("=".repeat(40));

  let requestCount = 0;
  let successCount = 0;

  const interval = setInterval(async () => {
    requestCount++;

    const bookId = testBooks[Math.floor(Math.random() * testBooks.length)];
    const quantity = Math.floor(Math.random() * 3) + 1;

    const success = await makeRequest(bookId, quantity);
    if (success) successCount++;

    if (requestCount % 5 === 0) {
      await checkCircuitBreakerStats();
    }

    console.log(
      `Stats: ${requestCount} requests, ${successCount} successful (${Math.round((successCount / requestCount) * 100)}%)`,
    );

    if (requestCount >= 20) {
      clearInterval(interval);
      console.log("\nDemo completed");
      await checkCircuitBreakerStats();
      process.exit(0);
    }
  }, DELAY_MS);
}

runDemo();
