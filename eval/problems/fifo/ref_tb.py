import random
from collections import deque

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, RisingEdge


class Model:
    def __init__(self):
        self.q, self.dout = deque(), 0

    # pop must use pre-edge contents (write is not visible to a same-edge read)
    def step(self, wr, rd, din):
        pre = list(self.q)
        full, empty = len(pre) == 8, len(pre) == 0
        if rd and not empty:
            self.dout = pre[0]
            self.q.popleft()
        if wr and not full:
            self.q.append(din)


async def init(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.rst.value, dut.wr_en.value, dut.rd_en.value, dut.din.value = 1, 0, 0, 0
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    dut.rst.value = 0


def flags(m):
    return int(len(m.q) == 0), int(len(m.q) == 8)


async def drive(dut, m, wr, rd, din):
    dut.wr_en.value, dut.rd_en.value, dut.din.value = wr, rd, din
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    m.step(wr, rd, din)
    empty, full = flags(m)
    assert int(dut.dout.value) == m.dout, f"dout {int(dut.dout.value)} != {m.dout}"
    assert int(dut.empty.value) == empty, "empty flag"
    assert int(dut.full.value) == full, "full flag"


@cocotb.test()
async def test_R1_reset(dut):
    await init(dut); m = Model()
    for v in (5, 6, 7):
        await drive(dut, m, 1, 0, v)
    await drive(dut, m, 0, 1, 0)
    dut.rst.value = 1
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    dut.rst.value = 0
    assert int(dut.empty.value) == 1 and int(dut.dout.value) == 0


@cocotb.test()
async def test_R2_R3_fill_and_overflow(dut):
    await init(dut); m = Model()
    for v in range(11):
        await drive(dut, m, 1, 0, 100 + v)
    assert int(dut.full.value) == 1
    for _ in range(9):
        await drive(dut, m, 0, 1, 0)
    assert int(dut.empty.value) == 1


@cocotb.test()
async def test_R4_underflow(dut):
    await init(dut); m = Model()
    await drive(dut, m, 1, 0, 42)
    await drive(dut, m, 0, 1, 0)
    for _ in range(3):
        await drive(dut, m, 0, 1, 0)
    assert int(dut.dout.value) == 42


@cocotb.test()
async def test_R6_simultaneous(dut):
    await init(dut); m = Model()
    await drive(dut, m, 1, 1, 9)          # empty: read ignored, write ok
    for v in range(7):
        await drive(dut, m, 1, 0, v)
    assert int(dut.full.value) == 1
    await drive(dut, m, 1, 1, 77)         # full: write ignored, read ok
    await drive(dut, m, 1, 1, 78)


@cocotb.test()
async def test_random_vs_model(dut):
    await init(dut); m = Model(); random.seed(3)
    for _ in range(600):
        await drive(dut, m, random.random() < 0.55, random.random() < 0.5, random.randint(0, 255))
