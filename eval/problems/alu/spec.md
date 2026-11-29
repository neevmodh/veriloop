# 8-bit combinational ALU

Module `alu` with ports: `a`, `b` (inputs, 8 bits), `op` (input, 3 bits), `y` (output, 8 bits), `zero`, `carry` (outputs, 1 bit). The design is purely combinational (no clock).

1. `op` selects the operation: 0 = add (`a + b`), 1 = subtract (`a - b`), 2 = bitwise AND, 3 = bitwise OR, 4 = bitwise XOR, 5 = logical shift left of `a` by `b[2:0]`, 6 = logical shift right of `a` by `b[2:0]`, 7 = set-less-than (`y` is 1 if `a < b` as unsigned numbers, otherwise 0).
2. `y` is the low 8 bits of the result.
3. `zero` is high exactly when `y` equals 0.
4. For add, `carry` is the carry out of bit 7. For subtract, `carry` is high when `a < b` (borrow). For every other operation `carry` is low.
