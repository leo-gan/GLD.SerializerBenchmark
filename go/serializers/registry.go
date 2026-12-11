package serializers

// All returns registered serializers in a stable display order.
func All() []BenchSerializer {
	return []BenchSerializer{
		newFory(),
		// JSON family
		newEncodingJSON(),
		newEncodingJSONV2(),
		newSonicJSON(),
		newGoccyJSON(),
		newJSONIter(),
		newSegmentioJSON(),
		newUgorjiJSON(),
		// Binary schemaless
		newVmihailencoMsgpack(),
		newShamatonMsgpack(),
		newShamatonMsgpackArray(),
		newUgorjiMsgpack(),
		newFxamackerCBOR(),
		newYutoppAmf0(),
		newGamfAmf0(),
		newUgorjiCBOR(),
		newKelindarBinary(),
		newEncodingGob(),
		newMongoBSON(),
		newAmazonIon(),
		newGldKiln(),
		newGldKilnAsm(),
		// Text document formats
		newGoccyYAML(),
		newGoYAML(),
		newToonGo(),
		newPelletierTOML(),
		// Schema / IDL
		newGoogleProtobuf(),
		newDagr(),
		newDagrRegular(),
		newDagrFrozen(),
		newDagrFrozenPacked(),
		newHambaAvro(),
		newLinkedInGoavro(),
		// Columnar / fixed-wire. Stable order.
		newArrowIPC(),
		newParquet(),
		newParquetUncompressed(),
		newSBE(),
	}
}
