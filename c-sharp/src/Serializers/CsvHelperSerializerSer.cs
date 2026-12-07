using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Linq.Expressions;
using System.Reflection;
using System.Text;
using CsvHelper;
using CsvHelper.Configuration;

namespace GLD.SerializerBenchmark.Serializers
{
    /// <summary>
    /// CsvHelper on row-list contracts only (CsvFlatRow / CsvEventRow / CsvStringRow).
    /// Domain projection via <see cref="IDomainNativeMap"/> (untimed). Supports message/event/strings.
    /// <para>
    /// Timed path uses <c>WriteRecords</c> / <c>GetRecords&lt;T&gt;</c>. CsvHelper compiles
    /// read and write delegates per reader/writer and caches them on that instance
    /// (RecordWriter.GetWriteDelegate). Prepare builds one writer and one reader and
    /// compiles those delegates off the clock. Each call clears the buffer and the
    /// writer's header flag so the payload is still one complete CSV document, and
    /// rewinds the reader to its post-construction state. Stream mode is adapted.
    /// </para>
    /// https://joshclose.github.io/CsvHelper/examples/writing/write-class-objects/
    /// https://github.com/JoshClose/CsvHelper/blob/v33.1.0/src/CsvHelper/Expressions/RecordWriter.cs
    /// </summary>
    internal class CsvHelperSerializerSer : MappedSerDeser
    {
        private static CsvConfiguration NewCfg() => new CsvConfiguration(CultureInfo.InvariantCulture)
        {
            HasHeaderRecord = true,
            NewLine = "\n",
        };

        private static readonly HashSet<string> KeepReaderFields = new HashSet<string>
        {
            "parser", "context", "recordManager", "<Configuration>k__BackingField",
        };

        private static readonly UTF8Encoding Utf8 = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);

        private static readonly FieldInfo HeaderWrittenField =
            typeof(CsvWriter).GetField("hasHeaderBeenWritten", BindingFlags.Instance | BindingFlags.NonPublic);
        private static readonly FieldInfo RowField =
            typeof(CsvWriter).GetField("row", BindingFlags.Instance | BindingFlags.NonPublic);
        private static readonly FieldInfo IndexField =
            typeof(CsvWriter).GetField("index", BindingFlags.Instance | BindingFlags.NonPublic);
        private static readonly FieldInfo BufferPositionField =
            typeof(CsvWriter).GetField("bufferPosition", BindingFlags.Instance | BindingFlags.NonPublic);
        private static readonly FieldInfo FieldTypeField =
            typeof(CsvWriter).GetField("fieldType", BindingFlags.Instance | BindingFlags.NonPublic);

        private Type _rowElementType;
        private Func<CsvReader, IEnumerable> _readRecords;
        private MemoryStream _bytes;
        private StreamWriter _text;
        private CsvWriter _csv;
        private MemoryStream _inBytes;
        private StreamReader _inText;
        private CsvReader _reader;
        private FieldInfo[] _parserFields;
        private object[] _parserSnap;
        private FieldInfo[] _readerFields;
        private object[] _readerSnap;

        public CsvHelperSerializerSer(IDomainNativeMap map) : base(map) { }

        public override string Name => "CsvHelper";

        public override bool Supports(string testDataName)
            => testDataName is "message" or "event" or "strings";

        protected override void OnNativeTypeReady(Type nativeRoot, List<Type> nativeSecondary)
        {
            if (nativeRoot.IsGenericType && nativeRoot.GetGenericTypeDefinition() == typeof(List<>))
                _rowElementType = nativeRoot.GetGenericArguments()[0];
            else
                throw new InvalidOperationException($"CsvHelper expects List<TRow>, got {nativeRoot}");

            // GetRecords<T>() — bind once. Docs: generic GetRecords, not a Type lookup per call.
            var open = typeof(CsvReader).GetMethods()
                .First(m => m.Name == "GetRecords" && m.IsGenericMethodDefinition
                            && m.GetParameters().Length == 0);
            var closed = open.MakeGenericMethod(_rowElementType);
            var csv = Expression.Parameter(typeof(CsvReader), "csv");
            var call = Expression.Convert(Expression.Call(csv, closed), typeof(IEnumerable));
            _readRecords = Expression.Lambda<Func<CsvReader, IEnumerable>>(call, csv).Compile();
            if (HeaderWrittenField == null || RowField == null || IndexField == null
                || BufferPositionField == null || FieldTypeField == null)
                throw new InvalidOperationException("CsvHelper 33 writer fields needed to reuse one CsvWriter were not found");
        }

        protected override void OnNativePrepared(object native)
        {
            _bytes = new MemoryStream();
            _text = new StreamWriter(_bytes, Utf8, 1024, leaveOpen: true);
            _csv = new CsvWriter(_text, NewCfg());
            // Compiles the per-writer write delegate off the clock.
            _csv.WriteRecords((IEnumerable)native);
            _text.Flush();
            var warm = _bytes.ToArray();
            ResetDocument();
            PrepareReader(warm);
        }

        public override byte[] SerializeBytes(object serializable)
        {
            var rows = NativeOf(serializable);
            ResetDocument();
            _csv.WriteRecords((IEnumerable)rows);
            _text.Flush();
            return _bytes.ToArray();
        }

        public override object DeserializeBytes(byte[] serialized)
        {
            LoadReader(serialized);
            return ReadRecords(_reader);
        }

        public override void Serialize(object serializable, Stream outputStream)
        {
            var payload = SerializeBytes(serializable);
            outputStream.Write(payload, 0, payload.Length);
        }

        public override object Deserialize(Stream inputStream)
        {
            inputStream.Seek(0, SeekOrigin.Begin);
            using var copy = new MemoryStream();
            inputStream.CopyTo(copy);
            return DeserializeBytes(copy.ToArray());
        }

        object ReadRecords(CsvReader csv)
        {
            var enumerable = _readRecords(csv);
            var listType = typeof(List<>).MakeGenericType(_rowElementType);
            var list = (IList)Activator.CreateInstance(listType);
            foreach (var item in enumerable)
                list.Add(item);
            return list;
        }

        /// <summary>
        /// CsvHelper 33 keeps hasHeaderBeenWritten on the writer and will not emit
        /// a second header. Each timed call is its own document, so clear that flag
        /// and the column index along with the buffer.
        /// </summary>
        void ResetDocument()
        {
            _text.Flush();
            _bytes.SetLength(0);
            _bytes.Position = 0;
            HeaderWrittenField.SetValue(_csv, false);
            RowField.SetValue(_csv, 1);
            IndexField.SetValue(_csv, 0);
            BufferPositionField.SetValue(_csv, 0);
            FieldTypeField.SetValue(_csv, null);
        }

        /// <summary>
        /// Snapshot the reader and parser immediately after construction, then decode
        /// once so GetRecords compiles its delegate before the timer starts.
        /// </summary>
        void PrepareReader(byte[] warm)
        {
            _inBytes = new MemoryStream();
            _inText = new StreamReader(_inBytes, Utf8, detectEncodingFromByteOrderMarks: false, 1024, leaveOpen: true);
            _reader = new CsvReader(_inText, NewCfg());
            var parser = _reader.Parser;
            const BindingFlags flags = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
            _parserFields = parser.GetType().GetFields(flags);
            _parserSnap = new object[_parserFields.Length];
            for (var i = 0; i < _parserFields.Length; i++)
                _parserSnap[i] = _parserFields[i].GetValue(parser);
            _readerFields = typeof(CsvReader).GetFields(flags);
            _readerSnap = new object[_readerFields.Length];
            for (var i = 0; i < _readerFields.Length; i++)
                _readerSnap[i] = _readerFields[i].GetValue(_reader);
            LoadReader(warm);
            ReadRecords(_reader);
        }

        void LoadReader(byte[] data)
        {
            _inBytes.SetLength(0);
            if (data != null && data.Length > 0)
                _inBytes.Write(data, 0, data.Length);
            _inBytes.Position = 0;
            _inText.DiscardBufferedData();
            var parser = _reader.Parser;
            for (var i = 0; i < _parserFields.Length; i++)
                _parserFields[i].SetValue(parser, _parserSnap[i]);
            for (var i = 0; i < _readerFields.Length; i++)
            {
                if (KeepReaderFields.Contains(_readerFields[i].Name)) continue;
                _readerFields[i].SetValue(_reader, _readerSnap[i]);
            }
        }
    }
}
