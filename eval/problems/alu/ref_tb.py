import random

import cocotb
from cocotb.triggers import Timer


def model(a, b, op):
    carry = 0
    if op == 0:
        t = a + b; y, carry = t & 255, (t >> 8) & 1
    elif op == 1:
        y, carry = (a - b) & 255, int(a < b)
    elif op == 2: y = a & b
    elif op == 3: y = a | b
    elif op == 4: y = a ^ b
    elif op == 5: y = (a << (b & 7)) & 255
    elif op == 6: y = a >> (b & 7)
    else: y = int(a < b)
    return y, int(y == 0), carry


async def check(dut, a, b, op):
    dut.a.value, dut.b.value, dut.op.value = a, b, op
    await Timer(1, unit="ns")
    y, z, c = model(a, b, op)
    got = (int(dut.y.value), int(dut.zero.value), int(dut.carry.value))
    assert got == (y, z, c), f"a={a} b={b} op={op}: got {got} expected {(y, z, c)}"


@cocotb.test()
async def test_R1_R2_ops_directed(dut):
    for op in range(8):
        for a, b in ((0, 0), (255, 1), (1, 255), (200, 100), (100, 200), (128, 7), (15, 240), (85, 170)):
            await check(dut, a, b, op)


@cocotb.test()
async def test_R3_zero_flag(dut):
    for op, a, b in ((0, 0, 0), (0, 255, 1), (1, 9, 9), (2, 15, 240), (7, 5, 3), (5, 128, 1)):
        await check(dut, a, b, op)


@cocotb.test()
async def test_R4_carry(dut):
    for a, b in ((255, 255), (255, 1), (0, 1), (1, 0), (128, 128), (127, 128)):
        await check(dut, a, b, 0); await check(dut, a, b, 1); await check(dut, a, b, 4)


@cocotb.test()
async def test_random_vs_model(dut):
    random.seed(9)
    for _ in range(1500):
        await check(dut, random.randint(0, 255), random.randint(0, 255), random.randint(0, 7))
