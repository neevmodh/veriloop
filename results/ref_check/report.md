# VeriLoop evaluation

Problems: 5 · held-out mutants are formally filtered; equivalent ones are excluded and listed.

## Summary

| system | testbench valid (passes golden x3) | mean kill rate (valid only) | mean kill rate (invalid = 0) | Agnes calls | est. $ | seconds |
|---|---|---|---|---|---|---|
| ref | 5/5 | 98% | 98% | 0 | $0.000 | 54 |

## Every run (including failures)

| problem | system | status | golden | kill rate | killed/distinguishable | equiv. | rounds | calls | retries | 429s | note |
|---|---|---|---|---|---|---|---|---|---|---|---|
| alu | ref | ok | True | 100% | 52/52 | 8 | 0 | 0 | 0 | 0 |  |
| arbiter | ref | ok | True | 100% | 58/58 | 2 | 0 | 0 | 0 | 0 |  |
| counter | ref | ok | True | 100% | 56/56 | 4 | 0 | 0 | 0 | 0 |  |
| fifo | ref | ok | True | 92% | 55/60 | 0 | 0 | 0 | 0 | 0 |  |
| seqdet | ref | ok | True | 96% | 50/52 | 8 | 0 | 0 | 0 | 0 |  |
