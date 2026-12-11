package serializers

import (
	"fmt"
	"io"
	"reflect"
	"strings"
	"sync"

	"go.yaml.in/yaml/v4"

	"serializer-benchmark-go/model"
)

// goYAML — official YAML v4 (successor of gopkg.in/yaml.v3).
// https://github.com/yaml/go-yaml
//
// v4 names fields from the yaml tag only. Load/Dump options and the v3 preset
// do not read json tags. Suite structs have json names and no yaml tags, so
// Prepare copies the value into a struct whose yaml tags repeat those names.
// Timed methods only call Marshal/Unmarshal and Encoder/Decoder. ToDomain copies back.
type goYAML struct {
	proto    any
	payload  any
	wireType reflect.Type
}

func newGoYAML() *goYAML { return &goYAML{} }

func (s *goYAML) Name() string           { return "go-yaml" }
func (s *goYAML) Version() string        { return ModuleVersion("go.yaml.in/yaml/v4") }
func (s *goYAML) StreamMode() StreamMode { return StreamNative }
func (s *goYAML) NativeKind() NativeKind { return NativeReflect }
func (s *goYAML) Supports(n string) bool { return DefaultSupports(n) }

func (s *goYAML) Prepare(fx model.Fixture) error {
	s.proto = fx.Value
	s.payload = nil
	s.wireType = nil
	if fx.Value == nil {
		return nil
	}
	wire := toYAMLWire(reflect.ValueOf(fx.Value))
	s.payload = wire.Interface()
	s.wireType = wire.Type()
	return nil
}

func (s *goYAML) SerializeBytes(_ model.Fixture) ([]byte, error) {
	return yaml.Marshal(s.payload)
}

func (s *goYAML) DeserializeBytes(buf []byte) (any, error) {
	return s.unmarshal(func(dst any) error { return yaml.Unmarshal(buf, dst) })
}

func (s *goYAML) SerializeStream(_ model.Fixture, w io.Writer) (int, error) {
	cw := &countWriter{w: w}
	enc := yaml.NewEncoder(cw)
	if err := enc.Encode(s.payload); err != nil {
		_ = enc.Close()
		return 0, err
	}
	if err := enc.Close(); err != nil {
		return cw.n, err
	}
	return cw.n, nil
}

func (s *goYAML) DeserializeStream(r io.Reader) (any, error) {
	return s.unmarshal(func(dst any) error { return yaml.NewDecoder(r).Decode(dst) })
}

func (s *goYAML) ToDomain(decoded any) (any, error) {
	if s.proto == nil {
		return decoded, nil
	}
	out, err := fromYAMLWire(reflect.TypeOf(s.proto), reflect.ValueOf(decoded))
	if err != nil {
		return nil, err
	}
	if !out.IsValid() || !out.CanInterface() {
		return nil, fmt.Errorf("go-yaml: empty domain value")
	}
	return out.Interface(), nil
}

func (s *goYAML) unmarshal(fn func(any) error) (any, error) {
	if s.wireType == nil {
		var dst any
		if err := fn(&dst); err != nil {
			return nil, err
		}
		return dst, nil
	}
	dst := reflect.New(s.wireType)
	if err := fn(dst.Interface()); err != nil {
		return nil, err
	}
	return dst.Elem().Interface(), nil
}

var (
	yamlWireMu      sync.Mutex
	yamlWireStructs = map[reflect.Type]reflect.Type{}
)

func toYAMLWire(v reflect.Value) reflect.Value {
	yamlWireMu.Lock()
	defer yamlWireMu.Unlock()
	return toYAMLWireLocked(v)
}

func toYAMLWireLocked(v reflect.Value) reflect.Value {
	if !v.IsValid() {
		return v
	}
	switch v.Kind() {
	case reflect.Interface:
		if v.IsNil() {
			return v
		}
		return toYAMLWireLocked(v.Elem())
	case reflect.Pointer:
		wt := yamlWireTypeLocked(v.Type())
		if v.IsNil() {
			return reflect.Zero(wt)
		}
		elem := toYAMLWireLocked(v.Elem())
		p := reflect.New(elem.Type())
		p.Elem().Set(elem)
		return p
	case reflect.Struct:
		wt := yamlWireStructLocked(v.Type())
		out := reflect.New(wt).Elem()
		for i := 0; i < v.NumField(); i++ {
			sf := v.Type().Field(i)
			dst := out.FieldByName(sf.Name)
			if !dst.IsValid() || !dst.CanSet() {
				continue
			}
			dst.Set(toYAMLWireLocked(v.Field(i)))
		}
		return out
	case reflect.Slice:
		wt := yamlWireTypeLocked(v.Type())
		if v.IsNil() {
			return reflect.Zero(wt)
		}
		out := reflect.MakeSlice(wt, v.Len(), v.Len())
		for i := 0; i < v.Len(); i++ {
			out.Index(i).Set(toYAMLWireLocked(v.Index(i)))
		}
		return out
	default:
		return v
	}
}

func yamlWireTypeLocked(t reflect.Type) reflect.Type {
	switch t.Kind() {
	case reflect.Struct:
		return yamlWireStructLocked(t)
	case reflect.Pointer:
		return reflect.PointerTo(yamlWireTypeLocked(t.Elem()))
	case reflect.Slice:
		return reflect.SliceOf(yamlWireTypeLocked(t.Elem()))
	default:
		return t
	}
}

// yamlWireStructLocked builds a struct type with yaml tags copied from json names.
// v4 has no JSON-tag option, so this is how the wire uses f_bool, region, and the rest.
func yamlWireStructLocked(t reflect.Type) reflect.Type {
	if got, ok := yamlWireStructs[t]; ok {
		return got
	}
	fields := make([]reflect.StructField, 0, t.NumField())
	for i := 0; i < t.NumField(); i++ {
		f := t.Field(i)
		name, ok := jsonFieldName(f)
		if !ok {
			continue
		}
		fields = append(fields, reflect.StructField{
			Name: f.Name,
			Type: yamlWireTypeLocked(f.Type),
			Tag:  reflect.StructTag(`yaml:"` + name + `"`),
		})
	}
	out := reflect.StructOf(fields)
	yamlWireStructs[t] = out
	return out
}

func jsonFieldName(f reflect.StructField) (string, bool) {
	if f.PkgPath != "" {
		return "", false
	}
	tag := f.Tag.Get("json")
	if tag == "-" {
		return "", false
	}
	name, _, _ := strings.Cut(tag, ",")
	if name == "-" {
		return "", false
	}
	if name == "" {
		name = strings.ToLower(f.Name)
	}
	return name, true
}

func fromYAMLWire(dst reflect.Type, src reflect.Value) (reflect.Value, error) {
	if !src.IsValid() {
		return reflect.Zero(dst), nil
	}
	for src.Kind() == reflect.Interface {
		if src.IsNil() {
			return reflect.Zero(dst), nil
		}
		src = src.Elem()
	}
	switch dst.Kind() {
	case reflect.Pointer:
		if src.Kind() == reflect.Pointer {
			if src.IsNil() {
				return reflect.Zero(dst), nil
			}
			src = src.Elem()
		}
		elem, err := fromYAMLWire(dst.Elem(), src)
		if err != nil {
			return reflect.Value{}, err
		}
		p := reflect.New(dst.Elem())
		p.Elem().Set(elem)
		return p, nil
	case reflect.Struct:
		if src.Kind() == reflect.Pointer {
			if src.IsNil() {
				return reflect.Zero(dst), nil
			}
			src = src.Elem()
		}
		if src.Kind() != reflect.Struct {
			return reflect.Value{}, fmt.Errorf("go-yaml: want struct, got %s", src.Kind())
		}
		out := reflect.New(dst).Elem()
		for i := 0; i < dst.NumField(); i++ {
			sf := dst.Field(i)
			if sf.PkgPath != "" {
				continue
			}
			fv := src.FieldByName(sf.Name)
			if !fv.IsValid() {
				continue
			}
			conv, err := fromYAMLWire(sf.Type, fv)
			if err != nil {
				return reflect.Value{}, err
			}
			out.Field(i).Set(conv)
		}
		return out, nil
	case reflect.Slice:
		if src.Kind() != reflect.Slice {
			return reflect.Value{}, fmt.Errorf("go-yaml: want slice, got %s", src.Kind())
		}
		if src.IsNil() {
			return reflect.Zero(dst), nil
		}
		out := reflect.MakeSlice(dst, src.Len(), src.Len())
		for i := 0; i < src.Len(); i++ {
			el, err := fromYAMLWire(dst.Elem(), src.Index(i))
			if err != nil {
				return reflect.Value{}, err
			}
			out.Index(i).Set(el)
		}
		return out, nil
	default:
		if src.Type() == dst {
			return src, nil
		}
		if src.Type().ConvertibleTo(dst) {
			return src.Convert(dst), nil
		}
		return reflect.Value{}, fmt.Errorf("go-yaml: cannot convert %s to %s", src.Type(), dst)
	}
}
