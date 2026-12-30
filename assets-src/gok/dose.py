"""Kareleri etiketleyip tek levhada döşer; levha tanımı standart girdiden gelir."""
import json
import sys

from PIL import Image, ImageDraw, ImageFont

sys.stdin.reconfigure(encoding="utf-8")
GAP = 6

for sheet in json.load(sys.stdin):
    cells, cols, width = sheet["cells"], sheet["cols"], sheet.get("width", 640)
    images = [Image.open(c["file"]).convert("RGB") for c in cells]
    height = round(width * images[0].height / images[0].width)
    rows = -(-len(cells) // cols)
    page = Image.new("RGB", (cols * (width + GAP) - GAP, rows * (height + GAP) - GAP), "#14121f")
    font = ImageFont.truetype("arial.ttf", max(14, width // 34))
    for i, (cell, image) in enumerate(zip(cells, images)):
        k = max(width / image.width, height / image.height)
        image = image.resize((round(image.width * k), round(image.height * k)), Image.LANCZOS)
        x, y = (image.width - width) // 2, (image.height - height) // 2
        image = image.crop((x, y, x + width, y + height))
        if cell.get("name"):
            pen = ImageDraw.Draw(image)
            pen.text((10, 8), cell["name"], font=font, fill="#fff6e0", stroke_width=2, stroke_fill="#1a1630")
        page.paste(image, ((i % cols) * (width + GAP), (i // cols) * (height + GAP)))
    page.save("shots/" + sheet["out"], quality=90)
    print("shots/" + sheet["out"], page.size)
