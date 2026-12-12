from std.collections import List
from std.os import getenv
from std.sys import argv
from std.time import perf_counter_ns
from emberjson import parse
from bench.data import Cell, TypeConfig, fidelity, make_cell
from bench.schedule import record_run_order, shuffle, strategy
from bench.emberjson_ser import EmberJsonSer
from bench.ehsanmok_ser import EhsanJsonSer
from bench.cbor_ser import CborSer
from bench.kiln_ser import KilnSer
from bench.kiln_asm_ser import KilnAsmSer
from bench.avro_ser import AvroSer
from bench.protobuf_ser import ProtobufSer
from bench.flatbuffers_ser import FlatBuffersSer
from bench.toml_ser import TomlSer
from bench.gldtoml_ser import GldTomlSer
from bench.gldjson_ser import GldJsonSer
from bench.yaml_ser import YamlSer
from bench.msgpack_ser import MsgpackSer
from bench.dagr_ser import DagrSer
from bench.dagr_regular_ser import DagrRegularSer
from bench.dagr_frozen_ser import DagrFrozenSer
from bench.dagr_frozen_packed_ser import DagrFrozenPackedSer
from bench.bson_ser import BsonSer
from bench.ion_ser import IonSer
from bench.smile_ser import SmileSer
from bench.hdf5_ser import AdiosSer, Hdf5Ser, NcSer
from bench.arrow_ser import ArrowIpcSer
from bench.parquet_ser import ParquetSer
from parquet_runtime.model import CODEC_NONE, CODEC_SNAPPY


def _contains(hay: String, needle: String) -> Bool:
    if needle.byte_length() == 0:
        return True
    var h = hay.as_bytes()
    var n = needle.as_bytes()
    if len(n) > len(h):
        return False
    var i = 0
    while i <= len(h) - len(n):
        var ok = True
        var j = 0
        while j < len(n):
            var a = Int(h[i + j])
            var b = Int(n[j])
            if a >= 65 and a <= 90:
                a += 32
            if b >= 65 and b <= 90:
                b += 32
            if a != b:
                ok = False
                break
            j += 1
        if ok:
            return True
        i += 1
    return False


def _csv_escape(s: String) -> String:
    var need = False
    var b = s.as_bytes()
    var i = 0
    while i < len(b):
        var c = Int(b[i])
        if c == 44 or c == 34 or c == 10 or c == 13:
            need = True
            break
        i += 1
    if not need:
        return s
    var out = String('"')
    i = 0
    while i < len(b):
        if Int(b[i]) == 34:
            out += "\"\""
        else:
            out += String(chr(Int(b[i])))
        i += 1
    out += "\""
    return out^


def _in_list(items: List[String], target: String) -> Bool:
    var i = 0
    while i < len(items):
        if items[i] == target:
            return True
        i += 1
    return False


def _ops(ns: Int) -> String:
    if ns <= 0:
        return ""
    var v = 1_000_000_000.0 / Float64(ns)
    return String(v)


def load_cells(path: String, data_filter: String) raises -> Tuple[UInt64, List[Cell], List[String]]:
    var text = open(path, "r").read()
    var root = parse(text)
    var seed = UInt64(42)
    try:
        seed = UInt64(Int(root.object()["seed"].int()))
    except:
        seed = UInt64(42)
    var cells = List[Cell]()
    var arr = root.object()["cells"].array().copy()
    var i = 0
    while i < len(arr):
        var o = arr[i].object().copy()
        var type_id = String(o["type_id"].string())
        if data_filter.byte_length() > 0 and not _contains(type_id, data_filter):
            i += 1
            continue
        var n = 1
        try:
            n = Int(o["data_type_instance_count"].int())
        except:
            n = 1
        var hash = ""
        try:
            hash = String(o["type_config_hash"].string())
        except:
            hash = ""
        var cfg = TypeConfig()
        # Graph catalog default. A resolved cell's string_len overwrites this.
        if type_id == "graph":
            cfg.string_min = 8
            cfg.string_max = 16
        try:
            var tc = o["type_config"].object().copy()
            try:
                cfg.children = Int(tc["children"].int())
            except:
                pass
            try:
                cfg.points = Int(tc["points"].int())
            except:
                pass
            try:
                cfg.count = Int(tc["count"].int())
            except:
                pass
            try:
                cfg.attr_count = Int(tc["attr_count"].int())
            except:
                pass
            try:
                cfg.group_count = Int(tc["group_count"].int())
            except:
                pass
            try:
                cfg.order_count = Int(tc["order_count"].int())
            except:
                pass
            try:
                cfg.region_count = Int(tc["region_count"].int())
            except:
                pass
            try:
                cfg.ring_size = Int(tc["ring_size"].int())
            except:
                pass
            try:
                var sl = tc["string_len"].object().copy()
                cfg.string_min = Int(sl["min"].int())
                cfg.string_max = Int(sl["max"].int())
            except:
                pass
            try:
                var ir = tc["int_range"].object().copy()
                cfg.int_min = Int(ir["min"].int())
                cfg.int_max = Int(ir["max"].int())
            except:
                pass
            try:
                cfg.nx = Int(tc["nx"].int())
            except:
                pass
            try:
                cfg.ny = Int(tc["ny"].int())
            except:
                pass
            try:
                cfg.rows = Int(tc["rows"].int())
            except:
                pass
            try:
                cfg.cols = Int(tc["cols"].int())
            except:
                pass
            try:
                cfg.batch = Int(tc["batch"].int())
            except:
                pass
            try:
                cfg.seq = Int(tc["seq"].int())
            except:
                pass
            try:
                cfg.vocab = Int(tc["vocab"].int())
            except:
                pass
            try:
                cfg.hidden = Int(tc["hidden"].int())
            except:
                pass
            try:
                cfg.ffn = Int(tc["ffn"].int())
            except:
                pass
            try:
                var win = tc["window"].object().copy()
                cfg.x0 = Int(win["x0"].int())
                cfg.y0 = Int(win["y0"].int())
                cfg.wx = Int(win["wx"].int())
                cfg.wy = Int(win["wy"].int())
            except:
                pass
        except:
            pass
        if type_id == "grid_window" and (cfg.wx < 1 or cfg.wy < 1):
            cfg.x0 = 128
            cfg.y0 = 64
            cfg.wx = 256
            cfg.wy = 128
        cells.append(Cell(type_id, n, hash, cfg))
        i += 1
    var modes = List[String]()
    try:
        var marr = root.object()["execution"].object()["io_modes"].array().copy()
        var mi = 0
        while mi < len(marr):
            var m = String(marr[mi].string())
            if m == "bytes":
                modes.append(m)
            mi += 1
    except:
        modes.append("bytes")
    if len(modes) == 0:
        modes.append("bytes")
    return (seed, cells^, modes^)


def _columnar_id(type_id: String) -> Bool:
    return (
        type_id == "table"
        or type_id == "table_project"
        or type_id == "nested_table"
        or type_id == "signal"
    )


def _columnar_name(name: String) -> Bool:
    return name == "gld-arrow" or name == "gld-parquet" or name == "gld-parquet-uncompressed"


def _array_id(type_id: String) -> Bool:
    return type_id == "grid" or type_id == "grid_window"


def _array_name(name: String) -> Bool:
    return name == "gld-hdf5"


def _soft_budget_seconds(n_serializers: Int, seconds_per_10: Int) -> Int:
    var n = n_serializers
    if n < 1:
        n = 1
    return seconds_per_10 * ((n + 9) // 10)


def load_budget(path: String) raises -> Tuple[Int, Int, Int]:
    """Read (soft_seconds_per_10, hard_cap_seconds, reps_fallback)."""
    var text = open(path, "r").read()
    var root = parse(text)
    var per10 = 60
    var hard = 600
    var fallback = 50
    try:
        var b = root.object()["budget"].object().copy()
        try:
            per10 = Int(b["soft_seconds_per_10_serializers"].int())
        except:
            pass
        try:
            hard = Int(b["hard_cap_seconds"].int())
        except:
            pass
        try:
            fallback = Int(b["reps_fallback"].int())
        except:
            pass
    except:
        pass
    return (per10, hard, fallback)


struct RunBudget:
    var soft_s: Int
    var hard_s: Int
    var reps_fallback: Int
    var t_start: Int
    var rep_limit: Int
    var announced: Bool
    var stop_run: Bool

    def __init__(
        out self,
        soft_s: Int,
        hard_s: Int,
        reps_fallback: Int,
        t_start: Int,
        rep_limit: Int,
    ):
        self.soft_s = soft_s
        self.hard_s = hard_s
        self.reps_fallback = reps_fallback
        self.t_start = t_start
        self.rep_limit = rep_limit
        self.announced = False
        self.stop_run = False

    # Same ladder as benchmark_analysis.run_config_v2.decide_rep_budget.
    # True means this repetition must not start.
    def before_rep(mut self, index: Int) -> Bool:
        if self.stop_run:
            return True
        var elapsed = Float64(Int(perf_counter_ns()) - self.t_start) / 1000000000.0
        if elapsed > Float64(self.soft_s) and self.rep_limit > self.reps_fallback:
            if not self.announced:
                print(
                    "[PROGRESS] Soft budget",
                    self.soft_s,
                    "s exceeded; repetitions",
                    self.rep_limit,
                    "->",
                    self.reps_fallback,
                )
                self.announced = True
            self.rep_limit = self.reps_fallback
        if elapsed > Float64(self.hard_s):
            print("[ERROR] Hard cap", self.hard_s, "s exceeded; stopping.")
            self.stop_run = True
            return True
        return index >= self.rep_limit


def _tensor_id(type_id: String) -> Bool:
    return (
        type_id == "tensor"
        or type_id == "tensor_view"
        or type_id == "prompt"
        or type_id == "shard"
        or type_id == "request"
    )


def run() raises:
    var args = argv()
    var positional = List[String]()
    var ai = 1
    while ai < len(args):
        var a = String(args[ai])
        if a != "--":
            positional.append(a)
        ai += 1
    var reps = 2
    var ser_filter = ""
    var data_filter = ""
    if len(positional) > 0:
        reps = Int(positional[0])
    if len(positional) > 1:
        ser_filter = positional[1]
    if len(positional) > 2:
        data_filter = positional[2]

    var log_dir = String(getenv("LOG_DIR"))
    if log_dir.byte_length() == 0:
        log_dir = "logs/mojo"
    var ts = String(getenv("BENCHMARK_TS"))
    if ts.byte_length() == 0:
        ts = "run"
    var resolved = String(getenv("BENCHMARK_RESOLVED_JSON"))
    if resolved.byte_length() == 0:
        raise Error("BENCHMARK_RESOLVED_JSON is required")

    var loaded = load_cells(resolved, data_filter)
    var seed = loaded[0]
    var cells = loaded[1].copy()
    var modes = loaded[2].copy()
    try:
        var env_seed = String(getenv("BENCHMARK_SEED"))
        if env_seed.byte_length() > 0:
            seed = UInt64(Int(env_seed))
    except:
        pass

    var ember = EmberJsonSer()
    var ehsan = EhsanJsonSer()
    var cbor = CborSer()
    var kiln = KilnSer()
    var kiln_asm = KilnAsmSer()
    var avro = AvroSer()
    var proto = ProtobufSer()
    var fb = FlatBuffersSer()
    var toml = TomlSer()
    var gldtoml = GldTomlSer()
    var gldj = GldJsonSer()
    var yaml = YamlSer()
    var msgp = MsgpackSer()
    var dagr = DagrSer()
    var dagr_reg = DagrRegularSer()
    var dagr_frz = DagrFrozenSer()
    var dagr_fp = DagrFrozenPackedSer()
    var bson = BsonSer()
    var ion = IonSer()
    var smile = SmileSer()
    var h5 = Hdf5Ser()
    var nc = NcSer()
    var adios = AdiosSer()
    var arrow = ArrowIpcSer()
    var parquet = ParquetSer("gld-parquet", CODEC_SNAPPY)
    var parquet_raw = ParquetSer("gld-parquet-uncompressed", CODEC_NONE)
    var names = List[String]()
    names.append(ember.name())
    names.append(ehsan.name())
    names.append(cbor.name())
    names.append(kiln.name())
    names.append(kiln_asm.name())
    names.append(avro.name())
    names.append(proto.name())
    names.append(fb.name())
    names.append(toml.name())
    names.append(gldtoml.name())
    names.append(gldj.name())
    names.append(yaml.name())
    names.append(bson.name())
    names.append(ion.name())
    names.append(smile.name())
    names.append(h5.name())
    names.append(nc.name())
    names.append(adios.name())
    names.append(msgp.name())
    names.append(dagr.name())
    names.append(dagr_reg.name())
    names.append(dagr_frz.name())
    names.append(dagr_fp.name())
    names.append(arrow.name())
    names.append(parquet.name())
    names.append(parquet_raw.name())
    if ser_filter.byte_length() > 0:
        var filtered = List[String]()
        var ni = 0
        while ni < len(names):
            if _contains(names[ni], ser_filter):
                filtered.append(names[ni])
            ni += 1
        names = filtered^

    var header = String(
        "Language,StringOrStream,TestDataName,Repetitions,RepetitionIndex,SerializerName,SerializerVersion,TimeSer,TimeDeser,Size,TimeSerAndDeser,OpPerSecSer,OpPerSecDeser,OpPerSecSerAndDeser,MemoryPeakBytes,FidelityScore,NativeKind,StreamMode,DataTypeInstanceCount,TypeConfigHash,RunOrder,SchedulePosition,SizeGzip,SizeZstd\n"
    )
    var rows = List[String]()
    rows.append(header)
    var error_rows = List[String]()
    error_rows.append(String("TestDataName,SerializerName,StringOrStream,Repetition,ErrorText\n"))
    var have_err = False
    var sched = strategy()
    var record_ro = record_run_order()
    var run_order = 0
    var knobs = load_budget(resolved)
    var per10 = knobs[0]
    var hard_s = knobs[1]
    var reps_fb = knobs[2]
    var soft_s = _soft_budget_seconds(len(names), per10)
    var t_start = Int(perf_counter_ns())
    var budget = RunBudget(soft_s, hard_s, reps_fb, t_start, reps)

    print(
        "[PROGRESS] Mojo Data Model v2:",
        len(names),
        "serializers,",
        len(cells),
        "cells,",
        reps,
        "reps, modes=bytes schedule=",
        sched,
    )
    print(
        "[PROGRESS] soft_budget=",
        soft_s,
        "s hard_cap=",
        hard_s,
        "s reps_fallback=",
        reps_fb,
    )

    var ci = 0
    while ci < len(cells):
        if budget.before_rep(0):
            break
        var cell = cells[ci].copy()
        var fx = make_cell(cell.type_id, cell.cfg, seed, cell.n, cell.hash)
        print("[PROGRESS] Testing Data:", fx.type_id, "(N=", fx.n, ")")
        var ready = List[String]()
        var ri = 0
        while ri < len(names):
            var nm = names[ri]
            if nm == kiln_asm.name():
                if not kiln_asm.supports(fx.type_id):
                    ri += 1
                    continue
            else:
                if _columnar_id(fx.type_id) != _columnar_name(nm):
                    ri += 1
                    continue
                # grid is gld-hdf5 only. That name does not time the five suite types.
                if _array_id(fx.type_id) != _array_name(nm):
                    ri += 1
                    continue
                # The tensor data set is gld-kiln. Kiln also times the suite types.
                if _tensor_id(fx.type_id) and nm != kiln.name():
                    ri += 1
                    continue
                # Shared regions and the person ring. Only regular and frozen Dagr.
                if fx.type_id == "graph" and nm != dagr_reg.name() and nm != dagr_frz.name():
                    ri += 1
                    continue
            try:
                if nm == ember.name():
                    _ = ember.serialize_bytes(fx)
                elif nm == ehsan.name():
                    _ = ehsan.serialize_bytes(fx)
                elif nm == cbor.name():
                    _ = cbor.serialize_bytes(fx)
                elif nm == kiln.name():
                    if not kiln.supports(fx.type_id):
                        ri += 1
                        continue
                    _ = kiln.serialize_bytes(fx)
                elif nm == kiln_asm.name():
                    _ = kiln_asm.serialize_bytes(fx)
                elif nm == avro.name():
                    _ = avro.serialize_bytes(fx)
                elif nm == proto.name():
                    _ = proto.serialize_bytes(fx)
                elif nm == fb.name():
                    _ = fb.serialize_bytes(fx)
                elif nm == gldj.name():
                    _ = gldj.serialize_bytes(fx)
                elif nm == yaml.name():
                    _ = yaml.serialize_bytes(fx)
                elif nm == msgp.name():
                    _ = msgp.serialize_bytes(fx)
                elif nm == dagr.name():
                    if not dagr.supports(fx.type_id):
                        ri += 1
                        continue
                    _ = dagr.serialize_bytes(fx)
                elif nm == dagr_reg.name():
                    if not dagr_reg.supports(fx.type_id):
                        ri += 1
                        continue
                    _ = dagr_reg.serialize_bytes(fx)
                elif nm == dagr_frz.name():
                    if not dagr_frz.supports(fx.type_id):
                        ri += 1
                        continue
                    _ = dagr_frz.serialize_bytes(fx)
                elif nm == dagr_fp.name():
                    if not dagr_fp.supports(fx.type_id):
                        ri += 1
                        continue
                    _ = dagr_fp.serialize_bytes(fx)
                elif nm == bson.name():
                    _ = bson.serialize_bytes(fx)
                elif nm == ion.name():
                    _ = ion.serialize_bytes(fx)
                elif nm == smile.name():
                    _ = smile.serialize_bytes(fx)
                elif nm == h5.name():
                    _ = h5.serialize_bytes(fx)
                elif nm == nc.name():
                    _ = nc.serialize_bytes(fx)
                elif nm == adios.name():
                    _ = adios.serialize_bytes(fx)
                elif nm == arrow.name():
                    _ = arrow.serialize_bytes(fx)
                elif nm == parquet.name():
                    _ = parquet.serialize_bytes(fx)
                elif nm == parquet_raw.name():
                    _ = parquet_raw.serialize_bytes(fx)
                elif nm == gldtoml.name():
                    _ = gldtoml.serialize_bytes(fx)
                else:
                    _ = toml.serialize_bytes(fx)
                ready.append(nm)
            except e:
                print("[ERROR] prepare", nm, "/", fx.type_id, ":", String(e))
                error_rows.append(fx.type_id + "," + nm + ",prepare,0," + _csv_escape(String(e)) + "\n")
                have_err = True
            ri += 1

        var failed = List[String]()
        var mi = 0
        while mi < len(modes):
            if budget.stop_run:
                break
            var mode = modes[mi]
            var rep = 0
            while rep < budget.rep_limit:
                if budget.before_rep(rep):
                    break
                var eligible = List[String]()
                var ei = 0
                while ei < len(ready):
                    if not _in_list(failed, ready[ei]):
                        eligible.append(ready[ei])
                    ei += 1
                if len(eligible) == 0:
                    break
                var order = eligible.copy()
                if sched != "none":
                    order = shuffle(eligible, Int(seed), fx.type_id, fx.n, fx.hash, mode, rep)
                var oi = 0
                while oi < len(order):
                    var nm = order[oi]
                    var pos = oi
                    if _in_list(failed, nm):
                        oi += 1
                        continue
                    try:
                        var ser_ns: Int = 0
                        var deser_ns: Int = 0
                        var size: Int = 0
                        var ok = 1.0
                        var ver = ""
                        if nm == ember.name():
                            ver = ember.version
                            var t0 = Int(perf_counter_ns())
                            var buf = ember.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = ember.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = buf.byte_length()
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == ehsan.name():
                            ver = ehsan.version
                            var t0 = Int(perf_counter_ns())
                            var buf = ehsan.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = ehsan.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = buf.byte_length()
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == cbor.name():
                            ver = cbor.version
                            var t0 = Int(perf_counter_ns())
                            var buf = cbor.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = cbor.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == kiln.name():
                            ver = kiln.version
                            var t0 = Int(perf_counter_ns())
                            var buf = kiln.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = kiln.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == kiln_asm.name():
                            ver = kiln_asm.version
                            var t0 = Int(perf_counter_ns())
                            var buf = kiln_asm.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = kiln_asm.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == avro.name():
                            ver = avro.version
                            var t0 = Int(perf_counter_ns())
                            var buf = avro.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = avro.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == proto.name():
                            ver = proto.version
                            var t0 = Int(perf_counter_ns())
                            var buf = proto.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = proto.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == fb.name():
                            ver = fb.version
                            var t0 = Int(perf_counter_ns())
                            var buf = fb.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = fb.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == gldj.name():
                            ver = gldj.version
                            var t0 = Int(perf_counter_ns())
                            var buf = gldj.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = gldj.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == yaml.name():
                            ver = yaml.version
                            var t0 = Int(perf_counter_ns())
                            var buf = yaml.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = yaml.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == msgp.name():
                            ver = msgp.version
                            var t0 = Int(perf_counter_ns())
                            var buf = msgp.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = msgp.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == dagr.name():
                            ver = dagr.version
                            var t0 = Int(perf_counter_ns())
                            var buf = dagr.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = dagr.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == dagr_reg.name():
                            ver = dagr_reg.version
                            var t0 = Int(perf_counter_ns())
                            var buf = dagr_reg.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = dagr_reg.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == dagr_frz.name():
                            ver = dagr_frz.version
                            var t0 = Int(perf_counter_ns())
                            var buf = dagr_frz.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = dagr_frz.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == dagr_fp.name():
                            ver = dagr_fp.version
                            var t0 = Int(perf_counter_ns())
                            var buf = dagr_fp.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = dagr_fp.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == bson.name():
                            ver = bson.version
                            var t0 = Int(perf_counter_ns())
                            var buf = bson.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = bson.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == ion.name():
                            ver = ion.version
                            var t0 = Int(perf_counter_ns())
                            var buf = ion.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = ion.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == smile.name():
                            ver = smile.version
                            var t0 = Int(perf_counter_ns())
                            var buf = smile.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = smile.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == h5.name():
                            ver = h5.version
                            var t0 = Int(perf_counter_ns())
                            var buf = h5.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = h5.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == nc.name():
                            ver = nc.version
                            var t0 = Int(perf_counter_ns())
                            var buf = nc.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = nc.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == adios.name():
                            ver = adios.version
                            var t0 = Int(perf_counter_ns())
                            var buf = adios.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = adios.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == arrow.name():
                            ver = arrow.version
                            var t0 = Int(perf_counter_ns())
                            var buf = arrow.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = arrow.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == parquet.name():
                            ver = parquet.version
                            var t0 = Int(perf_counter_ns())
                            var buf = parquet.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = parquet.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == parquet_raw.name():
                            ver = parquet_raw.version
                            var t0 = Int(perf_counter_ns())
                            var buf = parquet_raw.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = parquet_raw.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = len(buf)
                            if not fidelity(fx, back):
                                ok = 0.0
                        elif nm == gldtoml.name():
                            ver = gldtoml.version
                            var t0 = Int(perf_counter_ns())
                            var buf = gldtoml.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = gldtoml.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = buf.byte_length()
                            if not fidelity(fx, back):
                                ok = 0.0
                        else:
                            ver = toml.version
                            var t0 = Int(perf_counter_ns())
                            var buf = toml.serialize_bytes(fx)
                            var t1 = Int(perf_counter_ns())
                            var back = toml.deserialize_bytes(fx, buf)
                            var t2 = Int(perf_counter_ns())
                            ser_ns = t1 - t0
                            deser_ns = t2 - t1
                            size = buf.byte_length()
                            if not fidelity(fx, back):
                                ok = 0.0
                        if ok < 1.0:
                            error_rows.append(fx.type_id + "," + nm + "," + mode + "," + String(rep) + ",fidelity\n")
                            have_err = True
                            failed.append(nm)
                        var tot = ser_ns + deser_ns
                        var ro = ""
                        var sp = ""
                        if record_ro:
                            ro = String(run_order)
                            sp = String(pos)
                            run_order += 1
                        var native_kind = "message"
                        var stream_mode = ""
                        if _columnar_name(nm):
                            native_kind = "table"
                            stream_mode = "adapted"
                        elif _array_name(nm):
                            native_kind = "grid"
                            stream_mode = "adapted"
                        rows.append(
                            "mojo,"
                            + mode
                            + ","
                            + fx.type_id
                            + ","
                            + String(budget.rep_limit)
                            + ","
                            + String(rep)
                            + ","
                            + nm
                            + ","
                            + ver
                            + ","
                            + String(ser_ns)
                            + ","
                            + String(deser_ns)
                            + ","
                            + String(size)
                            + ","
                            + String(tot)
                            + ","
                            + _ops(ser_ns)
                            + ","
                            + _ops(deser_ns)
                            + ","
                            + _ops(tot)
                            + ",0,"
                            + String(ok)
                            + ","
                            + native_kind
                            + ","
                            + stream_mode
                            + ","
                            + String(fx.n)
                            + ","
                            + fx.hash
                            + ","
                            + ro
                            + ","
                            + sp
                            + ",0,0\n"
                        )
                    except e:
                        print("[ERROR]", nm, "/", fx.type_id, "/", mode, ":", String(e))
                        error_rows.append(fx.type_id + "," + nm + "," + mode + "," + String(rep) + "," + _csv_escape(String(e)) + "\n")
                        have_err = True
                        failed.append(nm)
                    oi += 1
                rep += 1
            mi += 1
        ci += 1

    var csv_path = log_dir + "/" + ts + ".csv"
    with open(csv_path, "w") as f:
        var wi = 0
        while wi < len(rows):
            f.write(rows[wi])
            wi += 1
    if have_err:
        var err_path = log_dir + "/" + ts + ".errors.csv"
        with open(err_path, "w") as f:
            var ei = 0
            while ei < len(error_rows):
                f.write(error_rows[ei])
                ei += 1
    print("[PROGRESS] Complete. Results:", csv_path)
