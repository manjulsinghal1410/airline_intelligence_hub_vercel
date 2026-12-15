# Regenerates db/sql.ts from the .sql files.
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
seed = (root / "db/seed.sql").read_text(); ext = (root / "db/extensions.sql").read_text(); mar = (root / "db/margins.sql").read_text()
(root / "db/sql.ts").write_text(
    "// Generated from db/seed.sql and db/extensions.sql (embedded so the SQL ships inside the\n"
    "// serverless bundle with no file-tracing config). Regenerate with: npm run embed-sql\n"
    "export const SEED_SQL = String.raw`" + seed + "`;\n\nexport const EXTENSIONS_SQL = String.raw`" + ext + "`;\n\nexport const MARGINS_SQL = String.raw`" + mar + "`;\n")
