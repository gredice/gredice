package weatherforecast

import (
	"bytes"
	"encoding/xml"
	"errors"
	"io"
	"strings"
)

const MaxFeedBytes = 16 * 1024 * 1024
const MaxCompactBytes = 512 * 1024

type fragment struct {
	start, end int64
}

func isBjelovar(start xml.StartElement) bool {
	for _, attribute := range start.Attr {
		if attribute.Name.Space != "" {
			continue
		}
		name := attribute.Name.Local
		if name != "ime" && name != "code" {
			continue
		}
		value := strings.ToUpper(strings.ReplaceAll(strings.TrimSpace(attribute.Value), "_", " "))
		if value == "BJELOVAR" || (name == "code" && value == "14253") {
			return true
		}
	}
	return false
}

// CompactBjelovarXML validates the whole feed and retains the original XML
// for the issue time and the first Bjelovar forecast. The consumer can then
// apply the same forecast and freshness rules it uses with the complete feed.
func CompactBjelovarXML(raw []byte) ([]byte, error) {
	raw = bytes.TrimPrefix(raw, []byte("\xef\xbb\xbf"))
	decoder := xml.NewDecoder(bytes.NewReader(raw))
	var root string
	var closed bool
	var city, issue fragment

	for {
		offset := decoder.InputOffset()
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		switch element := token.(type) {
		case xml.CharData:
			if (root == "" || closed) && len(bytes.Trim(element, " \t\r\n")) != 0 {
				return nil, errors.New("unexpected data outside weather forecast")
			}
		case xml.StartElement:
			if root == "" {
				if element.Name.Space != "" || (element.Name.Local != "sedamdana" && element.Name.Local != "sedmodnevna_aliec") {
					return nil, errors.New("unrecognized weather forecast root")
				}
				root = element.Name.Local
				continue
			}
			if closed {
				return nil, errors.New("multiple XML roots in weather forecast")
			}
			if err := decoder.Skip(); err != nil {
				return nil, err
			}
			if element.Name.Space != "" {
				continue
			}
			switch {
			case element.Name.Local == "grad" && city.end == 0 && isBjelovar(element):
				city = fragment{offset, decoder.InputOffset()}
			case element.Name.Local == "izmjena" && issue.end == 0:
				issue = fragment{offset, decoder.InputOffset()}
			}
		case xml.EndElement:
			closed = true
		}
	}
	if !closed || city.end == 0 {
		return nil, errors.New("Bjelovar forecast not found")
	}
	if city.end-city.start+issue.end-issue.start+2*int64(len(root))+5 > MaxCompactBytes {
		return nil, errors.New("compact weather forecast is too large")
	}

	output := append([]byte("<"+root+">"), raw[issue.start:issue.end]...)
	output = append(output, raw[city.start:city.end]...)
	output = append(output, "</"+root+">"...)
	return output, nil
}
