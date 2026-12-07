package benchmark.serializers;

import benchmark.model.Fixture;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Type;
import org.apache.fory.json.ForyJson;
import org.apache.fory.reflect.TypeRef;

/**
 * Apache Fory JSON ({@code org.apache.fory:fory-json}), separate from the binary {@code fory} row.
 *
 * <p>One reused {@link ForyJson}. Bytes are UTF-8 JSON. A single record uses its {@link Class}.
 * A batch ({@code n > 1}) is a {@code List} of that record, bound with {@link TypeRef} so decode
 * rebuilds the element type instead of maps. The stream path writes the same document.
 *
 * @see <a href="https://github.com/apache/fory/blob/main/java/fory-json/README.md">Fory JSON README</a>
 */
public final class ForyJsonSer implements BenchSerializer {
  private final ForyJson json = ForyJson.builder().build();
  private TypeRef<Object> typeRef = TypeRef.of(Object.class);

  @Override
  public String name() {
    return "fory-json";
  }

  @Override
  public String version() {
    return Versions.of(ForyJson.class);
  }

  @Override
  public String streamMode() {
    return "adapted";
  }

  @Override
  public String nativeKind() {
    return "message";
  }

  @Override
  @SuppressWarnings("unchecked")
  public void prepare(Fixture fx) {
    Type declared = declaredType(fx.value);
    typeRef = (TypeRef<Object>) TypeRef.of(declared);
    json.fromJson(json.toJsonBytes(fx.value, typeRef), typeRef);
  }

  @Override
  public byte[] serializeBytes(Fixture fx) {
    return json.toJsonBytes(fx.value, typeRef);
  }

  @Override
  public Object deserializeBytes(byte[] data) {
    return json.fromJson(data, typeRef);
  }

  @Override
  public int serializeStream(Fixture fx, OutputStream out) throws Exception {
    byte[] b = json.toJsonBytes(fx.value, typeRef);
    out.write(b);
    return b.length;
  }

  @Override
  public Object deserializeStream(InputStream in) throws Exception {
    return json.fromJson(in.readAllBytes(), typeRef);
  }

  /** Class for one record; {@code List<Element>} for a batch. */
  private static Type declaredType(Object value) {
    if (value == null) {
      return Object.class;
    }
    if (TypeUtil.isList(value)) {
      return TypeUtil.listTypeRef(value).getType();
    }
    return value.getClass();
  }
}
