import random

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, RisingEdge


class Model:
    def __init__(self):
        self.hist, self.detect = [0, 0, 0], 0

    def step(self, valid, din):
        if valid:
            self.detect = int(self.hist + [din] == [1, 0, 1, 1])
            self.hist = (self.hist + [din])[-3:]
        else:
            self.detect = 0


async def init(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.rst.value, dut.valid.value, dut.din.value = 1, 0, 0
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    dut.rst.value = 0


async def tick(dut, m, valid, din):
    dut.valid.value, dut.din.value = valid, din
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    m.step(valid, din)
    assert int(dut.detect.value) == m.detect, f"valid={valid} din={din} detect={int(dut.detect.value)} expected {m.detect}"


@cocotb.test()
async def test_R1_reset_clears_history(dut):
    await init(dut); m = Model()
    for b in (1, 0, 1):
        await tick(dut, m, 1, b)
    dut.rst.value = 1
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    dut.rst.value = 0; m = Model()
    await tick(dut, m, 1, 1)          # must NOT complete a sequence using pre-reset bits
    assert int(dut.detect.value) == 0


@cocotb.test()
async def test_R3_R4_basic_and_overlap(dut):
    await init(dut); m = Model()
    for b in (1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1):
        await tick(dut, m, 1, b)


@cocotb.test()
async def test_R2_valid_gating(dut):
    await init(dut); m = Model()
    for v, b in ((1, 1), (0, 0), (1, 0), (0, 1), (1, 1), (0, 1), (1, 1), (1, 1)):
        await tick(dut, m, v, b)


@cocotb.test()
async def test_R5_single_cycle_pulse(dut):
    await init(dut); m = Model()
    for b in (1, 0, 1, 1):
        await tick(dut, m, 1, b)
    assert int(dut.detect.value) == 1
    await tick(dut, m, 0, 0)
    assert int(dut.detect.value) == 0


@cocotb.test()
async def test_random_vs_model(dut):
    await init(dut); m = Model(); random.seed(11)
    for _ in range(800):
        await tick(dut, m, int(random.random() < 0.7), random.randint(0, 1))
