from pathlib import Path
from rembg import remove, new_session
from PIL import Image

input_dir = Path("public/image")
output_dir = Path("public/clean_products")
output_dir.mkdir(parents=True, exist_ok=True)

valid_exts = {".jpg", ".jpeg", ".png", ".webp"}
session = new_session("u2netp")

for file_path in input_dir.iterdir():
    if file_path.suffix.lower() in valid_exts:
        out_path = output_dir / f"{file_path.stem}.png"
        if out_path.exists():
            continue
        print(f"Processing {file_path.name}...")
        with Image.open(file_path) as img:
            result = remove(img, session=session)
            result.save(out_path, "PNG")

print("Done! All transparent PNGs saved to 'public/clean_products/'.")
