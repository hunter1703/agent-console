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

## 2. User Memory Panel & Undo (`NEXT_PUBLIC_ENABLE_MEMORY_API` / `NEXT_PUBLIC_ENABLE_MEMORY_PANEL`)

- **List memories:** `GET /v1/memory`
  - **Response:**
    ```json
    {
      "items": [
        {
          "id": "mem-1",
          "subject": "Your Business",
          "fact": "Shop name is Sunrise Bakery, open Tuesday to Sunday",
          "source": "Chat with Marketing Helper",
          "createdAt": "2026-12-15T10:00:00Z"
        }
      ]
    }
    ```
- **Save memory:** `POST /v1/memory` (body: `{ subject, fact, source, sessionId? }`)
- **Forget / Undo memory:** `DELETE /v1/memory/{memoryId}` (returns `200` or `204`)
- **Optional live chat SSE event:** `CUSTOM` event `memory_saved` with `{ memoryId, subject, fact, source, createdAt }` so the chat UI can display `"I'll remember that · Undo"` in real time.

