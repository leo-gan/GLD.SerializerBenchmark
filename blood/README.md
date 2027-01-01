# Blood benchmark runner

Times `gld-kiln-blood` 0.3.0 on the suite and tensor data sets.

```bash
./blood/scripts/run-benchmarks.sh smoke
BENCHMARK_RUN_CONFIG=config/library/tensor.yaml ./blood/scripts/run-benchmarks.sh full
```

Blood 0.0.28 must be on `PATH`. The Kiln sources live in `third_party/kiln`.
