module serializer-benchmark-go

// Direct requires are minimum versions (Go MVS). Patch/minor bumps within the
// same module major path (e.g. hamba/avro/v2) are safe to take via:
//   go get -u=patch ./... && go get <module>@latest && go mod tidy
// Avoid jumping to a new major import path (e.g. mongo-driver/v2) without a harness review.

go 1.27.0

toolchain go1.27.1

replace dagrv2 => ./gen/dagrv2

require (
	// Dagr: generated code (schemas/v2/dagr → `dagr build`) is its own module under gen/.
	dagrv2 v0.0.0
	github.com/amazon-ion/ion-go v1.5.0
	github.com/apache/arrow-go/v18 v18.8.0
	github.com/apache/fory/go/fory v1.7.8
	github.com/bytedance/sonic v1.15.5
	github.com/fxamacker/cbor/v2 v2.10.0
	github.com/gnolizuh/gamf v1.0.0
	github.com/goccy/go-json v0.10.6
	github.com/goccy/go-yaml v1.19.2
	github.com/google/flatbuffers v25.12.19+incompatible
	github.com/hamba/avro/v2 v2.31.0
	github.com/json-iterator/go v1.1.12
	github.com/kelindar/binary v1.0.19 // stay on this pin; v1.0.20 is a separate bump
	github.com/klauspost/compress v1.20.3
	github.com/leo-gan/gld-kiln-go v0.0.0-20261126213433-7c00dafddb27 // main c2c91fa; tag 0.2.0 has no v prefix
	github.com/linkedin/goavro/v2 v2.15.0
	github.com/pelletier/go-toml/v2 v2.4.3
	github.com/segmentio/encoding v0.5.4
	github.com/shamaton/msgpack/v3 v3.3.0
	github.com/toon-format/toon-go v1.0.1
	github.com/ugorji/go/codec v1.3.2
	github.com/vmihailenco/msgpack/v5 v5.4.1
	github.com/yutopp/go-amf0 v0.1.1
	go.mongodb.org/mongo-driver v1.17.10
	go.yaml.in/yaml/v4 v4.0.0
	google.golang.org/protobuf v1.36.12
)

require (
	github.com/andybalholm/brotli v1.2.3 // indirect
	github.com/apache/thrift v0.24.0 // indirect
	github.com/bytedance/gopkg v0.1.4 // indirect
	github.com/bytedance/sonic/loader v0.5.3 // indirect
	github.com/cespare/xxhash/v2 v2.3.0 // indirect
	github.com/cloudwego/base64x v0.1.7 // indirect
	github.com/go-viper/mapstructure/v2 v2.4.0 // indirect
	github.com/golang/snappy v1.0.0 // indirect
	github.com/google/uuid v1.6.0 // indirect
	github.com/klauspost/cpuid/v2 v2.4.0 // indirect
	github.com/modern-go/concurrent v0.0.0-20180306012644-bacd9c7ef1dd // indirect
	github.com/modern-go/reflect2 v1.0.2 // indirect
	github.com/pierrec/lz4/v4 v4.1.29 // indirect
	github.com/segmentio/asm v1.1.5 // indirect
	github.com/twitchyliquid64/golang-asm v0.15.1 // indirect
	github.com/vmihailenco/tagparser/v2 v2.0.0 // indirect
	github.com/x448/float16 v0.8.4 // indirect
	github.com/zeebo/xxh3 v1.1.0 // indirect
	golang.org/x/arch v0.0.0-20210923205945-b76863e36670 // indirect
	golang.org/x/exp v0.0.0-20260112195511-716be5621a96 // indirect
	golang.org/x/net v0.58.0 // indirect
	golang.org/x/sync v0.22.0 // indirect
	golang.org/x/sys v0.47.0 // indirect
	golang.org/x/text v0.41.0 // indirect
	google.golang.org/genproto/googleapis/rpc v0.0.0-20260526163538-3dc84a4a5aaa // indirect
	google.golang.org/grpc v1.83.2 // indirect
)
