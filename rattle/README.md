# Rattle benchmark runner

Times `gld-kiln-rattle` 0.3.0 on the suite and tensor data sets.

```bash
./rattle/scripts/run-benchmarks.sh smoke
BENCHMARK_RUN_CONFIG=config/library/tensor.yaml ./rattle/scripts/run-benchmarks.sh full
```

The compiler is `~/.local/rattle/bin/rattle`, the same pin as gld-kiln-rattle. The build links that sibling crate. It passes `--unproved`.
