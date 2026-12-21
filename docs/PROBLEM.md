# Problem Statement — Krikbuzz Live

Live sports match centres fail fans in four common ways:
1. **Slow or dropped updates**: Polling or naive broadcast loops miss balls or exceed 1s latency under concurrent viewers.
2. **Reconnect gaps and duplicates**: Mobile networks drop briefly; clients either miss deliveries or render duplicate balls.
3. **Race conditions in live predictions**: Submitting an over prediction at the exact millisecond the over starts can slip past naive validation.
4. **AI hallucination and cost**: Calling an LLM per ball or letting an LLM answer stats freely invents numbers and exhausts free API quotas.

Krikbuzz Live solves all four in a zero-cost, single-service modular monolith with pure T20 rules, sequenced WebSocket replay, row-locked prediction transactions, and strictly grounded AI.
