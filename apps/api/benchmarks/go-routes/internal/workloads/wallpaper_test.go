package workloads

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"encoding/hex"
	"testing"
)

func TestWallpaperReadsNodeEnvelope(t *testing.T) {
	// Node encrypted this fixture with a fixed key and IV for interoperability.
	envelope, err := hex.DecodeString("01090909090909090909090909aac66b59a2578d333bbe895db9848b9411a759a7560b5ded0f637d9d3113d33ce2")
	if err != nil {
		t.Fatal(err)
	}
	block, err := aes.NewCipher(bytes.Repeat([]byte{4}, 32))
	if err != nil {
		t.Fatal(err)
	}
	key, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := openWallpaperFrame(key, envelope, "frame-0")
	if err != nil || string(decoded) != "wallpaper fixture" {
		t.Fatalf("unexpected decryption result: %q, %v", decoded, err)
	}
	if _, err := openWallpaperFrame(key, envelope, "frame-1"); err == nil {
		t.Fatal("expected pathname mismatch to fail authentication")
	}
}
