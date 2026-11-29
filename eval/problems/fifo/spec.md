# Synchronous FIFO (8 entries x 8 bits)

Module `fifo` with ports: `clk`, `rst`, `wr_en`, `rd_en` (inputs, 1 bit), `din` (input, 8 bits), `dout` (output, 8 bits), `full`, `empty` (outputs, 1 bit).

1. `rst` is synchronous and active high. It empties the FIFO and clears `dout` to 0.
2. The FIFO holds up to 8 entries and returns them in first-in, first-out order.
3. On a rising clock edge with `wr_en` high and `full` low, `din` is stored. A write while `full` is high is ignored.
4. On a rising clock edge with `rd_en` high and `empty` low, the oldest entry is loaded into the registered output `dout`. A read while `empty` is high is ignored and `dout` keeps its value.
5. `empty` is high when the FIFO holds no entries and `full` is high when it holds 8 entries. Both are combinational functions of the stored count.
6. A read and a write on the same clock edge are both performed, except that each is judged against the `full` and `empty` values before the edge (so a write to a full FIFO is ignored even if a read happens on the same edge).
