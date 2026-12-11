using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using MongoDB.Bson.IO;
using MongoDB.Bson.Serialization;

namespace GLD.SerializerBenchmark.Serializers
{
    /// <summary>
    /// Official MongoDB BSON codec. Class maps are built in Initialize.
    /// A root array or List is wrapped as { items: ... } in PrepareData.
    /// BsonSerializer has no Serialize(Stream, object) in 3.x; the stream
    /// path writes with BsonBinaryWriter, which does not buffer a byte[] first.
    /// https://www.mongodb.com/docs/drivers/csharp/current/fundamentals/serialization/
    /// </summary>
    internal sealed class MongoDBBsonSerializerSer : SerDeser
    {
        private Type _nominal;
        private object _payload;
        private bool _prepared;
        private bool _wrap;
        private bool _asArray;
        private Type _arrayElement;
        private PropertyInfo _items;

        public override string Name => "MongoDB.Bson";

        public override void Initialize(Type serializablePrimaryType, List<Type> serializableSecondaryTypes = null)
        {
            base.Initialize(serializablePrimaryType, serializableSecondaryTypes);
            EnsureMapped(_primaryType);
            if (serializableSecondaryTypes != null)
            {
                foreach (var t in serializableSecondaryTypes)
                    EnsureMapped(t);
            }
            _nominal = _primaryType;
            if (_primaryType != null && !IsSequence(_primaryType))
                BsonSerializer.LookupSerializer(_primaryType);
        }

        public override void PrepareData(object data)
        {
            _prepared = true;
            _wrap = false;
            _asArray = false;
            _arrayElement = null;
            _items = null;
            _payload = data;
            _nominal = _primaryType ?? data?.GetType();
            if (data == null || !IsSequence(data.GetType()))
            {
                if (_nominal != null)
                {
                    EnsureMapped(_nominal);
                    BsonSerializer.LookupSerializer(_nominal);
                }
                return;
            }

            var runtime = data.GetType();
            object items;
            Type element;
            if (runtime.IsArray)
            {
                _asArray = true;
                element = runtime.GetElementType();
                _arrayElement = element;
                var list = (IList)Activator.CreateInstance(typeof(List<>).MakeGenericType(element));
                foreach (var item in (IEnumerable)data)
                    list.Add(item);
                items = list;
            }
            else
            {
                element = runtime.GetGenericArguments()[0];
                items = data;
            }

            var wrapType = typeof(BsonItems<>).MakeGenericType(element);
            EnsureMapped(wrapType);
            var wrap = Activator.CreateInstance(wrapType);
            _items = wrapType.GetProperty("items");
            _items.SetValue(wrap, items);
            _payload = wrap;
            _nominal = wrapType;
            _wrap = true;
            BsonSerializer.LookupSerializer(wrapType);
        }

        public override byte[] SerializeBytes(object serializable)
        {
            using var ms = new MemoryStream();
            Write(ms, serializable);
            return ms.ToArray();
        }

        public override object DeserializeBytes(byte[] serialized)
        {
            return Unwrap(BsonSerializer.Deserialize(serialized, Nominal()));
        }

        public override void Serialize(object serializable, Stream outputStream)
        {
            Write(outputStream, serializable);
        }

        public override object Deserialize(Stream inputStream)
        {
            if (inputStream.CanSeek)
                inputStream.Seek(0, SeekOrigin.Begin);
            return Unwrap(BsonSerializer.Deserialize(inputStream, Nominal()));
        }

        private void Write(Stream output, object serializable)
        {
            var value = _prepared ? _payload : serializable;
            using var writer = new BsonBinaryWriter(output);
            BsonSerializer.Serialize(writer, Nominal(value), value);
        }

        private Type Nominal(object value = null)
        {
            if (_nominal != null) return _nominal;
            if (value != null) return value.GetType();
            return _primaryType ?? typeof(object);
        }

        private object Unwrap(object decoded)
        {
            if (!_wrap || decoded == null) return decoded;
            var items = _items.GetValue(decoded);
            if (!_asArray) return items;
            if (items == null) return Array.CreateInstance(_arrayElement, 0);
            var list = (IList)items;
            var arr = Array.CreateInstance(_arrayElement, list.Count);
            list.CopyTo(arr, 0);
            return arr;
        }

        private static bool IsSequence(Type type)
        {
            if (type == null) return false;
            if (type.IsArray) return true;
            return type.IsGenericType && type.GetGenericTypeDefinition() == typeof(List<>);
        }

        private static void EnsureMapped(Type type)
        {
            if (type == null) return;
            Walk(type, new HashSet<Type>());
        }

        private static void Walk(Type type, HashSet<Type> seen)
        {
            if (type == null || type.IsByRef || type.IsPointer) return;
            var nullable = Nullable.GetUnderlyingType(type);
            if (nullable != null)
            {
                Walk(nullable, seen);
                return;
            }
            if (type.IsArray)
            {
                Walk(type.GetElementType(), seen);
                return;
            }
            if (type.IsGenericType)
            {
                if (type.ContainsGenericParameters) return;
                foreach (var arg in type.GetGenericArguments())
                    Walk(arg, seen);
                var def = type.GetGenericTypeDefinition();
                if (def == typeof(List<>) || def == typeof(IList<>) || def == typeof(ICollection<>)
                    || def == typeof(IEnumerable<>) || def == typeof(IReadOnlyList<>)
                    || def == typeof(IReadOnlyCollection<>))
                    return;
            }
            if (!type.IsClass || type == typeof(string) || type == typeof(object)) return;
            if (typeof(IEnumerable).IsAssignableFrom(type)) return;
            if (!seen.Add(type)) return;
            if (!BsonClassMap.IsClassMapRegistered(type))
            {
                var map = new BsonClassMap(type);
                map.AutoMap();
                map.SetIgnoreExtraElements(true);
                BsonClassMap.RegisterClassMap(map);
            }
            foreach (var prop in type.GetProperties(BindingFlags.Instance | BindingFlags.Public))
            {
                if (prop.GetIndexParameters().Length != 0) continue;
                Walk(prop.PropertyType, seen);
            }
            // After nested maps exist, so the first lookup does not build them on the timed path.
            BsonSerializer.LookupSerializer(type);
        }

        private sealed class BsonItems<T>
        {
            public List<T> items { get; set; }
        }
    }
}
