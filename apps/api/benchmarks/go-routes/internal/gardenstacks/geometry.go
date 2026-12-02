package gardenstacks

import (
	"math"
	"strings"
)

func gridSpan(value float64) int {
	if value <= 0 || math.IsNaN(value) || math.IsInf(value, 0) {
		return 1
	}
	return int(math.Ceil(value))
}

func placementFootprint(data Attributes, rotation float64) (width, depth int) {
	width, depth = gridSpan(data.SpanWidth), gridSpan(data.SpanDepth)
	if math.Mod(math.Floor(rotation+0.5), 2) != 0 {
		return depth, width
	}
	return width, depth
}

func waterBlock(name string) bool {
	return name == "Block_Water" || name == "Block_Swamp_Water"
}

func waterOrSwampBlock(name string) bool {
	return waterBlock(name) || name == "Block_Swamp" || strings.HasPrefix(name, "Block_Swamp_")
}

func surfaceCover(name string) bool {
	switch name {
	case "MulchCoconut", "MulchHey", "MulchWood", "StoneWalkway", "WoodenWalkway":
		return true
	default:
		return false
	}
}

func edgeOrCornerTerrain(name string) bool {
	switch name {
	case "Block_Stone_Stairs", "Block_Polished_Stone_Stairs", "Block_Stone_Stairs_Corner",
		"Block_Polished_Stone_Stairs_Corner", "Block_Stone_Stairs_Half":
		return false
	}
	return strings.HasPrefix(name, "Block_") &&
		(strings.HasSuffix(name, "_Angle") || strings.HasSuffix(name, "_Corner"))
}

func effectiveHeight(height float64, name, supportName string) float64 {
	if waterBlock(name) && edgeOrCornerTerrain(supportName) {
		return 0
	}
	return height
}

func canStack(above Block, aboveData Attributes, belowName string, belowData Attributes) bool {
	if !belowData.Stackable && !surfaceCover(belowName) {
		return false
	}
	if above.Name == "FishingBoat" {
		return waterOrSwampBlock(belowName)
	}
	if !waterBlock(belowName) {
		return true
	}
	if aboveData.PlaceableOnWater != nil {
		return *aboveData.PlaceableOnWater
	}
	return waterBlock(above.Name)
}
