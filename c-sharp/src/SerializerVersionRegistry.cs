using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;

namespace GLD.SerializerBenchmark
{
    /// <summary>
    /// Resolve CSV SerializerVersion from the NuGet package assembly loaded at runtime.
    /// Uses a display-name → assembly-name map (avoids fragile type name collisions).
    /// </summary>
    internal static class SerializerVersionRegistry
    {
        // serializer Name → assembly simple name (as loaded)
        private static readonly Dictionary<string, string> AssemblyByName =
            new(StringComparer.Ordinal)
            {
                ["System.Text.Json"] = "System.Text.Json",
                ["Json.Net"] = "Newtonsoft.Json",
                ["MongoDB.Bson"] = "MongoDB.Bson",
                ["Dahomey.Cbor"] = "Dahomey.Cbor",
                ["Json.Net (Helper)"] = "Newtonsoft.Json",
                ["ProtoBuf"] = "protobuf-net",
                ["LightProto"] = "LightProto",
                ["ServiceStack Json"] = "ServiceStack.Text",
                ["ServiceStack"] = "ServiceStack.Text",
                ["MS Bond Compact"] = "Bond.Runtime.CSharp",
                ["MS Bond Fast"] = "Bond.Runtime.CSharp",
                ["MS Bond Json"] = "Bond.Runtime.CSharp",
                ["FsPickler"] = "FsPickler",
                ["FsPicklerJson"] = "FsPickler.Json",
                ["SharpSerializer"] = "SharpSerializer",
                ["fastJson"] = "fastJSON",
                ["NetJSON"] = "NetJSON",
                ["Apex.Serialization"] = "Apex.Serialization",
                ["Ceras"] = "Ceras",
                ["CsvHelper"] = "CsvHelper",
                ["ExtendedXmlSerializer"] = "ExtendedXmlSerializer",
                ["FlatSharp"] = "FlatSharp",
                ["FluentSerializer"] = "FluentSerializer.Json",
                ["Google.Protobuf"] = "Google.Protobuf",
                ["protobuf-net"] = "protobuf-net",
                ["Apache.Avro"] = "Avro",
                ["arrow-ipc"] = "Apache.Arrow",
                ["parquet"] = "Parquet",
                ["parquet-uncompressed"] = "Parquet",
                ["PureHDF"] = "PureHDF",
                ["GroBuf"] = "GroBuf",
                ["Hyperion"] = "Hyperion",
                ["NetSerializer"] = "NetSerializer",
                ["SharpYaml"] = "SharpYaml",
                ["SpanJson"] = "SpanJson",
                ["Utf8Json"] = "Utf8Json",
                ["YamlDotNet"] = "YamlDotNet",
                ["Toon.Format"] = "ToonFormat",
                ["ToonNet"] = "ToonNet.Core",
                ["Corvus.Toon"] = "Corvus.Toon.SystemTextJson",
                ["YAXLib"] = "YAXLib",
                ["ZeroFormatter"] = "ZeroFormatter",
                ["BinaryPack"] = "BinaryPack",
                ["MemoryPack"] = "MemoryPack",
                ["MessagePack-CSharp"] = "MessagePack",
                ["Amazon.IonDotnet"] = "Amazon.IonDotnet",
                ["gld-kiln"] = "Kiln",
                ["Nerdbank.MessagePack"] = "Nerdbank.MessagePack",
                ["Migrant"] = "Migrant",
                ["ShapeShift.Cbor"] = "ShapeShift.Cbor",
                ["ShapeShift.Json"] = "ShapeShift.Json",
                ["ShapeShift.MsgPack"] = "ShapeShift.MsgPack",
                ["ShapeShift.Protobuf"] = "ShapeShift.Protobuf",
                ["ShapeShift.Taml"] = "ShapeShift.Taml",
                ["ShapeShift.Toml"] = "ShapeShift.Toml",
                ["ShapeShift.Yaml"] = "ShapeShift.Yaml",
            };

        public static string Resolve(string serializerName)
        {
            if (string.IsNullOrEmpty(serializerName)) return "";

            if (AssemblyByName.TryGetValue(serializerName, out var asmName))
            {
                var ver = VersionFromAssemblyName(asmName);
                if (!string.IsNullOrEmpty(ver)) return ver;
            }

            if (serializerName.StartsWith("MS ", StringComparison.Ordinal))
                return PackageVersion.RuntimeFramework;

            return "";
        }

        private static string VersionFromAssemblyName(string simpleName)
        {
            // Prefer already-loaded assemblies (restore pulls them in before tests run).
            var loaded = AppDomain.CurrentDomain.GetAssemblies()
                .FirstOrDefault(a =>
                    string.Equals(a.GetName().Name, simpleName, StringComparison.OrdinalIgnoreCase));
            if (loaded != null)
                return PackageVersion.OfAssembly(loaded);

            try
            {
                var asm = Assembly.Load(new AssemblyName(simpleName));
                return PackageVersion.OfAssembly(asm);
            }
            catch
            {
                return "";
            }
        }
    }
}
