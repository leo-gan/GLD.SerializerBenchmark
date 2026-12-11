using System;
using System.IO;
using Antmicro.Migrant;
using Newtonsoft.Json;

namespace GLD.SerializerBenchmark.Serializers
{
    /// <summary>
    /// <b>Honesty — not native domain Migrant graphs.</b>
    /// <para>
    /// Migrant's own <c>Serialize(object, stream)</c> emits bad IL on suite
    /// graphs. The timed path therefore builds a Newtonsoft.Json string of the
    /// N instances, then Migrant-encodes that one envelope, and parses the JSON
    /// back on decode. Both steps are inside the timer so n=100 is N records,
    /// not one prebuilt string.
    /// </para>
    /// <para>
    /// <b>String mode</b> wraps Migrant bytes as <b>Base64</b> (not a domain text format).
    /// <b>Stream mode</b> writes Migrant binary of the envelope directly to the stream
    /// (native Migrant stream API on the envelope type only).
    /// </para>
    /// Why: Migrant emits bad IL / fails on many suite graphs on net8. This keeps a
    /// registered row for the envelope workaround. Do not treat Results as
    /// “Migrant of nested suite POCOs.”
    /// Docs: https://github.com/antmicro/Migrant
    /// </summary>
    internal class MigrantSerializerSer : SerDeser
    {
        private Serializer _serializer;
        private MigEnvelope _native;

        public override string Name => "Migrant";
        public override bool Supports(string testDataName) => !IsArrayType(testDataName);

        public override void Initialize(Type serializablePrimaryType, System.Collections.Generic.List<Type> serializableSecondaryTypes = null)
        {
            base.Initialize(serializablePrimaryType, serializableSecondaryTypes);
            _serializer = new Serializer();
        }

        public override void PrepareData(object data)
        {
            // Type name only. The JSON of N instances is timed.
            _native = new MigEnvelope
            {
                TypeName = (data?.GetType() ?? _primaryType)?.AssemblyQualifiedName
            };
        }

        public override object ToDomain(object decoded) => decoded;

        public override byte[] SerializeBytes(object serializable)
        {
            using var ms = new MemoryStream();
            Write(serializable, ms);
            return ms.ToArray();
        }

        public override object DeserializeBytes(byte[] serialized)
        {
            using var ms = new MemoryStream(serialized);
            return Read(ms);
        }

        public override void Serialize(object serializable, Stream outputStream)
            => Write(serializable, outputStream);

        public override object Deserialize(Stream inputStream)
        {
            inputStream.Seek(0, SeekOrigin.Begin);
            return Read(inputStream);
        }

        private void Write(object serializable, Stream output)
        {
            var env = new MigEnvelope
            {
                TypeName = _native?.TypeName ?? serializable.GetType().AssemblyQualifiedName,
                Json = JsonConvert.SerializeObject(serializable)
            };
            _serializer.Serialize(env, output);
        }

        private object Read(Stream input)
        {
            var env = _serializer.Deserialize<MigEnvelope>(input);
            var type = Type.GetType(env.TypeName) ?? _primaryType;
            return JsonConvert.DeserializeObject(env.Json, type);
        }

        /// <summary>Wire type for Migrant only — holds type name + JSON payload.</summary>
        public class MigEnvelope
        {
            public string TypeName { get; set; }
            public string Json { get; set; }
        }
    }
}
