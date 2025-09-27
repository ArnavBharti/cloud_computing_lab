// traffic-generator.js
import axios from "axios";

const GATEWAY_URL = "http://localhost:3000";
const DELAY_MS = 1000;

// Test data
const testBooks = [1, 2, 3, 4, 5];

async function makeRequest(bookId, quantity) {
  try {
    console.log(
      `\nSending order request: Book ${bookId}, Quantity ${quantity}`,
    );

    const response = await axios.post(
      `${GATEWAY_URL}/api/orders/create-order`,
      {
        bookId: bookId,
        quantity: quantity,
      },
      {
        timeout: 10000,
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    console.log("Success:", response.data);
    return true;
  } catch (error) {
    if (error.response) {
      console.log("Failed:", error.response.status, error.response.data);
    } else if (error.request) {
      console.log("No Response:", error.message);
    } else {
      console.log("Request Error:", error.message);
    }
    return false;
  }
}

async function checkCircuitBreakerStatus() {
  try {
    const response = await axios.get(`${GATEWAY_URL}/api/orders/health`, {
      timeout: 5000,
    });
    console.log(
      `\nCircuit Breaker Status: ${response.data.circuitBreaker.state}`,
    );
    console.log("Stats:", response.data.circuitBreaker.stats);
  } catch (error) {
    console.log("Could not fetch circuit breaker status:", error.message);
  }
}

async function getBooksFromCatalog() {
  try {
    console.log("\nFetching books from catalog...");
    const response = await axios.get(`${GATEWAY_URL}/api/catalog/books`, {
      timeout: 5000,
    });
    console.log("Books available:");
    response.data.forEach((book) => {
      console.log(`  - ${book.id}: ${book.title} ($${book.price})`);
    });
    return true;
  } catch (error) {
    console.log("Could not fetch books:", error.message);
    return false;
  }
}

async function runTrafficGenerator() {
  console.log("Starting Online Bookstore Traffic Generator");
  console.log("=".repeat(50));

  // First, show available books and test connectivity
  const booksLoaded = await getBooksFromCatalog();
  if (!booksLoaded) {
    console.log(
      "Cannot connect to services. Make sure docker-compose is running.",
    );
    process.exit(1);
  }

  let requestCount = 0;
  let successCount = 0;

  const interval = setInterval(async () => {
    requestCount++;

    // Random book and quantity
    const bookId = testBooks[Math.floor(Math.random() * testBooks.length)];
    const quantity = Math.floor(Math.random() * 3) + 1;

    const success = await makeRequest(bookId, quantity);
    if (success) successCount++;

    // Check circuit breaker status every 5 requests
    if (requestCount % 5 === 0) {
      await checkCircuitBreakerStatus();
    }

    console.log(
      `\nStats: ${requestCount} requests sent, ${successCount} successful (${Math.round((successCount / requestCount) * 100)}% success rate)`,
    );

    // Stop after 20 requests for demo purposes
    if (requestCount >= 20) {
      clearInterval(interval);
      console.log("\nDemo completed - 20 requests sent");
      await checkCircuitBreakerStatus();
      process.exit(0);
    }
  }, DELAY_MS);
}

// Handle Ctrl+C gracefully
process.on("SIGINT", () => {
  console.log("\n\nTraffic generator stopped by user");
  process.exit(0);
});

runTrafficGenerator();
