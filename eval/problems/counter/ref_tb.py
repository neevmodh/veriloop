"""Hand-written reference testbench (REF) for the counter, used as the human baseline."""
import random

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, RisingEdge


async def start(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.rst.value = 1; dut.en.value = 0; dut.up.value = 1
    await RisingEdge(dut.clk); await FallingEdge(dut.clk)
    dut.rst.value = 0


@cocotb.test()
async def test_R1_reset(dut):
    await start(dut)
    dut.en.value = 1
    for _ in range(5):
        await FallingEdge(dut.clk)
    dut.rst.value = 1
    await FallingEdge(dut.clk)
    assert int(dut.count.value) == 0, "reset must clear count"


@cocotb.test()
async def test_R2_count_and_wrap(dut):
    model = 0
    await start(dut)
    dut.en.value = 1; dut.up.value = 1
    for _ in range(20):
        await FallingEdge(dut.clk)
        model = (model + 1) % 16
        assert int(dut.count.value) == model
    dut.up.value = 0
    for _ in range(20):
        await FallingEdge(dut.clk)
        model = (model - 1) % 16
        assert int(dut.count.value) == model


@cocotb.test()
async def test_R3_hold(dut):
    await start(dut)
    dut.en.value = 1
    for _ in range(3):
        await FallingEdge(dut.clk)
    held = int(dut.count.value)
    dut.en.value = 0
    for _ in range(4):
        await FallingEdge(dut.clk)
        assert int(dut.count.value) == held


@cocotb.test()
async def test_R4_wrap_flag(dut):
    await start(dut)
    random.seed(7)
    model = 0
    for _ in range(300):
        en, up = random.randint(0, 1), random.randint(0, 1)
        dut.en.value, dut.up.value = en, up
        await RisingEdge(dut.clk)
        await FallingEdge(dut.clk)
        if en:
            model = (model + (1 if up else -1)) % 16
        assert int(dut.count.value) == model
        exp = 1 if en and ((up and model == 15) or ((not up) and model == 0)) else 0
        assert int(dut.wrap.value) == exp
