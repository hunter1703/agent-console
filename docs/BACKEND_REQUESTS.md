# Backend Endpoint Requests

Endpoints requested by the `feature/feel-good-ui` frontend without modifying existing backend contracts. Until these endpoints are implemented, the UI operates behind feature flags with graceful local/adapter fallbacks.

## 1. Cross-Session Pending Approvals (`NEXT_PUBLIC_ENABLE_APPROVALS_API`)

- **Method & Path:** `GET /v1/approvals?status=pending`
- **Purpose:** Populate the `/approvals` page and tab badge count across all of the user's sessions on initial load / page refresh (without requiring every session's SSE stream to be open in the current browser tab).
- **Expected Response:**
  ```json
  {
    "items": [
      {
        "id": "interrupt-id",
        "sessionId": "session-id",
        "sessionName": "Instagram Weekly Post",
        "agentId": "social-manager",
        "agentName": "Social Media Manager",
        "type": "DECISION",
        "question": "Post this on Instagram?",
        "linkedToolName": "instagram_post",
        "createdAt": "2026-12-17T14:00:00Z"
      }
    ]
  }
  ```
