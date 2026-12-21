import { build } from "esbuild";
import { writeFile } from "node:fs/promises";

const result = await build({
  entryPoints: ["src/main.jsx"],
  outdir: "offline",
  write: false,
  bundle: true,
  minify: true,
  format: "iife",
  loader: { ".csv": "text" },
  define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false", "import.meta.env.MODE": '"production"' },
});
const inline = (ext, tag) => result.outputFiles.find(file => file.path.endsWith(ext)).text.replace(new RegExp("</" + tag, "gi"), "<\\/" + tag);
await writeFile("dist/tms-preview.html", `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TMS · Project workspace</title><style>${inline(".css", "style")}</style></head>
<body><div id="root"></div><script>${inline(".js", "script")}</script></body></html>`, "utf8");
console.log("Offline React preview saved to dist/tms-preview.html");
