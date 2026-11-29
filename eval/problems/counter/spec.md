# 4-bit up/down counter

Module `counter` with ports: `clk`, `rst`, `en`, `up` (inputs, 1 bit), `count` (output, 4 bits), `wrap` (output, 1 bit).

1. On the rising edge of `clk`, if `rst` is high the counter is cleared to 0 (synchronous reset, highest priority).
2. When `rst` is low and `en` is high, the counter increments when `up` is 1 and decrements when `up` is 0, wrapping around modulo 16.
3. When `en` is low and `rst` is low, `count` holds its value.
4. `wrap` is a combinational output. It is high when `en` is high and the counter is about to wrap: `count` is 15 while counting up, or `count` is 0 while counting down. Otherwise it is low.
