# API Documentation
This document describes all public API endpoints for the x402 Payment System.

---

## 1. `/api/premium-data`
### Purpose
Provides premium content that requires x402 payment verification. Returns 402 if payment is not completed.

### Method
GET

### Request Format
- Headers: None
- Body: None

### Response Format
Success (200 OK)
{
"status": "success",
"data": "Premium content unlocked after x402 payment"
}

Error (402 Payment Required)
{
"error": "Payment required",
"code": "x402_payment_needed",
"message": "Complete payment to access premium data"
}

Error (500 Internal Server Error)
{
"error": "Server error",
"message": "Failed to load premium content"
}

### Error Cases
- User has not completed payment → 402
- Server or database failure → 500

### Notes
- Depends on x402 v2 payment verification
- Used in the paywall flow

---

## 2. `/api/ai/parse-paywall`
### Purpose
Uses AI to parse paywall UI elements and extract x402 payment parameters (amount, recipient, token).

### Method
POST

### Request Format
- Headers: `Content-Type: application/json`
- Body:
  {
  "paywallHtml": "<div>Paywall content to parse</div>"
  }

### Response Format
Success (200 OK)
{
"amount": "0.001",
"token": "ETH",
"to": "0x1234567890abcdef1234567890abcdef12345678",
"chainId": 84532
}

Error (400 Bad Request)
{
"error": "Missing paywallHtml parameter"
}

Error (500 Internal Server Error)
{
"error": "AI parsing failed",
"message": "LLM service unavailable"
}

### Error Cases
- Missing input → 400
- AI/LLM service down → 500
- Parsing returns invalid data → 500

### Notes
- Depends on external LLM service
- Used by Agent Interceptor

---

## 3. `/api/llm-summary`
### Purpose
Generates a short summary of user-provided text using LLM. Free endpoint, no payment required.

### Method
POST

### Request Format
- Headers: `Content-Type: application/json`
- Body:
  {
  "content": "Long text to summarize"
  }

### Response Format
Success (200 OK)
{
"summary": "Short AI-generated summary of the input content"
}

Error (400 Bad Request)
{
"error": "Content is required"
}

Error (500 Internal Server Error)
{
"error": "Summary generation failed"
}

### Error Cases
- Empty content → 400
- LLM service unavailable → 500

### Notes
- Public endpoint
- No authentication or payment required