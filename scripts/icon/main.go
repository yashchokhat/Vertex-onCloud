// Render the Vertex mark on a rounded desktop tile with 4× supersampling.
package main

import (
	"bytes"
	"encoding/binary"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
)

var logo image.Image

func sample(x, y float64) color.NRGBA {
	dx, dy := math.Max(math.Abs(x-50)-25, 0), math.Max(math.Abs(y-50)-25, 0)
	if dx*dx+dy*dy > 18*18 {
		return color.NRGBA{}
	}
	// Separate the existing cyan cloud mark from the splash's black canvas.
	// Render one shared tile for macOS, the desktop packagers and the console.
	u, v := int((x-9)/82*float64(logo.Bounds().Dx())), int((y-9)/82*float64(logo.Bounds().Dy()))
	_, g, b, _ := logo.At(u, v).RGBA()
	coverage := float64(max(g, b)) / 65535
	glow := math.Max(0, 1-math.Hypot(x-25, y-8)/85)
	edge := math.Max(0, math.Hypot(dx, dy)-16.9)
	mix := func(bg, fg float64) uint8 { return uint8(bg*(1-coverage) + fg*coverage) }
	return color.NRGBA{R: mix(5+7*glow+27*edge, 12+150*glow), G: mix(14+54*glow+51*edge, 192+63*glow), B: mix(32+63*glow+54*edge, 255), A: 255}
}
func must(err error) {
	if err != nil {
		panic(err)
	}
}
func main() {
	f, err := os.Open("desktop/frontend/public/vertex.png")
	must(err)
	defer f.Close()
	logo, err = png.Decode(f)
	must(err)
	var out bytes.Buffer
	out.WriteString("icns")
	out.Write(make([]byte, 4))
	for i, size := range []int{16, 32, 64, 128, 256, 512, 1024} {
		canvas := image.NewRGBA(image.Rect(0, 0, size, size))
		for y := 0; y < size; y++ {
			for x := 0; x < size; x++ {
				var r, g, b, a uint32
				for k := 0; k < 16; k++ {
					rr, gg, bb, aa := sample((float64(x*4+k%4)+.5)*25/float64(size), (float64(y*4+k/4)+.5)*25/float64(size)).RGBA()
					r += rr
					g += gg
					b += bb
					a += aa
				}
				canvas.SetRGBA(x, y, color.RGBA{uint8(r / 4112), uint8(g / 4112), uint8(b / 4112), uint8(a / 4112)})
			}
		}
		var buf bytes.Buffer
		must(png.Encode(&buf, canvas))
		if size == 128 {
			must(os.WriteFile("desktop/frontend/public/vertex-app.png", buf.Bytes(), 0644))
		}
		if size == 1024 {
			must(os.WriteFile("desktop/appicon.png", buf.Bytes(), 0644))
		}
		out.WriteString([]string{"icp4", "icp5", "icp6", "ic07", "ic08", "ic09", "ic10"}[i])
		must(binary.Write(&out, binary.BigEndian, uint32(buf.Len()+8)))
		out.Write(buf.Bytes())
	}
	binary.BigEndian.PutUint32(out.Bytes()[4:], uint32(out.Len()))
	must(os.WriteFile("macos/Vertex.icns", out.Bytes(), 0644))
}
