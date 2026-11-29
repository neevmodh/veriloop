import random

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, RisingEdge


class Model:
    def __init__(self):
        self.last, self.grant = 3, 0

    def step(self, req):
        self.grant = 0
        for i in range(1, 5):
            idx = (self.last + i) % 4
            if (req >> idx) & 1:
                self.grant, self.last = 1 << idx, idx
                break


async def init(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.rst.value, dut.req.value = 1, 0
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    dut.rst.value = 0


async def tick(dut, m, req):
    dut.req.value = req
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    m.step(req)
    assert int(dut.grant.value) == m.grant, f"req={req:04b} grant={int(dut.grant.value):04b} expected {m.grant:04b}"


@cocotb.test()
async def test_R1_reset_priority(dut):
    await init(dut); m = Model()
    await tick(dut, m, 0b1111)
    assert int(dut.grant.value) == 0b0001
    dut.rst.value = 1
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    dut.rst.value = 0
    assert int(dut.grant.value) == 0
    m = Model()
    await tick(dut, m, 0b1111)


@cocotb.test()
async def test_R2_R3_rotation(dut):
    await init(dut); m = Model()
    for _ in range(9):
        await tick(dut, m, 0b1111)
    for r in (0b0101, 0b1010, 0b1000, 0b0001, 0b1100):
        for _ in range(3):
            await tick(dut, m, r)


@cocotb.test()
async def test_R4_idle_keeps_last(dut):
    await init(dut); m = Model()
    await tick(dut, m, 0b0100)
    for _ in range(3):
        await tick(dut, m, 0)
    await tick(dut, m, 0b1111)


@cocotb.test()
async def test_random_vs_model(dut):
    await init(dut); m = Model(); random.seed(5)
    for _ in range(500):
        await tick(dut, m, random.randint(0, 15) if random.random() < 0.8 else 0)
