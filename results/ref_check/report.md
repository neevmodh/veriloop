# VeriLoop evaluation

Problems: 5 · held-out mutants are formally filtered; equivalent ones are excluded and listed.

## Summary

| system | testbench valid (passes golden x3) | mean kill rate (valid only) | mean kill rate (invalid = 0) | Agnes calls | est. $ | seconds |
|---|---|---|---|---|---|---|
| ref | 5/5 | 98% | 98% | 0 | $0.000 | 24 |

## Every run (including failures)

| problem | system | status | golden | kill rate | killed/distinguishable | equiv. | rounds | calls | retries | 429s | note |
|---|---|---|---|---|---|---|---|---|---|---|---|
| alu | ref | ok | True | 100% | 24/24 | 3 | 0 | 0 | 0 | 0 |  |
| arbiter | ref | ok | True | 100% | 20/20 | 4 | 0 | 0 | 0 | 0 |  |
| counter | ref | ok | True | 100% | 14/14 | 1 | 0 | 0 | 0 | 0 |  |
| fifo | ref | ok | True | 100% | 19/19 | 2 | 0 | 0 | 0 | 0 |  |
| seqdet | ref | ok | True | 88% | 7/8 | 2 | 0 | 0 | 0 | 0 |  |
