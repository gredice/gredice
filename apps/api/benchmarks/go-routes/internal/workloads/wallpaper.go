package workloads

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"errors"
	"fmt"
)

const wallpaperFrameBytes = 5 * 1024 * 1024
const wallpaperOutputBytes = 4 * 1024 * 1024
const wallpaperEnvelopeVersion = 1

type wallpaperFixture struct {
	frames [4][]byte
	output []byte
	key    cipher.AEAD
}

func newWallpaperFixture() (wallpaperFixture, error) {
	block, err := aes.NewCipher(bytes.Repeat([]byte{4}, 32))
	if err != nil {
		return wallpaperFixture{}, err
	}
	key, err := cipher.NewGCM(block)
	if err != nil {
		return wallpaperFixture{}, err
	}
	data := wallpaperFixture{key: key, output: bytes.Repeat([]byte{21}, wallpaperOutputBytes)}
	for i := range data.frames {
		payload := bytes.Repeat([]byte{byte(42 + i)}, wallpaperFrameBytes)
		frame, err := sealWallpaperFrame(key, payload, fmt.Sprintf("frame-%d", i))
		if err != nil {
			return wallpaperFixture{}, err
		}
		data.frames[i] = frame
	}
	return data, nil
}

func sealWallpaperFrame(key cipher.AEAD, payload []byte, pathname string) ([]byte, error) {
	nonceSize := key.NonceSize()
	envelope := make([]byte, 1+nonceSize, 1+nonceSize+len(payload)+key.Overhead())
	envelope[0] = wallpaperEnvelopeVersion
	nonce := envelope[1:]
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	return key.Seal(envelope, nonce, payload, []byte(pathname)), nil
}

func openWallpaperFrame(key cipher.AEAD, envelope []byte, pathname string) ([]byte, error) {
	headerSize := 1 + key.NonceSize()
	if len(envelope) <= headerSize+key.Overhead() || envelope[0] != wallpaperEnvelopeVersion {
		return nil, errors.New("invalid encrypted wallpaper")
	}
	return key.Open(nil, envelope[1:headerSize], envelope[headerSize:], []byte(pathname))
}

type wallpaperResult struct {
	InputBytes  int `json:"inputBytes"`
	Checksum    int `json:"checksum"`
	OutputBytes int `json:"outputBytes"`
}

func (fixture wallpaperFixture) convert() (wallpaperResult, error) {
	var result wallpaperResult
	for i, frame := range fixture.frames {
		decoded, err := openWallpaperFrame(fixture.key, frame, fmt.Sprintf("frame-%d", i))
		if err != nil {
			return result, err
		}
		result.InputBytes += len(decoded)
		result.Checksum += int(decoded[0])
	}
	output, err := sealWallpaperFrame(fixture.key, fixture.output, "result")
	result.OutputBytes = len(output)
	return result, err
}
