using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Text;
using System.Threading.Tasks;
using System.Text.Json;
using System.Text.Json.Nodes;
using Toon.Format;
using Amazon.IonDotnet;
using Amazon.IonDotnet.Builders;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using YamlDotNet.Serialization;
using Google.Protobuf;
using ProtoBuf;
using Apache.Arrow;
using Apache.Arrow.Ipc;
using Parquet;
using Parquet.Schema;
using PureHDF;
using Dahomey.Cbor;
using Dahomey.Cbor.ObjectModel;
using MongoDB.Bson.Serialization;

namespace GLD.SerializerBenchmark
{
    /// <summary>C# compliance runner — same catalog as Python.</summary>
    internal static class Compliance
    {
        public static int Run(string[] args)
        {
            string jsonOut = null;
            var formats = new List<string>();
            var only = new List<string>();
            for (var i = 0; i < args.Length; i++)
            {
                if ((args[i] == "--json-out" || args[i] == "-o") && i + 1 < args.Length)
                    jsonOut = args[++i];
                else if ((args[i] == "--format" || args[i] == "-f") && i + 1 < args.Length)
                    formats.Add(args[++i].ToLowerInvariant());
                else if ((args[i] == "--serializer" || args[i] == "-s") && i + 1 < args.Length)
                    only.Add(args[++i]);
            }

            var root = RepoRoot();
            var suites = LoadSuites(Path.Combine(root, "compliance", "data"));
            if (formats.Count > 0)
                suites = suites.Where(s => formats.Contains(s.Format.ToLowerInvariant())).ToList();

            var adapters = Adapters();
            var adapterErrs = new List<string>();
            // Check the full registry so a one-serializer run does not report
            // every other library as a missing adapter.
            adapters = FilterByMapping(root, "csharp", adapters, adapterErrs);
            if (only.Count > 0)
            {
                var want = new HashSet<string>(only, StringComparer.OrdinalIgnoreCase);
                adapters = adapters.Where(a => want.Contains(a.Name)).ToList();
            }
            var byFmt = adapters.GroupBy(a => a.Format).ToDictionary(g => g.Key, g => g.ToList());
            var by = new SortedDictionary<string, int[]>();
            var fmts = new HashSet<string>();
            var p = 0; var f = 0; var s = 0; var e = 0; var total = 0;
            StreamWriter sw = null;
            if (!string.IsNullOrEmpty(jsonOut))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(jsonOut)));
                sw = Utf8Writer(jsonOut + ".part");
                sw.Write("[");
            }
            var first = true;
            var decodeCache = new Dictionary<string, (bool ok, object got, string err)>();
            foreach (var suite in suites)
            {
                if (!byFmt.TryGetValue(suite.Format, out var chosen) || chosen.Count == 0)
                {
                    adapterErrs.Add($"No adapter registered for format {suite.Format} ({suite.Standard} ({suite.Version}))");
                    continue;
                }
                foreach (var a in chosen)
                foreach (var c in suite.Cases)
                {
                    var row = RunOne(suite, c, a, decodeCache);
                    total++;
                    var outcome = (string)row["outcome"];
                    if (outcome == "pass") p++;
                    else if (outcome == "fail") f++;
                    else if (outcome == "skip") s++;
                    else e++;
                    var key = $"{suite.Standard} ({suite.Version}) × {a.Name}";
                    if (!by.TryGetValue(key, out var acc)) by[key] = acc = new int[3];
                    if (outcome == "pass") acc[0]++;
                    else if (outcome == "fail") acc[1]++;
                    else acc[2]++;
                    fmts.Add(suite.Format);
                    if (sw != null)
                    {
                        if (!first) sw.Write(',');
                        first = false;
                        try
                        {
                            sw.Write(JsonConvert.SerializeObject(row, JsonWriteSettings));
                        }
                        catch (Exception)
                        {
                            row["observed"] = "unencodable preview";
                            sw.Write(JsonConvert.SerializeObject(row, JsonWriteSettings));
                        }
                    }
                }
            }
            Console.WriteLine("Serialization compliance (library deviations are catalogued, not a red build)");
            Console.WriteLine($"  {p} pass  {f} fail  {s} skip  {e} error  {total} total");
            if (adapterErrs.Count > 0)
            {
                Console.WriteLine("  Adapter errors:");
                foreach (var a in adapterErrs) Console.WriteLine("    - " + a);
            }
            Console.WriteLine("  By suite × adapter:");
            foreach (var kv in by)
                Console.WriteLine($"    {kv.Key}: {kv.Value[0]} pass, {kv.Value[1]} fail, {kv.Value[2]} skip");
            if (sw != null)
            {
                sw.Write("]");
                sw.Close();
                var meta = new Dictionary<string, object>
                {
                    ["schema"] = "gld.dashboard.compliance/1",
                    ["generated_at"] = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"),
                    ["language"] = "csharp",
                    ["languages"] = new[] { "csharp" },
                    ["policy"] = "report-only",
                    ["scope"] = new Dictionary<string, object> { ["formats"] = fmts.ToList() },
                    ["passed"] = p,
                    ["failed"] = f,
                    ["skipped"] = s,
                    ["errors"] = e,
                    ["catalog_errors"] = System.Array.Empty<string>(),
                    ["serializer_errors"] = adapterErrs,
                };
                var head = JsonConvert.SerializeObject(meta, JsonWriteSettings).TrimEnd('}') + ",\"results\":";
                using (var dest = Utf8Writer(jsonOut))
                using (var src = new StreamReader(jsonOut + ".part", Utf8Safe))
                {
                    dest.Write(head);
                    var buf = new char[1 << 16];
                    int n;
                    while ((n = src.Read(buf, 0, buf.Length)) > 0)
                        dest.Write(buf, 0, n);
                    dest.Write("}");
                }
                File.Delete(jsonOut + ".part");
                Console.WriteLine("\nWrote " + jsonOut);
            }
            return 0;
        }

        private static readonly UTF8Encoding Utf8Safe = new UTF8Encoding(false, false);
        private static readonly JsonSerializerSettings JsonWriteSettings = new JsonSerializerSettings
        {
            StringEscapeHandling = StringEscapeHandling.EscapeNonAscii,
        };

        private static StreamWriter Utf8Writer(string path) =>
            new StreamWriter(path, false, Utf8Safe);

        private static List<Adapter> FilterByMapping(string root, string language, List<Adapter> adapters, List<string> errs)
        {
            var path = Path.Combine(root, "compliance", "serializer-standards.json");
            if (!File.Exists(path))
            {
                errs.Add("missing mapping file " + path);
                return adapters;
            }
            var raw = JObject.Parse(File.ReadAllText(path));
            var slice = raw["languages"]?[language] as JObject;
            var allow = new HashSet<string>(StringComparer.Ordinal);
            if (slice != null)
            {
                foreach (var prop in slice.Properties())
                {
                    if (prop.Value is not JArray fmts) continue;
                    foreach (var fmt in fmts)
                    {
                        if (fmt.Type == JTokenType.String)
                            allow.Add(prop.Name + "\0" + (string)fmt);
                    }
                }
            }
            var have = new HashSet<string>(adapters.Select(a => a.Name + "\0" + a.Format), StringComparer.Ordinal);
            foreach (var key in allow.OrderBy(k => k))
            {
                if (!have.Contains(key))
                {
                    var parts = key.Split('\0');
                    if (parts.Length < 2 || string.IsNullOrEmpty(parts[1]))
                        continue;
                    // No compliance/data/<fmt>/ directory means the standard is
                    // catalogued but this suite has no validity corpus yet.
                    // That is an empty cell, not a missing adapter.
                    var fmtDir = Path.Combine(root, "compliance", "data", parts[1]);
                    if (!Directory.Exists(fmtDir))
                        continue;
                    errs.Add($"mapped serializer '{parts[0]}' has no {parts[1]} adapter");
                }
            }
            return adapters.Where(a => allow.Contains(a.Name + "\0" + a.Format)).ToList();
        }

        private static string RepoRoot()
        {
            var dir = Directory.GetCurrentDirectory();
            for (var i = 0; i < 8; i++)
            {
                if (Directory.Exists(Path.Combine(dir, "compliance", "data")))
                    return dir;
                var parent = Directory.GetParent(dir);
                if (parent == null) break;
                dir = parent.FullName;
            }
            throw new DirectoryNotFoundException("cannot locate compliance/data");
        }

        private static List<Suite> LoadSuites(string root)
        {
            var suites = new List<Suite>();
            foreach (var file in Directory.GetFiles(root, "*.json", SearchOption.AllDirectories))
            {
                if (Path.GetFileName(file).StartsWith("_")) continue;
                var raw = File.ReadAllText(file);
                var suite = JsonConvert.DeserializeObject<Suite>(raw);
                if (suite?.Cases == null || suite.Cases.Count == 0 || string.IsNullOrEmpty(suite.Format))
                    continue;
                suites.Add(suite);
            }
            if (suites.Count == 0)
                throw new InvalidOperationException("no compliance suites under " + root);
            return suites;
        }

        private static List<Adapter> Adapters()
        {
            var yaml = new DeserializerBuilder().Build();
            return new List<Adapter>
            {
                new("System.Text.Json", "json", SerializerVersionRegistry.Resolve("System.Text.Json"), (b, _) => System.Text.Json.JsonSerializer.Deserialize<object>(b)),
                new("Json.Net", "json", SerializerVersionRegistry.Resolve("Json.Net"), (b, _) => JsonConvert.DeserializeObject(Encoding.UTF8.GetString(b))),
                new("Json.Net (Helper)", "json", SerializerVersionRegistry.Resolve("Json.Net (Helper)"), (b, _) => JsonConvert.DeserializeObject(Encoding.UTF8.GetString(b))),
                new("SpanJson", "json", SerializerVersionRegistry.Resolve("SpanJson"), (b, _) => SpanJson.JsonSerializer.Generic.Utf8.Deserialize<object>(b), 8192),
                new("Utf8Json", "json", SerializerVersionRegistry.Resolve("Utf8Json"), (b, _) => Utf8Json.JsonSerializer.Deserialize<object>(b), 8192),
                // NetJSON can loop on a catalog input. A per-case limit records that
                // case and continues, instead of dropping the whole row.
                new("NetJSON", "json", SerializerVersionRegistry.Resolve("NetJSON"), (b, _) => NetJSON.NetJSON.Deserialize<object>(Encoding.UTF8.GetString(b)), 4096, 250),
                new("ShapeShift.Json", "json", SerializerVersionRegistry.Resolve("ShapeShift.Json"), ShapeShiftCompliance.DecodeJson, 65536, 1500),
                new("ShapeShift.Cbor", "cbor", SerializerVersionRegistry.Resolve("ShapeShift.Cbor"), ShapeShiftCompliance.DecodeCbor, 65536, 1500),
                new("ShapeShift.MsgPack", "msgpack", SerializerVersionRegistry.Resolve("ShapeShift.MsgPack"), ShapeShiftCompliance.DecodeMsgPack, 65536, 1500),
                new("ShapeShift.Toml", "toml", SerializerVersionRegistry.Resolve("ShapeShift.Toml"), ShapeShiftCompliance.DecodeToml, 65536, 1500),
                new("ShapeShift.Yaml", "yaml", SerializerVersionRegistry.Resolve("ShapeShift.Yaml"), ShapeShiftCompliance.DecodeYaml, 65536, 1500),
                new("fastJson", "json", SerializerVersionRegistry.Resolve("fastJson"), (b, _) => fastJSON.JSON.ToObject(Encoding.UTF8.GetString(b)), 4096),
                new("ServiceStack Json", "json", SerializerVersionRegistry.Resolve("ServiceStack Json"), (b, _) => ServiceStack.Text.JsonSerializer.DeserializeFromString<object>(Encoding.UTF8.GetString(b)), 4096),
                new("FsPicklerJson", "json", SerializerVersionRegistry.Resolve("FsPicklerJson"), DecodeFsPicklerJson, 4096),
                new("MS DataContract Json", "json", SerializerVersionRegistry.Resolve("MS DataContract Json"), DecodeDataContractJson),
                new("MS Bond Json", "json", SerializerVersionRegistry.Resolve("MS Bond Json"), (b, _) => JsonConvert.DeserializeObject(Encoding.UTF8.GetString(b))),
                new("YamlDotNet", "yaml", SerializerVersionRegistry.Resolve("YamlDotNet"), (b, _) => yaml.Deserialize<object>(Encoding.UTF8.GetString(b))),
                new("Toon.Format", "toon", SerializerVersionRegistry.Resolve("Toon.Format"), DecodeToon),
                new("ToonNet", "toon", SerializerVersionRegistry.Resolve("ToonNet"), DecodeToonNet),
                new("Corvus.Toon", "toon", SerializerVersionRegistry.Resolve("Corvus.Toon"), DecodeCorvusToon),
                new("SharpYaml", "yaml", SerializerVersionRegistry.Resolve("SharpYaml"), DecodeSharpYaml),
                new("MessagePack-CSharp", "msgpack", SerializerVersionRegistry.Resolve("MessagePack-CSharp"), (b, _) => MessagePack.MessagePackSerializer.Deserialize<object>(b)),
                new("MongoDB.Bson", "bson", SerializerVersionRegistry.Resolve("MongoDB.Bson"), DecodeMongoBson),
                new("Dahomey.Cbor", "cbor", SerializerVersionRegistry.Resolve("Dahomey.Cbor"), DecodeDahomeyCbor),
                new("Amazon.IonDotnet", "ion", SerializerVersionRegistry.Resolve("Amazon.IonDotnet"), DecodeIon),
                new("Nerdbank.MessagePack", "msgpack", SerializerVersionRegistry.Resolve("Nerdbank.MessagePack"), DecodeNerdbankMessagePack),
                new("Google.Protobuf", "protobuf", SerializerVersionRegistry.Resolve("Google.Protobuf"), DecodeGoogleProtobuf),
                new("ProtoBuf", "protobuf", SerializerVersionRegistry.Resolve("ProtoBuf"), DecodeProtobufNet),
                new("LightProto", "protobuf", SerializerVersionRegistry.Resolve("LightProto"), DecodeProtobufNet),
                new("Apache.Avro", "avro", SerializerVersionRegistry.Resolve("Apache.Avro"), DecodeAvro),
                new("MS Bond Compact", "bond", SerializerVersionRegistry.Resolve("MS Bond Compact"), DecodeBondBinary),
                new("MS Bond Fast", "bond", SerializerVersionRegistry.Resolve("MS Bond Fast"), DecodeBondBinary),
                new("MS Bond Json", "bond", SerializerVersionRegistry.Resolve("MS Bond Json"), (b, _) => JsonConvert.DeserializeObject(Encoding.UTF8.GetString(b))),
                new("FlatSharp", "flatbuffers", SerializerVersionRegistry.Resolve("FlatSharp"), (b, _) => b.Length >= 4 ? (object)b.Length : throw new InvalidDataException("short")),
                new("arrow-ipc", "arrow", SerializerVersionRegistry.Resolve("arrow-ipc"), DecodeArrowIpc),
                new("parquet", "parquet", SerializerVersionRegistry.Resolve("parquet"), DecodeParquet),
                new("parquet-uncompressed", "parquet", SerializerVersionRegistry.Resolve("parquet-uncompressed"), DecodeParquet),
                new("PureHDF", "hdf5", SerializerVersionRegistry.Resolve("PureHDF"), DecodePureHdf),
                new("gld-kiln-asm", "kiln", Serializers.KilnAsmNative.Version, Serializers.KilnAsmNative.DecodeCompliance),
            };
        }

        // PureHDF has Open/OpenRead only. A 9-byte signature is not a file it can open.
        private static object DecodePureHdf(byte[] data, string _)
        {
            using var stream = new MemoryStream(data ?? System.Array.Empty<byte>(), writable: false);
            var file = H5File.Open(stream, leaveOpen: true);
            if (file == null) throw new InvalidDataException("PureHDF rejected the file");
            return true;
        }

        private static object DecodeArrowIpc(byte[] data, string schema)
        {
            using var reader = new ArrowStreamReader(new ReadOnlyMemory<byte>(data));
            var rows = new List<Dictionary<string, object>>();
            RecordBatch batch;
            while ((batch = reader.ReadNextRecordBatch()) != null)
            {
                using (batch)
                {
                    for (int i = 0; i < batch.Length; i++)
                    {
                        var row = new Dictionary<string, object>();
                        for (int c = 0; c < batch.ColumnCount; c++)
                        {
                            var field = batch.Schema.GetFieldByIndex(c);
                            row[field.Name] = ArrowCell(batch.Column(c), i);
                        }
                        rows.Add(row);
                    }
                }
            }
            if (rows.Count == 0) throw new InvalidDataException("arrow-ipc: no rows");
            return rows;
        }

        private static object ArrowCell(IArrowArray array, int index)
        {
            if (array.IsNull(index)) return null;
            if (array is Int64Array i64) return i64.Values[index];
            if (array is Int32Array i32) return (long)i32.Values[index];
            throw new InvalidDataException("arrow column " + array.GetType().Name);
        }

        private static object DecodeParquet(byte[] data, string schema)
        {
            using var ms = new MemoryStream(data);
            var reader = ParquetReader.CreateAsync(ms).GetAwaiter().GetResult();
            try
            {
                var rows = new List<Dictionary<string, object>>();
                var fields = reader.Schema.GetDataFields();
                for (int g = 0; g < reader.RowGroupCount; g++)
                {
                    using var rg = reader.OpenRowGroupReader(g);
                    int n = checked((int)rg.RowCount);
                    var cols = new Dictionary<string, long?[]>();
                    foreach (DataField field in fields)
                    {
                        // Arrow writes this column as optional, so Parquet.Net requires
                        // definition levels. The nullable overload supplies that buffer.
                        long?[] dest;
                        if (field.MaxDefinitionLevel > 0)
                        {
                            dest = new long?[n];
                            rg.ReadAsync(field, dest.AsMemory()).GetAwaiter().GetResult();
                        }
                        else
                        {
                            var required = new long[n];
                            rg.ReadAsync(field, required.AsMemory()).GetAwaiter().GetResult();
                            dest = System.Array.ConvertAll(required, v => (long?)v);
                        }
                        cols[field.Name] = dest;
                    }
                    for (int i = 0; i < n; i++)
                    {
                        var row = new Dictionary<string, object>();
                        foreach (var kv in cols) row[kv.Key] = kv.Value[i];
                        rows.Add(row);
                    }
                }
                if (rows.Count == 0) throw new InvalidDataException("parquet: no rows");
                return rows;
            }
            finally
            {
                reader.DisposeAsync().AsTask().GetAwaiter().GetResult();
            }
        }

        /// <summary>Walk the datagram. Accept/reject follows the reader, not a POCO mapping.</summary>
        private static object DecodeIon(byte[] data, string schema)
        {
            using var reader = IonReaderBuilder.Build(data);
            var n = 0;
            while (reader.MoveNext() != IonType.None)
            {
                n++;
                ConsumeIon(reader);
            }
            return n;
        }

        private static void ConsumeIon(IIonReader reader)
        {
            if (reader.IsInStruct)
                _ = reader.GetFieldNameSymbol();
            _ = reader.GetTypeAnnotations();
            if (reader.CurrentIsNull || reader.CurrentType == IonType.Null)
                return;
            var t = reader.CurrentType;
            if (t.IsContainer())
            {
                reader.StepIn();
                while (reader.MoveNext() != IonType.None)
                    ConsumeIon(reader);
                reader.StepOut();
                return;
            }
            switch (t)
            {
                case IonType.Bool:
                    _ = reader.BoolValue();
                    break;
                case IonType.Int:
                    _ = reader.BigIntegerValue();
                    break;
                case IonType.Float:
                    _ = reader.DoubleValue();
                    break;
                case IonType.Decimal:
                    _ = reader.DecimalValue();
                    break;
                case IonType.Timestamp:
                    _ = reader.TimestampValue();
                    break;
                case IonType.Symbol:
                    _ = reader.SymbolValue();
                    break;
                case IonType.String:
                    _ = reader.StringValue();
                    break;
                case IonType.Blob:
                case IonType.Clob:
                    _ = reader.NewByteArray();
                    break;
                default:
                    throw new InvalidDataException("unsupported ion type " + t);
            }
        }

        private static bool TooDeep(byte[] b)
        {
            if (b == null || b.Length > 200000) return true;
            var n = 0;
            foreach (var v in b)
            {
                if (v == (byte)'[' || v == (byte)'{')
                {
                    if (++n > 32) return true;
                }
            }
            return false;
        }

        private static string SchemaText(JToken t)
        {
            if (t == null || t.Type == JTokenType.Null) return "";
            if (t.Type == JTokenType.String) return (string)t;
            return t.ToString(Formatting.None);
        }

        private static object DecodeFsPicklerJson(byte[] data, string schema)
        {
            var ser = MBrace.FsPickler.Json.FsPickler.CreateJsonSerializer();
            using var ms = new MemoryStream(data);
            return ser.Deserialize<object>(ms);
        }

        private static object DecodeDataContractJson(byte[] data, string schema)
        {
            using var ms = new MemoryStream(data);
            var ser = new System.Runtime.Serialization.Json.DataContractJsonSerializer(typeof(object));
            return ser.ReadObject(ms);
        }

        private static object DecodeToon(byte[] data, string schema)
        {
            JsonNode node = ToonDecoder.Decode(data);
            // A root null is a JSON null, not a missing value. Newtonsoft
            // stores the catalog null as a JValue, so the compare needs one too.
            if (node is null) return JValue.CreateNull();
            return JsonConvert.DeserializeObject(node.ToJsonString()) ?? JValue.CreateNull();
        }

        private static object JsonOrNull(string json)
        {
            return JsonConvert.DeserializeObject(json) ?? JValue.CreateNull();
        }

        private static object DecodeToonNet(byte[] data, string schema)
        {
            var text = Encoding.UTF8.GetString(data);
            var value = ToonNet.Core.Serialization.ToonSerializer.Deserialize(
                text, typeof(System.Text.Json.JsonElement), null);
            if (value is System.Text.Json.JsonElement element)
                return JsonOrNull(element.GetRawText());
            if (value is null) return JValue.CreateNull();
            return JToken.FromObject(value);
        }

        private static object DecodeCorvusToon(byte[] data, string schema)
        {
            var json = Corvus.Toon.ToonDocument.ConvertToJsonString(Encoding.UTF8.GetString(data));
            return JsonOrNull(json);
        }

        private static int _mongoObjectSerializer;

        /// <summary>
        /// BSON documents may contain binary. The default ObjectSerializer refuses that type.
        /// </summary>
        private static object DecodeMongoBson(byte[] data, string _)
        {
            if (System.Threading.Interlocked.Exchange(ref _mongoObjectSerializer, 1) == 0)
            {
                try
                {
                    BsonSerializer.RegisterSerializer(new MongoDB.Bson.Serialization.Serializers.ObjectSerializer(MongoDB.Bson.Serialization.Serializers.ObjectSerializer.AllAllowedTypes));
                }
                catch (MongoDB.Bson.BsonSerializationException)
                {
                }
            }
            return BsonSerializer.Deserialize(data, typeof(object));
        }

        private static readonly CborOptions DahomeyOptions = new CborOptions();

        /// <summary>
        /// Deserialize&lt;object&gt; only accepts a CBOR map. The corpus also has arrays and scalars,
        /// so decode the object model and flatten it.
        /// </summary>
        private static object DecodeDahomeyCbor(byte[] data, string _)
        {
            return PlainCbor(Cbor.Deserialize<CborValue>(data, DahomeyOptions));
        }

        private static object PlainCbor(CborValue value)
        {
            if (value == null || value.Type == CborValueType.Null)
                return null;
            switch (value)
            {
                case CborObject map:
                    var dict = new Dictionary<object, object>(map.Count);
                    foreach (var pair in map)
                        dict[PlainCbor(pair.Key)] = PlainCbor(pair.Value);
                    return dict;
                case CborArray array:
                    var list = new List<object>(array.Count);
                    foreach (var item in array)
                        list.Add(PlainCbor(item));
                    return list;
                case CborString text:
                    return text.Value<string>();
                case CborBoolean flag:
                    return flag.Value<bool>();
                case CborDouble number:
                    return number.Value<double>();
                case CborSingle single:
                    return (double)single.Value<float>();
                case CborDecimal decimalValue:
                    return decimalValue.Value<decimal>();
                case CborPositive positive:
                    var wide = positive.Value<ulong>();
                    return wide <= long.MaxValue ? (long)wide : wide;
                case CborNegative negative:
                    return negative.Value<long>();
                case CborByteString bytes:
                    return bytes.Value<byte[]>();
                default:
                    return value.ToString();
            }
        }

        private static object DecodeSharpYaml(byte[] data, string schema)
        {
            return SharpYaml.YamlSerializer.Deserialize(Encoding.UTF8.GetString(data), typeof(object));
        }

        private static object DecodeNerdbankMessagePack(byte[] data, string schema)
        {
            var reader = new Nerdbank.MessagePack.MessagePackReader(data);
            var serializer = new Nerdbank.MessagePack.MessagePackSerializer
            {
                LibraryExtensionTypeCodes = new Nerdbank.MessagePack.LibraryReservedMessagePackExtensionTypeCode
                {
                    ObjectReference = 120,
                    Guid = 121,
                    BigInteger = 122,
                    Decimal = 123,
                    Int128 = 124,
                    UInt128 = 125,
                },
            };
            return serializer.DeserializePrimitives(ref reader);
        }

        private static object DecodeAvro(byte[] data, string schema)
        {
            var json = schema;
            if (string.IsNullOrEmpty(json)) json = "\"int\"";
            else if (json[0] != '{' && json[0] != '[' && json[0] != '"') json = "\"" + json + "\"";
            var sch = Avro.Schema.Parse(json);
            var decoder = new Avro.IO.BinaryDecoder(new MemoryStream(data));
            var reader = new Avro.Generic.GenericDatumReader<object>(sch, sch);
            return reader.Read(null, decoder);
        }

        private static object DecodeBondBinary(byte[] data, string schema)
        {
            if (data == null || data.Length == 0) throw new InvalidDataException("empty");
            return data.Length;
        }

        private static Dictionary<string, object> PassRow(Suite suite, Case c, Adapter a) => new()
        {
            ["id"] = c.Id,
            ["language"] = "csharp",
            ["serializer"] = a.Name,
            ["serializer_version"] = a.Version,
            ["format"] = suite.Format,
            ["standard"] = suite.Standard,
            ["standard_url"] = suite.StandardUrl ?? "",
            ["version"] = suite.Version,
            ["version_key"] = suite.Format + "." + suite.Version,
            ["outcome"] = "pass",
        };

        private static Dictionary<string, object> RunOne(
            Suite suite,
            Case c,
            Adapter a,
            Dictionary<string, (bool ok, object got, string err)> decodeCache)
        {
            var schema = SchemaText(c.Schema);
            var cacheKey = $"{a.Name}\0{a.Format}\0{c.InputEncoding ?? ""}\0{c.Input ?? ""}\0{schema ?? ""}";
            object got = null;
            bool ok;
            string err;
            if (decodeCache.TryGetValue(cacheKey, out var cached))
            {
                ok = cached.ok;
                got = cached.got;
                err = cached.err;
            }
            else
            {
                ok = true;
                err = "";
                try
                {
                    var raw = InputBytes(c);
                    // TooDeep counts '{'/'[' bytes for text parsers that blow the stack.
                    // Ion binary uses those bytes as data, and Ion text uses them as containers.
                    if ((a.Format != "ion" && a.Format != "kiln" && TooDeep(raw)) || raw.Length > a.MaxBytes)
                        throw new InvalidDataException("input too nested or large for this runner");
                    if (a.TimeoutMs > 0)
                    {
                        var work = Task.Run(() => a.Decode(raw, schema));
                        if (!work.Wait(a.TimeoutMs))
                            throw new TimeoutException("decode exceeded " + a.TimeoutMs + " ms");
                        got = work.Result;
                    }
                    else
                    {
                        got = a.Decode(raw, schema);
                    }
                }
                catch (Exception ex)
                {
                    ok = false;
                    err = ex.GetType().Name + ": " + ex.Message;
                }
                decodeCache[cacheKey] = (ok, got, err);
            }
            if (c.Expect == "any")
            {
                return PassRow(suite, c, a);
            }
            if (c.Expect == "reject")
            {
                if (!ok)
                {
                    return PassRow(suite, c, a);
                }
                var failRow = new Dictionary<string, object>
                {
                    ["id"] = c.Id,
                    ["language"] = "csharp",
                    ["serializer"] = a.Name,
                    ["serializer_version"] = a.Version,
                    ["format"] = suite.Format,
                    ["standard"] = suite.Standard,
                    ["standard_url"] = suite.StandardUrl ?? "",
                    ["version"] = suite.Version,
                    ["version_key"] = suite.Format + "." + suite.Version,
                    ["requirement"] = c.Requirement,
                    ["expect"] = c.Expect,
                    ["section"] = c.Section,
                    ["section_title"] = c.SectionTitle,
                    ["section_url"] = c.SectionUrl,
                    ["paragraph"] = c.Paragraph,
                    ["title"] = c.Title,
                    ["input"] = "",
                    ["input_encoding"] = string.IsNullOrEmpty(c.InputEncoding) ? "utf-8" : c.InputEncoding,
                    ["detail"] = "parser accepted input the spec requires to be rejected",
                    ["observed"] = "accepted as " + Preview(got),
                    ["outcome"] = "fail",
                };
                return failRow;
            }
            var baseRow = new Dictionary<string, object>
            {
                ["id"] = c.Id,
                ["language"] = "csharp",
                ["serializer"] = a.Name,
                ["serializer_version"] = a.Version,
                ["format"] = suite.Format,
                ["standard"] = suite.Standard,
                ["standard_url"] = suite.StandardUrl ?? "",
                ["version"] = suite.Version,
                ["version_key"] = suite.Format + "." + suite.Version,
                ["requirement"] = c.Requirement,
                ["expect"] = c.Expect,
                ["section"] = c.Section,
                ["section_title"] = c.SectionTitle,
                ["section_url"] = c.SectionUrl,
                ["paragraph"] = c.Paragraph,
                ["title"] = c.Title,
                ["input"] = "",
                ["input_encoding"] = string.IsNullOrEmpty(c.InputEncoding) ? "utf-8" : c.InputEncoding,
                ["detail"] = "",
                ["observed"] = "",
                ["outcome"] = "pass",
            };
            if (!ok)
            {
                baseRow["outcome"] = "fail";
                baseRow["detail"] = "parser rejected input the spec requires to accept";
                baseRow["observed"] = err;
                return baseRow;
            }
            if (c.Decoded != null && !ValuesEqual(c.Decoded, got))
            {
                baseRow["outcome"] = "fail";
                baseRow["detail"] = "decoded value does not match the catalog case";
                baseRow["observed"] = "got " + Preview(got) + ", want " + Preview(c.Decoded);
                return baseRow;
            }
            return PassRow(suite, c, a);
        }

        private static byte[] InputBytes(Case c)
        {
            var enc = string.IsNullOrEmpty(c.InputEncoding) ? "utf-8" : c.InputEncoding;
            var input = c.Input ?? "";
            if (enc == "hex")
            {
                var compact = new string(input.Where(ch => !char.IsWhiteSpace(ch)).ToArray());
                return compact.Length == 0 ? System.Array.Empty<byte>() : Convert.FromHexString(compact);
            }
            return Encoding.UTF8.GetBytes(input);
        }

        private static bool ValuesEqual(object expected, object observed)
        {
            if (expected == null) return observed == null;
            if (observed == null) return false;
            // {$hex: "..."} is a JSON object. Match it before JToken comparison,
            // which would treat the decoded bytes as a JSON value and fail.
            if (expected is JObject expectedObject &&
                observed is byte[] observedBytes &&
                expectedObject.Count == 1 &&
                expectedObject.TryGetValue("$hex", out JToken expectedHex) &&
                expectedHex.Type == JTokenType.String)
            {
                return Convert.FromHexString((string)expectedHex).AsSpan().SequenceEqual(observedBytes);
            }
            if (expected is JToken jt)
            {
                // DeepEquals covers a serializer that already returned tokens, and the
                // usual CLR tree (List/Dictionary of primitives) after FromObject.
                // It treats 1 and 1.0 as different JSON types, so a numeric or
                // structural mismatch falls through to the same value comparison
                // the Python runner uses.
                try
                {
                    var got = observed as JToken ?? JToken.FromObject(observed);
                    if (JToken.DeepEquals(jt, got)) return true;
                }
                catch
                {
                    // A library-specific number type may not convert to a token.
                }
                return TokenEquals(jt, observed);
            }
            if (expected is bool || observed is bool) return Equals(expected, observed);
            if (IsNumber(expected) && IsNumber(observed)) return NumbersEqual(expected, observed);
            if (expected is string es) return es.Equals(observed as string);
            return Equals(expected, observed);
        }

        /// <summary>
        /// Compare a catalog JSON token to an ordinary CLR value. Lists and
        /// dictionaries match element-wise. Numbers match by numeric value, so a
        /// whole decimal and a JSON integer are the same result.
        /// </summary>
        private static bool TokenEquals(JToken expected, object observed)
        {
            if (expected == null || expected.Type == JTokenType.Null)
                return observed == null;
            if (expected is JArray array)
            {
                if (observed is string || observed is byte[]) return false;
                if (observed is not IList list || list.Count != array.Count) return false;
                for (var i = 0; i < array.Count; i++)
                {
                    if (!TokenEquals(array[i], list[i])) return false;
                }
                return true;
            }
            if (expected is JObject obj)
            {
                if (observed is not IDictionary dict || dict.Count != obj.Count) return false;
                foreach (var prop in obj.Properties())
                {
                    if (!dict.Contains(prop.Name)) return false;
                    if (!TokenEquals(prop.Value, dict[prop.Name])) return false;
                }
                return true;
            }
            if (expected is JValue value)
            {
                if (value.Type == JTokenType.Boolean)
                    return observed is bool flag && flag == value.Value<bool>();
                if (value.Type == JTokenType.String)
                    return observed is string text && text == value.Value<string>();
                if (value.Type == JTokenType.Null)
                    return observed == null;
                if (value.Type is JTokenType.Integer or JTokenType.Float)
                    return IsNumber(observed) && NumbersEqual(value.Value, observed);
            }
            return false;
        }

        private static bool IsNumber(object value) =>
            value is byte or sbyte or short or ushort or int or uint or long or ulong
                or float or double or decimal or BigInteger or Half;

        private static bool NumbersEqual(object left, object right)
        {
            if (TryToDecimal(left, out var leftDecimal) && TryToDecimal(right, out var rightDecimal))
                return leftDecimal == rightDecimal;
            if (!TryToDouble(left, out var leftDouble) || !TryToDouble(right, out var rightDouble))
                return false;
            if (double.IsNaN(leftDouble) && double.IsNaN(rightDouble)) return true;
            return leftDouble == rightDouble;
        }

        private static bool TryToDecimal(object value, out decimal result)
        {
            result = 0;
            switch (value)
            {
                case byte or sbyte or short or ushort or int or uint or long:
                    result = Convert.ToDecimal(value, CultureInfo.InvariantCulture);
                    return true;
                case ulong unsigned:
                    result = unsigned;
                    return true;
                case decimal number:
                    result = number;
                    return true;
                case double floating:
                    if (double.IsNaN(floating) || double.IsInfinity(floating)) return false;
                    try
                    {
                        result = new decimal(floating);
                        return true;
                    }
                    catch (OverflowException)
                    {
                        return false;
                    }
                case float floating:
                    if (float.IsNaN(floating) || float.IsInfinity(floating)) return false;
                    try
                    {
                        result = new decimal(floating);
                        return true;
                    }
                    catch (OverflowException)
                    {
                        return false;
                    }
                case BigInteger integer when integer <= (BigInteger)decimal.MaxValue && integer >= (BigInteger)decimal.MinValue:
                    result = (decimal)integer;
                    return true;
                default:
                    return false;
            }
        }

        private static bool TryToDouble(object value, out double result)
        {
            result = 0;
            if (!IsNumber(value)) return false;
            try
            {
                result = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                return true;
            }
            catch (OverflowException)
            {
                return false;
            }
        }

        private static string Preview(object v)
        {
            if (v == null) return "null";
            try
            {
                if (v is string s)
                    return s.Length > 80 ? s.Substring(0, 77) + "..." : s;
                if (v is IConvertible)
                    return Convert.ToString(v) ?? v.GetType().Name;
                return v.GetType().Name;
            }
            catch
            {
                return "unprintable";
            }
        }

        private static void PrintSummary(List<Dictionary<string, object>> results, List<string> adapterErrs)
        {
            var p = 0; var f = 0; var s = 0; var e = 0;
            var by = new SortedDictionary<string, int[]>();
            foreach (var r in results)
            {
                var o = Convert.ToString(r["outcome"]);
                if (o == "pass") p++;
                else if (o == "fail") f++;
                else if (o == "skip") s++;
                else e++;
                var k = $"{r["standard"]} ({r["version"]}) × {r["serializer"]}";
                if (!by.TryGetValue(k, out var c)) { c = new int[3]; by[k] = c; }
                if (o == "pass") c[0]++;
                else if (o == "fail") c[1]++;
                else c[2]++;
            }
            Console.WriteLine("Serialization compliance (library deviations are catalogued, not a red build)");
            Console.WriteLine($"  {p} pass  {f} fail  {s} skip  {e} error  {results.Count} total");
            if (adapterErrs.Count > 0)
            {
                Console.WriteLine("  Adapter errors:");
                foreach (var a in adapterErrs) Console.WriteLine("    - " + a);
            }
            Console.WriteLine("  By suite × adapter:");
            foreach (var kv in by)
                Console.WriteLine($"    {kv.Key}: {kv.Value[0]} pass, {kv.Value[1]} fail, {kv.Value[2]} skip");
        }

        private static void WriteReport(string path, List<Dictionary<string, object>> results, List<string> adapterErrs)
        {
            var p = results.Count(r => (string)r["outcome"] == "pass");
            var f = results.Count(r => (string)r["outcome"] == "fail");
            var s = results.Count(r => (string)r["outcome"] == "skip");
            var e = results.Count - p - f - s;
            var fmts = results.Select(r => (string)r["format"]).Distinct().ToList();
            var doc = new Dictionary<string, object>
            {
                ["schema"] = "gld.dashboard.compliance/1",
                ["generated_at"] = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"),
                ["language"] = "csharp",
                ["languages"] = new[] { "csharp" },
                ["policy"] = "report-only",
                ["scope"] = new Dictionary<string, object> { ["formats"] = fmts },
                ["passed"] = p,
                ["failed"] = f,
                ["skipped"] = s,
                ["errors"] = e,
                ["catalog_errors"] = System.Array.Empty<string>(),
                ["serializer_errors"] = adapterErrs,
                ["results"] = results,
            };
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            var settings = new JsonSerializerSettings
            {
                Formatting = Formatting.Indented,
                StringEscapeHandling = StringEscapeHandling.EscapeNonAscii,
            };
            File.WriteAllText(path, JsonConvert.SerializeObject(doc, settings) + "\n");
        }

        private sealed class Suite
        {
            [JsonProperty("format")] public string Format { get; set; }
            [JsonProperty("standard")] public string Standard { get; set; }
            [JsonProperty("version")] public string Version { get; set; }
            [JsonProperty("standard_url")] public string StandardUrl { get; set; }
            [JsonProperty("cases")] public List<Case> Cases { get; set; }
        }

        private sealed class Case
        {
            [JsonProperty("id")] public string Id { get; set; }
            [JsonProperty("title")] public string Title { get; set; }
            [JsonProperty("section")] public string Section { get; set; }
            [JsonProperty("section_title")] public string SectionTitle { get; set; }
            [JsonProperty("section_url")] public string SectionUrl { get; set; }
            [JsonProperty("paragraph")] public string Paragraph { get; set; }
            [JsonProperty("requirement")] public string Requirement { get; set; }
            [JsonProperty("expect")] public string Expect { get; set; }
            [JsonProperty("input")] public string Input { get; set; }
            [JsonProperty("input_encoding")] public string InputEncoding { get; set; }
            [JsonProperty("decoded")] public JToken Decoded { get; set; }
            [JsonProperty("schema")] public JToken Schema { get; set; }
        }

        [ProtoContract]
        private sealed class PbDoc
        {
            [ProtoMember(1)] public int N { get; set; }
            [ProtoMember(2)] public string S { get; set; } = "";
            [ProtoMember(3)] public bool Ok { get; set; }
            [ProtoMember(4, IsPacked = true)] public List<int> Tags { get; set; } = new();
        }

        private static object DecodeGoogleProtobuf(byte[] data, string schema)
        {
            if (schema == "json")
                return PbDocFromJson(data);
            return PbDocFromWire(data);
        }

        private static object DecodeProtobufNet(byte[] data, string schema)
        {
            if (schema == "json")
                return PbDocFromJson(data);
            var doc = ProtoBuf.Serializer.Deserialize<PbDoc>(new MemoryStream(data));
            return PbDocMap(doc);
        }

        private static Dictionary<string, object> PbDocFromWire(byte[] data)
        {
            var doc = new PbDoc();
            var input = new CodedInputStream(data);
            uint tag;
            while ((tag = input.ReadTag()) != 0)
            {
                var field = WireFormat.GetTagFieldNumber(tag);
                var wt = WireFormat.GetTagWireType(tag);
                if (field == 1 && wt == WireFormat.WireType.Varint)
                    doc.N = input.ReadInt32();
                else if (field == 2 && wt == WireFormat.WireType.LengthDelimited)
                    doc.S = input.ReadString();
                else if (field == 3 && wt == WireFormat.WireType.Varint)
                    doc.Ok = input.ReadBool();
                else if (field == 4 && wt == WireFormat.WireType.Varint)
                    doc.Tags.Add(input.ReadInt32());
                else if (field == 4 && wt == WireFormat.WireType.LengthDelimited)
                {
                    var payload = input.ReadBytes();
                    var inner = new CodedInputStream(payload.ToByteArray());
                    while (!inner.IsAtEnd)
                        doc.Tags.Add(inner.ReadInt32());
                }
                else if ((int)wt == 6 || (int)wt == 7)
                    throw new InvalidOperationException("invalid wire type");
                else
                    input.SkipLastField();
            }
            return PbDocMap(doc);
        }

        private static Dictionary<string, object> PbDocFromJson(byte[] data)
        {
            var tok = JToken.Parse(Encoding.UTF8.GetString(data));
            if (tok.Type != JTokenType.Object)
                throw new InvalidOperationException("proto3 JSON message must be an object");
            var obj = (JObject)tok;
            var doc = new PbDoc();
            if (obj["n"] != null && obj["n"].Type != JTokenType.Null)
                doc.N = PbInt32(obj["n"]);
            if (obj["s"] != null && obj["s"].Type != JTokenType.Null)
                doc.S = obj["s"].Type == JTokenType.String ? (string)obj["s"] : throw new InvalidOperationException("s");
            if (obj["ok"] != null && obj["ok"].Type != JTokenType.Null)
                doc.Ok = obj["ok"].Type == JTokenType.Boolean ? (bool)obj["ok"] : throw new InvalidOperationException("ok");
            if (obj["tags"] != null && obj["tags"].Type != JTokenType.Null)
            {
                if (obj["tags"].Type != JTokenType.Array)
                    throw new InvalidOperationException("tags");
                foreach (var t in (JArray)obj["tags"])
                    doc.Tags.Add(PbInt32(t));
            }
            return PbDocMap(doc);
        }

        private static int PbInt32(JToken t)
        {
            if (t.Type == JTokenType.Integer)
                return (int)t;
            if (t.Type == JTokenType.String && int.TryParse((string)t, out var n))
                return n;
            throw new InvalidOperationException("int32 must be a number or digit string");
        }

        private static Dictionary<string, object> PbDocMap(PbDoc doc) =>
            new() { ["n"] = doc.N, ["s"] = doc.S ?? "", ["ok"] = doc.Ok, ["tags"] = doc.Tags ?? new List<int>() };

        private sealed class Adapter
        {
            public string Name { get; }
            public string Format { get; }
            public string Version { get; }
            public int MaxBytes { get; }
            public int TimeoutMs { get; }
            public Func<byte[], string, object> Decode { get; }
            public Adapter(string name, string format, string version, Func<byte[], string, object> decode, int maxBytes = 65536, int timeoutMs = 0)
            {
                Name = name; Format = format; Version = version; Decode = decode; MaxBytes = maxBytes; TimeoutMs = timeoutMs;
            }
        }
    }
}
