# 4-requester round-robin arbiter

Module `arbiter` with ports: `clk`, `rst` (inputs, 1 bit), `req` (input, 4 bits), `grant` (output, 4 bits, registered).

1. `rst` is synchronous and active high. It clears `grant` to 0 and makes requester 0 the highest priority for the next arbitration.
2. On each rising clock edge, if at least one bit of `req` is high, exactly one bit of `grant` is set (one-hot) on the registered output; otherwise `grant` is 0.
3. The granted requester is the first requesting one found when searching upward (wrapping from 3 to 0) starting at the requester after the most recently granted one.
4. The "most recently granted" requester is updated only when a grant is issued. If no request is active, it keeps its previous value.
5. Requests are sampled at the clock edge; there is no hold or lock, so a requester that keeps `req` high is granted again only when it is next in the rotation.
