using System;
using System.IO;
using System.Linq;
using System.Linq.Expressions;
using System.Text;

namespace GLD.SerializerBenchmark.Serializers
{
    /// <summary>
    /// YamlDotNet. The serializer and deserializer are built once.
    /// Deserialize&lt;T&gt;(TextReader) is closed over the cell type in Initialize.
    /// Looking the generic method up on every call was most of the decode time.
    /// https://github.com/aaubry/YamlDotNet
    /// </summary>
    internal class YamlDotNetSerializerSer : SerDeser
    {
        private static readonly YamlDotNet.Serialization.ISerializer _serializer =
            new YamlDotNet.Serialization.SerializerBuilder().Build();
        private static readonly YamlDotNet.Serialization.IDeserializer _deserializer =
            new YamlDotNet.Serialization.DeserializerBuilder().Build();

        private Func<TextReader, object> _read;

        public override string Name => "YamlDotNet";

        public override void Initialize(Type serializablePrimaryType, System.Collections.Generic.List<Type> serializableSecondaryTypes = null)
        {
            base.Initialize(serializablePrimaryType, serializableSecondaryTypes);
            _read = BindRead(_primaryType ?? typeof(object));
        }

        public override byte[] SerializeBytes(object serializable) => Utf8Bytes(_serializer.Serialize(serializable));

        public override object DeserializeBytes(byte[] serialized)
        {
            return Read(new StringReader(Utf8Text(serialized)));
        }

        public override void Serialize(object serializable, Stream outputStream)
        {
            using var sw = new StreamWriter(outputStream, Encoding.UTF8, 1024, true);
            _serializer.Serialize(sw, serializable);
        }

        public override object Deserialize(Stream inputStream)
        {
            inputStream.Seek(0, SeekOrigin.Begin);
            using var sr = new StreamReader(inputStream, Encoding.UTF8, false, 1024, true);
            return Read(sr);
        }

        private object Read(TextReader reader)
        {
            if (_read == null)
                _read = BindRead(_primaryType ?? typeof(object));
            return _read(reader);
        }

        private static Func<TextReader, object> BindRead(Type valueType)
        {
            var method = _deserializer.GetType().GetMethods()
                .First(m => m.Name == "Deserialize"
                    && m.IsGenericMethod
                    && m.GetGenericArguments().Length == 1
                    && m.GetParameters().Length == 1
                    && m.GetParameters()[0].ParameterType == typeof(TextReader));
            var closed = method.MakeGenericMethod(valueType);
            var reader = Expression.Parameter(typeof(TextReader), "reader");
            var call = Expression.Call(Expression.Constant(_deserializer), closed, reader);
            return Expression.Lambda<Func<TextReader, object>>(
                Expression.Convert(call, typeof(object)), reader).Compile();
        }
    }
}
