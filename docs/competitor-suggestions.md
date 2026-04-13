# Competitor suggestions

This app suggests competitors only after a project exists, because the project
record is the source of truth for the target name, type, category, market,
country, description, and aliases.

## What happens in the product

1. A signed-in user creates a project in `/projects`.
2. The app redirects them to `/projects/[id]`.
3. The project detail page shows a **Suggest competitors** action.
4. When the user clicks that action, the browser calls a server-side route.
5. The server reads the saved project and any already-saved competitors.
6. The server sends a request to the OpenAI Responses API.
7. That request uses web search plus Structured Outputs to return competitor
   suggestions in a fixed JSON shape.
8. The UI shows those suggestions with checkboxes, inline editing, and dismiss
   actions.
9. The user can save selected suggestions or add competitors manually.
10. Saved competitors are written into the `competitors` table and show up again
    after a reload.

## Important rules

- The OpenAI request stays server-side only.
- Prompt text does not appear in the normal UI.
- Structured Outputs are used so the server expects a stable suggestion shape.
- Existing saved competitors are passed into the suggestion step so the model
  can avoid duplicates.
- The save step also checks for duplicates before inserting rows.

## Returned suggestion shape

The server expects this exact top-level structure:

```json
{
  "suggestions": [
    {
      "name": "string",
      "website_url": "string or null",
      "reason": "string",
      "confidence": "high | medium | low"
    }
  ]
}
```

## Environment

The server needs:

- `OPENAI_API_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Without the OpenAI key, project CRUD still works, but the competitor suggestion
action will return an error state instead of suggestions.
