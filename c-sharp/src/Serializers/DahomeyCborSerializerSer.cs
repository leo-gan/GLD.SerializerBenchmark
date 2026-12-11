using System;
using System.Buffers;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using Dahomey.Cbor;

namespace GLD.SerializerBenchmark.Serializers
{
    /// <summary>
    /// Dahomey.Cbor typed object codec. Options and converters are cached in
    /// Initialize. The library stream API buffers a full document, so the
    /// harness stream path is adapted.
    /// https://github.com/dahomey-technologies/Dahomey.Cbor
    /// </summary>
    internal sealed class DahomeyCborSerializerSer : SerDeser
    {
        private CborOptions _options;

        public override string Name => "Dahomey.Cbor";

        public override string StreamMode => "adapted";

        public override void Initialize(Type serializablePrimaryType, List<Type> serializableSecondaryTypes = null)
        {
            base.Initialize(serializablePrimaryType, serializableSecondaryTypes);
            _options = new CborOptions();
            Warm(_primaryType);
            if (serializableSecondaryTypes == null) return;
            foreach (var t in serializableSecondaryTypes)
                Warm(t);
        }

        public override byte[] SerializeBytes(object serializable)
        {
            var buffer = new ArrayBufferWriter<byte>(256);
            Cbor.Serialize(serializable, _primaryType, buffer, _options);
            return buffer.WrittenSpan.ToArray();
        }

        public override object DeserializeBytes(byte[] serialized)
        {
            return Cbor.Deserialize(_primaryType, serialized, _options);
        }

        public override void Serialize(object serializable, Stream outputStream)
        {
            WriteAll(outputStream, SerializeBytes(serializable));
        }

        public override object Deserialize(Stream inputStream)
        {
            return DeserializeBytes(ReadAll(inputStream, true));
        }

        private void Warm(Type type)
        {
            if (type == null || _options == null) return;
            Warm(type, new HashSet<Type>());
        }

        private void Warm(Type type, HashSet<Type> seen)
        {
            if (type == null || type.IsByRef || type.IsPointer) return;
            var nullable = Nullable.GetUnderlyingType(type);
            if (nullable != null)
            {
                Warm(nullable, seen);
                return;
            }
            if (type.IsGenericType)
            {
                if (type.ContainsGenericParameters) return;
                foreach (var arg in type.GetGenericArguments())
                    Warm(arg, seen);
            }
            else if (type.IsArray)
            {
                Warm(type.GetElementType(), seen);
            }
            if (!seen.Add(type)) return;
            _options.Registry.ConverterRegistry.Lookup(type);
            if (type == typeof(string) || type.IsPrimitive || type.IsEnum || type.IsArray) return;
            if (typeof(IEnumerable).IsAssignableFrom(type)) return;
            if (!type.IsClass && !type.IsValueType) return;
            foreach (var prop in type.GetProperties(BindingFlags.Instance | BindingFlags.Public))
            {
                if (prop.GetIndexParameters().Length != 0) continue;
                Warm(prop.PropertyType, seen);
            }
        }
    }
}
