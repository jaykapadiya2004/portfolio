"""Cuts the 3D lettering out of Archivo (widest, heaviest) as three.js typeface JSON."""
import json
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.basePen import BasePen

font = TTFont("fonts/archivo.woff2")
axes = {a.axisTag: a.maxValue for a in font["fvar"].axes}
print(axes)
font = instantiateVariableFont(font, {"wght": 900, "wdth": 125}, overlap=False)
gs, cmap = font.getGlyphSet(), font.getBestCmap()

class Pen(BasePen):
    def __init__(self, g): super().__init__(g); self.o = []
    def _moveTo(self, p): self.o += ["m", *p]
    def _lineTo(self, p): self.o += ["l", *p]
    def _qCurveToOne(self, c, p): self.o += ["q", *p, *c]
    def _curveToOne(self, a, b, p): self.o += ["b", *p, *a, *b]

glyphs = {}
for ch in sorted(set("JAYCHATBOTSRECOMMENDCHURNPRICINGFRAUDVISION")):
    g = gs[cmap[ord(ch)]]; pen = Pen(gs); g.draw(pen)
    glyphs[ch] = {"ha": round(g.width), "o": " ".join(str(round(v)) if not isinstance(v, str) else v for v in pen.o)}
# The A loses its crossbar so it stands as a gate the camera can fly through.
glyphs["A"]["o"] = "m 8 0 l 341 688 l 613 688 l 946 0 l 681 0 l 500 440 l 446 440 l 263 0"
json.dump({"glyphs": glyphs, "resolution": font["head"].unitsPerEm, "cap": font["OS/2"].sCapHeight,
           "boundingBox": {"yMin": 0, "yMax": 700}, "underlineThickness": 0}, open("src/glyphs.json", "w"))
print({k: v["ha"] for k, v in glyphs.items()}, font["OS/2"].sCapHeight, font["head"].unitsPerEm)
