// Render the folded V at native icon sizes with four samples per axis.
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
	u, v := int((x-7)/86*float64(logo.Bounds().Dx())), int((y-7)/86*float64(logo.Bounds().Dy()))
	return color.NRGBAModel.Convert(logo.At(u, v)).(color.NRGBA)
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
