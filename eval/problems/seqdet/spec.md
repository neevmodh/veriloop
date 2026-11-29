# Overlapping "1011" sequence detector

Module `seqdet` with ports: `clk`, `rst`, `valid`, `din` (inputs, 1 bit), `detect` (output, 1 bit, registered).

1. `rst` is synchronous and active high. It clears the remembered input history to all zeros and clears `detect`.
2. Input bits are accepted only on rising clock edges where `valid` is high; edges with `valid` low are ignored for history purposes.
3. When a `valid` edge accepts a bit that completes the four-bit sequence 1, 0, 1, 1 (oldest bit first, ignoring edges with `valid` low), `detect` is set high on that same edge (registered).
4. Overlapping sequences count: after detecting 1011, the final 1 may begin the next sequence.
5. `detect` is high for exactly one clock cycle per detection: on any edge where the sequence is not completed, including edges with `valid` low, `detect` goes low.
