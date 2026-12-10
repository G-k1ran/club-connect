# Recommendations and campus assistant

```mermaid
flowchart LR
  Interests[Profile interests] --> Tokens[Normalized terms]
  Data[Available clubs and events] --> Exclude[Exclude existing applications and bookings]
  Tokens --> Score[Weighted matching]
  Exclude --> Score
  Score --> Reasons[Ranked results with explanations]
```

The deterministic score assigns five points for category matches, three for title matches and one for description matches, once per interested term. With limited history it returns available opportunities without inventing a match. Do not interpret the score as a probability.

```mermaid
flowchart LR
  Question --> Scope[Authenticated institution scope]
  Scope --> Search[PostgreSQL public search]
  Search --> Context[Bounded published context]
  Context --> Model[Optional local Spring AI / Ollama]
  Context --> Fallback[Source-based search response]
  Model --> Output[Response and source list]
  Fallback --> Output
```

The production default is deterministic search. The Spring AI model adapter can be enabled with `AI_CHAT_MODEL=ollama`, `OLLAMA_URL`, and `OLLAMA_CHAT_MODEL`. A lightweight starting model is `qwen2.5:1.5b`; actual GPU fit depends on context size and quantization. Retrieved content is treated as untrusted and no model can execute mutations. A model failure returns the database results. Optional model inference, vector retrieval, streaming, external providers, conversation storage, drafting tools, and sentiment analysis remain unverified or incomplete as tracked in implementation status.
